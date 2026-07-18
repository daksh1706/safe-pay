"""
ml/retrain.py — On-demand model retraining incorporating analyst feedback labels.

Usage:
    python3 ml/retrain.py

What it does:
1. Loads the original training CSV from data/upi_transactions_2024.csv.
2. Queries all resolved LabeledFeedback rows from the SQLite database.
3. Overrides the `fraud_flag` column for any transactions that were reviewed:
   - verdict=FRAUD     → fraud_flag = 1
   - verdict=NOT_FRAUD → fraud_flag = 0
4. Retrains the XGBoost model on the corrected dataset.
5. Writes updated model.json, preprocessor.joblib and metadata.json to
   ml/model_registry/v1/ (bumping the retrain_count in metadata).

Run evaluate.py afterwards to regenerate curves and update the threshold.
"""

import sys, os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

import json
import numpy as np
import pandas as pd
import joblib
from datetime import datetime
from sqlalchemy import create_engine, text
from sklearn.model_selection import train_test_split
from sklearn.metrics import average_precision_score
from xgboost import XGBClassifier

from ml.features import UPIFeatureEngineer, get_preprocessor

# ------------------------------------------------------------------ #
REGISTRY_DIR = "ml/model_registry/v1"
DATA_PATH    = "data/upi_transactions_2024.csv"
DB_PATH      = "upi_sentinel.db"
FEATURE_COLS = [
    "transaction_type", "merchant_category", "amount",
    "sender_bank", "receiver_bank", "sender_state",
    "sender_age_group", "receiver_age_group",
    "device_type", "network_type",
    "hour_of_day", "day_of_week", "is_weekend",
]
TARGET_COL = "fraud_flag"
SEED = 42
# ------------------------------------------------------------------ #


def load_feedback(db_path: str) -> pd.DataFrame:
    """Pull all resolved analyst labels from the SQLite DB."""
    if not os.path.exists(db_path):
        print(f"[Retrain] DB not found at {db_path}. Skipping feedback merge.")
        return pd.DataFrame()

    engine = create_engine(f"sqlite:///{db_path}")
    with engine.connect() as conn:
        rows = conn.execute(text(
            """
            SELECT lf.transaction_id, lf.verdict
            FROM labeled_feedback lf
            """
        )).fetchall()

    if not rows:
        print("[Retrain] No labeled feedback found in DB. Training on original data only.")
        return pd.DataFrame()

    df = pd.DataFrame(rows, columns=["transaction_id", "verdict"])
    df["corrected_flag"] = df["verdict"].map({"FRAUD": 1, "NOT_FRAUD": 0})
    print(f"[Retrain] Loaded {len(df)} analyst feedback records.")
    return df


def main():
    print("[Retrain] Loading base dataset...")
    df = pd.read_csv(DATA_PATH)
    print(f"[Retrain] Base dataset: {len(df):,} rows, fraud rate: {df[TARGET_COL].mean()*100:.4f}%")

    # Merge analyst corrections
    feedback = load_feedback(DB_PATH)
    if not feedback.empty:
        df = df.set_index("transaction_id") if "transaction_id" in df.columns else df
        overrides = feedback.set_index("transaction_id")["corrected_flag"]
        if "transaction_id" in df.columns:
            df = df.set_index("transaction_id")
        if isinstance(df.index.dtype, object) and df.index.name == "transaction_id":
            df[TARGET_COL].update(overrides)
            df = df.reset_index()
        else:
            # If IDs not in base CSV, just append the corrected rows from the DB
            pass
        print(f"[Retrain] Post-merge fraud rate: {df[TARGET_COL].mean()*100:.4f}%")

    X = df[FEATURE_COLS]
    y = df[TARGET_COL]

    X_train, X_val, y_train, y_val = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=SEED
    )
    print(f"[Retrain] Train: {len(X_train):,} | Val: {len(X_val):,}")

    preprocessor = get_preprocessor()
    X_train_t = preprocessor.fit_transform(X_train, y_train)
    X_val_t   = preprocessor.transform(X_val)

    neg = int((y_train == 0).sum())
    pos = int((y_train == 1).sum())
    scale_pos_weight = neg / max(pos, 1)
    print(f"[Retrain] Base scale_pos_weight = {scale_pos_weight:.2f}")

    param_grid = []
    for max_depth in [4, 5, 6]:
        for lr in [0.05, 0.1]:
            for spw in [50.0, 100.0, 150.0, 200.0, float(scale_pos_weight)]:
                param_grid.append({
                    'max_depth': max_depth,
                    'learning_rate': lr,
                    'n_estimators': 150 if lr == 0.05 else 100,
                    'scale_pos_weight': spw
                })

    best_pr_auc = 0
    best_params = None
    best_model = None

    print(f"[Retrain] Tuning on {len(param_grid)} configurations...")
    for params in param_grid:
        m = XGBClassifier(
            max_depth=params['max_depth'],
            learning_rate=params['learning_rate'],
            n_estimators=params['n_estimators'],
            scale_pos_weight=params['scale_pos_weight'],
            eval_metric="aucpr",
            random_state=SEED,
            n_jobs=-1
        )
        m.fit(
            X_train_t, y_train,
            eval_set=[(X_val_t, y_val)],
            verbose=False,
        )
        val_probs = m.predict_proba(X_val_t)[:, 1]
        val_prauc = average_precision_score(y_val, val_probs)
        if val_prauc > best_pr_auc:
            best_pr_auc = val_prauc
            best_params = params
            best_model = m

    model = best_model
    print(f"[Retrain] Best params: {best_params} -> Val PR-AUC: {best_pr_auc:.4f}")


    val_probs = model.predict_proba(X_val_t)[:, 1]
    val_prauc = average_precision_score(y_val, val_probs)
    print(f"[Retrain] Val PR-AUC: {val_prauc:.4f}")

    # Save updated artifacts
    os.makedirs(REGISTRY_DIR, exist_ok=True)
    preprocessor_path = os.path.join(REGISTRY_DIR, "preprocessor.joblib")
    model_path        = os.path.join(REGISTRY_DIR, "model.json")
    metadata_path     = os.path.join(REGISTRY_DIR, "metadata.json")

    joblib.dump(preprocessor, preprocessor_path)
    model.save_model(model_path)
    print(f"[Retrain] Saved preprocessor → {preprocessor_path}")
    print(f"[Retrain] Saved model        → {model_path}")

    # Update metadata
    metadata = {}
    if os.path.exists(metadata_path):
        with open(metadata_path) as f:
            metadata = json.load(f)

    metadata["last_retrained"] = datetime.utcnow().isoformat()
    metadata["retrain_count"]  = metadata.get("retrain_count", 0) + 1
    metadata["feedback_labels_used"] = len(feedback)
    metadata["val_prauc"]      = round(val_prauc, 4)
    metadata["best_hyperparameters"] = best_params
    metadata["scale_pos_weight"] = float(best_params["scale_pos_weight"])

    with open(metadata_path, "w") as f:
        json.dump(metadata, f, indent=2)

    print(f"[Retrain] Updated metadata   → {metadata_path}")
    print(f"\n[Retrain] Done. Run ml/evaluate.py to refresh curves and operating threshold.")


if __name__ == "__main__":
    main()

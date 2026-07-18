"""
ml/evaluate.py  —  Model evaluation, threshold analysis, and curve export.

Changes v2:
- PR curve is now sorted ASCENDING by recall (0.0 → 1.0) so the chart
  renders left-to-right as expected.
- Both PR and ROC curve points include the corresponding `threshold` value
  so the frontend tooltip can display it.
- Threshold sensitivity table: evaluates precision/recall/F1 at 0.50, 0.65,
  0.75, 0.80 to make the "slide threshold up" recommendation concrete.
- Chosen threshold is still the one maximising recall @ precision >= 0.30.
"""
import os
import json
import numpy as np
import joblib
from xgboost import XGBClassifier
from sklearn.metrics import (
    precision_recall_curve,
    roc_curve,
    average_precision_score,
    roc_auc_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
import matplotlib.pyplot as plt


def threshold_summary(y_true, probs, threshold: float) -> dict:
    preds = (probs >= threshold).astype(int)
    if preds.sum() == 0:
        return {"threshold": threshold, "precision": 0.0, "recall": 0.0, "f1": 0.0,
                "tp": 0, "fp": 0, "fn": int(y_true.sum()), "tn": int((1 - y_true).sum())}
    tn, fp, fn, tp = confusion_matrix(y_true, preds, labels=[0, 1]).ravel()
    return {
        "threshold": round(threshold, 4),
        "precision": round(float(precision_score(y_true, preds, zero_division=0)), 4),
        "recall":    round(float(recall_score(y_true, preds, zero_division=0)), 4),
        "f1":        round(float(f1_score(y_true, preds, zero_division=0)), 4),
        "tp": int(tp), "fp": int(fp), "fn": int(fn), "tn": int(tn),
    }


def main():
    registry_dir = "ml/model_registry/v1"
    if not os.path.exists(registry_dir):
        registry_dir = "../ml/model_registry/v1"

    print(f"Loading model and test data from {registry_dir}...")

    model = XGBClassifier()
    model.load_model(os.path.join(registry_dir, "model.json"))

    X_test_transformed, y_test = joblib.load(os.path.join(registry_dir, "test_data.joblib"))
    probs = model.predict_proba(X_test_transformed)[:, 1]

    # ── Core metrics ─────────────────────────────────────────────────────────
    pr_auc  = average_precision_score(y_test, probs)
    roc_auc = roc_auc_score(y_test, probs)
    print(f"Test PR-AUC: {pr_auc:.4f}")
    print(f"Test ROC-AUC: {roc_auc:.4f}")

    # ── PR curve  (sklearn returns descending recall) ─────────────────────────
    # precision_recall_curve: len(thresholds) = len(precisions) - 1
    # The last precision/recall pair corresponds to threshold = -inf (all positive),
    # and sklearn prepends precision[-1] = 1, recall[-1] = 0 as a sentinel.
    precisions_raw, recalls_raw, pr_thresholds = precision_recall_curve(y_test, probs)

    # Sort ascending by recall so Recharts renders left-to-right
    order_pr    = np.argsort(recalls_raw)
    precisions  = precisions_raw[order_pr]
    recalls     = recalls_raw[order_pr]
    # Build matching threshold array (sklearn gives len(thresh) = len(precisions) - 1)
    # Append 0.0 as the threshold for the sentinel point, then reorder
    pr_thresholds_full = np.append(pr_thresholds, 0.0)  # sentinel = threshold 0
    pr_thresholds_sorted = pr_thresholds_full[order_pr]

    # ── Operating threshold: max recall where precision >= 0.60 ───────────────
    valid = np.where(precisions_raw[:-1] >= 0.60)[0]
    if len(valid) > 0:
        best_idx          = valid[0]           # sklearn descending → first valid = max recall
        chosen_threshold  = float(pr_thresholds[best_idx])
        precision_at_thr  = float(precisions_raw[best_idx])
        recall_at_thr     = float(recalls_raw[best_idx])
    else:
        best_idx          = np.argmax(recalls_raw[:-1])
        chosen_threshold  = 0.5
        precision_at_thr  = float(precisions_raw[best_idx])
        recall_at_thr     = float(recalls_raw[best_idx])


    preds = (probs >= chosen_threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_test, preds, labels=[0, 1]).ravel()
    f1             = f1_score(y_test, preds, zero_division=0)
    final_prec     = precision_score(y_test, preds, zero_division=0)
    final_rec      = recall_score(y_test, preds, zero_division=0)

    print(f"\nChosen Operating Threshold: {chosen_threshold:.6f}")
    print(f"Precision at threshold: {final_prec:.4%}")
    print(f"Recall at threshold: {final_rec:.4%}")
    print(f"F1 Score at threshold: {f1:.4f}")
    print(f"Confusion Matrix: TN={tn}, FP={fp}, FN={fn}, TP={tp}")

    # ── Threshold sensitivity ─────────────────────────────────────────────────
    candidate_thresholds = sorted(set([chosen_threshold, 0.50, 0.65, 0.75, 0.80]))
    sensitivity = [threshold_summary(y_test, probs, t) for t in candidate_thresholds]
    print("\nThreshold Sensitivity:")
    for row in sensitivity:
        print(f"  t={row['threshold']:.2f}  P={row['precision']:.2%}  "
              f"R={row['recall']:.2%}  F1={row['f1']:.4f}  "
              f"TP={row['tp']} FP={row['fp']} FN={row['fn']}")

    # ── ROC curve ─────────────────────────────────────────────────────────────
    fpr_raw, tpr_raw, roc_thresholds = roc_curve(y_test, probs)

    # ── Save evaluation.json ──────────────────────────────────────────────────
    eval_metrics = {
        "pr_auc":  float(pr_auc),
        "roc_auc": float(roc_auc),
        "chosen_threshold": chosen_threshold,
        "precision": float(final_prec),
        "recall":    float(final_rec),
        "f1_score":  float(f1),
        "confusion_matrix": {
            "tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)
        },
        "threshold_sensitivity": sensitivity,
    }
    with open(os.path.join(registry_dir, "evaluation.json"), "w") as f:
        json.dump(eval_metrics, f, indent=2)
    print("Saved evaluation.json")

    # ── Update metadata.json ──────────────────────────────────────────────────
    metadata_path = os.path.join(registry_dir, "metadata.json")
    if os.path.exists(metadata_path):
        with open(metadata_path) as f:
            metadata = json.load(f)
        metadata["metrics"]           = eval_metrics
        metadata["default_threshold"] = chosen_threshold
        with open(metadata_path, "w") as f:
            json.dump(metadata, f, indent=2)
        print("Updated metadata.json")

    # ── Matplotlib plots ──────────────────────────────────────────────────────
    plt.figure(figsize=(6, 5))
    plt.plot(recalls, precisions, color="#2563EB", lw=2,
             label=f"XGBoost (PR-AUC = {pr_auc:.3f})")
    plt.axvline(x=final_rec, color="#F59E0B", linestyle="--",
                label=f"Threshold = {chosen_threshold:.3f}")
    plt.xlabel("Recall"); plt.ylabel("Precision")
    plt.title("Precision-Recall Curve"); plt.legend(loc="best")
    plt.grid(True, alpha=0.3); plt.tight_layout()
    plt.savefig(os.path.join(registry_dir, "pr_curve.png"), dpi=150)
    plt.close()

    plt.figure(figsize=(6, 5))
    plt.plot(fpr_raw, tpr_raw, color="#10B981", lw=2,
             label=f"XGBoost (ROC-AUC = {roc_auc:.3f})")
    plt.plot([0, 1], [0, 1], "k--", lw=1)
    plt.xlabel("False Positive Rate"); plt.ylabel("True Positive Rate")
    plt.title("ROC Curve"); plt.legend(loc="best")
    plt.grid(True, alpha=0.3); plt.tight_layout()
    plt.savefig(os.path.join(registry_dir, "roc_curve.png"), dpi=150)
    plt.close()
    print("Saved pr_curve.png and roc_curve.png plots.")

    # ── curves.json for React frontend ───────────────────────────────────────
    # Downsample to ~200 points each; include threshold at every point.
    TARGET = 200
    pr_step  = max(1, len(recalls) // TARGET)
    roc_step = max(1, len(fpr_raw)  // TARGET)

    pr_curve_data = [
        {
            "recall":    round(float(recalls[i]), 5),
            "precision": round(float(precisions[i]), 5),
            "threshold": round(float(pr_thresholds_sorted[i]) if np.isfinite(pr_thresholds_sorted[i]) else 0.0, 5),
        }
        for i in range(0, len(recalls), pr_step)
    ]

    roc_curve_data = [
        {
            "fpr":       round(float(fpr_raw[i]), 5),
            "tpr":       round(float(tpr_raw[i]), 5),
            "threshold": round(float(roc_thresholds[i]) if (i < len(roc_thresholds) and np.isfinite(roc_thresholds[i])) else 1.0, 5),
        }
        for i in range(0, len(fpr_raw), roc_step)
    ]


    curves_data = {
        "pr_curve":  pr_curve_data,
        "roc_curve": roc_curve_data,
    }
    with open(os.path.join(registry_dir, "curves.json"), "w") as f:
        json.dump(curves_data, f, indent=2)
    print("Saved curves.json for the frontend admin dashboard.")


if __name__ == "__main__":
    main()

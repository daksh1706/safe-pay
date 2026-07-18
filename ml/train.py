import os
import json
import datetime
import pandas as pd
import numpy as np
import joblib
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score
from xgboost import XGBClassifier
from features import get_preprocessor

def main():
    # 1. Load data
    data_path = 'data/upi_transactions_2024.csv'
    if not os.path.exists(data_path):
        # Fallback if run from different dir
        data_path = '../data/upi_transactions_2024.csv'
    
    print(f"Loading data from {data_path}...")
    df = pd.read_csv(data_path)
    
    # 2. Split features and target
    X = df.drop(columns=['fraud_flag', 'transaction id', 'timestamp', 'transaction_status'])
    y = df['fraud_flag']
    
    # 3. Stratified split (70/15/15)
    # First, split into train and temp (30% for val + test)
    X_train, X_temp, y_train, y_temp = train_test_split(
        X, y, test_size=0.30, stratify=y, random_state=42
    )
    # Then split temp into val and test (50% each of 30% = 15% and 15%)
    X_val, X_test, y_val, y_test = train_test_split(
        X_temp, y_temp, test_size=0.50, stratify=y_temp, random_state=42
    )
    
    print(f"Train shape: {X_train.shape}, Val shape: {X_val.shape}, Test shape: {X_test.shape}")
    print(f"Train fraud rate: {y_train.mean():.4%}, Val fraud rate: {y_val.mean():.4%}, Test fraud rate: {y_test.mean():.4%}")
    
    # 4. Fit feature engineering pipeline
    preprocessor = get_preprocessor()
    print("Fitting preprocessor...")
    X_train_transformed = preprocessor.fit_transform(X_train)
    X_val_transformed = preprocessor.transform(X_val)
    X_test_transformed = preprocessor.transform(X_test)
    
    feature_names = preprocessor.get_feature_names_out()
    print(f"Number of engineered features: {len(feature_names)}")
    
    # 5. Compute class weights
    neg_count = (y_train == 0).sum()
    pos_count = (y_train == 1).sum()
    scale_pos_weight = neg_count / pos_count
    print(f"Negative count: {neg_count}, Positive count: {pos_count}")
    print(f"Calculated scale_pos_weight: {scale_pos_weight:.2f}")
    
    # 6. Hyperparameter tuning on XGBoost
    param_grid = []
    # Search depths, learning rates, and scale_pos_weight values to optimize Precision-Recall balance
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
    
    print(f"Running hyperparameter tuning on {len(param_grid)} configurations...")
    for params in param_grid:
        model = XGBClassifier(
            max_depth=params['max_depth'],
            learning_rate=params['learning_rate'],
            n_estimators=params['n_estimators'],
            scale_pos_weight=params['scale_pos_weight'],
            random_state=42,
            n_jobs=-1,
            eval_metric='aucpr',
            early_stopping_rounds=15
        )
        
        # Fit with early stopping
        model.fit(
            X_train_transformed, y_train,
            eval_set=[(X_val_transformed, y_val)],
            verbose=False
        )
        
        # Evaluate on validation
        val_probs = model.predict_proba(X_val_transformed)[:, 1]
        val_pr_auc = average_precision_score(y_val, val_probs)
        
        if val_pr_auc > best_pr_auc:
            best_pr_auc = val_pr_auc
            best_params = params
            best_model = model
            
    print(f"Best hyperparameters: {best_params} with Val PR-AUC: {best_pr_auc:.4f}")

    
    # 7. Train Logistic Regression baseline
    print("Training Logistic Regression baseline...")
    lr_model = LogisticRegression(class_weight='balanced', max_iter=1000, random_state=42)
    lr_model.fit(X_train_transformed, y_train)
    lr_val_probs = lr_model.predict_proba(X_val_transformed)[:, 1]
    lr_val_pr_auc = average_precision_score(y_val, lr_val_probs)
    print(f"Logistic Regression Val PR-AUC: {lr_val_pr_auc:.4f}")
    
    # 8. Save artifacts to model registry
    registry_dir = 'ml/model_registry/v1'
    os.makedirs(registry_dir, exist_ok=True)
    
    # Save preprocessor
    preprocessor_path = os.path.join(registry_dir, 'preprocessor.joblib')
    joblib.dump(preprocessor, preprocessor_path)
    print(f"Preprocessor saved to {preprocessor_path}")
    
    # Save XGBoost model in native JSON format
    model_json_path = os.path.join(registry_dir, 'model.json')
    best_model.save_model(model_json_path)
    print(f"XGBoost model saved to {model_json_path}")
    
    # Save baseline model (for reference)
    baseline_path = os.path.join(registry_dir, 'baseline_lr.joblib')
    joblib.dump(lr_model, baseline_path)
    
    # Save datasets for evaluation script
    joblib.dump((X_test_transformed, y_test), os.path.join(registry_dir, 'test_data.joblib'))
    # Save raw X_test and y_test for checking features
    joblib.dump((X_test, y_test), os.path.join(registry_dir, 'raw_test_data.joblib'))
    
    # Write metadata
    metadata = {
        'model_version': 'v1',
        'training_date': datetime.datetime.now().isoformat(),
        'best_hyperparameters': best_params,
        'features': feature_names.tolist(),
        'val_pr_auc': float(best_pr_auc),
        'baseline_lr_val_pr_auc': float(lr_val_pr_auc),
        'scale_pos_weight': float(best_params['scale_pos_weight'])
    }
    
    metadata_path = os.path.join(registry_dir, 'metadata.json')
    with open(metadata_path, 'w') as f:
        json.dump(metadata, f, indent=2)
    print(f"Metadata saved to {metadata_path}")

if __name__ == '__main__':
    main()

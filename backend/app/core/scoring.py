import os
import sys
import time
import json
import logging
import pandas as pd
import numpy as np

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("UPI-Sentinel-Scoring")

# Ensure the ml/ directory is in Python path for unpickling the custom preprocessor
base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
ml_dir = os.path.join(base_dir, "ml")
if ml_dir not in sys.path:
    sys.path.insert(0, ml_dir)

import joblib
from xgboost import XGBClassifier
from features import UPIFeatureEngineer
from backend.app.core.config import settings

# Global singletons
_model = None
_preprocessor = None
_model_metadata = None
_initialized = False

def init_model():
    global _model, _preprocessor, _model_metadata, _initialized
    if _initialized:
        return True
    
    preprocessor_path = os.path.join(settings.MODEL_DIR, "preprocessor.joblib")
    model_path = os.path.join(settings.MODEL_DIR, "model.json")
    metadata_path = os.path.join(settings.MODEL_DIR, "metadata.json")
    
    try:
        if not os.path.exists(preprocessor_path) or not os.path.exists(model_path):
            raise FileNotFoundError("Model or preprocessor file not found in model registry.")
            
        logger.info(f"Loading preprocessor from {preprocessor_path}...")
        _preprocessor = joblib.load(preprocessor_path)
        
        logger.info(f"Loading XGBoost model from {model_path}...")
        _model = XGBClassifier()
        _model.load_model(model_path)
        
        if os.path.exists(metadata_path):
            with open(metadata_path, "r") as f:
                _model_metadata = json.load(f)
        else:
            _model_metadata = {"model_version": "v1-fallback"}
            
        _initialized = True
        logger.info("Successfully loaded ML model and preprocessor.")
        return True
    except Exception as e:
        logger.critical(f"CRITICAL ERROR: Failed to load machine learning model/preprocessor: {e}. Falling back to rules-only mode.")
        _model = None
        _preprocessor = None
        _model_metadata = {"model_version": "rules-only-fallback"}
        _initialized = False
        return False

# Initialize at startup
init_model()

def score_transaction(tx_data: dict) -> tuple[float, str, list[str]]:
    """
    Scores a transaction using the ML model.
    Returns:
        tuple (fraud_probability, model_version, top_factors)
    """
    global _model, _preprocessor, _model_metadata
    
    # 1. Fallback check
    if not _initialized or _model is None or _preprocessor is None:
        logger.warning("Scoring called but model is not initialized. Using rules-only scoring.")
        # Rules-only fallback probability
        return 0.5, "rules-only-fallback", ["Model Server Offline"]
        
    try:
        # 2. Structure incoming dictionary into DataFrame matching features.py
        df_in = pd.DataFrame([{
            'transaction type': tx_data.get('transaction_type'),
            'merchant_category': tx_data.get('merchant_category'),
            'amount (INR)': float(tx_data.get('amount')),
            'sender_age_group': tx_data.get('sender_age_group'),
            'receiver_age_group': tx_data.get('receiver_age_group'),
            'sender_state': tx_data.get('sender_state'),
            'sender_bank': tx_data.get('sender_bank'),
            'receiver_bank': tx_data.get('receiver_bank'),
            'device_type': tx_data.get('device_type'),
            'network_type': tx_data.get('network_type'),
            'hour_of_day': int(tx_data.get('hour_of_day')),
            'day_of_week': tx_data.get('day_of_week'),
            'is_weekend': int(tx_data.get('is_weekend'))
        }])
        
        # 3. Transform features
        X_trans = _preprocessor.transform(df_in)
        
        # 4. Predict probability
        prob = float(_model.predict_proba(X_trans)[0, 1])
        
        # 5. Extract explainability reasons (factors contributing to fraud)
        factors = []
        amount = float(tx_data.get('amount'))
        hour = int(tx_data.get('hour_of_day'))
        s_bank = tx_data.get('sender_bank')
        r_bank = tx_data.get('receiver_bank')
        device = tx_data.get('device_type')
        
        # Simple logical explanations matching the injected signals
        if amount > 15000:
            factors.append("Unusually High Transaction Amount")
        if hour in [0, 1, 2, 3, 4]:
            factors.append("Late Night Payment")
        if s_bank != r_bank:
            factors.append("Cross-bank Payee")
        if device == "Web":
            factors.append("Suspicious Web Channel Session")
        
        # If no reasons triggered but score is relatively high, add general factor
        if prob > 0.4 and not factors:
            factors.append("Atypical User Behavior Profile")
            
        version = _model_metadata.get("model_version", "v1")
        return prob, version, factors
        
    except Exception as e:
        logger.error(f"Error during ML scoring inference: {e}. Falling back to rules-only.")
        return 0.5, "error-fallback", [f"Model Inference Error: {str(e)}"]

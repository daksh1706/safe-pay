import numpy as np
import pandas as pd
import pytest
import os
import sys

# Ensure parent directory is in path to import ml modules
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from features import UPIFeatureEngineer, get_preprocessor

def test_upi_feature_engineer():
    df = pd.DataFrame({
        'hour_of_day': [0, 6, 12, 18],
        'amount (INR)': [100.0, 200.0, 300.0, 400.0],
        'merchant_category': ['Grocery', 'Grocery', 'Entertainment', 'Entertainment'],
        'sender_bank': ['Axis', 'Axis', 'ICICI', 'HDFC'],
        'receiver_bank': ['ICICI', 'Axis', 'ICICI', 'SBI'],
        'is_weekend': [0, 0, 1, 1]
    })
    
    fe = UPIFeatureEngineer()
    fe.fit(df)
    res = fe.transform(df)
    
    # 4 rows, 6 engineered features
    assert res.shape == (4, 6)
    
    # Column indexes based on get_feature_names_out:
    # 0: hour_sin, 1: hour_cos, 2: log_amount, 3: z-score, 4: is_cross_bank, 5: is_weekend
    is_cross_bank_col = res[:, 4]
    np.testing.assert_array_equal(is_cross_bank_col, [1, 0, 0, 1])
    
    is_weekend_col = res[:, 5]
    np.testing.assert_array_equal(is_weekend_col, [0, 0, 1, 1])

def test_preprocessor_pipeline():
    df = pd.DataFrame({
        'transaction type': ['P2P', 'P2M', 'Bill Payment', 'Recharge'],
        'merchant_category': ['Grocery', 'Grocery', 'Entertainment', 'Entertainment'],
        'amount (INR)': [100.0, 200.0, 300.0, 400.0],
        'sender_age_group': ['18-25', '26-35', '26-35', '36-45'],
        'receiver_age_group': ['18-25', '26-35', '26-35', '36-45'],
        'sender_state': ['Delhi', 'Maharashtra', 'Delhi', 'Karnataka'],
        'sender_bank': ['Axis', 'ICICI', 'Yes Bank', 'HDFC'],
        'receiver_bank': ['SBI', 'Axis', 'PNB', 'ICICI'],
        'device_type': ['Android', 'iOS', 'Web', 'Android'],
        'network_type': ['4G', '5G', '4G', '5G'],
        'hour_of_day': [10, 14, 22, 1],
        'day_of_week': ['Monday', 'Tuesday', 'Wednesday', 'Thursday'],
        'is_weekend': [0, 0, 0, 0]
    })
    
    preprocessor = get_preprocessor()
    preprocessor.fit(df)
    res = preprocessor.transform(df)
    
    # Verify shape and format
    assert isinstance(res, np.ndarray)
    assert res.shape[0] == 4
    assert res.shape[1] > 6  # Must contain engineered features + one-hot encodings

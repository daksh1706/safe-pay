import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder

class UPIFeatureEngineer(BaseEstimator, TransformerMixin):
    """
    Custom scikit-learn transformer for engineering features from raw UPI transaction records.
    - Cyclical time: hour_sin, hour_cos
    - Log amount: log1p of amount (INR)
    - amount_zscore_by_category: z-score of transaction amount within its merchant category
    - is_cross_bank: binary flag if sender_bank != receiver_bank
    """
    def __init__(self):
        self.category_stats_ = {}

    def fit(self, X, y=None):
        # Handle input as pandas DataFrame
        X = pd.DataFrame(X)
        
        # Calculate mean and std of amount for each merchant category
        groups = X.groupby('merchant_category')['amount (INR)']
        for cat, group in groups:
            self.category_stats_[cat] = {
                'mean': float(group.mean()),
                'std': float(group.std()) if group.std() > 0 else 1.0
            }
        
        # Default fallback stats for unseen categories
        overall_mean = float(X['amount (INR)'].mean())
        overall_std = float(X['amount (INR)'].std()) if X['amount (INR)'].std() > 0 else 1.0
        self.category_stats_['_default'] = {'mean': overall_mean, 'std': overall_std}
        return self

    def transform(self, X):
        X = pd.DataFrame(X)
            
        hour_sin = np.sin(2 * np.pi * X['hour_of_day'].astype(float) / 24.0).values
        hour_cos = np.cos(2 * np.pi * X['hour_of_day'].astype(float) / 24.0).values
        log_amount = np.log1p(X['amount (INR)'].astype(float)).values
        
        # Calculate z-score of amount within category
        z_scores = []
        for cat, amt in zip(X['merchant_category'], X['amount (INR)']):
            stats = self.category_stats_.get(cat, self.category_stats_['_default'])
            z = (float(amt) - stats['mean']) / stats['std']
            z_scores.append(z)
        z_scores = np.array(z_scores)
        
        is_cross_bank = (X['sender_bank'] != X['receiver_bank']).astype(int).values
        is_weekend = X['is_weekend'].astype(int).values
        
        # Return 2D array
        return np.column_stack([
            hour_sin,
            hour_cos,
            log_amount,
            z_scores,
            is_cross_bank,
            is_weekend
        ])

    def get_feature_names_out(self, input_features=None):
        return np.array([
            'hour_sin', 'hour_cos', 'log_amount', 
            'amount_zscore_by_category', 'is_cross_bank', 'is_weekend'
        ])

def get_preprocessor():
    """
    Returns the scikit-learn ColumnTransformer representing the feature engineering pipeline.
    """
    # Columns required by UPIFeatureEngineer
    eng_cols = ['hour_of_day', 'amount (INR)', 'merchant_category', 'sender_bank', 'receiver_bank', 'is_weekend']
    
    # Categorical columns to be one-hot encoded
    cat_cols = [
        'transaction type', 'merchant_category', 'sender_bank', 'receiver_bank', 
        'sender_state', 'device_type', 'network_type', 'sender_age_group', 
        'receiver_age_group', 'day_of_week'
    ]
    
    return ColumnTransformer(
        transformers=[
            ('eng', UPIFeatureEngineer(), eng_cols),
            ('cat', OneHotEncoder(handle_unknown='ignore', sparse_output=False), cat_cols)
        ]
    )

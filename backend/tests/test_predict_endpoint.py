import pytest
import os
import sys
from fastapi.testclient import TestClient

# Ensure backend/ is in sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from backend.app.main import app

client = TestClient(app)

def test_predict_endpoint_success():
    payload = {
        "transaction_type": "P2P",
        "merchant_category": "Grocery",
        "amount": 250.0,
        "sender_upi": "amit@sbi",
        "receiver_upi": "rahul@ybl",
        "sender_bank": "SBI",
        "receiver_bank": "Axis",
        "sender_state": "Delhi",
        "sender_age_group": "26-35",
        "receiver_age_group": "18-25",
        "device_type": "Android",
        "network_type": "4G",
        "hour_of_day": 12,
        "day_of_week": "Monday",
        "is_weekend": 0
    }
    
    response = client.post("/api/v1/transactions/predict", json=payload)
    assert response.status_code == 200
    
    data = response.json()
    assert "transaction_id" in data
    assert "fraud_probability" in data
    assert "risk_band" in data
    assert "decision" in data
    assert "top_factors" in data
    assert "latency_ms" in data
    
    # Check data formats
    assert isinstance(data["fraud_probability"], float)
    assert data["risk_band"] in ["LOW", "MEDIUM", "HIGH"]
    assert data["decision"] in ["ALLOW", "REVIEW", "BLOCK"]
    assert isinstance(data["top_factors"], list)

def test_predict_endpoint_bad_payload():
    # Send missing field amount
    payload = {
        "transaction_type": "P2P",
        "merchant_category": "Grocery",
        "sender_upi": "amit@sbi",
        "receiver_upi": "rahul@ybl"
    }
    response = client.post("/api/v1/transactions/predict", json=payload)
    assert response.status_code == 422  # Validation Error

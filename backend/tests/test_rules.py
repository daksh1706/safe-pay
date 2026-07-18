import pytest
import os
import sys
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure backend/ is in sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from backend.app.db.session import Base
from backend.app.db.models import Transaction, FraudScore
from backend.app.core.rules import evaluate_rules

# Setup in-memory SQLite for testing DB queries
engine = create_engine("sqlite:///:memory:")
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

@pytest.fixture(scope="module")
def db_session():
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)

def test_odd_hour_high_spending_rule(db_session):
    # Odd hour (e.g. 1 AM) + high amount (e.g. ₹5,000 for Grocery, where P95 is ₹3,253)
    tx_data = {
        "amount": 5000.0,
        "merchant_category": "Grocery",
        "hour_of_day": 1,
        "sender_upi": "user@sbi",
        "receiver_upi": "rahul@ybl",
        "sender_bank": "SBI",
        "receiver_bank": "SBI"
    }
    decision, triggers = evaluate_rules(tx_data, db_session)
    assert decision == "REVIEW"
    assert any("Odd Hour High Spending" in t for t in triggers)

def test_cross_bank_high_amount_new_payee(db_session):
    # Cross-bank (SBI -> Axis) + amount > 10,000 + new payee (no success tx in DB)
    tx_data = {
        "amount": 15000.0,
        "merchant_category": "Grocery",
        "hour_of_day": 12,
        "sender_upi": "user@sbi",
        "receiver_upi": "rahul@ybl",
        "sender_bank": "SBI",
        "receiver_bank": "Axis"
    }
    decision, triggers = evaluate_rules(tx_data, db_session)
    assert decision == "REVIEW"
    assert any("High-Value New Payee" in t for t in triggers)

import datetime
from sqlalchemy import func
from sqlalchemy.orm import Session
from backend.app.db.models import Transaction
from collections import defaultdict
import threading

def check_established_relationship(db: Session, sender: str, receiver: str) -> bool:
    """True if sender has successfully paid receiver before."""
    return db.query(Transaction).filter(
        Transaction.sender_upi == sender,
        Transaction.receiver_upi == receiver,
        Transaction.status == "SUCCESS"
    ).count() > 0

def check_trusted_payee(db: Session, receiver: str) -> bool:
    """True if receiver has successful history from multiple distinct accounts with no fraud."""
    has_fraud = db.query(Transaction).filter(
        Transaction.receiver_upi == receiver,
        Transaction.fraud_flag == 1
    ).count() > 0
    if has_fraud:
        return False
        
    distinct_senders = db.query(func.count(func.distinct(Transaction.sender_upi))).filter(
        Transaction.receiver_upi == receiver,
        Transaction.status == "SUCCESS"
    ).scalar() or 0
    
    total_successful = db.query(Transaction).filter(
        Transaction.receiver_upi == receiver,
        Transaction.status == "SUCCESS"
    ).count()
    
    return total_successful >= 3 and distinct_senders >= 2

def check_trusted_device(db: Session, sender: str, device_type: str) -> bool:
    """True if sender has successfully transacted using this device before."""
    if not device_type:
        return False
    return db.query(Transaction).filter(
        Transaction.sender_upi == sender,
        Transaction.device_type == device_type,
        Transaction.status == "SUCCESS"
    ).count() > 0

def evaluate_trust(tx_data: dict, db: Session) -> dict:
    """Evaluate all real-time trust metrics based on database history."""
    sender = tx_data.get("sender_upi")
    receiver = tx_data.get("receiver_upi")
    device = tx_data.get("device_type")
    return {
        "established_relationship": check_established_relationship(db, sender, receiver),
        "trusted_payee": check_trusted_payee(db, receiver),
        "trusted_device": check_trusted_device(db, sender, device)
    }


# Precomputed 95th percentiles of amount (INR) from upi_transactions_2024.csv
P95_AMOUNTS = {
    'Education': 14214.65,
    'Entertainment': 1128.9,
    'Food': 1708.0,
    'Fuel': 4114.8,
    'Grocery': 3253.0,
    'Healthcare': 1511.0,
    'Other': 2323.65,
    'Shopping': 7899.0,
    'Transport': 926.0,
    'Utilities': 6566.0
}

# Velocity store: dict of sender_upi -> list of datetime timestamps
# Implements in-memory session velocity tracking
VELOCITY_STORE = defaultdict(list)
VELOCITY_LOCK = threading.Lock()

def evaluate_rules(tx_data: dict, db: Session) -> tuple[str or None, list[str]]:
    """
    Evaluates deterministic safety rules.
    Returns:
        tuple (forced_decision, triggered_rules)
        forced_decision: "BLOCK", "REVIEW", or None
        triggered_rules: list of rules that fired
    """
    triggered = []
    decision = None
    
    amount = float(tx_data["amount"])
    category = tx_data["merchant_category"]
    hour = int(tx_data["hour_of_day"])
    sender = tx_data["sender_upi"]
    receiver = tx_data["receiver_upi"]
    s_bank = tx_data["sender_bank"]
    r_bank = tx_data["receiver_bank"]
    
    # --- Rule 1: Odd Hour + High Amount ---
    # Odd hour (00:00 - 04:00) and amount above 95th percentile
    if hour in [0, 1, 2, 3, 4]:
        p95_limit = P95_AMOUNTS.get(category, 5000.0)
        if amount > p95_limit:
            triggered.append(f"Odd Hour High Spending ({category} amount {amount} > P95 limit {p95_limit})")
            decision = "REVIEW"

    # --- Rule 2: Transaction Velocity (Limit: > 3 transactions in 2 minutes) ---
    now = datetime.datetime.utcnow()
    with VELOCITY_LOCK:
        # Clean up old timestamps (older than 2 minutes)
        cutoff = now - datetime.timedelta(minutes=2)
        VELOCITY_STORE[sender] = [ts for ts in VELOCITY_STORE[sender] if ts > cutoff]
        
        # Add current transaction timestamp
        VELOCITY_STORE[sender].append(now)
        
        if len(VELOCITY_STORE[sender]) > 3:
            triggered.append(f"Velocity Spike ({len(VELOCITY_STORE[sender])} transactions in 2 mins)")
            decision = "BLOCK"

    # --- Rule 3: Cross-bank + New Payee + High Amount ---
    is_cross_bank = s_bank != r_bank
    if is_cross_bank and amount > 10000.0:
        # Check if new payee in DB
        prev_tx_count = db.query(Transaction).filter(
            Transaction.sender_upi == sender,
            Transaction.receiver_upi == receiver,
            Transaction.status == "SUCCESS"
        ).count()
        
        if prev_tx_count == 0:
            triggered.append("High-Value New Payee Cross-Bank Transfer")
            # If decision is not already BLOCK, force REVIEW
            if decision != "BLOCK":
                decision = "REVIEW"

    return decision, triggered

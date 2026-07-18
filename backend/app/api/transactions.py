import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_, desc
from typing import List, Optional
from backend.app.db.session import get_db
from backend.app.db.models import Transaction, FraudScore
from backend.app.schemas.transaction import TransactionResponse, FraudScoreEmbed

router = APIRouter()


def _build_response(tx: Transaction) -> dict:
    """Convert a Transaction ORM row to a response dict."""
    score = None
    if tx.fraud_score:
        score = {
            "fraud_probability": tx.fraud_score.fraud_probability,
            "risk_band": tx.fraud_score.risk_band,
            "decision": tx.fraud_score.decision,
            "top_factors": json.loads(tx.fraud_score.top_factors or "[]"),
            "model_version": tx.fraud_score.model_version,
            "latency_ms": tx.fraud_score.latency_ms,
            "rule_triggers": json.loads(tx.fraud_score.rule_triggers or "[]"),
        }
    return {
        "id": tx.id,
        "timestamp": tx.timestamp,
        "transaction_type": tx.transaction_type,
        "merchant_category": tx.merchant_category,
        "amount": tx.amount,
        "sender_upi": tx.sender_upi,
        "receiver_upi": tx.receiver_upi,
        "sender_bank": tx.sender_bank,
        "receiver_bank": tx.receiver_bank,
        "sender_state": tx.sender_state,
        "sender_age_group": tx.sender_age_group,
        "receiver_age_group": tx.receiver_age_group,
        "device_type": tx.device_type,
        "network_type": tx.network_type,
        "status": tx.status,
        "fraud_flag": tx.fraud_flag,
        "fraud_score": score,
    }


@router.get("", response_model=List[TransactionResponse])
def get_transactions(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    sender_upi: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    query = db.query(Transaction)

    if status:
        query = query.filter(Transaction.status == status)
    if sender_upi:
        query = query.filter(Transaction.sender_upi == sender_upi)
    if search:
        sf = or_(
            Transaction.id.contains(search),
            Transaction.sender_upi.contains(search),
            Transaction.receiver_upi.contains(search),
            Transaction.sender_bank.contains(search),
            Transaction.status.contains(search),
        )
        try:
            val = float(search)
            sf = or_(sf, Transaction.amount == val)
        except ValueError:
            pass
        query = query.filter(sf)

    rows = query.order_by(desc(Transaction.timestamp)).offset(skip).limit(limit).all()
    return [_build_response(tx) for tx in rows]


@router.get("/{txn_id}", response_model=TransactionResponse)
def get_transaction_by_id(txn_id: str, db: Session = Depends(get_db)):
    tx = db.query(Transaction).filter(Transaction.id == txn_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return _build_response(tx)

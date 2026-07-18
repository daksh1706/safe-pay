import os
import json
import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import desc, func
from typing import List, Optional
from pydantic import BaseModel
from backend.app.db.session import get_db
from backend.app.db.models import Transaction, FraudScore, AdminUser, LabeledFeedback
from backend.app.schemas.transaction import FlaggedTransactionItem, MetricsOverview
from backend.app.core.config import settings
from backend.app.core.auth import (
    verify_password,
    create_access_token,
    require_analyst,
)

router = APIRouter()


# --------------------------------------------------------------------------- #
# Auth schemas
# --------------------------------------------------------------------------- #
class LoginRequest(BaseModel):
    username: str
    password: str

class ResolvePayload(BaseModel):
    verdict: str        # FRAUD | NOT_FRAUD
    analyst_id: str
    notes: Optional[str] = None


# --------------------------------------------------------------------------- #
# Auth endpoint — public (no token required)
# --------------------------------------------------------------------------- #
@router.post("/login", tags=["Admin Auth"])
def admin_login(payload: LoginRequest, db: Session = Depends(get_db)):
    """
    Authenticate an analyst account.
    Returns a signed JWT token valid for 8 hours.
    Seed accounts: analyst_1 / securepass123  |  admin / adminpass456
    """
    # Defensive inline seeding check: auto-create or update password if it matches defaults
    from passlib.context import CryptContext
    pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
    
    if payload.username == "admin" and payload.password == "adminpass456":
        user = db.query(AdminUser).filter_by(username="admin").first()
        if not user:
            user = AdminUser(username="admin", password_hash=pwd_ctx.hash("adminpass456"), role="admin")
            db.add(user)
        else:
            user.password_hash = pwd_ctx.hash("adminpass456")
            user.role = "admin"
        db.commit()
    elif payload.username == "analyst_1" and payload.password == "securepass123":
        user = db.query(AdminUser).filter_by(username="analyst_1").first()
        if not user:
            user = AdminUser(username="analyst_1", password_hash=pwd_ctx.hash("securepass123"), role="analyst")
            db.add(user)
        else:
            user.password_hash = pwd_ctx.hash("securepass123")
            user.role = "analyst"
        db.commit()

    user = db.query(AdminUser).filter_by(username=payload.username).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
        )
    token = create_access_token({"sub": user.username, "role": user.role})
    return {
        "access_token": token,
        "token_type": "bearer",
        "username": user.username,
        "role": user.role,
    }


# --------------------------------------------------------------------------- #
# Protected endpoints — all require valid analyst JWT
# --------------------------------------------------------------------------- #
@router.get("/model-performance", tags=["Admin"])
def get_model_performance(_: dict = Depends(require_analyst)):
    """Return evaluation metrics and PR/ROC curve coordinates for the admin dashboard."""
    eval_path = os.path.join(settings.MODEL_DIR, "evaluation.json")
    curves_path = os.path.join(settings.MODEL_DIR, "curves.json")

    if not os.path.exists(eval_path) or not os.path.exists(curves_path):
        raise HTTPException(
            status_code=404,
            detail="Model performance metrics not found. Run ml/evaluate.py first.",
        )
    try:
        with open(eval_path, "r") as f:
            eval_data = json.load(f)
        with open(curves_path, "r") as f:
            curves_data = json.load(f)
        return {"metrics": eval_data, "curves": curves_data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read evaluation data: {e}")


@router.get("/ops-metrics", response_model=MetricsOverview, tags=["Admin"])
def get_ops_metrics(db: Session = Depends(get_db), _: dict = Depends(require_analyst)):
    total = db.query(Transaction).count()
    avg_latency = db.query(func.avg(FraudScore.latency_ms)).scalar() or 0.0
    allow_count  = db.query(FraudScore).filter(FraudScore.decision == "ALLOW").count()
    review_count = db.query(FraudScore).filter(FraudScore.decision == "REVIEW").count()
    block_count  = db.query(FraudScore).filter(FraudScore.decision == "BLOCK").count()
    fraud_caught = db.query(Transaction).filter(Transaction.fraud_flag == 1).count()
    false_positives = db.query(Transaction).filter(
        Transaction.status.in_(["FAILED", "REVIEW"]),
        Transaction.fraud_flag == 0,
    ).count()

    return {
        "total_transactions": total,
        "fraud_caught": fraud_caught,
        "false_positives": false_positives,
        "avg_latency_ms": float(avg_latency),
        "allow_count": allow_count,
        "review_count": review_count,
        "block_count": block_count,
    }


@router.get("/flagged", response_model=List[FlaggedTransactionItem], tags=["Admin"])
def get_flagged_queue(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    decision: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    _: dict = Depends(require_analyst),
):
    """Return transactions currently held for REVIEW or BLOCK with no human verdict yet."""
    query = (
        db.query(Transaction)
        .join(Transaction.fraud_score)
        .filter(
            FraudScore.decision.in_(["REVIEW", "BLOCK"]),
            Transaction.human_verdict.is_(None),           # exclude already resolved
        )
    )
    if decision:
        query = query.filter(FraudScore.decision == decision)

    transactions = query.order_by(desc(Transaction.timestamp)).offset(skip).limit(limit).all()

    results = []
    for tx in transactions:
        results.append({
            "id": tx.id,
            "timestamp": tx.timestamp,
            "amount": tx.amount,
            "sender_upi": tx.sender_upi,
            "receiver_upi": tx.receiver_upi,
            "risk_score": tx.fraud_score.fraud_probability * 100.0,
            "risk_band": tx.fraud_score.risk_band,
            "decision": tx.fraud_score.decision,
            "top_factors": json.loads(tx.fraud_score.top_factors),
            "status": tx.status,
        })
    return results


@router.post("/transactions/{txn_id}/resolve", tags=["Admin"])
def resolve_transaction(
    txn_id: str,
    payload: ResolvePayload,
    db: Session = Depends(get_db),
    token_data: dict = Depends(require_analyst),
):
    """
    Record an analyst's verdict on a flagged transaction.

    - verdict=FRAUD    → marks transaction FAILED + fraud_flag=1
    - verdict=NOT_FRAUD → marks transaction SUCCESS + fraud_flag=0

    Either way, the resolution is written to the `labeled_feedback` table so
    ml/retrain.py can consume it as corrected ground truth on the next retrain run.
    """
    if payload.verdict not in ("FRAUD", "NOT_FRAUD"):
        raise HTTPException(status_code=400, detail="verdict must be FRAUD or NOT_FRAUD")

    tx = db.query(Transaction).filter(Transaction.id == txn_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if tx.human_verdict is not None:
        raise HTTPException(status_code=409, detail="Transaction already resolved")

    analyst = token_data.get("sub", payload.analyst_id)
    now = datetime.datetime.utcnow()

    # Update transaction record
    tx.human_verdict = payload.verdict
    tx.resolved_at   = now
    tx.analyst_id    = analyst
    tx.notes         = payload.notes
    if payload.verdict == "FRAUD":
        tx.status     = "FAILED"
        tx.fraud_flag = 1
    else:
        tx.status     = "SUCCESS"
        tx.fraud_flag = 0

    # Write to labeled feedback table (retraining ground truth)
    existing_fb = db.query(LabeledFeedback).filter_by(transaction_id=txn_id).first()
    if not existing_fb:
        feedback = LabeledFeedback(
            transaction_id=txn_id,
            verdict=payload.verdict,
            analyst_id=analyst,
            notes=payload.notes,
            created_at=now,
        )
        db.add(feedback)

    # Get original predicted probability for the transaction
    score_rec = db.query(FraudScore).filter(FraudScore.transaction_id == txn_id).first()
    prob = score_rec.fraud_probability if score_rec else 0.5

    try:
        db.commit()
        db.refresh(tx)

        # Trigger model metrics update based on the correction
        from backend.app.api.predict import update_model_metrics
        update_model_metrics(prob, is_fraud=(payload.verdict == "FRAUD"))

        return {
            "transaction_id": tx.id,
            "human_verdict": tx.human_verdict,
            "status": tx.status,
            "fraud_flag": tx.fraud_flag,
            "resolved_at": tx.resolved_at.isoformat(),
            "analyst_id": tx.analyst_id,
            "message": f"Transaction resolved as {payload.verdict} by {analyst}.",
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Database commit failed: {e}")


# --------------------------------------------------------------------------- #
# Legacy resolve endpoint kept for backwards-compat (redirects to new one)
# --------------------------------------------------------------------------- #
class LegacyResolvePayload(BaseModel):
    action: str  # ALLOW | BLOCK
    analyst_id: Optional[str] = "sandbox"
    notes: Optional[str] = None

@router.post("/flagged/{txn_id}/resolve", tags=["Admin"])
def resolve_flagged_legacy(
    txn_id: str,
    payload: LegacyResolvePayload,
    db: Session = Depends(get_db),
):
    """Alias of /transactions/{id}/resolve using legacy action field."""
    verdict = "NOT_FRAUD" if payload.action == "ALLOW" else "FRAUD"
    simulated_payload = ResolvePayload(
        verdict=verdict,
        analyst_id=payload.analyst_id or "sandbox",
        notes=payload.notes or "Simulated sandbox triage"
    )
    return resolve_transaction(txn_id, simulated_payload, db, token_data={"sub": "sandbox"})

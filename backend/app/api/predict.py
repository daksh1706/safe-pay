"""
backend/app/api/predict.py  — Real-time transaction scoring with trust tokens and biometric support.

Risk Tiers:
  LOW    : fraud_probability < 0.4080  → ALLOW immediately
  MEDIUM : 0.4080 <= prob < 0.75       → BIOMETRIC_REQUIRED (step-up challenge)
  HIGH   : prob >= 0.75                → BIOMETRIC_REQUIRED (strict mode)
  BLOCK  : rule engine override        → hard block, no biometric option

Trust Token Store:
  After a successful biometric verification, a 2-hour trust token is cached
  for the (sender, receiver) pair. Subsequent transactions within this window
  bypass the ML scoring and biometric challenge entirely.
"""
import time
import datetime
import json
import random
import threading
import os
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from backend.app.db.session import get_db
from backend.app.db.models import Transaction, FraudScore
from backend.app.schemas.transaction import TransactionIn, ScoreResult
from backend.app.core.scoring import score_transaction
from backend.app.core.rules import evaluate_rules
from backend.app.core.config import settings

router = APIRouter()

METRICS_LOCK = threading.Lock()

def update_model_metrics(prob: float, is_fraud: bool):
    """
    Updates evaluation.json and metadata.json with a new transaction prediction and outcome.
    Thread-safe.
    """
    eval_path = os.path.join(settings.MODEL_DIR, "evaluation.json")
    meta_path = os.path.join(settings.MODEL_DIR, "metadata.json")

    with METRICS_LOCK:
        eval_data = None
        if os.path.exists(eval_path):
            try:
                with open(eval_path, "r") as f:
                    eval_data = json.load(f)
            except Exception as e:
                print(f"[Metrics Error] Failed to read evaluation.json: {e}")

        meta_data = None
        if os.path.exists(meta_path):
            try:
                with open(meta_path, "r") as f:
                    meta_data = json.load(f)
            except Exception as e:
                print(f"[Metrics Error] Failed to read metadata.json: {e}")

        if not eval_data:
            return

        # Update threshold sensitivity table inside evaluation.json
        for entry in eval_data.get("threshold_sensitivity", []):
            t = entry["threshold"]
            if is_fraud:
                if prob >= t:
                    entry["tp"] = entry.get("tp", 0) + 1
                else:
                    entry["fn"] = entry.get("fn", 0) + 1
            else:
                if prob >= t:
                    entry["fp"] = entry.get("fp", 0) + 1
                else:
                    entry["tn"] = entry.get("tn", 0) + 1

            # Recalculate metrics for this threshold entry
            tp = entry.get("tp", 0)
            fp = entry.get("fp", 0)
            fn = entry.get("fn", 0)
            tn = entry.get("tn", 0)

            precision = tp / (tp + fp) if (tp + fp) > 0 else 1.0
            recall = tp / (tp + fn) if (tp + fn) > 0 else 1.0
            f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0.0

            entry["precision"] = round(precision, 4)
            entry["recall"] = round(recall, 4)
            entry["f1"] = round(f1, 4)

        # Find the threshold entry that matches chosen_threshold (closest to 0.408)
        chosen_entry = None
        for entry in eval_data.get("threshold_sensitivity", []):
            if entry["threshold"] == 0.408:
                chosen_entry = entry
                break
        if not chosen_entry and eval_data.get("threshold_sensitivity"):
            chosen_entry = eval_data["threshold_sensitivity"][0]

        if chosen_entry:
            eval_data["precision"] = chosen_entry["precision"]
            eval_data["recall"] = chosen_entry["recall"]
            eval_data["f1_score"] = chosen_entry["f1"]
            eval_data["confusion_matrix"] = {
                "tn": chosen_entry["tn"],
                "fp": chosen_entry["fp"],
                "fn": chosen_entry["fn"],
                "tp": chosen_entry["tp"]
            }

        # Synchronize metadata.json metrics field
        if meta_data and "metrics" in meta_data:
            meta_data["metrics"]["precision"] = eval_data["precision"]
            meta_data["metrics"]["recall"] = eval_data["recall"]
            meta_data["metrics"]["f1_score"] = eval_data["f1_score"]
            meta_data["metrics"]["confusion_matrix"] = eval_data["confusion_matrix"]
            meta_data["metrics"]["threshold_sensitivity"] = eval_data["threshold_sensitivity"]

        # Save back to files
        try:
            with open(eval_path, "w") as f:
                json.dump(eval_data, f, indent=2)
            if meta_data:
                with open(meta_path, "w") as f:
                    json.dump(meta_data, f, indent=2)
        except Exception as e:
            print(f"[Metrics Error] Failed to write updated metrics: {e}")

# ──────────────────────────────────────────────────────────────────────────────
# In-memory Trust Token Store
# Key: "sender_upi::receiver_upi"
# Value: { created_at, expires_at, risk_tier, original_amount, max_allowed_amount }
# ──────────────────────────────────────────────────────────────────────────────
_TRUST_STORE: dict = {}
_TRUST_LOCK  = threading.Lock()
TRUST_TTL_HOURS = 2


def _trust_key(sender: str, receiver: str) -> str:
    return f"{sender}::{receiver}"


def get_trust_token(sender: str, receiver: str) -> dict | None:
    key = _trust_key(sender, receiver)
    with _TRUST_LOCK:
        token = _TRUST_STORE.get(key)
        if token and datetime.datetime.utcnow() < token["expires_at"]:
            return token
        if token:                        # expired
            del _TRUST_STORE[key]
    return None


def set_trust_token(sender: str, receiver: str, risk_tier: str, original_amount: float):
    key = _trust_key(sender, receiver)
    # HIGH risk: strict limit = 1.5x original amount; MEDIUM = 5x
    multiplier = 1.5 if risk_tier == "HIGH" else 5.0
    with _TRUST_LOCK:
        _TRUST_STORE[key] = {
            "created_at":         datetime.datetime.utcnow(),
            "expires_at":         datetime.datetime.utcnow() + datetime.timedelta(hours=TRUST_TTL_HOURS),
            "risk_tier":          risk_tier,
            "original_amount":    original_amount,
            "max_allowed_amount": original_amount * multiplier,
        }


def invalidate_trust_token(sender: str, receiver: str):
    key = _trust_key(sender, receiver)
    with _TRUST_LOCK:
        _TRUST_STORE.pop(key, None)


# ──────────────────────────────────────────────────────────────────────────────
# Thresholds
# ──────────────────────────────────────────────────────────────────────────────
MEDIUM_RISK_THRESHOLD = 0.4080    # chosen_threshold from evaluate.py
HIGH_RISK_THRESHOLD   = 0.75


def _classify_tier(prob: float) -> str:
    if prob >= HIGH_RISK_THRESHOLD:
        return "HIGH"
    if prob >= MEDIUM_RISK_THRESHOLD:
        return "MEDIUM"
    return "LOW"


# ──────────────────────────────────────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────────────────────────────────────
def generate_txn_id() -> str:
    return f"TXN{random.randint(1000000000, 9999999999)}"


# ──────────────────────────────────────────────────────────────────────────────
# POST /predict
# ──────────────────────────────────────────────────────────────────────────────
@router.post("/predict")
def predict_transaction(payload: TransactionIn, db: Session = Depends(get_db)):
    start_time = time.perf_counter()

    now         = datetime.datetime.now()
    hour_of_day = payload.hour_of_day if payload.hour_of_day is not None else now.hour
    day_of_week = payload.day_of_week if payload.day_of_week is not None else now.strftime("%A")
    is_weekend  = payload.is_weekend if payload.is_weekend is not None else (1 if now.weekday() in [5, 6] else 0)

    tx_dict = {
        "transaction_type":  payload.transaction_type,
        "merchant_category": payload.merchant_category,
        "amount":            payload.amount,
        "sender_upi":        payload.sender_upi,
        "receiver_upi":      payload.receiver_upi,
        "sender_bank":       payload.sender_bank,
        "receiver_bank":     payload.receiver_bank,
        "sender_state":      payload.sender_state,
        "sender_age_group":  payload.sender_age_group,
        "receiver_age_group":payload.receiver_age_group,
        "device_type":       payload.device_type,
        "network_type":      payload.network_type,
        "hour_of_day":       hour_of_day,
        "day_of_week":       day_of_week,
        "is_weekend":        is_weekend,
    }

    # ── 1. Check active trust token  ─────────────────────────────────────────
    trust_token  = get_trust_token(payload.sender_upi, payload.receiver_upi)
    trust_bypass = False

    if trust_token:
        max_allowed = trust_token["max_allowed_amount"]
        if payload.amount <= max_allowed:
            # Within trust window — skip ML + biometric entirely
            trust_bypass = True
            prob         = 0.05          # nominal low score for display
            risk_tier    = "LOW"
            decision     = "ALLOW"
            risk_band    = "LOW"
            all_factors  = ["Trust Token Active — Established Payee Relationship"]
            model_ver    = "trust-bypass"
            rule_triggers: list[str] = []
        else:
            # Amount exceeds trust limit — invalidate token and re-score
            invalidate_trust_token(payload.sender_upi, payload.receiver_upi)
            trust_token = None

    # ── 2. Rule engine (always runs unless trust bypassed) ───────────────────
    if not trust_bypass:
        rule_decision, rule_triggers = evaluate_rules(tx_dict, db)

        # Hard block from rules — skip biometric
        if rule_decision == "BLOCK":
            prob        = 1.0
            risk_tier   = "HIGH"
            risk_band   = "HIGH"
            decision    = "BLOCK"
            all_factors = rule_triggers or ["Rule Engine Hard Block"]
            model_ver   = "rules-only"
        else:
            # ── 3. ML scoring ────────────────────────────────────────────────
            prob, model_ver, model_factors = score_transaction(tx_dict)

            # ── 3b. Trust feature adjustments ───────────────────────────────
            from backend.app.core.rules import evaluate_trust
            trust = evaluate_trust(tx_dict, db)
            trust_boost_factors: list[str] = []

            if trust["established_relationship"]:
                prob *= 0.2
                trust_boost_factors.append("Established Payee Relationship")
            elif trust["trusted_payee"]:
                prob *= 0.4
                trust_boost_factors.append("Verified High-Trust Payee")
            if trust["trusted_device"]:
                prob *= 0.7
                trust_boost_factors.append("Trusted Device Fingerprint")

            # ── 4. Risk classification ────────────────────────────────────
            risk_tier = _classify_tier(prob)

            if risk_tier == "LOW":
                risk_band = "LOW"
                decision  = "ALLOW"
            else:
                # MEDIUM or HIGH → require biometric (unless trust boosted to LOW)
                risk_band = risk_tier
                decision  = "BIOMETRIC_REQUIRED"

            # Rule engine can escalate ALLOW → REVIEW but not override biometric
            if rule_decision == "REVIEW" and decision == "ALLOW":
                risk_band = "MEDIUM"
                decision  = "REVIEW"

            all_factors = list(set(model_factors + rule_triggers + trust_boost_factors))
            if not all_factors:
                all_factors = ["Normal profile parameters"]

    latency_ms = (time.perf_counter() - start_time) * 1000.0

    # ── 5. Determine initial DB status ──────────────────────────────────────
    if decision == "ALLOW":
        db_status = "SUCCESS"
    elif decision == "BLOCK":
        db_status = "FAILED"
    elif decision == "BIOMETRIC_REQUIRED":
        db_status = "PENDING"           # stays PENDING until biometric resolves
    else:
        db_status = "REVIEW"

    txn_id = generate_txn_id()

    # ── 6. Persist to DB ─────────────────────────────────────────────────────
    try:
        new_tx = Transaction(
            id=txn_id,
            timestamp=datetime.datetime.utcnow(),
            transaction_type=payload.transaction_type,
            merchant_category=payload.merchant_category,
            amount=payload.amount,
            sender_upi=payload.sender_upi,
            receiver_upi=payload.receiver_upi,
            sender_bank=payload.sender_bank,
            receiver_bank=payload.receiver_bank,
            sender_state=payload.sender_state,
            sender_age_group=payload.sender_age_group,
            receiver_age_group=payload.receiver_age_group,
            device_type=payload.device_type,
            network_type=payload.network_type,
            hour_of_day=hour_of_day,
            day_of_week=day_of_week,
            is_weekend=is_weekend,
            status=db_status,
            fraud_flag=0,
        )
        db.add(new_tx)
        db.commit()
        db.refresh(new_tx)

        new_score = FraudScore(
            transaction_id=txn_id,
            fraud_probability=prob,
            risk_band=risk_band,
            decision=decision,
            top_factors=json.dumps(all_factors),
            model_version=model_ver,
            latency_ms=latency_ms,
            rule_triggers=json.dumps(rule_triggers if not trust_bypass else []),
        )
        db.add(new_score)
        db.commit()

        # Update model metrics for ALLOW/BLOCK resolutions
        if decision == "ALLOW":
            update_model_metrics(prob, is_fraud=False)
        elif decision == "BLOCK":
            update_model_metrics(prob, is_fraud=True)

    except Exception as e:
        db.rollback()
        print(f"[DB Error] Failed to persist transaction: {e}")

    max_allowed_amount = None
    if decision == "BIOMETRIC_REQUIRED" and risk_tier == "HIGH":
        max_allowed_amount = payload.amount * 1.5

    return {
        "transaction_id":      txn_id,
        "fraud_probability":   prob,
        "risk_band":           risk_band,
        "risk_tier":           risk_tier,
        "decision":            decision,
        "top_factors":         all_factors,
        "model_version":       model_ver,
        "latency_ms":          latency_ms,
        "trust_bypass":        trust_bypass,
        "max_allowed_amount":  max_allowed_amount,
    }


# ──────────────────────────────────────────────────────────────────────────────
# POST /verify-biometric
# Called by the frontend after the WebAuthn / simulated biometric resolves.
# ──────────────────────────────────────────────────────────────────────────────
class BiometricVerifyPayload(BaseModel):
    transaction_id:   str
    biometric_passed: bool
    risk_tier:        str = "MEDIUM"


@router.post("/verify-biometric")
def verify_biometric(payload: BiometricVerifyPayload, db: Session = Depends(get_db)):
    tx = db.query(Transaction).filter(Transaction.id == payload.transaction_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")

    score_rec = db.query(FraudScore).filter(FraudScore.transaction_id == payload.transaction_id).first()
    prob = score_rec.fraud_probability if score_rec else 0.5

    if payload.biometric_passed:
        tx.status     = "SUCCESS"
        tx.fraud_flag = 0
        if score_rec:
            score_rec.decision  = "ALLOW"
            score_rec.risk_band = "LOW"

        # Mint trust token — future transactions between these two users are fast-tracked
        set_trust_token(tx.sender_upi, tx.receiver_upi, payload.risk_tier, tx.amount)
        try:
            db.commit()
            update_model_metrics(prob, is_fraud=False)
        except Exception as e:
            db.rollback()
            raise HTTPException(status_code=500, detail=f"DB commit failed: {e}")

        return {
            "decision":    "ALLOW",
            "status":      "SUCCESS",
            "trust_token": {
                "expires_in_hours": TRUST_TTL_HOURS,
                "max_allowed_amount": tx.amount * (1.5 if payload.risk_tier == "HIGH" else 5.0),
            },
            "message": "Biometric verified. Transaction approved.",
        }
    else:
        tx.status     = "FAILED"
        tx.fraud_flag = 1
        if score_rec:
            score_rec.decision  = "BLOCK"
            score_rec.risk_band = "HIGH"
        try:
            db.commit()
            update_model_metrics(prob, is_fraud=True)
        except Exception as e:
            db.rollback()
            raise HTTPException(status_code=500, detail=f"DB commit failed: {e}")

        return {
            "decision": "BLOCK",
            "status":   "FAILED",
            "message":  "Biometric challenge failed. Transaction blocked.",
        }

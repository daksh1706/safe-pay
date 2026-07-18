from sqlalchemy import Column, Integer, Float, String, DateTime, ForeignKey, Boolean, Text
from sqlalchemy.orm import relationship
from backend.app.db.session import Base
import datetime


class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(String, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    transaction_type = Column(String, nullable=False)
    merchant_category = Column(String, nullable=False)
    amount = Column(Float, nullable=False)
    sender_upi = Column(String, nullable=False, index=True)
    receiver_upi = Column(String, nullable=False, index=True)
    sender_bank = Column(String, nullable=False)
    receiver_bank = Column(String, nullable=False)
    sender_state = Column(String, nullable=False)
    sender_age_group = Column(String, nullable=False)
    receiver_age_group = Column(String, nullable=False)
    device_type = Column(String, nullable=False)
    network_type = Column(String, nullable=False)
    hour_of_day = Column(Integer, nullable=False)
    day_of_week = Column(String, nullable=False)
    is_weekend = Column(Integer, nullable=False)
    status = Column(String, default="SUCCESS", index=True)  # SUCCESS, FAILED, REVIEW, BLOCKED
    fraud_flag = Column(Integer, default=0, index=True)

    # Human analyst review fields
    human_verdict = Column(String, nullable=True)   # FRAUD | NOT_FRAUD
    resolved_at = Column(DateTime, nullable=True)
    analyst_id = Column(String, nullable=True)
    notes = Column(Text, nullable=True)

    # Relationships
    fraud_score = relationship("FraudScore", back_populates="transaction", uselist=False, cascade="all, delete-orphan")
    labeled_feedback = relationship("LabeledFeedback", back_populates="transaction", uselist=False, cascade="all, delete-orphan")


class FraudScore(Base):
    __tablename__ = "fraud_scores"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    transaction_id = Column(String, ForeignKey("transactions.id"), nullable=False)
    fraud_probability = Column(Float, nullable=False)
    risk_band = Column(String, nullable=False)      # LOW, MEDIUM, HIGH
    decision = Column(String, nullable=False)       # ALLOW, REVIEW, BLOCK
    top_factors = Column(String, nullable=False)    # JSON list of strings
    model_version = Column(String, nullable=False)
    latency_ms = Column(Float, nullable=False)
    rule_triggers = Column(String, nullable=False)  # JSON list of strings

    transaction = relationship("Transaction", back_populates="fraud_score")


class AdminUser(Base):
    """Analyst/admin accounts — separate from payer mock accounts."""
    __tablename__ = "admin_users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    username = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(String, default="analyst", nullable=False)  # analyst | admin
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class LabeledFeedback(Base):
    """
    Human-verified labels produced by analyst resolution.
    These records are the ground truth consumed by ml/retrain.py
    to correct and retrain the fraud detection model.
    """
    __tablename__ = "labeled_feedback"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    transaction_id = Column(String, ForeignKey("transactions.id"), nullable=False, unique=True)
    verdict = Column(String, nullable=False)        # FRAUD | NOT_FRAUD
    analyst_id = Column(String, nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    transaction = relationship("Transaction", back_populates="labeled_feedback")

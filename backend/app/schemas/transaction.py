from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime

class TransactionIn(BaseModel):
    transaction_type: str = Field(..., example="P2P")
    merchant_category: str = Field(..., example="Grocery")
    amount: float = Field(..., gt=0, example=2500.0)
    sender_upi: str = Field(..., example="amit@sbi")
    receiver_upi: str = Field(..., example="rahul@ybl")
    sender_bank: str = Field(..., example="SBI")
    receiver_bank: str = Field(..., example="Axis")
    sender_state: str = Field(..., example="Delhi")
    sender_age_group: str = Field(..., example="26-35")
    receiver_age_group: str = Field(..., example="18-25")
    device_type: str = Field(..., example="Android")
    network_type: str = Field(..., example="4G")
    hour_of_day: Optional[int] = Field(None, ge=0, le=23, description="If omitted, current server hour is used.")
    day_of_week: Optional[str] = Field(None, description="If omitted, current server day is used.")
    is_weekend: Optional[int] = Field(None, ge=0, le=1, description="If omitted, current server weekend status is used.")
    remark: Optional[str] = Field("", description="Optional transfer remark/note")

class ScoreResult(BaseModel):
    fraud_probability: float
    risk_band: str  # LOW, MEDIUM, HIGH
    decision: str   # ALLOW, REVIEW, BLOCK
    top_factors: List[str]
    model_version: str
    latency_ms: float
    rule_triggers: List[str]

class FraudScoreEmbed(BaseModel):
    fraud_probability: float
    risk_band: str
    decision: str
    top_factors: List[str]
    model_version: str
    latency_ms: float
    rule_triggers: List[str]

class TransactionResponse(BaseModel):
    id: str
    timestamp: datetime
    transaction_type: str
    merchant_category: str
    amount: float
    sender_upi: str
    receiver_upi: str
    sender_bank: str
    receiver_bank: str
    sender_state: str
    sender_age_group: str
    receiver_age_group: str
    device_type: str
    network_type: str
    status: str
    fraud_flag: int
    fraud_score: Optional[FraudScoreEmbed] = None

    model_config = {"from_attributes": True}

class FlaggedTransactionItem(BaseModel):
    id: str
    timestamp: datetime
    amount: float
    sender_upi: str
    receiver_upi: str
    risk_score: float
    risk_band: str
    decision: str
    top_factors: List[str]
    status: str

class MetricsOverview(BaseModel):
    total_transactions: int
    fraud_caught: int
    false_positives: int
    avg_latency_ms: float
    allow_count: int
    review_count: int
    block_count: int

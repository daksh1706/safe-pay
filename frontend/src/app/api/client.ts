let rawBaseUrl = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";
rawBaseUrl = rawBaseUrl.replace(/\/+$/, "");
if (!rawBaseUrl.includes("/api/v1") && !rawBaseUrl.includes("localhost")) {
  rawBaseUrl = `${rawBaseUrl}/api/v1`;
}
const BASE_URL = rawBaseUrl;

export interface TransactionPayload {
  transaction_type: string;
  merchant_category: string;
  amount: number;
  sender_upi: string;
  receiver_upi: string;
  sender_bank: string;
  receiver_bank: string;
  sender_state: string;
  sender_age_group: string;
  receiver_age_group: string;
  device_type: string;
  network_type: string;
  hour_of_day?: number;
  day_of_week?: string;
  is_weekend?: number;
}

export interface ScoreResult {
  transaction_id: string;
  fraud_probability: number;
  risk_band: "LOW" | "MEDIUM" | "HIGH";
  risk_tier: "LOW" | "MEDIUM" | "HIGH";
  decision: "ALLOW" | "REVIEW" | "BLOCK" | "BIOMETRIC_REQUIRED";
  top_factors: string[];
  model_version: string;
  latency_ms: number;
  trust_bypass?: boolean;
  max_allowed_amount?: number;
}

export interface TransactionResponse {
  id: string;
  timestamp: string;
  transaction_type: string;
  merchant_category: string;
  amount: number;
  sender_upi: string;
  receiver_upi: string;
  sender_bank: string;
  receiver_bank: string;
  sender_state: string;
  sender_age_group: string;
  receiver_age_group: string;
  device_type: string;
  network_type: string;
  status: "SUCCESS" | "FAILED" | "REVIEW" | "PENDING";
  fraud_flag: number;
  fraud_score?: {
    fraud_probability: number;
    risk_band: "LOW" | "MEDIUM" | "HIGH";
    decision: "ALLOW" | "REVIEW" | "BLOCK" | "BIOMETRIC_REQUIRED";
    top_factors: string[];
    model_version: string;
    latency_ms: number;
    rule_triggers: string[];
  };
}

export interface OpsMetrics {
  total_transactions: number;
  fraud_caught: number;
  false_positives: number;
  avg_latency_ms: number;
  allow_count: number;
  review_count: number;
  block_count: number;
}

export interface FlaggedItem {
  id: string;
  timestamp: string;
  amount: number;
  sender_upi: string;
  receiver_upi: string;
  risk_score: number;
  risk_band: string;
  decision: string;
  top_factors: string[];
  status: string;
}

export interface ModelPerformance {
  metrics: {
    pr_auc: number;
    roc_auc: number;
    chosen_threshold: number;
    precision: number;
    recall: number;
    f1_score: number;
    confusion_matrix: {
      tn: number;
      fp: number;
      fn: number;
      tp: number;
    };
  };
  curves: {
    pr_curve: { recall: number; precision: number }[];
    roc_curve: { fpr: number; tpr: number }[];
  };
}

export const apiClient = {
  predict: async (payload: TransactionPayload): Promise<ScoreResult> => {
    const res = await fetch(`${BASE_URL}/transactions/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error("Predict failed");
    return res.json();
  },
  
  getHistory: async (search?: string, status?: string): Promise<TransactionResponse[]> => {
    let url = `${BASE_URL}/transactions?limit=50`;
    if (search) url += `&search=${encodeURIComponent(search)}`;
    if (status) url += `&status=${encodeURIComponent(status)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Fetch transactions failed");
    return res.json();
  },
  
  getOpsMetrics: async (): Promise<OpsMetrics> => {
    const res = await fetch(`${BASE_URL}/admin/ops-metrics`);
    if (!res.ok) throw new Error("Fetch ops metrics failed");
    return res.json();
  },
  
  getModelPerformance: async (): Promise<ModelPerformance> => {
    const res = await fetch(`${BASE_URL}/admin/model-performance`);
    if (!res.ok) throw new Error("Fetch model performance failed");
    return res.json();
  },
  
  getFlagged: async (decision?: string): Promise<FlaggedItem[]> => {
    let url = `${BASE_URL}/admin/flagged?limit=50`;
    if (decision) url += `&decision=${encodeURIComponent(decision)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Fetch flagged queue failed");
    return res.json();
  },
  
  resolveFlagged: async (txnId: string, action: "ALLOW" | "BLOCK"): Promise<any> => {
    const res = await fetch(`${BASE_URL}/admin/flagged/${txnId}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (!res.ok) throw new Error("Resolve transaction failed");
    return res.json();
  },

  verifyBiometric: async (
    transactionId: string,
    biometricPassed: boolean,
    riskTier: string
  ): Promise<any> => {
    const res = await fetch(`${BASE_URL}/transactions/verify-biometric`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transaction_id: transactionId,
        biometric_passed: biometricPassed,
        risk_tier: riskTier,
      }),
    });
    if (!res.ok) throw new Error("Biometric verify failed");
    return res.json();
  },
};

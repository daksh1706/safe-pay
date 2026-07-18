/**
 * Admin API client — used only by the Admin Console app (port 5174).
 * Stores the JWT token in sessionStorage under "sentinel_admin_token".
 */

let rawBaseUrl = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";
rawBaseUrl = rawBaseUrl.replace(/\/+$/, "");
if (!rawBaseUrl.includes("/api/v1") && !rawBaseUrl.includes("localhost")) {
  rawBaseUrl = `${rawBaseUrl}/api/v1`;
}
const BASE_URL = rawBaseUrl;

// -------------------------------------------------------------------------- //
// Auth helpers
// -------------------------------------------------------------------------- //
export function getToken(): string | null {
  return sessionStorage.getItem("sentinel_admin_token");
}

export function setToken(token: string): void {
  sessionStorage.setItem("sentinel_admin_token", token);
}

export function clearToken(): void {
  sessionStorage.removeItem("sentinel_admin_token");
  sessionStorage.removeItem("sentinel_admin_user");
}

function authHeaders(): HeadersInit {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function guard(res: Response) {
  if (res.status === 401 || res.status === 403) {
    clearToken();
    window.location.reload();
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

// -------------------------------------------------------------------------- //
// Auth
// -------------------------------------------------------------------------- //
export interface LoginResponse {
  access_token: string;
  token_type: string;
  username: string;
  role: string;
}

export async function adminLogin(username: string, password: string): Promise<LoginResponse> {
  const res = await fetch(`${BASE_URL}/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return guard(res);
}

// -------------------------------------------------------------------------- //
// Types (mirrored from payer client where needed)
// -------------------------------------------------------------------------- //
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
    confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
  };
  curves: {
    pr_curve: { recall: number; precision: number }[];
    roc_curve: { fpr: number; tpr: number }[];
  };
}

// -------------------------------------------------------------------------- //
// Endpoints
// -------------------------------------------------------------------------- //
export const adminApi = {
  getOpsMetrics: async (): Promise<OpsMetrics> => {
    const res = await fetch(`${BASE_URL}/admin/ops-metrics`, { headers: authHeaders() });
    return guard(res);
  },

  getModelPerformance: async (): Promise<ModelPerformance> => {
    const res = await fetch(`${BASE_URL}/admin/model-performance`, { headers: authHeaders() });
    return guard(res);
  },

  getFlagged: async (decision?: string): Promise<FlaggedItem[]> => {
    let url = `${BASE_URL}/admin/flagged?limit=50`;
    if (decision) url += `&decision=${encodeURIComponent(decision)}`;
    const res = await fetch(url, { headers: authHeaders() });
    return guard(res);
  },

  resolveTransaction: async (
    txnId: string,
    verdict: "FRAUD" | "NOT_FRAUD",
    analystId: string,
    notes?: string,
  ): Promise<any> => {
    const res = await fetch(`${BASE_URL}/admin/transactions/${txnId}/resolve`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ verdict, analyst_id: analystId, notes }),
    });
    return guard(res);
  },
};

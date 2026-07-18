import React from "react";
import { XCircle, ShieldX, Home, ArrowUpRight, AlertTriangle } from "lucide-react";

interface Props {
  onNavigate: (screen: string, data?: any) => void;
  navigationData?: any;
}

export const ResultBlocked: React.FC<Props> = ({ onNavigate, navigationData }) => {
  const tx      = navigationData?.scoreResult;
  const payload = navigationData?.txPayload;
  const name    = navigationData?.payeeName || payload?.receiver_upi?.split("@")[0] || "Payee";
  const amount  = payload?.amount ?? 0;
  const refId   = tx?.transaction_id || "TXN" + Math.random().toString(36).slice(2, 10).toUpperCase();
  const factors: string[] = tx?.top_factors || ["High-risk transaction pattern"];
  const score   = tx ? (tx.fraud_probability * 100).toFixed(1) : "—";

  return (
    <div className="flex flex-col -mx-6 -mt-3 min-h-full bg-gradient-to-b from-red-50 to-white">
      {/* Hero */}
      <div className="flex flex-col items-center pt-10 pb-6 px-6">
        <div className="w-20 h-20 rounded-full bg-red-100 border-4 border-red-200 flex items-center justify-center shadow-lg shadow-red-100 mb-4">
          <XCircle className="w-9 h-9 text-red-600" strokeWidth={2} />
        </div>
        <p className="text-lg font-black text-red-700">
          {navigationData?.biometricMismatch ? "Biometric Verification Failed" : "Payment Blocked"}
        </p>
        <p className="text-4xl font-black text-slate-900 mt-1">
          ₹{amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </p>
        <p className="text-sm text-slate-500 mt-1 font-medium">to <span className="font-bold text-slate-700">{name}</span></p>
      </div>

      {/* Warning banner */}
      <div className="mx-4 bg-red-50 border border-red-200 rounded-2xl p-4 flex gap-3 mb-3">
        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
        <p className="text-xs text-red-800 font-medium leading-relaxed">
          {navigationData?.biometricMismatch
            ? "SentinelPay blocked this transaction because your live eye gaze and face biometrics did not match your registered credentials. No amount has been deducted."
            : "SentinelPay AI has blocked this transaction. Our real-time model detected a high-risk fraud pattern. No amount has been deducted."}
        </p>
      </div>

      {/* Risk score visual */}
      <div className="mx-4 bg-white rounded-2xl border border-red-100 shadow-sm overflow-hidden mb-3">
        <div className="px-4 py-3 border-b border-red-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldX className="w-4 h-4 text-red-500" />
            <span className="text-xs font-bold text-slate-700">AI Fraud Score</span>
          </div>
          <span className="text-sm font-black text-red-600">{score}%</span>
        </div>
        <div className="px-4 py-2">
          <div className="h-1.5 rounded-full bg-red-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-red-600 transition-all duration-1000"
              style={{ width: `${Math.min(parseFloat(score) || 80, 100)}%` }}
            />
          </div>
          <p className="text-[10px] text-red-500 font-semibold mt-1.5">Exceeds safe threshold of 51.3%</p>
        </div>
      </div>

      {/* Risk factors */}
      <div className="mx-4 bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden mb-3">
        <div className="px-4 py-3 border-b border-slate-100">
          <p className="text-xs font-bold text-slate-700">Fraud Signals Detected</p>
        </div>
        <div className="px-4 py-3 flex flex-col gap-2">
          {navigationData?.biometricMismatch && (
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
              <span className="text-xs text-slate-700 font-bold text-red-600">Failed gaze tracking / biometrics match</span>
            </div>
          )}
          {factors.map((f, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
              <span className="text-xs text-slate-700 font-medium">{f}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Reference */}
      <div className="mx-4 bg-white rounded-2xl border border-slate-100 shadow-sm px-4 py-3 flex flex-col gap-2 mb-4">
        {[
          { label: "Reference ID", value: refId, mono: true },
          { label: "Amount Protected", value: `₹${amount.toLocaleString("en-IN")}` },
          { label: "Decision", value: "BLOCK — Fraud Detected" },
        ].map(r => (
          <div key={r.label} className="flex justify-between">
            <span className="text-xs text-slate-400 font-medium">{r.label}</span>
            <span className={`text-xs font-bold text-slate-800 ${r.mono ? "font-mono" : ""}`}>{r.value}</span>
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-3 px-4 pb-8">
        <button
          onClick={() => onNavigate("home")}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 active:scale-[0.98] transition-all"
        >
          <Home className="w-4 h-4" /> Back to Home
        </button>
        <button
          onClick={() => onNavigate("send")}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50 active:scale-[0.98] transition-all"
        >
          <ArrowUpRight className="w-4 h-4" /> Try Different Payment
        </button>
      </div>
    </div>
  );
};

import React from "react";
import { Clock, ShieldAlert, Home, ArrowUpRight, Info } from "lucide-react";

interface Props {
  onNavigate: (screen: string, data?: any) => void;
  navigationData?: any;
}

export const ResultReview: React.FC<Props> = ({ onNavigate, navigationData }) => {
  const tx      = navigationData?.scoreResult;
  const payload = navigationData?.txPayload;
  const name    = navigationData?.payeeName || payload?.receiver_upi?.split("@")[0] || "Payee";
  const amount  = payload?.amount ?? 0;
  const refId   = tx?.transaction_id || "TXN" + Math.random().toString(36).slice(2, 10).toUpperCase();
  const factors: string[] = tx?.top_factors || ["Unusual transaction pattern detected"];

  return (
    <div className="flex flex-col -mx-6 -mt-3 min-h-full bg-gradient-to-b from-amber-50 to-white">
      {/* Hero */}
      <div className="flex flex-col items-center pt-10 pb-6 px-6">
        <div className="w-20 h-20 rounded-full bg-amber-100 border-4 border-amber-200 flex items-center justify-center shadow-lg shadow-amber-100 mb-4">
          <Clock className="w-9 h-9 text-amber-600" strokeWidth={2} />
        </div>
        <p className="text-lg font-black text-amber-700">Payment Under Review</p>
        <p className="text-4xl font-black text-slate-900 mt-1">
          ₹{amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </p>
        <p className="text-sm text-slate-500 mt-1 font-medium">to <span className="font-bold text-slate-700">{name}</span></p>
      </div>

      {/* Info banner */}
      <div className="mx-4 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex gap-3 mb-3">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="text-xs text-amber-800 font-medium leading-relaxed">
          Your payment has been held for a security check. Our fraud analysts will review and approve it within 24 hours. Funds are safe and no amount has been debited yet.
        </p>
      </div>

      {/* Risk factors */}
      <div className="mx-4 bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden mb-3">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-500" />
          <p className="text-xs font-bold text-slate-700">Risk Indicators Detected</p>
        </div>
        <div className="px-4 py-3 flex flex-col gap-2">
          {factors.map((f, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
              <span className="text-xs text-slate-700 font-medium">{f}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Reference */}
      <div className="mx-4 bg-white rounded-2xl border border-slate-100 shadow-sm px-4 py-3 flex flex-col gap-2 mb-4">
        {[
          { label: "Reference ID", value: refId, mono: true },
          { label: "Amount Held", value: `₹${amount.toLocaleString("en-IN")}` },
          { label: "Risk Score", value: tx ? `${(tx.fraud_probability * 100).toFixed(1)}%` : "—" },
          { label: "Expected Resolution", value: "Within 24 hours" },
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
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border border-amber-200 text-amber-700 font-bold text-sm hover:bg-amber-50 active:scale-[0.98] transition-all"
        >
          <ArrowUpRight className="w-4 h-4" /> Try Another Payment
        </button>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from "react";
import { CheckCircle2, ArrowUpRight, Home, Share2, Download } from "lucide-react";

interface Props {
  onNavigate: (screen: string, data?: any) => void;
  navigationData?: any;
}

export const ResultSuccess: React.FC<Props> = ({ onNavigate, navigationData }) => {
  const [show, setShow] = useState(false);

  useEffect(() => { setTimeout(() => setShow(true), 80); }, []);

  const tx      = navigationData?.scoreResult;
  const payload = navigationData?.txPayload;
  const name    = navigationData?.payeeName || payload?.receiver_upi?.split("@")[0] || "Payee";
  const amount  = payload?.amount ?? 0;
  const refId   = tx?.transaction_id || "TXN" + Math.random().toString(36).slice(2, 10).toUpperCase();
  const now     = new Date();

  return (
    <div className={`flex flex-col -mx-6 -mt-3 min-h-full bg-gradient-to-b from-emerald-50 to-white transition-all duration-500 ${show ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}>
      {/* Success hero */}
      <div className="flex flex-col items-center pt-10 pb-6 px-6">
        <div className="relative mb-4">
          <div className={`absolute inset-0 rounded-full bg-emerald-300/30 transition-all duration-700 ${show ? "scale-150 opacity-0" : "scale-100 opacity-100"}`} />
          <div className="w-20 h-20 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-200">
            <CheckCircle2 className="w-10 h-10 text-white" strokeWidth={2.5} />
          </div>
        </div>
        <p className="text-lg font-black text-emerald-700">Payment Successful</p>
        <p className="text-4xl font-black text-slate-900 mt-1">
          ₹{amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </p>
        <p className="text-sm text-slate-500 mt-1 font-medium">to <span className="font-bold text-slate-700">{name}</span></p>
      </div>

      {/* Receipt card */}
      <div className="mx-4 bg-white rounded-3xl border border-slate-100 shadow-md overflow-hidden">
        {/* Torn edge effect */}
        <div className="h-3 bg-gradient-to-r from-emerald-50 via-white to-emerald-50 border-b border-dashed border-slate-200" />

        <div className="px-5 py-4 flex flex-col gap-3.5">
          {[
            { label: "Paid to", value: payload?.receiver_upi || "—" },
            { label: "Reference ID", value: refId, mono: true },
            { label: "Date & Time", value: now.toLocaleString("en-IN", { day:"2-digit", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" }) },
            { label: "Category", value: payload?.merchant_category || "—" },
            { label: "Mode", value: `UPI · ${payload?.sender_bank || "SBI"}` },
            { label: "AI Risk Score", value: tx ? `${(tx.fraud_probability * 100).toFixed(1)}% · ${tx.risk_band}` : "LOW", highlight: "emerald" },
          ].map(r => (
            <div key={r.label} className="flex items-start justify-between gap-2">
              <span className="text-xs text-slate-400 font-medium shrink-0">{r.label}</span>
              <span className={`text-xs font-bold text-right ${r.highlight === "emerald" ? "text-emerald-600" : "text-slate-800"} ${r.mono ? "font-mono" : ""}`}>
                {r.value}
              </span>
            </div>
          ))}
        </div>

        <div className="h-3 bg-gradient-to-r from-emerald-50 via-white to-emerald-50 border-t border-dashed border-slate-200" />
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-3 px-4 pt-5 pb-8">
        <div className="flex gap-3">
          <button className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 active:scale-95 transition-all">
            <Share2 className="w-4 h-4" /> Share
          </button>
          <button className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 active:scale-95 transition-all">
            <Download className="w-4 h-4" /> Receipt
          </button>
        </div>
        <button
          onClick={() => onNavigate("home")}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 active:scale-[0.98] transition-all"
        >
          <Home className="w-4 h-4" /> Back to Home
        </button>
        <button
          onClick={() => onNavigate("send")}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border border-blue-200 text-blue-600 font-bold text-sm hover:bg-blue-50 active:scale-[0.98] transition-all"
        >
          <ArrowUpRight className="w-4 h-4" /> Send Another Payment
        </button>
      </div>
    </div>
  );
};

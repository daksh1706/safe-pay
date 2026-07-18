import React from "react";
import { Card, Button } from "../../design-system";
import { ArrowLeft, ShieldCheck, CheckCircle2 } from "lucide-react";

interface ReviewPaymentProps {
  onNavigate: (screen: string, data?: any) => void;
  navigationData?: any;
}

export const ReviewPayment: React.FC<ReviewPaymentProps> = ({ onNavigate, navigationData }) => {
  if (!navigationData || !navigationData.txPayload) {
    return (
      <div className="flex flex-col items-center justify-center p-8 gap-4">
        <span className="text-slate-500 text-sm">No transaction details found.</span>
        <Button onClick={() => onNavigate("home")}>Go Home</Button>
      </div>
    );
  }

  const { txPayload, payeeName } = navigationData;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button 
          onClick={() => onNavigate("send", navigationData)} 
          className="p-2 hover:bg-slate-100 rounded-full active:scale-95 transition-all text-slate-700"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-xl font-bold text-slate-900">Review Payment</h2>
      </div>

      {/* Transfer Summary */}
      <Card className="flex flex-col items-center text-center p-6 bg-slate-50/50 border-dashed">
        <div className="w-16 h-16 rounded-2xl bg-blue-600/10 text-blue-600 flex items-center justify-center text-2xl font-bold mb-3 border border-blue-100">
          {payeeName.split(" ").map((n: string) => n[0]).join("")}
        </div>
        <span className="text-xs text-slate-400 font-bold tracking-wider uppercase">Paying Beneficiary</span>
        <h3 className="text-lg font-bold text-slate-800 mt-1">{payeeName}</h3>
        <span className="text-sm font-semibold text-slate-500 font-mono mt-0.5">{txPayload.receiver_upi}</span>
        
        <div className="my-6 text-4xl font-extrabold text-slate-900 tracking-tight">
          ₹{txPayload.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </div>

        {txPayload.remark && (
          <div className="text-xs font-medium text-slate-500 bg-white border border-slate-200 rounded-xl px-3 py-1.5 max-w-xs shadow-3xs">
            Remark: <span className="font-semibold text-slate-700">"{txPayload.remark}"</span>
          </div>
        )}
      </Card>

      {/* Details Box */}
      <div className="flex flex-col gap-3.5 bg-white border border-slate-200 rounded-2xl p-4.5">
        <div className="flex justify-between items-center text-xs">
          <span className="text-slate-500 font-medium">Debit Bank Account</span>
          <span className="font-bold text-slate-800">{txPayload.sender_bank} Bank (**** 4829)</span>
        </div>
        
        <div className="h-px bg-slate-200/60" />
        
        <div className="flex justify-between items-center text-xs">
          <span className="text-slate-500 font-medium">Credit Bank Account</span>
          <span className="font-bold text-slate-800">{txPayload.receiver_bank} Bank (Receiving)</span>
        </div>

        <div className="h-px bg-slate-200/60" />

        <div className="flex justify-between items-center text-xs">
          <span className="text-slate-500 font-medium">Category Context</span>
          <span className="font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">{txPayload.merchant_category}</span>
        </div>
      </div>

      {/* Trust indicator */}
      <div className="flex items-start gap-3 bg-blue-50/50 border border-blue-100/60 rounded-2xl p-4">
        <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-bold text-blue-900 flex items-center gap-1">
            UPI Sentinel Active Protection
          </span>
          <p className="text-[11px] text-blue-700/80 leading-relaxed font-medium">
            This transaction is protected by real-time ML analysis. We scan for location shifts, banking anomalies, and velocity alerts before release.
          </p>
        </div>
      </div>

      {/* Submit Button */}
      <Button 
        variant="primary" 
        size="lg" 
        onClick={() => onNavigate("pin", navigationData)}
        className="w-full rounded-2xl py-4"
      >
        Confirm & Enter UPI PIN
      </Button>
    </div>
  );
};

import React, { useState, useEffect } from "react";
import { ArrowLeft, Settings2, ShieldCheck, ChevronDown, IndianRupee } from "lucide-react";

interface SendMoneyProps {
  onNavigate: (screen: string, data?: any) => void;
  navigationData?: any;
}

const CATEGORIES = ["Grocery","Food","Shopping","Entertainment","Utilities","Fuel","Transport","Healthcare","Education","Other"];
const BANKS      = ["SBI","HDFC","ICICI","Axis","Kotak","PNB","Yes Bank","IndusInd"];
const STATES     = ["Delhi","Maharashtra","Karnataka","Uttar Pradesh","Telangana","Gujarat","Tamil Nadu","West Bengal"];
const QUICK_AMTS = [100, 500, 1000, 2000, 5000];

function sel(v: string, onChange: (v: string) => void, opts: {val: string; label: string}[], cls = "") {
  return (
    <select
      value={v}
      onChange={e => onChange(e.target.value)}
      className={`w-full text-xs py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 focus:ring-2 focus:ring-blue-100 focus:border-blue-400 outline-none ${cls}`}
    >
      {opts.map(o => <option key={o.val} value={o.val}>{o.label}</option>)}
    </select>
  );
}

export const SendMoney: React.FC<SendMoneyProps> = ({ onNavigate, navigationData }) => {
  const [upiId, setUpiId]       = useState("");
  const [payeeName, setPayeeName] = useState("");
  const [amount, setAmount]     = useState("");
  const [remark, setRemark]     = useState("");
  const [category, setCategory] = useState("Grocery");
  const [showSim, setShowSim]   = useState(false);
  const [error, setError]       = useState("");

  // Sandbox simulation overrides
  const [senderBank, setSenderBank]     = useState("SBI");
  const [receiverBank, setReceiverBank] = useState("Axis");
  const [device, setDevice]             = useState("Android");
  const [network, setNetwork]           = useState("4G");
  const [state, setState]               = useState("Delhi");
  const [hour, setHour]                 = useState("12");
  const [day, setDay]                   = useState("Monday");
  const [txType, setTxType]             = useState("P2P");

  useEffect(() => {
    if (navigationData?.payee) {
      const p = navigationData.payee;
      setUpiId(p.upi || "");
      setPayeeName(p.name || "");
      if (p.upi) {
        const suffix = p.upi.split("@")[1];
        if (suffix === "ybl" || suffix === "axis") setReceiverBank("Axis");
        else if (suffix === "hdfc") setReceiverBank("HDFC");
        else if (suffix === "icici") setReceiverBank("ICICI");
        else if (suffix === "sbi") setReceiverBank("SBI");
      }
    }
  }, [navigationData]);

  const handleUpiChange = (val: string) => {
    setUpiId(val);
    const suffix = val.split("@")[1];
    if (suffix === "ybl" || suffix === "axis") setReceiverBank("Axis");
    else if (suffix === "hdfc") setReceiverBank("HDFC");
    else if (suffix === "icici") setReceiverBank("ICICI");
    else if (suffix === "sbi") setReceiverBank("SBI");
    else if (suffix === "kotak") setReceiverBank("Kotak");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!upiId.trim()) { setError("Enter a UPI ID to proceed."); return; }
    if (!amount || parseFloat(amount) <= 0) { setError("Enter a valid amount."); return; }

    onNavigate("review", {
      txPayload: {
        transaction_type: txType,
        merchant_category: category,
        amount: parseFloat(amount),
        sender_upi: "amit@sbi",
        receiver_upi: upiId.trim(),
        sender_bank: senderBank,
        receiver_bank: receiverBank,
        sender_state: state,
        sender_age_group: "26-35",
        receiver_age_group: "18-25",
        device_type: device,
        network_type: network,
        hour_of_day: parseInt(hour),
        day_of_week: day,
        is_weekend: (day === "Saturday" || day === "Sunday") ? 1 : 0,
        remark,
      },
      payeeName: payeeName || upiId.split("@")[0],
    });
  };

  return (
    <div className="flex flex-col -mx-6 -mt-3 h-full">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 pt-5 pb-4 border-b border-slate-100">
        <button onClick={() => onNavigate("home")} className="p-1.5 -ml-1 rounded-full hover:bg-slate-100 active:scale-90 transition-all">
          <ArrowLeft className="w-5 h-5 text-slate-700" />
        </button>
        <div>
          <h2 className="text-base font-black text-slate-900">Send Money</h2>
          <p className="text-[10px] text-slate-400 font-medium">UPI · Instant Transfer</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 px-5 py-4 overflow-y-auto flex-1">

        {/* Payee card */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col gap-3">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Pay To</p>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 font-bold text-sm flex items-center justify-center shrink-0">
              {payeeName ? payeeName.slice(0,2).toUpperCase() : upiId.slice(0,2).toUpperCase() || "?"}
            </div>
            <div className="flex-1 min-w-0">
              <input
                className="w-full text-sm font-bold text-slate-900 bg-transparent outline-none placeholder-slate-400 truncate"
                placeholder="Enter UPI ID  (e.g. rahul@ybl)"
                value={upiId}
                onChange={e => handleUpiChange(e.target.value)}
              />
              <input
                className="w-full text-xs text-slate-400 bg-transparent outline-none placeholder-slate-300 mt-0.5"
                placeholder="Name (optional)"
                value={payeeName}
                onChange={e => setPayeeName(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Amount input */}
        <div className="bg-white border border-slate-200 rounded-2xl px-4 pt-3 pb-4 flex flex-col gap-3">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Amount</p>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-black text-slate-400">₹</span>
            <input
              type="number"
              min="1"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              placeholder="0"
              className="flex-1 text-3xl font-black text-slate-900 bg-transparent outline-none placeholder-slate-200 [appearance:textfield]"
            />
          </div>
          {/* Quick amount chips */}
          <div className="flex gap-2 flex-wrap">
            {QUICK_AMTS.map(a => (
              <button
                type="button"
                key={a}
                onClick={() => setAmount(String(a))}
                className={`px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                  amount === String(a)
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300"
                }`}
              >
                ₹{a.toLocaleString("en-IN")}
              </button>
            ))}
          </div>
        </div>

        {/* Remark + Category */}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Remark</p>
            <input
              value={remark}
              onChange={e => setRemark(e.target.value)}
              placeholder="e.g. Rent"
              className="text-sm px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400"
            />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Category</p>
            <select
              value={category}
              onChange={e => setCategory(e.target.value)}
              className="text-sm px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400"
            >
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        {/* Sandbox simulation panel */}
        <div className="border border-dashed border-amber-300 rounded-2xl overflow-hidden bg-amber-50/50">
          <button
            type="button"
            onClick={() => setShowSim(s => !s)}
            className="w-full flex items-center justify-between px-4 py-2.5"
          >
            <span className="flex items-center gap-2 text-xs font-bold text-amber-700">
              <Settings2 className="w-3.5 h-3.5" />
              Simulation Controls
              <span className="text-[9px] bg-amber-200 text-amber-800 px-1.5 py-0.5 rounded-full font-black">SANDBOX</span>
            </span>
            <ChevronDown className={`w-4 h-4 text-amber-600 transition-transform ${showSim ? "rotate-180" : ""}`} />
          </button>

          {showSim && (
            <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-3">
              {[
                { label: "Sender Bank", v: senderBank, set: setSenderBank, opts: BANKS.map(b => ({val:b,label:b})) },
                { label: "Receiver Bank", v: receiverBank, set: setReceiverBank, opts: BANKS.map(b => ({val:b,label:b})) },
                { label: "Device", v: device, set: setDevice, opts: [
                  {val:"Android",label:"Android"},{val:"iOS",label:"iOS"},{val:"Web",label:"Web ⚠️ High Risk"}
                ]},
                { label: "Network", v: network, set: setNetwork, opts: [
                  {val:"4G",label:"4G"},{val:"5G",label:"5G"},{val:"Wi-Fi",label:"Wi-Fi"}
                ]},
                { label: "Hour", v: hour, set: setHour, opts: Array.from({length:24},(_,h) => ({
                  val:String(h), label: h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h-12} PM`
                }))},
                { label: "Day", v: day, set: setDay, opts: [
                  {val:"Monday",label:"Mon"},{val:"Wednesday",label:"Wed"},{val:"Friday",label:"Fri"},
                  {val:"Saturday",label:"Sat (wknd)"},{val:"Sunday",label:"Sun (wknd)"}
                ]},
                { label: "State", v: state, set: setState, opts: STATES.map(s => ({val:s,label:s})) },
                { label: "Type", v: txType, set: setTxType, opts: [
                  {val:"P2P",label:"P2P"},{val:"P2M",label:"P2M"},{val:"Bill Payment",label:"Bill"},{val:"Recharge",label:"Recharge"}
                ]},
              ].map(f => (
                <div key={f.label} className="flex flex-col gap-1">
                  <span className="text-[9px] font-bold text-amber-700 uppercase tracking-wider">{f.label}</span>
                  {sel(f.v, f.set, f.opts)}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <p className="text-xs text-red-600 font-semibold bg-red-50 border border-red-100 px-3 py-2 rounded-xl">{error}</p>
        )}

        {/* Security badge */}
        <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl py-2">
          <ShieldCheck className="w-3.5 h-3.5" />
          Protected by SentinelPay AI Fraud Engine
        </div>

        <button
          type="submit"
          className="w-full bg-blue-600 hover:bg-blue-700 active:scale-[0.98] transition-all text-white font-black text-sm py-3.5 rounded-2xl shadow-md shadow-blue-200"
        >
          Proceed to Review
        </button>
      </form>
    </div>
  );
};

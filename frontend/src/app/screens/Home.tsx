import React, { useEffect, useState } from "react";
import { apiClient, TransactionResponse } from "../api/client";
import {
  ArrowUpRight, QrCode, History, CreditCard, User,
  Zap, PhoneCall, Wifi, ShoppingBag, ChevronRight,
  ArrowDownLeft, Bell, Search, LogOut
} from "lucide-react";

interface HomeProps {
  onNavigate: (screen: string, data?: any) => void;
  userBalance: number;
  user?: any;
  onLogout?: () => void;
}

const QUICK_CONTACTS = [
  { name: "Rahul Sharma",  upi: "rahul@ybl",   initials: "RS", color: "bg-violet-100 text-violet-700" },
  { name: "Priya Patel",   upi: "priya@hdfc",  initials: "PP", color: "bg-pink-100 text-pink-700"   },
  { name: "Aarav Mehta",   upi: "aarav@axis",  initials: "AM", color: "bg-blue-100 text-blue-700"   },
  { name: "Sneha Reddy",   upi: "sneha@icici", initials: "SR", color: "bg-emerald-100 text-emerald-700" },
];

const QUICK_ACTIONS = [
  { icon: <PhoneCall className="w-5 h-5" />,   label: "Recharge",  color: "text-blue-600 bg-blue-50" },
  { icon: <Wifi className="w-5 h-5" />,         label: "Utilities", color: "text-emerald-600 bg-emerald-50" },
  { icon: <ShoppingBag className="w-5 h-5" />, label: "Shopping",  color: "text-orange-600 bg-orange-50" },
  { icon: <Zap className="w-5 h-5" />,          label: "Electricity",color: "text-yellow-600 bg-yellow-50" },
];

function statusColor(status: string) {
  if (status === "SUCCESS") return "text-emerald-600";
  if (status === "REVIEW")  return "text-amber-600";
  return "text-red-500";
}

function statusDot(status: string) {
  if (status === "SUCCESS") return "bg-emerald-400";
  if (status === "REVIEW")  return "bg-amber-400";
  return "bg-red-400";
}

export const Home: React.FC<HomeProps> = ({ onNavigate, userBalance, user, onLogout }) => {
  const [txns, setTxns]       = useState<TransactionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState("");

  const fullName = user?.user_metadata?.name || "Amit Kumar";
  const initials = fullName.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2) || "AK";

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const data = await apiClient.getHistory();
        setTxns(data.slice(0, 4));
        setError("");
      } catch {
        setError("Could not load recent payments.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="flex flex-col gap-0 -mx-6 -mt-3">

      {/* ── Top status bar ── */}
      <div className="flex items-center justify-between px-5 pt-6 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shadow">
            {initials}
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-medium">Good morning</p>
            <p className="text-sm font-bold text-slate-900 leading-none">{fullName}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {onLogout && (
            <button 
              onClick={onLogout}
              title="Log Out"
              className="p-2 rounded-full bg-red-50 hover:bg-red-100 transition-colors"
            >
              <LogOut className="w-4 h-4 text-red-600" />
            </button>
          )}
          <button className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 transition-colors">
            <Search className="w-4 h-4 text-slate-600" />
          </button>
          <button className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 transition-colors relative">
            <Bell className="w-4 h-4 text-slate-600" />
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-red-500" />
          </button>
        </div>
      </div>

      {/* ── Balance card ── */}
      <div className="mx-4 mb-4">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 p-5 shadow-xl shadow-blue-300/30">
          {/* decorative circles */}
          <div className="absolute -top-8 -right-8 w-32 h-32 rounded-full bg-white/5" />
          <div className="absolute -bottom-10 -left-6 w-40 h-40 rounded-full bg-white/5" />

          <div className="relative">
            <p className="text-[10px] text-blue-200 font-semibold uppercase tracking-widest mb-1">Available Balance</p>
            <p className="text-3xl font-black text-white tracking-tight mb-4">
              ₹{userBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </p>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] text-blue-300 font-medium">State Bank of India</p>
                <p className="text-xs text-blue-200 font-mono mt-0.5">•••• •••• 4829</p>
              </div>
              <div className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-full border border-white/20">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[10px] text-white font-bold">ACTIVE</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Primary actions ── */}
      <div className="grid grid-cols-2 gap-3 px-4 mb-5">
        <button
          onClick={() => onNavigate("send")}
          className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all text-white font-bold text-sm py-3.5 rounded-2xl shadow-md shadow-blue-200"
        >
          <ArrowUpRight className="w-4.5 h-4.5" />
          Send Money
        </button>
        <button
          onClick={() => alert("Point your camera at any UPI QR code to pay instantly.")}
          className="flex items-center justify-center gap-2 bg-white hover:bg-slate-50 active:scale-95 transition-all text-slate-700 font-bold text-sm py-3.5 rounded-2xl border border-slate-200 shadow-sm"
        >
          <QrCode className="w-4.5 h-4.5 text-slate-500" />
          Scan & Pay
        </button>
      </div>

      {/* ── Quick send ── */}
      <div className="px-4 mb-5">
        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-3">Quick Send</p>
        <div className="flex justify-between">
          {QUICK_CONTACTS.map((c) => (
            <button
              key={c.upi}
              onClick={() => onNavigate("send", { payee: { name: c.name, upi: c.upi } })}
              className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform"
            >
              <div className={`w-12 h-12 rounded-2xl ${c.color} font-bold text-sm flex items-center justify-center shadow-sm`}>
                {c.initials}
              </div>
              <span className="text-[10px] font-semibold text-slate-600">{c.name.split(" ")[0]}</span>
            </button>
          ))}
          <button
            onClick={() => onNavigate("send")}
            className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform"
          >
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center shadow-sm border border-dashed border-slate-300">
              <ChevronRight className="w-4 h-4" />
            </div>
            <span className="text-[10px] font-semibold text-slate-400">More</span>
          </button>
        </div>
      </div>

      {/* ── Services ── */}
      <div className="px-4 mb-5">
        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-3">Services</p>
        <div className="grid grid-cols-4 gap-2">
          {QUICK_ACTIONS.map((a) => (
            <button
              key={a.label}
              className="flex flex-col items-center gap-1.5 p-2 rounded-2xl hover:bg-slate-50 active:scale-90 transition-all"
            >
              <div className={`w-11 h-11 rounded-2xl ${a.color} flex items-center justify-center`}>
                {a.icon}
              </div>
              <span className="text-[10px] font-semibold text-slate-600">{a.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Recent transactions ── */}
      <div className="px-4 pb-6">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">Recent Payments</p>
          <button
            onClick={() => onNavigate("history")}
            className="flex items-center gap-1 text-[10px] font-bold text-blue-600 hover:text-blue-700"
          >
            <History className="w-3 h-3" />
            See All
          </button>
        </div>

        {loading ? (
          <div className="flex flex-col gap-2">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center">
              <CreditCard className="w-5 h-5 text-red-400" />
            </div>
            <p className="text-xs text-slate-500 font-medium">{error}</p>
            <button
              className="text-xs text-blue-600 font-bold"
              onClick={() => window.location.reload()}
            >
              Retry
            </button>
          </div>
        ) : txns.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center">
              <ArrowUpRight className="w-6 h-6 text-blue-400" />
            </div>
            <p className="text-sm font-bold text-slate-700">No transactions yet</p>
            <p className="text-xs text-slate-400">Send your first payment to get started</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {txns.map((tx) => {
              const isDebit = tx.sender_upi === "amit@sbi";
              const party   = isDebit ? tx.receiver_upi : tx.sender_upi;
              const name    = party.split("@")[0].replace(/\b\w/g, l => l.toUpperCase());
              const date    = new Date(tx.timestamp).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
              const time    = new Date(tx.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

              return (
                <button
                  key={tx.id}
                  onClick={() => onNavigate("history", { selectedId: tx.id })}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-white border border-slate-100 hover:bg-slate-50 active:scale-[0.98] transition-all shadow-sm text-left w-full"
                >
                  {/* Avatar */}
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 ${
                    isDebit ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"
                  }`}>
                    {isDebit
                      ? <ArrowUpRight className="w-4 h-4" />
                      : <ArrowDownLeft className="w-4 h-4" />
                    }
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{name}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className={`w-1.5 h-1.5 rounded-full ${statusDot(tx.status)}`} />
                      <span className={`text-[10px] font-semibold ${statusColor(tx.status)}`}>{tx.status}</span>
                      <span className="text-[10px] text-slate-300">·</span>
                      <span className="text-[10px] text-slate-400">{date} · {time}</span>
                    </div>
                  </div>

                  {/* Amount */}
                  <div className="shrink-0 text-right">
                    <p className={`text-sm font-bold ${isDebit ? "text-slate-800" : "text-emerald-600"}`}>
                      {isDebit ? "−" : "+"}₹{tx.amount.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{tx.merchant_category}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

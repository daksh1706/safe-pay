/**
 * AuditLog.tsx  (was: FlaggedQueue.tsx)
 *
 * Replaces the old manual approval queue with an automated audit log.
 * Shows a live feed of MEDIUM/HIGH risk transactions, indicating:
 *   - Whether the user passed / failed / abandoned the biometric challenge
 *   - Final transaction outcome (SUCCESS / FAILED / PENDING)
 *   - System stats for conversion rates of step-up triggers
 */
import React, { useEffect, useState } from "react";
import { adminApi, FlaggedItem } from "../api/adminClient";
import {
  ShieldCheck, ShieldX, Clock, Loader2, RefreshCw,
  Fingerprint, ScanFace, Activity, Zap, ChevronDown, ChevronUp,
} from "lucide-react";

interface Props {
  analystId: string;
}

// Derive biometric outcome from transaction status + decision
function getBiometricOutcome(item: FlaggedItem): {
  label: string;
  color: string;
  bg: string;
  border: string;
  icon: React.ReactNode;
} {
  if (item.status === "SUCCESS") {
    return {
      label: "Bio Passed",
      color: "text-emerald-300",
      bg:    "bg-emerald-900/30",
      border:"border-emerald-700/40",
      icon:  <ShieldCheck className="w-3.5 h-3.5" />,
    };
  }
  if (item.status === "FAILED") {
    return {
      label: "Bio Failed",
      color: "text-red-300",
      bg:    "bg-red-900/30",
      border:"border-red-700/40",
      icon:  <ShieldX className="w-3.5 h-3.5" />,
    };
  }
  // PENDING or REVIEW
  return {
    label: "Awaiting",
    color: "text-amber-300",
    bg:    "bg-amber-900/30",
    border:"border-amber-700/40",
    icon:  <Clock className="w-3.5 h-3.5" />,
  };
}

export const FlaggedQueue: React.FC<Props> = ({ analystId: _analystId }) => {
  const [items,     setItems]     = useState<FlaggedItem[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [expanded,  setExpanded]  = useState<Set<string>>(new Set());
  const [filter,    setFilter]    = useState<"ALL" | "HIGH" | "MEDIUM">("ALL");
  const [toast,     setToast]     = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const fetchItems = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getFlagged();
      setItems(data);
    } catch (err: any) {
      showToast(err.message || "Failed to load audit log.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchItems(); }, []);

  // Compute stats
  const total    = items.length;
  const passed   = items.filter(i => i.status === "SUCCESS").length;
  const failed   = items.filter(i => i.status === "FAILED").length;
  const pending  = items.filter(i => i.status !== "SUCCESS" && i.status !== "FAILED").length;
  const highRisk = items.filter(i => i.risk_band === "HIGH").length;
  const convRate = total > 0 ? ((passed / total) * 100).toFixed(1) : "—";

  const filtered = items.filter(i => {
    if (filter === "HIGH")   return i.risk_band === "HIGH";
    if (filter === "MEDIUM") return i.risk_band === "MEDIUM";
    return true;
  });

  const toggleExpand = (id: string) =>
    setExpanded(prev => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });

  return (
    <div className="flex flex-col gap-5 relative">
      {/* Toast */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 px-4 py-3 rounded-xl text-xs font-bold shadow-xl border bg-slate-950 border-slate-700 text-slate-200">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <ScanFace className="w-4 h-4 text-blue-400" />
            <h2 className="text-lg font-black text-white">Automated Audit Log</h2>
          </div>
          <p className="text-xs text-slate-400 font-medium">
            Biometric step-up challenges · System auto-resolved · No manual approval required
          </p>
        </div>
        <button
          onClick={fetchItems}
          className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-slate-400 hover:text-slate-200 border border-slate-700/60 rounded-xl bg-slate-800/60 hover:bg-slate-700/60 transition-all"
        >
          <RefreshCw className="w-3 h-3" />
          Refresh
        </button>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Step-Up Triggers", value: total,    color: "text-blue-400",    icon: <Fingerprint className="w-3.5 h-3.5" /> },
          { label: "Bio Passed",       value: passed,   color: "text-emerald-400", icon: <ShieldCheck  className="w-3.5 h-3.5" /> },
          { label: "Bio Failed",       value: failed,   color: "text-red-400",     icon: <ShieldX      className="w-3.5 h-3.5" /> },
          { label: "Conversion Rate",  value: `${convRate}%`, color: "text-violet-400", icon: <Activity className="w-3.5 h-3.5" /> },
        ].map(({ label, value, color, icon }) => (
          <div key={label} className="rounded-2xl bg-slate-800/50 border border-slate-700/40 p-3">
            <div className={`flex items-center gap-1 ${color} text-[10px] font-bold mb-1`}>
              {icon}
              {label}
            </div>
            <p className={`text-xl font-extrabold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2">
        {(["ALL", "HIGH", "MEDIUM"] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
              filter === f
                ? "bg-blue-600 border-blue-500 text-white"
                : "bg-slate-800/50 border-slate-700/40 text-slate-400 hover:text-slate-200"
            }`}
          >
            {f} {f !== "ALL" && `(${f === "HIGH" ? highRisk : total - highRisk})`}
          </button>
        ))}

        {pending > 0 && (
          <div className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-900/30 border border-amber-700/40 text-amber-300 text-[11px] font-bold">
            <Zap className="w-3 h-3 animate-pulse" />
            {pending} Pending
          </div>
        )}
      </div>

      {/* List */}
      {loading ? (
        <div className="h-48 flex items-center justify-center gap-2 text-slate-500 text-sm animate-pulse">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading audit log…
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-500">
          <ShieldCheck className="w-10 h-10 text-emerald-500/60" />
          <div className="font-bold text-slate-300">All clear!</div>
          <p className="text-xs font-semibold max-w-xs text-center">
            No step-up challenges have been triggered yet. The system routes all low-risk transactions automatically.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map(tx => {
            const bio      = getBiometricOutcome(tx);
            const isHigh   = tx.risk_band === "HIGH";
            const open     = expanded.has(tx.id);
            const amountFmt = `₹${tx.amount.toLocaleString("en-IN")}`;

            return (
              <div
                key={tx.id}
                className={`rounded-2xl border overflow-hidden transition-all ${
                  isHigh
                    ? "bg-red-950/20 border-red-800/40"
                    : "bg-amber-950/10 border-amber-700/30"
                }`}
              >
                {/* Main row */}
                <button
                  onClick={() => toggleExpand(tx.id)}
                  className="w-full flex items-center gap-4 p-4 text-left hover:bg-white/[0.02] transition-colors"
                >
                  {/* Bio outcome icon */}
                  <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center border ${bio.bg} ${bio.border} ${bio.color}`}>
                    {bio.icon}
                  </div>

                  {/* Core info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-slate-200 font-bold text-sm">{amountFmt}</span>
                      <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-md border uppercase tracking-wider ${bio.bg} ${bio.border} ${bio.color}`}>
                        {bio.label}
                      </span>
                      <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-md border uppercase tracking-wider ${
                        isHigh
                          ? "bg-red-900/30 text-red-300 border-red-700/40"
                          : "bg-amber-900/30 text-amber-300 border-amber-700/40"
                      }`}>
                        {tx.risk_band} RISK
                      </span>
                    </div>
                    <p className="text-slate-500 text-[11px] font-semibold truncate">
                      {tx.sender_upi} → {tx.receiver_upi}
                    </p>
                  </div>

                  {/* Timestamp + chevron */}
                  <div className="flex-shrink-0 text-right">
                    <p className="text-slate-600 text-[10px] font-semibold">
                      {new Date(tx.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                    <p className="text-slate-700 text-[9px]">
                      {new Date(tx.timestamp).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                    </p>
                  </div>
                  {open ? (
                    <ChevronUp className="w-4 h-4 text-slate-600 flex-shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-600 flex-shrink-0" />
                  )}
                </button>

                {/* Expanded details */}
                {open && (
                  <div className="px-4 pb-4 border-t border-slate-700/20 pt-3 flex flex-col gap-3">
                    {/* Detail grid */}
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { label: "AI Score",   value: `${Math.round(tx.risk_score)}%` },
                        { label: "Decision",   value: tx.decision },
                        { label: "Final Status", value: tx.status },
                      ].map(({ label, value }) => (
                        <div key={label} className="bg-slate-800/40 rounded-xl p-2.5">
                          <p className="text-slate-500 text-[9px] font-bold uppercase tracking-wide mb-1">{label}</p>
                          <p className="text-white text-xs font-extrabold uppercase">{value}</p>
                        </div>
                      ))}
                    </div>

                    {/* Risk factors */}
                    {tx.top_factors.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Risk Signals</p>
                        <div className="flex flex-wrap gap-1.5">
                          {tx.top_factors.map((f, i) => (
                            <span
                              key={i}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                isHigh
                                  ? "bg-red-900/30 text-red-300 border-red-800/30"
                                  : "bg-amber-900/30 text-amber-300 border-amber-800/30"
                              }`}
                            >
                              {f}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* System note */}
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-600 border border-slate-700/30 rounded-lg px-3 py-2 bg-slate-800/20">
                      <Fingerprint className="w-3 h-3" />
                      Resolved automatically by WebAuthn biometric challenge · No analyst action required
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* System policy note */}
      <div className="flex items-start gap-2 bg-blue-950/20 border border-blue-800/30 rounded-2xl p-4 text-[11px] text-blue-300/80">
        <Zap className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-blue-400" />
        <span>
          <strong>Automated Trust Engine Active.</strong> Transactions scoring below{" "}
          <code className="font-mono bg-blue-900/40 px-1 rounded">0.4080</code> are auto-approved.
          Scores between <code className="font-mono bg-blue-900/40 px-1 rounded">0.4080–0.75</code> trigger
          a medium-risk biometric step-up. Scores above <code className="font-mono bg-blue-900/40 px-1 rounded">0.75</code> trigger
          high-risk enhanced verification with strict amount limits. Successful verifications mint a
          2-hour trust token for the sender→receiver pair.
        </span>
      </div>
    </div>
  );
};

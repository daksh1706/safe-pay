import React, { useEffect, useState } from "react";
import { AdminLogin } from "./screens/AdminLogin";
import { Overview } from "./screens/Overview";
import { ModelPerformance } from "./screens/ModelPerformance";
import { FlaggedQueue } from "./screens/FlaggedQueue";
import { clearToken, getToken } from "./api/adminClient";
import {
  Shield,
  LayoutDashboard,
  BarChart3,
  AlertOctagon,
  LogOut,
  ChevronRight,
} from "lucide-react";

type Screen = "overview" | "performance" | "flagged";

interface AnalystInfo {
  username: string;
  role: string;
}

export default function AppAdmin() {
  const [analyst, setAnalyst] = useState<AnalystInfo | null>(null);
  const [screen, setScreen]   = useState<Screen>("overview");

  // Restore session from sessionStorage if token still present
  useEffect(() => {
    const token = getToken();
    const stored = sessionStorage.getItem("sentinel_admin_user");
    if (token && stored) {
      try {
        setAnalyst(JSON.parse(stored));
      } catch {
        /* stale value, ignore */
      }
    }
  }, []);

  const handleLogout = () => {
    clearToken();
    setAnalyst(null);
    setScreen("overview");
  };

  if (!analyst) {
    return (
      <AdminLogin
        onSuccess={(username, role) => setAnalyst({ username, role })}
      />
    );
  }

  const NAV: { id: Screen; label: string; icon: React.ReactNode }[] = [
    { id: "overview",    label: "Live Ops Metrics",  icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "performance", label: "Model Performance", icon: <BarChart3 className="w-4 h-4" /> },
    { id: "flagged",     label: "Flagged Queue",     icon: <AlertOctagon className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col font-sans">
      {/* Top bar */}
      <header className="sticky top-0 z-40 bg-slate-900/90 border-b border-slate-800/60 backdrop-blur px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-blue-600/20 border border-blue-500/30">
            <Shield className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <h1 className="text-sm font-black tracking-tight text-white">UPI Sentinel</h1>
            <p className="text-[10px] text-blue-400 font-semibold uppercase tracking-widest">
              Analyst Console
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-2 bg-slate-800/60 border border-slate-700/40 px-3 py-1.5 rounded-full">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] font-bold text-slate-300">
              {analyst.username}
              <span className="ml-1.5 text-slate-500 capitalize">· {analyst.role}</span>
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-red-400 transition-colors px-3 py-1.5 rounded-xl hover:bg-red-900/20 border border-transparent hover:border-red-800/30"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Sign out</span>
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-56 shrink-0 bg-slate-900/50 border-r border-slate-800/50 p-4 flex flex-col gap-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest px-3 mb-2">
            Navigation
          </span>
          {NAV.map(({ id, label, icon }) => (
            <button
              key={id}
              onClick={() => setScreen(id)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold w-full text-left transition-all ${
                screen === id
                  ? "bg-blue-600/20 text-blue-300 border border-blue-500/30"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent"
              }`}
            >
              {icon}
              {label}
              {screen === id && (
                <ChevronRight className="w-3.5 h-3.5 ml-auto text-blue-400" />
              )}
            </button>
          ))}

          {/* Retrain hint */}
          <div className="mt-auto border border-slate-700/40 rounded-xl p-3 bg-slate-800/30 text-[10px] text-slate-500 font-medium leading-relaxed">
            <p className="font-bold text-slate-400 mb-1">Retraining</p>
            Run <code className="text-blue-400 font-mono">python3 ml/retrain.py</code> after resolving flagged transactions to update the model with analyst feedback.
          </div>
        </aside>

        {/* Main panel */}
        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          {screen === "overview"    && <Overview />}
          {screen === "performance" && <ModelPerformance />}
          {screen === "flagged"     && <FlaggedQueue analystId={analyst.username} />}
        </main>
      </div>
    </div>
  );
}

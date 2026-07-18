import React, { useState } from "react";
import { adminLogin, setToken } from "../api/adminClient";
import { Shield, Lock, User, Eye, EyeOff, AlertCircle } from "lucide-react";

interface Props {
  onSuccess: (username: string, role: string) => void;
}

export const AdminLogin: React.FC<Props> = ({ onSuccess }) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw]     = useState(false);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await adminLogin(username.trim(), password);
      setToken(res.access_token);
      sessionStorage.setItem("sentinel_admin_user", JSON.stringify({ username: res.username, role: res.role }));
      onSuccess(res.username, res.role);
    } catch (err: any) {
      setError(err.message || "Invalid credentials. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center gap-3 mb-8">
          <div className="p-4 rounded-2xl bg-blue-600/20 border border-blue-500/30 shadow-lg shadow-blue-900/20">
            <Shield className="w-10 h-10 text-blue-400" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-black text-white tracking-tight">UPI Sentinel</h1>
            <p className="text-xs text-blue-300 font-semibold mt-1 uppercase tracking-widest">
              Analyst Console
            </p>
          </div>
        </div>

        {/* Card */}
        <div className="bg-slate-900/80 border border-slate-700/50 rounded-3xl p-8 shadow-2xl backdrop-blur-sm">
          <h2 className="text-base font-bold text-white mb-1">Sign in</h2>
          <p className="text-xs text-slate-400 mb-6">
            Access is restricted to verified fraud analysts.
          </p>

          {error && (
            <div className="flex items-center gap-2 bg-red-950/60 border border-red-700/40 text-red-300 text-xs font-semibold px-3 py-2.5 rounded-xl mb-4">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            {/* Username */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Username</label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder="analyst_1"
                  autoComplete="username"
                  className="w-full bg-slate-800/60 border border-slate-700/60 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all"
                />
              </div>
            </div>

            {/* Password */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••••"
                  autoComplete="current-password"
                  className="w-full bg-slate-800/60 border border-slate-700/60 rounded-xl py-2.5 pl-10 pr-10 text-sm text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(p => !p)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !username || !password}
              className="mt-2 w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm py-3 rounded-xl transition-all duration-200 shadow-lg shadow-blue-900/30"
            >
              {loading ? "Authenticating…" : "Sign in"}
            </button>
          </form>

          <div className="mt-5 border-t border-slate-700/40 pt-4 text-center">
            <p className="text-[10px] text-slate-500 font-medium">
              Demo credentials:&nbsp;
              <span className="text-slate-400 font-bold">analyst_1</span>
              &nbsp;/&nbsp;
              <span className="text-slate-400 font-bold">securepass123</span>
            </p>
          </div>
        </div>

        <p className="text-center text-[10px] text-slate-600 font-medium mt-6">
          SentinelPay AI · Sandbox · 2026
        </p>
      </div>
    </div>
  );
};

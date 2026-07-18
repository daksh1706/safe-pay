/**
 * PinEntry.tsx
 *
 * After 4-digit PIN is entered, calls the predict API and branches:
 *   - ALLOW            → success receipt immediately
 *   - REVIEW           → review result screen
 *   - BLOCK            → blocked screen
 *   - BIOMETRIC_REQUIRED → BiometricChallenge overlay (state kept alive)
 *
 * The receipt data (txPayload, payeeName) is NEVER cleared from state; it
 * propagates through every branch so the receipt screen always has full data.
 */
import React, { useState } from "react";
import { Button, PinPad } from "../../design-system";
import { apiClient, ScoreResult } from "../api/client";
import { BiometricChallenge } from "./BiometricChallenge";
import { ArrowLeft, ShieldAlert, KeyRound, Zap, Lock } from "lucide-react";
import { logTransactionToSupabase } from "../lib/supabase";

interface PinEntryProps {
  onNavigate: (screen: string, data?: any) => void;
  navigationData?: any;
  user?: any;
}

type Phase =
  | "pin"           // Waiting for user to enter PIN
  | "scanning"      // AI risk analysis in progress (overlay on pin screen)
  | "biometric"     // Biometric challenge overlay
  | "done";         // Navigating away

export const PinEntry: React.FC<PinEntryProps> = ({ onNavigate, navigationData, user }) => {
  const [pin,         setPin]         = useState("");
  const [phase,       setPhase]       = useState<Phase>("pin");
  const [error,       setError]       = useState("");
  const [scoreResult, setScoreResult] = useState<ScoreResult | null>(null);

  if (!navigationData?.txPayload) {
    return (
      <div className="flex flex-col items-center justify-center p-8 gap-4">
        <span className="text-slate-500 text-sm">No transaction details found.</span>
        <Button onClick={() => onNavigate("home")}>Go Home</Button>
      </div>
    );
  }

  const { txPayload, payeeName } = navigationData;

  const navigate = (screen: string, result: ScoreResult) => {
    setPhase("done");
    
    // Log transaction to Supabase
    logTransactionToSupabase({
      id: result.transaction_id,
      sender_upi: txPayload.sender_upi,
      receiver_upi: txPayload.receiver_upi,
      amount: txPayload.amount,
      status: screen === "success" ? "SUCCESS" : "FAILED",
      fraud_probability: result.fraud_probability,
      risk_band: result.risk_band,
      decision: result.decision,
      payee_name: payeeName,
    });

    onNavigate(screen, { scoreResult: result, txPayload, payeeName });
  };

  const handlePinChange = async (val: string) => {
    setPin(val);
    if (val.length < 4) return;

    setPhase("scanning");
    setError("");
    const startTime = Date.now();

    try {
      const result = await apiClient.predict(txPayload);

      // Minimum 800ms loading feel
      const elapsed  = Date.now() - startTime;
      await new Promise(r => setTimeout(r, Math.max(0, 800 - elapsed)));

      setScoreResult(result);

      if (result.decision === "ALLOW") {
        navigate("success", result);
      } else if (result.decision === "BIOMETRIC_REQUIRED" || result.decision === "REVIEW") {
        // Keep alive — show the biometric overlay
        setPhase("biometric");
      } else if (result.decision === "BLOCK") {
        navigate("blocked", result);
      } else {
        navigate("blocked", result);
      }
    } catch {
      setPhase("pin");
      setPin("");
      setError("Network error: Unable to contact UPI Sentinel server.");
    }
  };

  // ── Biometric handlers ───────────────────────────────────────────────────
  const handleBioSuccess = (verifyResult: any) => {
    if (!scoreResult) return;
    navigate("success", { ...scoreResult, decision: "ALLOW" });
  };

  const handleBioFailure = () => {
    if (!scoreResult) return;
    setPhase("done");

    const failedResult = { ...scoreResult, decision: "BLOCK" as const };
    logTransactionToSupabase({
      id: failedResult.transaction_id,
      sender_upi: txPayload.sender_upi,
      receiver_upi: txPayload.receiver_upi,
      amount: txPayload.amount,
      status: "FAILED",
      fraud_probability: failedResult.fraud_probability,
      risk_band: failedResult.risk_band,
      decision: "BLOCK",
      payee_name: payeeName,
    });

    onNavigate("blocked", { scoreResult: failedResult, txPayload, payeeName, biometricMismatch: true });
  };

  const handleBioCancel = () => {
    setPhase("pin");
    setPin("");
  };

  const isLoading = phase === "scanning";

  return (
    <>
      {/* ── Biometric overlay rendered outside the phone frame flow ─────── */}
      {phase === "biometric" && scoreResult && (
        <BiometricChallenge
          transactionId={scoreResult.transaction_id}
          riskTier={scoreResult.risk_band === "HIGH" ? "HIGH" : "MEDIUM"}
          payeeName={payeeName}
          amount={txPayload.amount}
          user={user}
          onSuccess={handleBioSuccess}
          onFailure={handleBioFailure}
          onCancel={handleBioCancel}
        />
      )}

      {/* ── Main PIN screen ───────────────────────────────────────────────── */}
      <div className="flex flex-col gap-6 relative min-h-[500px]">
        {/* AI Scan Loading Overlay */}
        {isLoading && (
          <div className="absolute inset-0 bg-white/95 backdrop-blur-sm z-50 flex flex-col items-center justify-center gap-4 text-center rounded-2xl">
            <div className="relative flex items-center justify-center">
              <div className="w-16 h-16 rounded-full border-4 border-slate-200 border-t-blue-600 animate-spin" />
              <ShieldAlert className="w-6 h-6 text-blue-600 absolute animate-pulse" />
            </div>
            <div className="flex flex-col gap-1 px-4 mt-2">
              <h3 className="font-bold text-slate-800 text-base">UPI Sentinel Scanning</h3>
              <p className="text-slate-500 text-[11px] font-semibold leading-relaxed">
                Evaluating risk scores, velocity limits, and cross-channel heuristics...
              </p>
            </div>
            <div className="flex gap-4 mt-1">
              {[Zap, Lock, ShieldAlert].map((Icon, i) => (
                <div
                  key={i}
                  className="w-6 h-6 rounded-full bg-blue-50 flex items-center justify-center"
                  style={{ animation: `pulse 1.2s ease-in-out ${i * 0.25}s infinite` }}
                >
                  <Icon className="w-3 h-3 text-blue-500" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate("review", navigationData)}
            className="p-2 hover:bg-slate-100 rounded-full active:scale-95 transition-all text-slate-700"
            disabled={isLoading}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-xl font-bold text-slate-900">Enter PIN</h2>
        </div>

        {/* Info */}
        <div className="text-center flex flex-col items-center gap-1 mt-2">
          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 mb-2 border border-slate-200">
            <KeyRound className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-slate-800 text-lg">Enter 4-Digit UPI PIN</h3>
          <p className="text-slate-500 text-xs font-semibold">
            Authorizing ₹{txPayload.amount.toLocaleString("en-IN")} to{" "}
            <span className="font-bold text-slate-800">{payeeName}</span>
          </p>
        </div>

        {/* PIN Pad */}
        <div className="mt-4">
          <PinPad pin={pin} onChange={handlePinChange} maxLen={4} />
        </div>

        {error && (
          <div className="p-4 bg-red-50 text-red-600 rounded-xl flex items-center justify-center text-xs font-semibold text-center border border-red-100 mt-2">
            {error}
          </div>
        )}

        <div className="text-center text-[10px] font-semibold text-slate-400 mt-auto uppercase tracking-wide">
          Secure Sandboxed UPI Terminal
        </div>
      </div>
    </>
  );
};

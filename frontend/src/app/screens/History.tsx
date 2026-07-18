import React, { useState, useEffect } from "react";
import { Card, Input, Button, Badge } from "../../design-system";
import { apiClient, TransactionResponse } from "../api/client";
import { ArrowLeft, Search, Filter, Calendar, ShieldCheck, XCircle, AlertCircle, Info } from "lucide-react";

interface HistoryProps {
  onNavigate: (screen: string, data?: any) => void;
  navigationData?: any;
}

export const History: React.FC<HistoryProps> = ({ onNavigate, navigationData }) => {
  const [transactions, setTransactions] = useState<TransactionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedTx, setSelectedTx] = useState<TransactionResponse | null>(null);
  const [resolveLoading, setResolveLoading] = useState(false);

  const fetchTransactions = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getHistory(search || undefined, statusFilter || undefined);
      setTransactions(data);
      
      // If navigationData has selectedId, open it
      if (navigationData && navigationData.selectedId) {
        const matching = data.find(t => t.id === navigationData.selectedId);
        if (matching) setSelectedTx(matching);
      }
    } catch (err) {
      console.error("Failed to load transactions history", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, [search, statusFilter]);

  const handleResolve = async (action: "ALLOW" | "BLOCK") => {
    if (!selectedTx) return;
    try {
      setResolveLoading(true);
      await apiClient.resolveFlagged(selectedTx.id, action);
      // Refresh details
      const updated = await apiClient.getHistory();
      setTransactions(updated);
      const refreshedTx = updated.find(t => t.id === selectedTx.id);
      if (refreshedTx) setSelectedTx(refreshedTx);
      alert(`Transaction resolved: Marked as ${action === "ALLOW" ? "SUCCESS" : "FAILED"}.`);
    } catch (err) {
      alert("Failed to resolve transaction.");
    } finally {
      setResolveLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 min-h-[500px]">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button 
          onClick={() => onNavigate("home")} 
          className="p-2 hover:bg-slate-100 rounded-full active:scale-95 transition-all text-slate-700"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-xl font-bold text-slate-900">Transaction History</h2>
      </div>

      {/* Search & Filter Controls */}
      <div className="flex gap-3">
        <div className="relative flex-1">
          <Input
            placeholder="Search by ID, UPI, amount..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-700 text-xs font-semibold focus:border-blue-500 focus:outline-none cursor-pointer"
        >
          <option value="">All Status</option>
          <option value="SUCCESS">Success</option>
          <option value="REVIEW">Held</option>
          <option value="FAILED">Blocked</option>
        </select>
      </div>

      {/* Transactions List */}
      {loading ? (
        <div className="flex flex-col gap-2">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : transactions.length === 0 ? (
        <Card className="text-center py-12 text-slate-500 text-sm">
          No transactions match your search criteria.
        </Card>
      ) : (
        <div className="flex flex-col gap-2.5">
          {transactions.map((tx) => {
            const isDebit = tx.sender_upi === "amit@sbi";
            const score = tx.fraud_score?.fraud_probability || 0.0;
            const riskBand = tx.fraud_score?.risk_band || "LOW";
            const badgeVariant = riskBand === "HIGH" ? "high" : riskBand === "MEDIUM" ? "medium" : "low";

            return (
              <div
                key={tx.id}
                onClick={() => setSelectedTx(tx)}
                className={`p-4 rounded-2xl border bg-white hover:bg-slate-50 transition-all cursor-pointer flex justify-between items-center ${
                  selectedTx?.id === tx.id ? "border-blue-500 ring-2 ring-blue-50" : "border-slate-200/80"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs ${
                    isDebit ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"
                  }`}>
                    {isDebit ? "Dr" : "Cr"}
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm font-bold text-slate-800">{isDebit ? tx.receiver_upi : tx.sender_upi}</span>
                    <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3 h-3" />
                      {new Date(tx.timestamp).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <span className={`text-sm font-extrabold ${isDebit ? "text-slate-800" : "text-emerald-600"}`}>
                    {isDebit ? "-" : "+"}₹{tx.amount.toLocaleString("en-IN")}
                  </span>
                  <Badge label={tx.status} variant={badgeVariant} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Transaction Details Slide-over Modal */}
      {selectedTx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end justify-center p-4">
          <div className="bg-white rounded-t-3xl rounded-b-xl w-full max-w-md p-6 flex flex-col gap-5 max-h-[85vh] overflow-y-auto animate-slide-up shadow-xl border border-slate-200">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-slate-900">Transaction Details</h3>
              <button 
                onClick={() => setSelectedTx(null)}
                className="p-1.5 hover:bg-slate-100 rounded-full text-slate-500 font-bold"
              >
                Close
              </button>
            </div>

            <div className="flex flex-col items-center text-center py-2">
              <span className="text-3xl font-extrabold text-slate-950">₹{selectedTx.amount.toLocaleString("en-IN")}</span>
              <span className="text-[10px] font-mono text-slate-400 mt-1 uppercase tracking-wider">Ref: {selectedTx.id}</span>
            </div>

            <div className="flex flex-col gap-3 bg-slate-50 rounded-2xl p-4 text-xs font-semibold text-slate-700">
              <div className="flex justify-between">
                <span className="text-slate-400">Sender UPI</span>
                <span>{selectedTx.sender_upi} ({selectedTx.sender_bank})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Receiver UPI</span>
                <span>{selectedTx.receiver_upi} ({selectedTx.receiver_bank})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Category</span>
                <span className="text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100 text-[10px]">{selectedTx.merchant_category}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Timestamp</span>
                <span>{new Date(selectedTx.timestamp).toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Device</span>
                <span>{selectedTx.device_type} ({selectedTx.network_type})</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 mt-1">
                <span className="text-slate-400">Status</span>
                <span className={`px-2 py-0.5 rounded text-[10px] border ${
                  selectedTx.status === "SUCCESS" ? "bg-emerald-50 text-emerald-600 border-emerald-200" :
                  selectedTx.status === "REVIEW" ? "bg-amber-50 text-amber-600 border-amber-200" :
                  "bg-red-50 text-red-600 border-red-200"
                }`}>{selectedTx.status}</span>
              </div>
            </div>

            {/* AI Risk Score Analysis section */}
            {selectedTx.fraud_score && (
              <div className="flex flex-col gap-3 border border-slate-200 rounded-2xl p-4.5">
                <h4 className="font-bold text-xs text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  UPI Sentinel Risk Assessment
                </h4>
                
                <div className="grid grid-cols-2 gap-4 text-center my-1 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                  <div className="flex flex-col gap-0.5 border-r border-slate-200">
                    <span className="text-slate-400 text-[10px] font-bold">PROBABILITY</span>
                    <span className="text-lg font-extrabold text-slate-900">{Math.round(selectedTx.fraud_score.fraud_probability * 100)}%</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-slate-400 text-[10px] font-bold">BAND</span>
                    <span className={`text-lg font-extrabold ${
                      selectedTx.fraud_score.risk_band === "HIGH" ? "text-red-500" :
                      selectedTx.fraud_score.risk_band === "MEDIUM" ? "text-amber-500" :
                      "text-emerald-500"
                    }`}>{selectedTx.fraud_score.risk_band}</span>
                  </div>
                </div>

                <div className="text-[10px] font-semibold text-slate-500 flex flex-col gap-1.5 mt-1">
                  <div>Factors Explanations:</div>
                  <div className="flex flex-wrap gap-1">
                    {selectedTx.fraud_score.top_factors.map((f, i) => (
                      <span key={i} className="bg-slate-100 border border-slate-200 text-slate-700 px-2 py-0.5 rounded text-[9px]">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex justify-between items-center text-[10px] text-slate-400 border-t border-slate-100 pt-3 mt-2">
                  <span>Latency: {selectedTx.fraud_score.latency_ms.toFixed(1)}ms</span>
                  <span>Model: {selectedTx.fraud_score.model_version}</span>
                </div>
              </div>
            )}

            {/* Resolve Queue Options for Admin Sim (in case of REVIEW/BLOCKED status) */}
            {selectedTx.status !== "SUCCESS" && (
              <div className="flex flex-col gap-2 mt-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider text-center">Triage Override (Simulate Investigator)</span>
                <div className="grid grid-cols-2 gap-3 mt-1">
                  <Button 
                    variant="success" 
                    onClick={() => handleResolve("ALLOW")}
                    loading={resolveLoading}
                    className="py-3 rounded-xl text-xs font-bold"
                  >
                    Force Approve
                  </Button>
                  <Button 
                    variant="danger" 
                    onClick={() => handleResolve("BLOCK")}
                    loading={resolveLoading}
                    className="py-3 rounded-xl text-xs font-bold"
                  >
                    Force Block/Fraud
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

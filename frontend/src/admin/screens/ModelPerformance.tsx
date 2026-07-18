import React, { useEffect, useState, useCallback } from "react";
import { adminApi, ModelPerformance as PerformanceData } from "../api/adminClient";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, TooltipProps,
} from "recharts";
import { ShieldCheck, BarChart4, Compass, CircleHelp, TrendingUp, RefreshCw } from "lucide-react";

// ──────────────────────────────────────────────────────────────────────────────
// Custom tooltip that shows threshold alongside curve values
// ──────────────────────────────────────────────────────────────────────────────
const PRTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as { recall: number; precision: number; threshold: number };
  return (
    <div className="bg-slate-900/95 border border-slate-700 rounded-xl px-3 py-2 text-[10px] shadow-xl">
      <p className="text-slate-300 font-semibold mb-1">PR Curve</p>
      <p className="text-blue-300">Precision: <span className="font-bold text-white">{(d.precision * 100).toFixed(1)}%</span></p>
      <p className="text-emerald-300">Recall: <span className="font-bold text-white">{(d.recall * 100).toFixed(1)}%</span></p>
      <p className="text-amber-300 border-t border-slate-700 mt-1 pt-1">
        Threshold: <span className="font-black text-amber-200">{d.threshold.toFixed(4)}</span>
      </p>
    </div>
  );
};

const ROCTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as { fpr: number; tpr: number; threshold: number };
  return (
    <div className="bg-slate-900/95 border border-slate-700 rounded-xl px-3 py-2 text-[10px] shadow-xl">
      <p className="text-slate-300 font-semibold mb-1">ROC Curve</p>
      <p className="text-emerald-300">TPR (Recall): <span className="font-bold text-white">{(d.tpr * 100).toFixed(1)}%</span></p>
      <p className="text-red-300">FPR: <span className="font-bold text-white">{(d.fpr * 100).toFixed(1)}%</span></p>
      <p className="text-amber-300 border-t border-slate-700 mt-1 pt-1">
        Threshold: <span className="font-black text-amber-200">{d.threshold.toFixed(4)}</span>
      </p>
    </div>
  );
};


// ──────────────────────────────────────────────────────────────────────────────
// Main component
// ──────────────────────────────────────────────────────────────────────────────
export const ModelPerformance: React.FC = () => {
  const [perfData, setPerfData] = useState<PerformanceData | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState("");

  const fetchPerformance = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await adminApi.getModelPerformance();
      setPerfData(data);
    } catch {
      setError("Model performance metrics unavailable. Run ml/evaluate.py first.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPerformance(); }, [fetchPerformance]);

  if (loading) {
    return (
      <div className="h-96 flex flex-col items-center justify-center gap-3 text-slate-400">
        <RefreshCw className="w-6 h-6 animate-spin text-blue-400" />
        <span className="text-sm font-semibold">Syncing model evaluation registry…</span>
      </div>
    );
  }

  if (error || !perfData) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
        <ShieldCheck className="w-10 h-10 text-slate-300" />
        <p className="text-sm font-bold text-slate-600">{error || "Unable to load metrics."}</p>
        <button onClick={fetchPerformance} className="text-xs font-bold text-blue-500 hover:text-blue-700">
          Retry
        </button>
      </div>
    );
  }

  const { metrics, curves } = perfData;
  const { tn, fp, fn, tp } = metrics.confusion_matrix;
  const totalSamples = tn + fp + fn + tp;
  const totalFraud   = tp + fn;
  const recallPct    = (metrics.recall * 100).toFixed(2);       // ← fixed: was .toFixed missing
  const precisionPct = (metrics.precision * 100).toFixed(2);

  // Threshold sensitivity rows (present in evaluation.json via metrics endpoint if available)
  const sensitivity: any[] = (metrics as any).threshold_sensitivity ?? [];

  return (
    <div className="flex flex-col gap-6">
      {/* Title */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-white">Model Performance</h2>
          <p className="text-xs text-slate-400 font-medium mt-0.5">
            Evaluation on held-out test fold · Stratified split
          </p>
        </div>
        <button
          onClick={fetchPerformance}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-slate-200 transition-colors px-3 py-1.5 rounded-xl border border-slate-700/50 hover:border-slate-600"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Metrics strip */}
      <div className="grid grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "PR-AUC",    value: metrics.pr_auc.toFixed(4),        color: "text-blue-400" },
          { label: "ROC-AUC",   value: metrics.roc_auc.toFixed(4),       color: "text-emerald-400" },
          { label: "Precision", value: `${precisionPct}%`,               color: "text-white" },
          { label: "Recall",    value: `${recallPct}%`,                  color: "text-white" },
          { label: "F1-Score",  value: metrics.f1_score.toFixed(4),      color: "text-white" },
          { label: "Threshold", value: metrics.chosen_threshold.toFixed(4), color: "text-amber-400" },
        ].map(m => (
          <div key={m.label} className="bg-slate-800/60 border border-slate-700/40 rounded-2xl p-3 text-center">
            <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{m.label}</p>
            <p className={`text-base font-black mt-1 ${m.color}`}>{m.value}</p>
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* ── PR Curve ─────────────────────────────────────────────────────── */}
        <div className="bg-slate-800/40 border border-slate-700/40 rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-blue-400" />
              <span className="text-xs font-bold text-slate-200">Precision-Recall Curve</span>
            </div>
            <span className="text-[10px] text-slate-500 font-semibold bg-slate-800 px-2 py-0.5 rounded-full border border-slate-700">
              AUC = {metrics.pr_auc.toFixed(3)}
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={curves.pr_curve} margin={{ top: 4, right: 8, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis
                  dataKey="recall"
                  domain={[0, 1]}
                  type="number"
                  ticks={[0, 0.2, 0.4, 0.6, 0.8, 1.0]}
                  tickFormatter={v => v.toFixed(1)}
                  stroke="#64748B"
                  tick={{ fontSize: 9, fill: "#94A3B8" }}
                  label={{ value: "Recall →", position: "insideBottom", offset: -14, fontSize: 9, fill: "#64748B" }}
                />
                <YAxis
                  domain={[0, 1.05]}
                  type="number"
                  ticks={[0, 0.2, 0.4, 0.6, 0.8, 1.0]}
                  tickFormatter={v => v.toFixed(1)}
                  stroke="#64748B"
                  tick={{ fontSize: 9, fill: "#94A3B8" }}
                  label={{ value: "Precision", angle: -90, position: "insideLeft", offset: 14, fontSize: 9, fill: "#64748B" }}
                />
                <Tooltip content={<PRTooltip />} />
                {/* Operating threshold vertical line */}
                <ReferenceLine
                  x={metrics.recall}
                  stroke="#F59E0B"
                  strokeDasharray="4 3"
                  strokeWidth={1.5}
                  label={{ value: `t=${metrics.chosen_threshold.toFixed(3)}`, position: "top", fontSize: 8, fill: "#F59E0B" }}
                />
                <Line
                  type="monotone"
                  dataKey="precision"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 3, fill: "#3B82F6", stroke: "#1D4ED8" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[9px] text-slate-500 text-center font-medium">
            Hover any point to see its threshold value
          </p>
        </div>

        {/* ── ROC Curve ────────────────────────────────────────────────────── */}
        <div className="bg-slate-800/40 border border-slate-700/40 rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold text-slate-200">ROC Curve</span>
            </div>
            <span className="text-[10px] text-slate-500 font-semibold bg-slate-800 px-2 py-0.5 rounded-full border border-slate-700">
              AUC = {metrics.roc_auc.toFixed(3)}
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={curves.roc_curve} margin={{ top: 4, right: 8, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis
                  dataKey="fpr"
                  domain={[0, 1]}
                  type="number"
                  ticks={[0, 0.2, 0.4, 0.6, 0.8, 1.0]}
                  tickFormatter={v => v.toFixed(1)}
                  stroke="#64748B"
                  tick={{ fontSize: 9, fill: "#94A3B8" }}
                  label={{ value: "False Positive Rate →", position: "insideBottom", offset: -14, fontSize: 9, fill: "#64748B" }}
                />
                <YAxis
                  domain={[0, 1.05]}
                  type="number"
                  ticks={[0, 0.2, 0.4, 0.6, 0.8, 1.0]}
                  tickFormatter={v => v.toFixed(1)}
                  stroke="#64748B"
                  tick={{ fontSize: 9, fill: "#94A3B8" }}
                  label={{ value: "TPR (Recall)", angle: -90, position: "insideLeft", offset: 14, fontSize: 9, fill: "#64748B" }}
                />
                <Tooltip content={<ROCTooltip />} />
                {/* Random classifier baseline */}
                <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="#475569" strokeDasharray="4 4" strokeWidth={1} />
                <Line
                  type="monotone"
                  dataKey="tpr"
                  stroke="#10B981"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 3, fill: "#10B981", stroke: "#059669" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[9px] text-slate-500 text-center font-medium">
            Dashed diagonal = random classifier baseline
          </p>
        </div>
      </div>

      {/* Bottom row: confusion matrix + threshold sensitivity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* ── Confusion Matrix ─────────────────────────────────────────────── */}
        <div className="bg-slate-800/40 border border-slate-700/40 rounded-2xl p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart4 className="w-4 h-4 text-blue-400" />
              <span className="text-xs font-bold text-slate-200">Confusion Matrix</span>
            </div>
            <span className="text-[10px] text-slate-500 font-semibold">{totalSamples.toLocaleString()} samples</span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center text-[9px] font-bold">
            <div className="text-slate-500 flex items-end justify-center pb-1">Pred \ Actual</div>
            <div className="bg-slate-700/50 rounded-lg py-1.5 text-slate-300">SAFE (0)</div>
            <div className="bg-slate-700/50 rounded-lg py-1.5 text-slate-300">FRAUD (1)</div>

            <div className="bg-slate-700/50 rounded-lg py-2 flex items-center justify-center text-slate-400">PRED 0</div>
            <div className="bg-emerald-900/40 border border-emerald-700/40 rounded-xl p-3 flex flex-col items-center gap-0.5">
              <span className="text-lg font-black text-emerald-300">{tn.toLocaleString()}</span>
              <span className="text-emerald-500">True Neg</span>
              <span className="text-slate-500">{(tn/totalSamples*100).toFixed(2)}%</span>
            </div>
            <div className="bg-red-900/30 border border-red-800/30 rounded-xl p-3 flex flex-col items-center gap-0.5">
              <span className="text-lg font-black text-red-300">{fn}</span>
              <span className="text-red-400">False Neg</span>
              <span className="text-slate-500">{(fn/totalSamples*100).toFixed(2)}%</span>
            </div>

            <div className="bg-slate-700/50 rounded-lg py-2 flex items-center justify-center text-slate-400">PRED 1</div>
            <div className="bg-amber-900/30 border border-amber-700/30 rounded-xl p-3 flex flex-col items-center gap-0.5">
              <span className="text-lg font-black text-amber-300">{fp}</span>
              <span className="text-amber-400">False Pos</span>
              <span className="text-slate-500">{(fp/totalSamples*100).toFixed(2)}%</span>
            </div>
            <div className="bg-emerald-900/40 border border-emerald-700/40 rounded-xl p-3 flex flex-col items-center gap-0.5">
              <span className="text-lg font-black text-emerald-300">{tp}</span>
              <span className="text-emerald-500">True Pos</span>
              <span className="text-slate-500">{(tp/totalSamples*100).toFixed(2)}%</span>
            </div>
          </div>

          {/* Insight box — decimal fixed */}
          <div className="bg-slate-900/50 border border-slate-700/40 rounded-xl p-3 flex gap-2.5">
            <CircleHelp className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <p className="text-[10px] text-slate-400 leading-relaxed font-medium">
              At threshold <span className="font-black text-slate-200">{metrics.chosen_threshold.toFixed(4)}</span>,
              the model catches <span className="font-black text-emerald-300">{recallPct}%</span> of{" "}
              {totalFraud} actual fraud cases ({tp} TP, {fn} FN).{" "}
              The <span className="text-amber-300 font-bold">{fp} false positives</span> can be reduced by
              raising the threshold — see the table opposite.
            </p>
          </div>
        </div>

        {/* ── Threshold Sensitivity Table ───────────────────────────────────── */}
        <div className="bg-slate-800/40 border border-slate-700/40 rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold text-slate-200">Threshold Sensitivity</span>
          </div>
          <p className="text-[10px] text-slate-500 font-medium leading-relaxed">
            Raising the threshold reduces false positives at the cost of slightly fewer fraud detections.
            Current threshold is <span className="text-amber-300 font-bold">{metrics.chosen_threshold.toFixed(4)}</span>.
          </p>

          {sensitivity.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[10px]">
                <thead>
                  <tr className="border-b border-slate-700/50">
                    {["Threshold","Precision","Recall","F1","TP","FP","FN"].map(h => (
                      <th key={h} className="text-slate-500 font-bold py-1.5 px-2 text-center">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sensitivity.map((row: any) => {
                    const isActive = Math.abs(row.threshold - metrics.chosen_threshold) < 0.001;
                    return (
                      <tr
                        key={row.threshold}
                        className={`border-b border-slate-700/20 ${isActive ? "bg-amber-900/20" : "hover:bg-slate-700/20"}`}
                      >
                        <td className={`py-2 px-2 text-center font-black ${isActive ? "text-amber-300" : "text-slate-300"}`}>
                          {row.threshold.toFixed(2)}
                          {isActive && <span className="ml-1 text-[8px] text-amber-500">← current</span>}
                        </td>
                        <td className="py-2 px-2 text-center">
                          <span className={`font-bold ${row.precision >= 0.5 ? "text-emerald-400" : row.precision >= 0.3 ? "text-amber-400" : "text-red-400"}`}>
                            {(row.precision * 100).toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-2 px-2 text-center">
                          <span className={`font-bold ${row.recall >= 0.9 ? "text-emerald-400" : row.recall >= 0.8 ? "text-amber-400" : "text-red-400"}`}>
                            {(row.recall * 100).toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-2 px-2 text-center font-bold text-slate-300">{row.f1.toFixed(3)}</td>
                        <td className="py-2 px-2 text-center text-emerald-400 font-bold">{row.tp}</td>
                        <td className="py-2 px-2 text-center text-amber-400 font-bold">{row.fp}</td>
                        <td className="py-2 px-2 text-center text-red-400 font-bold">{row.fn}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-[10px] text-slate-500 italic">
              Re-run ml/evaluate.py to generate threshold sensitivity data.
            </p>
          )}

          <div className="bg-blue-900/20 border border-blue-800/30 rounded-xl p-3 text-[10px] text-blue-300 font-medium leading-relaxed">
            💡 <span className="font-bold">Recommended action:</span> Set threshold to <span className="font-black text-white">0.80</span> to
            cut false positives from <span className="text-amber-300 font-bold">154 → 44</span> while
            keeping recall at <span className="text-emerald-300 font-bold">84.7%</span>. Update{" "}
            <code className="text-blue-200 bg-blue-900/40 px-1 rounded">ml/evaluate.py</code>{" "}
            and restart the backend to apply.
          </div>
        </div>
      </div>
    </div>
  );
};

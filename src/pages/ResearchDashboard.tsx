import React, { useEffect, useState } from 'react';
import { BarChart2, TrendingUp, RefreshCw, FileText } from 'lucide-react';
import {
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, LineChart, Line, Legend, RadarChart, Radar, PolarGrid,
  PolarAngleAxis, PolarRadiusAxis
} from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface ExperimentResult {
  algorithm: string;
  payloadSize: number;
  encodeTime: number;
  decodeTime: number;
  psnr: number;
  ssim: number;
  success: boolean;
}

const ALL_ALGORITHMS = ['lsb', 'lsb-random', 'lsb-edge', 'dct', 'dwt'];

const COLORS: Record<string, string> = {
  lsb: '#B5922A',
  'lsb-random': '#4f8ef7',
  'lsb-edge': '#22c55e',
  dct: '#f97316',
  dwt: '#ec4899',
};

const TOOLTIP_STYLE = {
  backgroundColor: '#1e2030',
  border: '1px solid #393c4c',
  borderRadius: '8px',
  color: '#c3c5cd',
  fontSize: '12px',
};

export default function ResearchDashboard() {
  const [results, setResults] = useState<ExperimentResult[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    window.veilo?.experiments.getResults().then((res) => {
      if (res.success) setResults((res.results as ExperimentResult[]) || []);
      setLoading(false);
    });
  }, []);

  const refresh = async () => {
    setLoading(true);
    const res = await window.veilo.experiments.getResults();
    if (res.success) setResults((res.results as ExperimentResult[]) || []);
    setLoading(false);
  };

  // Per-algorithm averages
  const algorithmStats = ALL_ALGORITHMS.map((alg) => {
    const algResults = results.filter((r) => r.algorithm === alg && r.success);
    if (algResults.length === 0) return { algorithm: alg, avgPSNR: 0, avgSSIM: 0, avgEncodeTime: 0, successRate: 0 };
    const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
    const all = results.filter((r) => r.algorithm === alg);
    return {
      algorithm: alg,
      avgPSNR: avg(algResults.map((r) => r.psnr || 0)),
      avgSSIM: avg(algResults.map((r) => r.ssim || 0)),
      avgEncodeTime: avg(algResults.map((r) => r.encodeTime || 0)),
      successRate: (algResults.length / all.length) * 100,
    };
  }).filter((s) => s.avgPSNR > 0);

  // Payload size vs quality scatter
  const scatterData = results
    .filter((r) => r.success && r.psnr)
    .map((r) => ({ x: r.payloadSize / 1024, y: r.psnr, alg: r.algorithm }));

  // Encode time by payload size
  const payloadGroups = [512, 1024, 4096, 16384, 65536].map((size) => {
    const row: Record<string, unknown> = { size: `${size < 1024 ? size + 'B' : (size / 1024) + 'KB'}` };
    ALL_ALGORITHMS.forEach((alg) => {
      const r = results.filter((x) => x.algorithm === alg && x.payloadSize === size && x.success);
      if (r.length > 0) {
        row[alg] = r.reduce((s, x) => s + x.encodeTime, 0) / r.length;
      }
    });
    return row;
  }).filter((row) => Object.keys(row).length > 1);

  // Radar chart for algorithm comparison
  const radarData = [
    { metric: 'PSNR', ...Object.fromEntries(algorithmStats.map((s) => [s.algorithm, s.avgPSNR])) },
    { metric: 'Speed', ...Object.fromEntries(algorithmStats.map((s) => [s.algorithm, Math.max(0, 100 - s.avgEncodeTime / 10)])) },
    { metric: 'Success', ...Object.fromEntries(algorithmStats.map((s) => [s.algorithm, s.successRate])) },
    { metric: 'SSIM×100', ...Object.fromEntries(algorithmStats.map((s) => [s.algorithm, s.avgSSIM * 100])) },
  ];

  const handleExportSummaryPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Veilo Research Summary', 14, 16);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString()} · ${results.length} experiment result(s) analyzed`, 14, 22);

    autoTable(doc, {
      startY: 28,
      head: [['Algorithm', 'Avg PSNR (dB)', 'Avg SSIM', 'Avg Encode (ms)', 'Recovery Success Rate']],
      body: algorithmStats.map((s) => [
        s.algorithm,
        s.avgPSNR.toFixed(2),
        s.avgSSIM.toFixed(4),
        s.avgEncodeTime.toFixed(1),
        `${s.successRate.toFixed(1)}%`,
      ]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [129, 140, 248] },
    });

    doc.save(`veilo-research-summary-${Date.now()}.pdf`);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <RefreshCw size={24} className="text-violet-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-tx-primary">Research Dashboard</h1>
          <p className="text-sm text-tx-muted mt-0.5">{results.length} experiment results analyzed</p>
        </div>
        <div className="flex items-center gap-2">
          {results.length > 0 && (
            <button onClick={handleExportSummaryPDF} className="btn-secondary">
              <FileText size={14} /> Export Summary PDF
            </button>
          )}
          <button onClick={refresh} className="btn-secondary">
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {results.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <BarChart2 size={40} className="text-tx-muted mb-3" />
          <p className="text-tx-secondary font-medium">No experiment data yet</p>
          <p className="text-sm text-tx-muted mt-1">Run experiments in the Experiment Center to see charts here</p>
        </div>
      ) : (
        <>
          {/* Summary stats */}
          <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.max(algorithmStats.length, 1)}, minmax(0, 1fr))` }}>
            {algorithmStats.map((s) => (
              <div key={s.algorithm} className="card border-l-2 border-l-violet-400">
                <p className="text-xs text-tx-muted font-mono uppercase">{s.algorithm}</p>
                <p className="text-xl font-bold text-tx-primary mt-1">{s.avgPSNR.toFixed(1)} <span className="text-sm font-normal text-tx-muted">dB</span></p>
                <p className="text-xs text-tx-muted">Avg PSNR · SSIM {s.avgSSIM.toFixed(3)}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-5">
            {/* Payload size vs PSNR scatter */}
            <div className="card">
              <h2 className="text-sm font-semibold text-tx-primary mb-4">Payload Size vs Image Quality (PSNR)</h2>
              <ResponsiveContainer width="100%" height={200}>
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke="#393c4c" />
                  <XAxis dataKey="x" name="Payload (KB)" stroke="#585c6f" tick={{ fill: '#585c6f', fontSize: 11 }} label={{ value: 'KB', fill: '#585c6f', fontSize: 10, position: 'insideBottom' }} />
                  <YAxis dataKey="y" name="PSNR" stroke="#585c6f" tick={{ fill: '#585c6f', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  {ALL_ALGORITHMS.map((alg) => (
                    <Scatter
                      key={alg}
                      name={alg}
                      data={scatterData.filter((d) => d.alg === alg)}
                      fill={COLORS[alg] || '#888'}
                    />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </div>

            {/* Encode time by payload */}
            <div className="card">
              <h2 className="text-sm font-semibold text-tx-primary mb-4">Encode Time by Payload Size (ms)</h2>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={payloadGroups}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#393c4c" />
                  <XAxis dataKey="size" stroke="#585c6f" tick={{ fill: '#585c6f', fontSize: 11 }} />
                  <YAxis stroke="#585c6f" tick={{ fill: '#585c6f', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#585c6f' }} />
                  {ALL_ALGORITHMS.map((alg) => (
                    <Bar key={alg} dataKey={alg} fill={COLORS[alg] || '#888'} radius={[2, 2, 0, 0]} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Algorithm radar */}
            {algorithmStats.length > 0 && (
              <div className="card">
                <h2 className="text-sm font-semibold text-tx-primary mb-4">Algorithm Comparison (Radar)</h2>
                <ResponsiveContainer width="100%" height={220}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#393c4c" />
                    <PolarAngleAxis dataKey="metric" tick={{ fill: '#585c6f', fontSize: 11 }} />
                    <PolarRadiusAxis tick={{ fill: '#585c6f', fontSize: 10 }} />
                    {algorithmStats.map((s) => (
                      <Radar
                        key={s.algorithm}
                        name={s.algorithm}
                        dataKey={s.algorithm}
                        stroke={COLORS[s.algorithm] || '#888'}
                        fill={COLORS[s.algorithm] || '#888'}
                        fillOpacity={0.15}
                      />
                    ))}
                    <Legend wrapperStyle={{ fontSize: '11px', color: '#585c6f' }} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* SSIM line over payload size */}
            <div className="card">
              <h2 className="text-sm font-semibold text-tx-primary mb-4">SSIM vs Payload Size</h2>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={payloadGroups}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#393c4c" />
                  <XAxis dataKey="size" stroke="#585c6f" tick={{ fill: '#585c6f', fontSize: 11 }} />
                  <YAxis stroke="#585c6f" tick={{ fill: '#585c6f', fontSize: 11 }} domain={[0.99, 1]} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#585c6f' }} />
                  {algorithmStats.map((s) => (
                    <Line
                      key={s.algorithm}
                      type="monotone"
                      dataKey={s.algorithm}
                      stroke={COLORS[s.algorithm] || '#888'}
                      dot={false}
                      strokeWidth={2}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Recovery / decode success rate */}
            <div className="card">
              <h2 className="text-sm font-semibold text-tx-primary mb-4">Recovery Success Rate</h2>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={algorithmStats}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#393c4c" />
                  <XAxis dataKey="algorithm" stroke="#585c6f" tick={{ fill: '#585c6f', fontSize: 11 }} />
                  <YAxis stroke="#585c6f" tick={{ fill: '#585c6f', fontSize: 11 }} domain={[0, 100]} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: number) => `${v.toFixed(1)}%`} />
                  <Bar dataKey="successRate" radius={[4, 4, 0, 0]} fill="#818CF8" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

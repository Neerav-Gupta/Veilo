import React, { useState } from 'react';
import { Gauge, Play, RefreshCw, Zap, Clock, TrendingUp, HardDrive, FileText } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const ALGORITHMS = [
  { id: 'lsb', name: 'LSB Sequential', desc: 'Standard sequential embedding' },
  { id: 'lsb-random', name: 'LSB Randomized', desc: 'PRNG-based pixel selection' },
  { id: 'lsb-edge', name: 'LSB Edge-based', desc: 'Edge-priority embedding' },
  { id: 'dct', name: 'DCT Embedding', desc: 'Quantized mid-frequency DCT coefficient' },
  { id: 'dwt', name: 'DWT Embedding', desc: 'Integer Haar wavelet coefficient parity' },
];

interface BenchResult {
  algorithm: string;
  avgEncodeTime: number;
  avgDecodeTime: number;
  throughput: number;
  compressionRatio?: number;
  storageEfficiency?: number;
  iterations: number;
}

export default function Benchmarks() {
  const { addNotification } = useAppStore();
  const [results, setResults] = useState<Record<string, BenchResult>>({});
  const [loading, setLoading] = useState<string | null>(null);
  const [iterations, setIterations] = useState(5);

  const handleBenchmark = async (algorithm: string) => {
    setLoading(algorithm);
    try {
      const res = await window.veilo.experiments.benchmark(algorithm, iterations);
      if (res.success && res.benchmark) {
        setResults((prev) => ({ ...prev, [algorithm]: res.benchmark as BenchResult }));
        addNotification({ type: 'success', title: 'Benchmark Complete', message: `${algorithm} benchmarked` });
      }
    } finally {
      setLoading(null);
    }
  };

  const handleBenchmarkAll = async () => {
    for (const alg of ALGORITHMS) {
      await handleBenchmark(alg.id);
    }
  };

  const maxThroughput = Math.max(...Object.values(results).map((r) => r.throughput), 1);

  const handleExportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Veilo Benchmark Report', 14, 16);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 22);

    autoTable(doc, {
      startY: 28,
      head: [['Algorithm', 'Encode (ms)', 'Decode (ms)', 'Throughput (KB/s)', 'Storage (B/px)', 'Iterations']],
      body: Object.entries(results).map(([alg, r]) => [
        alg,
        r.avgEncodeTime.toFixed(2),
        r.avgDecodeTime.toFixed(2),
        (r.throughput / 1024).toFixed(1),
        r.storageEfficiency?.toFixed(4) ?? '—',
        String(r.iterations),
      ]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [129, 140, 248] },
    });

    doc.save(`veilo-benchmark-report-${Date.now()}.pdf`);
  };

  return (
    <div className="p-6 space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-tx-primary">Benchmarks</h1>
          <p className="text-sm text-tx-muted mt-0.5">Measure algorithm performance</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs text-tx-muted">Iterations:</label>
            <select
              className="input w-20 text-xs py-1.5"
              value={iterations}
              onChange={(e) => setIterations(Number(e.target.value))}
            >
              {[3, 5, 10].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
          <button
            onClick={handleBenchmarkAll}
            disabled={loading !== null}
            className="btn-primary"
          >
            {loading ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />}
            Benchmark All
          </button>
          {Object.keys(results).length > 0 && (
            <button onClick={handleExportPDF} className="btn-secondary">
              <FileText size={14} /> PDF Report
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {ALGORITHMS.map((alg) => {
          const result = results[alg.id];
          const isRunning = loading === alg.id;

          return (
            <div key={alg.id} className="card">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-bg-hover flex items-center justify-center">
                    <Gauge size={18} className="text-violet-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-tx-primary">{alg.name}</h3>
                    <p className="text-xs text-tx-muted">{alg.desc}</p>
                  </div>
                </div>
                <button
                  onClick={() => handleBenchmark(alg.id)}
                  disabled={loading !== null}
                  className="btn-secondary text-sm"
                >
                  {isRunning ? (
                    <><RefreshCw size={13} className="animate-spin" /> Running...</>
                  ) : (
                    <><Play size={13} /> Run</>
                  )}
                </button>
              </div>

              {result ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-5 gap-3">
                    <div className="p-3 rounded-xl bg-bg-surface border border-th-1 text-center">
                      <Clock size={14} className="text-blue-400 mx-auto mb-1" />
                      <p className="text-lg font-bold text-tx-primary">{result.avgEncodeTime.toFixed(1)}</p>
                      <p className="text-xs text-tx-muted">Encode (ms)</p>
                    </div>
                    <div className="p-3 rounded-xl bg-bg-surface border border-th-1 text-center">
                      <Clock size={14} className="text-green-400 mx-auto mb-1" />
                      <p className="text-lg font-bold text-tx-primary">{result.avgDecodeTime.toFixed(1)}</p>
                      <p className="text-xs text-tx-muted">Decode (ms)</p>
                    </div>
                    <div className="p-3 rounded-xl bg-bg-surface border border-th-1 text-center">
                      <Zap size={14} className="text-violet-400 mx-auto mb-1" />
                      <p className="text-lg font-bold text-tx-primary">{(result.throughput / 1024).toFixed(1)}</p>
                      <p className="text-xs text-tx-muted">KB/s</p>
                    </div>
                    <div className="p-3 rounded-xl bg-bg-surface border border-th-1 text-center">
                      <HardDrive size={14} className="text-yellow-400 mx-auto mb-1" />
                      <p className="text-lg font-bold text-tx-primary">{result.storageEfficiency?.toFixed(4) ?? '—'}</p>
                      <p className="text-xs text-tx-muted">Bytes/Pixel</p>
                    </div>
                    <div className="p-3 rounded-xl bg-bg-surface border border-th-1 text-center">
                      <TrendingUp size={14} className="text-purple-400 mx-auto mb-1" />
                      <p className="text-lg font-bold text-tx-primary">{result.iterations}</p>
                      <p className="text-xs text-tx-muted">Iterations</p>
                    </div>
                  </div>
                  {/* Throughput bar */}
                  <div>
                    <div className="flex justify-between text-xs text-tx-muted mb-1">
                      <span>Relative Throughput</span>
                      <span>{((result.throughput / maxThroughput) * 100).toFixed(0)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-bg-hover overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-violet-700 transition-all duration-500"
                        style={{ width: `${(result.throughput / maxThroughput) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center py-6 text-tx-muted">
                  {isRunning ? (
                    <div className="flex items-center gap-2 text-violet-400">
                      <RefreshCw size={16} className="animate-spin" />
                      <span className="text-sm">Benchmarking...</span>
                    </div>
                  ) : (
                    <p className="text-sm">Click Run to benchmark this algorithm</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Comparison table */}
      {Object.keys(results).length > 1 && (
        <div className="card">
          <h2 className="text-sm font-semibold text-tx-primary mb-4">Comparison</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-th-1">
                <th className="text-left py-2 text-tx-muted font-medium">Algorithm</th>
                <th className="text-right py-2 text-tx-muted font-medium">Encode</th>
                <th className="text-right py-2 text-tx-muted font-medium">Decode</th>
                <th className="text-right py-2 text-tx-muted font-medium">Throughput</th>
                <th className="text-right py-2 text-tx-muted font-medium">Bytes/Pixel</th>
                <th className="text-right py-2 text-tx-muted font-medium">Rank</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(results)
                .sort((a, b) => b[1].throughput - a[1].throughput)
                .map(([alg, r], i) => (
                  <tr key={alg} className="border-b border-th-0">
                    <td className="py-2 font-mono text-violet-400">{alg}</td>
                    <td className="py-2 text-right text-tx-secondary">{r.avgEncodeTime.toFixed(1)}ms</td>
                    <td className="py-2 text-right text-tx-secondary">{r.avgDecodeTime.toFixed(1)}ms</td>
                    <td className="py-2 text-right text-tx-secondary">{(r.throughput / 1024).toFixed(1)} KB/s</td>
                    <td className="py-2 text-right text-tx-secondary">{r.storageEfficiency?.toFixed(4) ?? '—'}</td>
                    <td className="py-2 text-right">
                      <span className={`badge ${i === 0 ? 'badge-violet' : i === 1 ? 'badge-blue' : 'badge-gray'}`}>
                        #{i + 1}
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

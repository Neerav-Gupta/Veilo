import React, { useState, useEffect } from 'react';
import { FlaskConical, Play, Image, Plus, Trash2, RefreshCw, Download, BarChart2, FileText } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const ALGORITHMS = ['lsb', 'lsb-random', 'lsb-edge', 'dct', 'dwt'];
const PAYLOAD_SIZES = [512, 1024, 4096, 16384, 65536];

interface ExperimentResult {
  id: string;
  algorithm: string;
  payloadSize: number;
  imageFormat?: string;
  imageName?: string;
  encodeTime: number;
  decodeTime: number;
  psnr: number;
  ssim: number;
  storageEfficiency?: number;
  success: boolean;
  error?: string;
  timestamp: string;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function Experiments() {
  const { addNotification } = useAppStore();
  const [results, setResults] = useState<ExperimentResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [imagePaths, setImagePaths] = useState<string[]>([]);
  const [selectedAlgorithms, setSelectedAlgorithms] = useState<string[]>(['lsb', 'lsb-random']);
  const [selectedPayloads, setSelectedPayloads] = useState<number[]>([1024, 4096]);
  const [experimentName, setExperimentName] = useState('');

  useEffect(() => {
    window.veilo?.experiments.getResults().then((res) => {
      if (res.success) setResults((res.results as ExperimentResult[]) || []);
    });
  }, []);

  const handlePickImages = async () => {
    const res = await window.veilo.steganography.pickCarriers();
    if (!res.cancelled && res.paths.length) {
      setImagePaths((prev) => {
        const merged = [...prev];
        for (const p of res.paths) if (!merged.includes(p)) merged.push(p);
        return merged;
      });
    }
  };

  const removeImage = (p: string) => setImagePaths((prev) => prev.filter((x) => x !== p));

  const toggleAlgorithm = (alg: string) => {
    setSelectedAlgorithms((prev) =>
      prev.includes(alg) ? prev.filter((a) => a !== alg) : [...prev, alg]
    );
  };

  const togglePayload = (size: number) => {
    setSelectedPayloads((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
  };

  const handleRun = async () => {
    if (imagePaths.length === 0 || selectedAlgorithms.length === 0 || selectedPayloads.length === 0) {
      addNotification({ type: 'error', title: 'Missing Config', message: 'Select image(s), algorithms, and payload sizes.' });
      return;
    }
    setLoading(true);
    try {
      const res = await window.veilo.experiments.run({
        name: experimentName || `Experiment ${new Date().toLocaleTimeString()}`,
        algorithms: selectedAlgorithms,
        payloadSizes: selectedPayloads,
        imagePaths,
      });
      if (res.success) {
        setResults((prev) => [...(res.results as ExperimentResult[]), ...prev]);
        addNotification({
          type: 'success',
          title: 'Experiment Complete',
          message: `${(res.results as ExperimentResult[]).length} tests run`,
        });
      } else {
        addNotification({ type: 'error', title: 'Experiment Failed', message: res.error || '' });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    await window.veilo.experiments.clearResults();
    setResults([]);
    addNotification({ type: 'info', title: 'Results Cleared', message: '' });
  };

  const handleExport = async (format: 'json' | 'html') => {
    const res = await window.veilo.experiments.exportReport(format);
    if (res.success && res.data) {
      const blob = new Blob([res.data], { type: res.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `veilo-report.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleExportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Veilo Experiment Report', 14, 16);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString()} · ${results.length} test(s)`, 14, 22);

    autoTable(doc, {
      startY: 28,
      head: [['Algorithm', 'Image', 'Payload', 'Encode (ms)', 'Decode (ms)', 'PSNR', 'SSIM', 'Storage (B/px)', 'Status']],
      body: results.slice(0, 200).map((r) => [
        r.algorithm,
        r.imageName || '—',
        formatSize(r.payloadSize),
        r.encodeTime?.toFixed(1) ?? '—',
        r.decodeTime?.toFixed(1) ?? '—',
        r.psnr?.toFixed(2) ?? '—',
        r.ssim?.toFixed(4) ?? '—',
        r.storageEfficiency?.toFixed(4) ?? '—',
        r.success ? 'OK' : 'Failed',
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [129, 140, 248] },
    });

    doc.save(`veilo-experiment-report-${Date.now()}.pdf`);
  };

  return (
    <div className="p-6 space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-tx-primary">Experiment Center</h1>
          <p className="text-sm text-tx-muted mt-0.5">Automated steganography testing across algorithms, image formats, and payload sizes</p>
        </div>
        {results.length > 0 && (
          <div className="flex items-center gap-2">
            <button onClick={handleExportPDF} className="btn-secondary text-xs">
              <FileText size={12} /> PDF Report
            </button>
            <button onClick={() => handleExport('html')} className="btn-secondary text-xs">
              <Download size={12} /> HTML Report
            </button>
            <button onClick={() => handleExport('json')} className="btn-secondary text-xs">
              <Download size={12} /> JSON
            </button>
            <button onClick={handleClear} className="btn-ghost text-xs text-red-400">
              <Trash2 size={12} /> Clear
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-5">
        {/* Config */}
        <div className="col-span-1 space-y-4">
          <div className="card space-y-4">
            <h2 className="text-sm font-semibold text-tx-primary flex items-center gap-2">
              <FlaskConical size={15} className="text-violet-400" /> Configuration
            </h2>

            <div>
              <label className="label">Experiment Name</label>
              <input
                className="input text-sm"
                value={experimentName}
                onChange={(e) => setExperimentName(e.target.value)}
                placeholder="Optional name..."
              />
            </div>

            <div>
              <label className="label">Carrier Image(s) <span className="text-tx-muted">— mix formats to test format impact</span></label>
              <button
                onClick={handlePickImages}
                className="w-full btn-secondary text-sm justify-start"
              >
                <Plus size={13} />
                Add image(s)...
              </button>
              {imagePaths.length > 0 && (
                <div className="mt-2 space-y-1">
                  {imagePaths.map((p) => (
                    <div key={p} className="flex items-center gap-2 p-1.5 rounded-lg bg-bg-surface border border-th-1">
                      <Image size={12} className="text-tx-muted flex-shrink-0" />
                      <span className="text-xs text-tx-primary truncate flex-1">{p.split('/').pop()}</span>
                      <button onClick={() => removeImage(p)} className="text-tx-muted hover:text-red-400">
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="label">Algorithms</label>
              <div className="space-y-1.5">
                {ALGORITHMS.map((alg) => (
                  <button
                    key={alg}
                    onClick={() => toggleAlgorithm(alg)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all border ${
                      selectedAlgorithms.includes(alg)
                        ? 'bg-violet-500/10 border-violet-500/30 text-violet-400'
                        : 'border-th-1 text-tx-muted hover:border-th-3'
                    }`}
                  >
                    <div className={`w-3 h-3 rounded-sm border ${selectedAlgorithms.includes(alg) ? 'bg-violet-500 border-violet-500' : 'border-th-3'}`} />
                    {alg.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label">Payload Sizes</label>
              <div className="flex flex-wrap gap-2">
                {PAYLOAD_SIZES.map((size) => (
                  <button
                    key={size}
                    onClick={() => togglePayload(size)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all border ${
                      selectedPayloads.includes(size)
                        ? 'bg-violet-500/10 border-violet-500/30 text-violet-400'
                        : 'border-th-1 text-tx-muted hover:border-th-3'
                    }`}
                  >
                    {formatSize(size)}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleRun}
              disabled={loading || imagePaths.length === 0 || selectedAlgorithms.length === 0}
              className="btn-primary w-full justify-center"
            >
              {loading ? (
                <><RefreshCw size={14} className="animate-spin" /> Running...</>
              ) : (
                <><Play size={14} /> Run Experiment</>
              )}
            </button>
          </div>
        </div>

        {/* Results table */}
        <div className="col-span-2">
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-tx-primary flex items-center gap-2">
                <BarChart2 size={15} className="text-violet-400" />
                Results
                {results.length > 0 && (
                  <span className="badge badge-violet">{results.length}</span>
                )}
              </h2>
            </div>

            {results.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <FlaskConical size={32} className="text-tx-muted mb-3" />
                <p className="text-tx-muted">No results yet</p>
                <p className="text-xs text-tx-muted mt-1">Run an experiment to see results here</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-th-1">
                      <th className="text-left py-2 px-2 text-tx-muted font-medium">Algorithm</th>
                      <th className="text-left py-2 px-2 text-tx-muted font-medium">Image / Format</th>
                      <th className="text-right py-2 px-2 text-tx-muted font-medium">Payload</th>
                      <th className="text-right py-2 px-2 text-tx-muted font-medium">Encode</th>
                      <th className="text-right py-2 px-2 text-tx-muted font-medium">Decode</th>
                      <th className="text-right py-2 px-2 text-tx-muted font-medium">PSNR</th>
                      <th className="text-right py-2 px-2 text-tx-muted font-medium">SSIM</th>
                      <th className="text-right py-2 px-2 text-tx-muted font-medium">B/px</th>
                      <th className="text-center py-2 px-2 text-tx-muted font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.slice(0, 50).map((r) => (
                      <tr key={r.id} className="border-b border-th-0 hover:bg-bg-hover/30">
                        <td className="py-2 px-2">
                          <span className="font-mono text-violet-400">{r.algorithm}</span>
                        </td>
                        <td className="py-2 px-2 text-tx-secondary">
                          {r.imageName || '—'} {r.imageFormat && <span className="badge badge-gray text-xs ml-1">{r.imageFormat.toUpperCase()}</span>}
                        </td>
                        <td className="py-2 px-2 text-right text-tx-secondary">{formatSize(r.payloadSize)}</td>
                        <td className="py-2 px-2 text-right text-tx-secondary">{r.encodeTime?.toFixed(0)}ms</td>
                        <td className="py-2 px-2 text-right text-tx-secondary">{r.decodeTime?.toFixed(0)}ms</td>
                        <td className="py-2 px-2 text-right text-tx-secondary">{r.psnr?.toFixed(1)}</td>
                        <td className="py-2 px-2 text-right text-tx-secondary">{r.ssim?.toFixed(4)}</td>
                        <td className="py-2 px-2 text-right text-tx-secondary">{r.storageEfficiency?.toFixed(4) ?? '—'}</td>
                        <td className="py-2 px-2 text-center">
                          <span className={r.success ? 'text-green-400' : 'text-red-400'}>
                            {r.success ? '✓' : '✗'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

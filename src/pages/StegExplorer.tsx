import React, { useState, useRef, useEffect } from 'react';
import { Scan, Image, RefreshCw, AlertCircle, CheckCircle, Info, Eye } from 'lucide-react';
import { useAppStore } from '../store/appStore';

interface AnalysisData {
  width: number;
  height: number;
  totalPixels: number;
  capacity: number;
  entropyR: number;
  entropyG: number;
  entropyB: number;
  histR: number[];
  histG: number[];
  histB: number[];
}

interface HeatmapData {
  heatmap: number[][];
  modifiedPixels: Array<{ x: number; y: number; intensity: number }>;
  width: number;
  height: number;
}

function formatSize(bytes: number): string {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function StegExplorer() {
  const { addNotification } = useAppStore();
  const [imagePath, setImagePath] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
  const [heatmap, setHeatmap] = useState<HeatmapData | null>(null);
  const [detected, setDetected] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const histCanvasR = useRef<HTMLCanvasElement>(null);
  const histCanvasG = useRef<HTMLCanvasElement>(null);
  const histCanvasB = useRef<HTMLCanvasElement>(null);
  const heatmapCanvas = useRef<HTMLCanvasElement>(null);

  const handlePickImage = async () => {
    const res = await window.veilo.steganography.pickCarriers();
    if (res.cancelled || !res.paths.length) return;
    setImagePath(res.paths[0]);
    setLoading(true);
    try {
      const [analysisRes, heatmapRes, detectRes] = await Promise.all([
        window.veilo.steganography.analyze(res.paths[0]),
        window.veilo.steganography.getHeatmap(res.paths[0]),
        window.veilo.steganography.detectPayload(res.paths[0]),
      ]);
      if (analysisRes.success) setAnalysis(analysisRes.analysis as AnalysisData);
      if (heatmapRes.success) setHeatmap(heatmapRes as unknown as HeatmapData);
      if (detectRes.success) setDetected(detectRes as unknown as Record<string, unknown>);
    } finally {
      setLoading(false);
    }
  };

  // Draw histograms
  useEffect(() => {
    if (!analysis) return;
    drawHistogram(histCanvasR.current, analysis.histR, '#ef4444');
    drawHistogram(histCanvasG.current, analysis.histG, '#22c55e');
    drawHistogram(histCanvasB.current, analysis.histB, '#3b82f6');
  }, [analysis]);

  // Draw heatmap
  useEffect(() => {
    if (!heatmap || !heatmapCanvas.current) return;
    const canvas = heatmapCanvas.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = heatmap.width;
    canvas.height = heatmap.height;
    const imageData = ctx.createImageData(heatmap.width, heatmap.height);
    for (let y = 0; y < heatmap.height; y++) {
      for (let x = 0; x < heatmap.width; x++) {
        const val = heatmap.heatmap[y]?.[x] || 0;
        const idx = (y * heatmap.width + x) * 4;
        // Heatmap: 0 = transparent, 1 = violet (#A78BFA)
        imageData.data[idx]     = Math.floor(val * 167); // R
        imageData.data[idx + 1] = Math.floor(val * 139); // G
        imageData.data[idx + 2] = Math.floor(val * 250); // B
        imageData.data[idx + 3] = Math.floor(val * 210); // A
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }, [heatmap]);

  function drawHistogram(canvas: HTMLCanvasElement | null, data: number[], color: string) {
    if (!canvas || !data) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const max = Math.max(...data, 1);
    const barW = w / 256;
    ctx.fillStyle = color + '80';
    for (let i = 0; i < 256; i++) {
      const barH = (data[i] / max) * h;
      ctx.fillRect(i * barW, h - barH, barW, barH);
    }
  }

  return (
    <div className="p-6 space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-tx-primary">Steg Explorer</h1>
        <p className="text-sm text-tx-muted mt-0.5">Analyze images for hidden payloads and steganographic artifacts</p>
      </div>

      {/* Image selector */}
      <div className="card">
        <div className="flex items-center gap-3">
          <button onClick={handlePickImage} className="btn-primary" disabled={loading}>
            {loading ? <RefreshCw size={14} className="animate-spin" /> : <Image size={14} />}
            {loading ? 'Analyzing...' : 'Load Image'}
          </button>
          {imagePath && (
            <p className="text-sm text-tx-muted font-mono truncate">{imagePath.split('/').pop()}</p>
          )}
        </div>
      </div>

      {analysis && (
        <div className="grid grid-cols-3 gap-5">
          {/* Payload detection */}
          <div className="card">
            <h2 className="text-sm font-semibold text-tx-primary mb-3 flex items-center gap-2">
              <Scan size={14} className="text-violet-400" /> Payload Detection
            </h2>
            {detected && (detected as { hasPayload?: boolean }).hasPayload ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-green-900/15 border border-green-800/30">
                  <CheckCircle size={14} className="text-green-400" />
                  <span className="text-xs text-green-300 font-medium">Payload Detected</span>
                </div>
                <div className="text-xs space-y-1.5 mt-2">
                  {(detected as { algorithm?: string }).algorithm && (
                    <div className="flex justify-between">
                      <span className="text-tx-muted">Algorithm</span>
                      <span className="text-violet-400 font-mono uppercase">{(detected as { algorithm?: string }).algorithm}</span>
                    </div>
                  )}
                  {(detected as { payloadSize?: number }).payloadSize && (
                    <div className="flex justify-between">
                      <span className="text-tx-muted">Size</span>
                      <span className="text-tx-primary">{formatSize((detected as { payloadSize?: number }).payloadSize!)}</span>
                    </div>
                  )}
                  {(detected as { isEncrypted?: boolean }).isEncrypted !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-tx-muted">Encrypted</span>
                      <span className={(detected as { isEncrypted?: boolean }).isEncrypted ? 'text-yellow-400' : 'text-green-400'}>
                        {(detected as { isEncrypted?: boolean }).isEncrypted ? 'Yes' : 'No'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-bg-surface border border-th-1">
                <Info size={14} className="text-tx-muted" />
                <span className="text-xs text-tx-muted">No payload detected</span>
              </div>
            )}
          </div>

          {/* Image info */}
          <div className="card">
            <h2 className="text-sm font-semibold text-tx-primary mb-3 flex items-center gap-2">
              <Eye size={14} className="text-violet-400" /> Image Properties
            </h2>
            <div className="text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-tx-muted">Dimensions</span>
                <span className="text-tx-primary">{analysis.width}×{analysis.height}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-tx-muted">Pixels</span>
                <span className="text-tx-primary">{(analysis.totalPixels / 1000).toFixed(0)}K</span>
              </div>
              <div className="flex justify-between">
                <span className="text-tx-muted">Capacity</span>
                <span className="text-tx-primary">{formatSize(analysis.capacity)}</span>
              </div>
            </div>
          </div>

          {/* Entropy */}
          <div className="card">
            <h2 className="text-sm font-semibold text-tx-primary mb-3">Channel Entropy</h2>
            <div className="space-y-2 text-xs">
              {(['R', 'G', 'B'] as const).map((ch) => {
                const entropy = ch === 'R' ? analysis.entropyR : ch === 'G' ? analysis.entropyG : analysis.entropyB;
                const color = ch === 'R' ? 'text-red-400' : ch === 'G' ? 'text-green-400' : 'text-blue-400';
                const barColor = ch === 'R' ? 'from-red-700 to-red-500' : ch === 'G' ? 'from-green-700 to-green-500' : 'from-blue-700 to-blue-500';
                return (
                  <div key={ch}>
                    <div className="flex justify-between mb-1">
                      <span className={color}>{ch}</span>
                      <span className="text-tx-secondary">{entropy.toFixed(3)} bits</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-bg-hover overflow-hidden">
                      <div className={`h-full rounded-full bg-gradient-to-r ${barColor}`} style={{ width: `${(entropy / 8) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
              <p className="text-tx-muted mt-2">High entropy (≈8) = more random, harder to detect modifications</p>
            </div>
          </div>
        </div>
      )}

      {/* Histograms */}
      {analysis && (
        <div className="card">
          <h2 className="text-sm font-semibold text-tx-primary mb-4">Channel Histograms</h2>
          <div className="grid grid-cols-3 gap-4">
            {(['R', 'G', 'B'] as const).map((ch) => {
              const label = ch === 'R' ? 'Red Channel' : ch === 'G' ? 'Green Channel' : 'Blue Channel';
              return (
                <div key={ch}>
                  <p className="text-xs text-tx-muted mb-2">{label}</p>
                  <canvas
                    ref={ch === 'R' ? histCanvasR : ch === 'G' ? histCanvasG : histCanvasB}
                    width={256}
                    height={80}
                    className="w-full rounded-lg bg-bg-surface border border-th-1"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Heatmap */}
      {heatmap && (
        <div className="card">
          <h2 className="text-sm font-semibold text-tx-primary mb-2">LSB Heatmap (100×100 sample)</h2>
          <p className="text-xs text-tx-muted mb-3">
            Gold pixels indicate LSB modifications. Uniform distribution suggests steganographic content.
          </p>
          <div className="flex items-center gap-3">
            <canvas
              ref={heatmapCanvas}
              className="rounded-lg border border-th-1"
              style={{ imageRendering: 'pixelated', width: '200px', height: '200px' }}
            />
            <div className="text-xs text-tx-muted space-y-1">
              <p>• Bright violet = modified LSB</p>
              <p>• Transparent = unmodified</p>
              <p>• Clustered = sequential</p>
              <p>• Scattered = random LSB</p>
              <p className="mt-3 text-tx-muted">
                Modified pixels: {heatmap.modifiedPixels?.length || 0} / {heatmap.width * heatmap.height}
              </p>
            </div>
          </div>
        </div>
      )}

      {!imagePath && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Scan size={40} className="text-tx-muted mb-3" />
          <p className="text-tx-secondary font-medium">No image loaded</p>
          <p className="text-sm text-tx-muted mt-1">Load an image to analyze for steganographic content</p>
        </div>
      )}
    </div>
  );
}

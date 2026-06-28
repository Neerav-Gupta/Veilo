import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  RotateCcw, Image, Key, CheckCircle, AlertCircle, FolderOpen, RefreshCw, File,
  Search, FolderSearch, ImagePlus,
} from 'lucide-react';
import { useAppStore } from '../store/appStore';
import type { Project } from '../types';

type Step = 'select' | 'detect' | 'decrypt' | 'restore' | 'done';
type SourceTab = 'image' | 'project';

interface DetectedInfo {
  hasPayload: boolean;
  algorithm?: string;
  payloadSize?: number;
  isEncrypted?: boolean;
  projectName?: string;
  fileCount?: number;
  createdAt?: string;
  isMultiPart?: boolean;
  groupId?: string;
  partIndex?: number;
  totalParts?: number;
}

interface RestoredFile {
  name: string;
  path: string;
  size: number;
  hashMatch: boolean;
}

function formatSize(bytes: number): string {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function Restore() {
  const location = useLocation();
  const { addNotification, projects } = useAppStore();
  const [sourceTab, setSourceTab] = useState<SourceTab>('image');
  const [projectSearch, setProjectSearch] = useState('');
  const [step, setStep] = useState<Step>('select');
  const [imagePath, setImagePath] = useState('');
  const [sourceLabel, setSourceLabel] = useState('');
  const [detected, setDetected] = useState<DetectedInfo | null>(null);
  const [password, setPassword] = useState('');
  const [algorithm, setAlgorithm] = useState('lsb');
  const [loading, setLoading] = useState(false);
  const [restoredFiles, setRestoredFiles] = useState<RestoredFile[]>([]);
  const [outputDir, setOutputDir] = useState('');
  const [decodeTime, setDecodeTime] = useState(0);
  const [meta, setMeta] = useState<Record<string, unknown> | null>(null);
  const [collectedImages, setCollectedImages] = useState<string[]>([]);
  const [multiPartError, setMultiPartError] = useState('');

  // Projects that have at least one encoded carrier
  const encodableProjects = useMemo(
    () => projects.filter(p => p.carriers.some(c => c.usedCapacity > 0)),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    if (!projectSearch.trim()) return encodableProjects;
    const q = projectSearch.toLowerCase();
    return encodableProjects.filter(p =>
      p.name.toLowerCase().includes(q) || (p.tags || []).some(t => t.toLowerCase().includes(q))
    );
  }, [encodableProjects, projectSearch]);

  const detectFromPath = async (path: string, label: string) => {
    setImagePath(path);
    setSourceLabel(label);
    setStep('detect');
    setLoading(true);
    try {
      const detect = await window.veilo.steganography.detectPayload(path);
      setDetected(detect);
      if (detect.hasPayload) setAlgorithm(detect.algorithm || 'lsb');
      if (detect.isMultiPart) setCollectedImages([path]);
    } finally {
      setLoading(false);
    }
  };

  const handleAddMoreImages = async () => {
    const res = await window.veilo.steganography.pickCarriers();
    if (res.cancelled || !res.paths.length) return;
    setCollectedImages((prev) => {
      const merged = [...prev];
      for (const p of res.paths) if (!merged.includes(p)) merged.push(p);
      return merged;
    });
    setMultiPartError('');
  };

  // Deep-link from a project's "Restore This Project" button
  useEffect(() => {
    const state = location.state as { projectId?: string; carrierId?: string } | null;
    if (!state?.projectId) return;
    const project = projects.find(p => p.id === state.projectId);
    if (!project) return;
    setSourceTab('project');
    const carrier = state.carrierId
      ? project.carriers.find(c => c.id === state.carrierId)
      : project.carriers.find(c => c.usedCapacity > 0);
    if (carrier?.outputPath) {
      detectFromPath(carrier.outputPath, `${project.name} · ${carrier.name}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePickImage = async () => {
    const res = await window.veilo.steganography.pickCarriers();
    if (res.cancelled || !res.paths.length) return;
    detectFromPath(res.paths[0], res.paths[0].split('/').pop() || res.paths[0]);
  };

  const handleSelectProjectCarrier = (project: Project, carrierId: string) => {
    const carrier = project.carriers.find(c => c.id === carrierId);
    if (!carrier?.outputPath) return;
    detectFromPath(carrier.outputPath, `${project.name} · ${carrier.name}`);
  };

  const handleDecode = async () => {
    if (!imagePath) return;
    setLoading(true);
    setMultiPartError('');
    try {
      if (detected?.isMultiPart) {
        const res = await window.veilo.steganography.decodeSplit({
          imagePaths: collectedImages,
          password: password || undefined,
          algorithm,
        });
        if (res.success) {
          setRestoredFiles((res.files as RestoredFile[]) || []);
          setOutputDir(res.outputDir || '');
          setDecodeTime(res.decodeTime || 0);
          setMeta(res.meta as Record<string, unknown> || null);
          setStep('done');
          addNotification({
            type: 'success',
            title: 'Recovery Complete',
            message: `Reconstructed from ${res.totalParts} image(s) — restored ${(res.files as RestoredFile[])?.length || 0} file(s)`,
          });
        } else {
          setMultiPartError(res.error || 'Decode failed');
          addNotification({ type: 'error', title: 'Decode Failed', message: res.error || 'Check that all required images are selected' });
        }
        return;
      }

      const res = await window.veilo.steganography.decode({
        imagePath,
        password: password || undefined,
        algorithm,
      });
      if (res.success) {
        setRestoredFiles((res.files as RestoredFile[]) || []);
        setOutputDir(res.outputDir || '');
        setDecodeTime(res.decodeTime || 0);
        setMeta(res.meta as Record<string, unknown> || null);
        setStep('done');
        addNotification({
          type: 'success',
          title: 'Recovery Complete',
          message: `Restored ${(res.files as RestoredFile[])?.length || 0} file(s)`,
        });
      } else {
        addNotification({ type: 'error', title: 'Decode Failed', message: res.error || 'Check password and algorithm' });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOpenFolder = () => {
    if (outputDir) window.veilo.shell.openFile(outputDir);
  };

  const reset = () => {
    setStep('select');
    setImagePath('');
    setSourceLabel('');
    setDetected(null);
    setPassword('');
    setRestoredFiles([]);
    setOutputDir('');
    setMeta(null);
    setCollectedImages([]);
    setMultiPartError('');
  };

  return (
    <div className="p-6 space-y-5 animate-fade-in max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-tx-primary">Restore</h1>
        <p className="text-sm text-tx-muted mt-0.5">Extract and recover files from a steganographic image</p>
      </div>

      {/* Step: Select source */}
      {step === 'select' && (
        <div className="card space-y-4">
          {/* Source tabs */}
          <div className="flex items-center gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-2)', width: 'fit-content' }}>
            {([
              { id: 'image' as SourceTab, label: 'From Image', icon: ImagePlus },
              { id: 'project' as SourceTab, label: 'From Project', icon: FolderSearch },
            ]).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setSourceTab(id)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: sourceTab === id ? 'rgba(129,140,248,0.14)' : 'transparent',
                  color: sourceTab === id ? '#A78BFA' : 'var(--tx-muted)',
                }}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>

          {sourceTab === 'image' ? (
            <>
              <h2 className="font-semibold text-tx-primary">Select Image</h2>
              <p className="text-sm text-tx-muted">Load a PNG image that contains a hidden Veilo payload.</p>
              <div
                onClick={handlePickImage}
                className="border-2 border-dashed border-th-1 rounded-xl p-12 text-center cursor-pointer hover:border-violet-500/30 transition-all group"
              >
                <Image size={32} className="text-tx-muted group-hover:text-violet-400 mx-auto mb-3 transition-colors" />
                <p className="text-tx-secondary font-medium group-hover:text-tx-primary">Click to select PNG image</p>
                <p className="text-xs text-tx-muted mt-1">Must be a PNG file encoded with Veilo</p>
              </div>
            </>
          ) : (
            <>
              <h2 className="font-semibold text-tx-primary">Select from a Project</h2>
              <p className="text-sm text-tx-muted">Choose an encoded carrier image from one of your projects.</p>

              <div className="relative">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--tx-muted)' }} />
                <input
                  className="input pl-10"
                  value={projectSearch}
                  onChange={e => setProjectSearch(e.target.value)}
                  placeholder="Search projects or tags..."
                />
              </div>

              {filteredProjects.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <FolderOpen size={28} style={{ color: 'var(--bg-hover)', marginBottom: 8 }} />
                  <p className="text-sm text-tx-secondary">No encoded projects found</p>
                  <p className="text-xs mt-1 text-tx-muted">Encode a project first to restore it from here.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {filteredProjects.map(project => (
                    <div key={project.id} className="rounded-xl p-3" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-1)' }}>
                      <div className="flex items-center gap-2 mb-2">
                        <FolderOpen size={14} style={{ color: '#A78BFA' }} />
                        <p className="text-sm font-medium text-tx-primary">{project.name}</p>
                        {(project.tags || []).slice(0, 2).map(tag => (
                          <span key={tag} className="badge" style={{ background: 'rgba(96,165,250,0.12)', color: '#60A5FA', border: '1px solid rgba(96,165,250,0.2)' }}>
                            {tag}
                          </span>
                        ))}
                      </div>
                      <div className="space-y-1.5">
                        {project.carriers.filter(c => c.usedCapacity > 0).map(carrier => (
                          <button
                            key={carrier.id}
                            onClick={() => handleSelectProjectCarrier(project, carrier.id)}
                            className="w-full flex items-center gap-2.5 p-2 rounded-lg text-left transition-all"
                            style={{ background: 'var(--bg-card)', border: '1px solid var(--border-1)' }}
                            onMouseEnter={e => (e.currentTarget.style.borderColor = 'rgba(167,139,250,0.4)')}
                            onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border-1)')}
                          >
                            <Image size={13} style={{ color: 'var(--tx-muted)' }} />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-tx-primary truncate">{carrier.name}</p>
                              <p className="text-xs text-tx-muted">{carrier.width}×{carrier.height} · {formatSize(carrier.usedCapacity)} used</p>
                            </div>
                            <span className="badge badge-green">Encoded</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Step: Detect */}
      {step === 'detect' && (
        <div className="card space-y-4">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold text-tx-primary">Payload Detection</h2>
            {loading && <RefreshCw size={14} className="text-violet-400 animate-spin" />}
          </div>

          <div className="p-3 rounded-xl bg-bg-surface border border-th-1">
            <p className="text-xs text-tx-muted mb-1">Source</p>
            <p className="text-sm text-tx-primary font-mono truncate">{sourceLabel || imagePath}</p>
          </div>

          {!loading && detected && (
            <>
              {detected.hasPayload ? (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-green-900/15 border border-green-800/30">
                  <CheckCircle size={18} className="text-green-400 flex-shrink-0 mt-0.5" />
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-green-300">Payload Detected!</p>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      {detected.projectName && (
                        <div>
                          <span className="text-tx-muted">Project: </span>
                          <span className="text-tx-primary">{detected.projectName}</span>
                        </div>
                      )}
                      {detected.fileCount !== undefined && (
                        <div>
                          <span className="text-tx-muted">Files: </span>
                          <span className="text-tx-primary">{detected.fileCount}</span>
                        </div>
                      )}
                      {detected.payloadSize && (
                        <div>
                          <span className="text-tx-muted">Payload: </span>
                          <span className="text-tx-primary">{formatSize(detected.payloadSize)}</span>
                        </div>
                      )}
                      {detected.algorithm && (
                        <div>
                          <span className="text-tx-muted">Algorithm: </span>
                          <span className="text-tx-primary uppercase">{detected.algorithm}</span>
                        </div>
                      )}
                    </div>
                    {detected.isEncrypted && (
                      <div className="flex items-center gap-1.5 text-xs text-yellow-400">
                        <Key size={12} /> Payload is encrypted — enter password below
                      </div>
                    )}
                    {detected.isMultiPart && (
                      <div className="flex items-center gap-1.5 text-xs text-violet-400">
                        <ImagePlus size={12} /> This backup is split across {detected.totalParts} image(s) — select the remaining images below
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-red-900/15 border border-red-800/30">
                  <AlertCircle size={16} className="text-red-400" />
                  <p className="text-sm text-red-300">No payload detected in this image. It may use a different algorithm.</p>
                </div>
              )}

              {detected.isMultiPart && (
                <div className="p-3 rounded-xl bg-bg-surface border border-th-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-tx-muted font-medium">
                      Collected {collectedImages.length} of {detected.totalParts} required image(s)
                    </p>
                    <button onClick={handleAddMoreImages} className="btn-secondary text-xs px-2.5 py-1">
                      <ImagePlus size={12} /> Add Image(s)
                    </button>
                  </div>
                  <div className="space-y-1">
                    {collectedImages.map((p, i) => (
                      <div key={p} className="flex items-center gap-2 p-1.5 rounded-lg bg-bg-card">
                        <Image size={12} className="text-tx-muted flex-shrink-0" />
                        <span className="text-xs text-tx-primary truncate flex-1">{p.split('/').pop()}</span>
                        <span className="text-xs text-tx-muted">#{i + 1}</span>
                      </div>
                    ))}
                  </div>
                  {multiPartError && (
                    <p className="text-xs text-red-400">{multiPartError}</p>
                  )}
                </div>
              )}

              <div>
                <label className="label">Algorithm</label>
                <select className="input" value={algorithm} onChange={(e) => setAlgorithm(e.target.value)}>
                  <option value="lsb">LSB Sequential</option>
                  <option value="lsb-random">LSB Randomized</option>
                  <option value="lsb-edge">LSB Edge-based</option>
                  <option value="dct">DCT Embedding</option>
                  <option value="dwt">DWT Embedding</option>
                </select>
              </div>

              <div>
                <label className="label">
                  Decryption Password <span className="text-tx-muted">(if encrypted)</span>
                </label>
                <input
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank if not encrypted..."
                />
              </div>

              <div className="flex gap-3 justify-between">
                <button onClick={reset} className="btn-secondary">← Choose Different Source</button>
                <button
                  onClick={handleDecode}
                  disabled={loading || (detected.isMultiPart && collectedImages.length < (detected.totalParts || 1))}
                  className="btn-primary"
                >
                  {loading ? (
                    <><RefreshCw size={14} className="animate-spin" /> Decoding...</>
                  ) : (
                    <><RotateCcw size={14} /> Extract & Restore</>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Step: Done */}
      {step === 'done' && (
        <div className="space-y-4">
          <div className="card">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-green-900/30 flex items-center justify-center">
                <CheckCircle size={20} className="text-green-400" />
              </div>
              <div>
                <h2 className="font-semibold text-tx-primary">Recovery Successful</h2>
                <p className="text-xs text-tx-muted">Decoded in {decodeTime}ms</p>
              </div>
            </div>

            {meta && (
              <div className="grid grid-cols-2 gap-2 mb-4 text-xs">
                {(meta as { projectName?: string }).projectName && (
                  <div className="p-2.5 rounded-lg bg-bg-surface">
                    <span className="text-tx-muted">Project</span>
                    <p className="text-tx-primary font-medium">{(meta as { projectName?: string }).projectName}</p>
                  </div>
                )}
                <div className="p-2.5 rounded-lg bg-bg-surface">
                  <span className="text-tx-muted">Files Restored</span>
                  <p className="text-tx-primary font-medium">{restoredFiles.length}</p>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {restoredFiles.map((file, i) => (
                <div key={i} className="flex items-center gap-3 p-2.5 rounded-lg bg-bg-surface">
                  <File size={14} className="text-tx-muted flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-tx-primary truncate">{file.name}</p>
                    <p className="text-xs text-tx-muted">{formatSize(file.size)}</p>
                  </div>
                  <div className={`flex items-center gap-1 text-xs ${file.hashMatch ? 'text-green-400' : 'text-yellow-400'}`}>
                    <CheckCircle size={12} />
                    {file.hashMatch ? 'Verified' : 'Unverified'}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-3 mt-4">
              <button onClick={handleOpenFolder} className="btn-secondary flex-1 justify-center">
                <FolderOpen size={14} /> Open Output Folder
              </button>
              <button onClick={reset} className="btn-primary flex-1 justify-center">
                <RotateCcw size={14} /> Restore Another
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

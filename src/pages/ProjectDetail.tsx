import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Plus, Trash2, Image, File, Lock, Unlock,
  Upload, CheckCircle, AlertCircle, Download, Eye, RefreshCw,
  ShieldCheck, MoreVertical, FileJson, FileText, Settings2, XCircle,
} from 'lucide-react';
import { useAppStore } from '../store/appStore';
import ProgressBar from '../components/ui/ProgressBar';
import Modal from '../components/ui/Modal';
import type { Project, ProjectFile, CarrierImage } from '../types';

const SUPPORTED_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'tif', 'gif'];

function formatSize(bytes: number): string {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { projects, updateProject, addNotification } = useAppStore();
  const [project, setProject] = useState<Project | null>(null);
  const [encodeOpen, setEncodeOpen] = useState(false);
  const [encodePassword, setEncodePassword] = useState('');
  const [selectedCarrier, setSelectedCarrier] = useState('');
  const [algorithm, setAlgorithm] = useState('lsb');
  const [encoding, setEncoding] = useState(false);
  const [encodeResult, setEncodeResult] = useState<{
    outputPath: string; psnr: number; ssim: number; encodeTime: number; usagePercent: number;
    originalSize?: number; compressedSize?: number; compressionRatio?: number; bytesSaved?: number;
  } | null>(null);
  const [capacityAnalysis, setCapacityAnalysis] = useState<Record<string, unknown> | null>(null);
  const [filesDragOver, setFilesDragOver] = useState(false);
  const [carriersDragOver, setCarriersDragOver] = useState(false);
  const [deleteCarrierTarget, setDeleteCarrierTarget] = useState<CarrierImage | null>(null);
  const [deletingCarrier, setDeletingCarrier] = useState(false);
  const [verifyTarget, setVerifyTarget] = useState<CarrierImage | null>(null);
  const [verifyPassword, setVerifyPassword] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{
    payloadIntact?: boolean; fileCount?: number; matchedCount?: number; corruptedCount?: number;
    files?: Array<{ name: string; size: number; expectedHash: string; actualHash: string; hashMatch: boolean; corrupted: boolean }>;
    error?: string;
  } | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [splitMode, setSplitMode] = useState(false);
  const [splitPlan, setSplitPlan] = useState<{
    originalSize: number; compressedSize: number; finalPayloadSize: number; compressionRatio: number;
    bytesSaved: number; requiredImages: number; fits: boolean; totalAvailableAcrossPool: number;
    selectedCarriers: Array<{ id: string; name: string; capacity: number }>;
  } | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [splitResult, setSplitResult] = useState<{
    groupId: string; totalParts: number; compressionRatio: number; bytesSaved: number;
    parts: Array<{ carrierId: string; name: string; psnr: number; ssim: number; encodedSize: number }>;
  } | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const p = projects.find((p) => p.id === id);
    if (p) setProject(p);
    else if (id && window.veilo) {
      window.veilo.projects.get(id).then((res) => {
        if (res.success && res.project) setProject(res.project as Project);
      });
    }
  }, [id, projects]);

  useEffect(() => {
    if (selectedCarrier && project) {
      const carrier = project.carriers.find((c) => c.id === selectedCarrier);
      if (carrier) {
        const payloadEstimate = project.totalSize * 1.5; // rough estimate after compression
        window.veilo.steganography.getCapacity(carrier.path, payloadEstimate).then((res) => {
          if (res.success) setCapacityAnalysis(res.analysis as Record<string, unknown>);
        });
      }
    }
  }, [selectedCarrier, project]);

  useEffect(() => {
    if (!splitMode || !id || !encodeOpen) return;
    setPlanLoading(true);
    const t = setTimeout(() => {
      window.veilo.steganography.planSplit({ projectId: id, password: encodePassword || undefined }).then((res) => {
        if (res.success) {
          setSplitPlan({
            originalSize: res.originalSize!, compressedSize: res.compressedSize!, finalPayloadSize: res.finalPayloadSize!,
            compressionRatio: res.compressionRatio!, bytesSaved: res.bytesSaved!, requiredImages: res.requiredImages!,
            fits: res.fits!, totalAvailableAcrossPool: res.totalAvailableAcrossPool!, selectedCarriers: res.selectedCarriers!,
          });
        } else {
          setSplitPlan(null);
        }
        setPlanLoading(false);
      });
    }, 250);
    return () => clearTimeout(t);
  }, [splitMode, id, encodeOpen, encodePassword, project]);

  const handleAddFiles = async () => {
    const res = await window.veilo.files.pickFiles();
    if (res.cancelled || !res.paths.length || !id) return;

    const addRes = await window.veilo.files.add(id, res.paths);
    if (addRes.success) {
      addNotification({ type: 'success', title: 'Files Added', message: `Added ${res.paths.length} file(s).` });
      const updated = await window.veilo.projects.get(id);
      if (updated.success && updated.project) {
        const proj = updated.project as Project;
        setProject(proj);
        updateProject(proj);
      }
    }
  };

  const handleRemoveFile = async (fileId: string) => {
    if (!id) return;
    const res = await window.veilo.files.remove(id, fileId);
    if (res.success) {
      addNotification({ type: 'success', title: 'File Removed', message: '' });
      const updated = await window.veilo.projects.get(id);
      if (updated.success && updated.project) {
        const proj = updated.project as Project;
        setProject(proj);
        updateProject(proj);
      }
    }
  };

  const handleAddCarrier = async () => {
    const res = await window.veilo.steganography.pickCarriers();
    if (res.cancelled || !res.paths.length || !id) return;

    const addRes = await window.veilo.steganography.addCarrier(id, res.paths);
    if (addRes.success) {
      const count = (addRes.carriers as unknown[])?.length || 0;
      const skipped = (addRes.skipped as string[]) || [];
      addNotification({
        type: skipped.length ? 'warning' : 'success',
        title: 'Carrier Added',
        message: skipped.length
          ? `${count} converted to PNG. Skipped unsupported: ${skipped.join(', ')}`
          : `${count} carrier image(s) converted to PNG and added.`,
      });
      const updated = await window.veilo.projects.get(id);
      if (updated.success && updated.project) {
        const proj = updated.project as Project;
        setProject(proj);
        updateProject(proj);
      }
    } else {
      addNotification({ type: 'error', title: 'Error', message: addRes.error || 'Failed to add carrier' });
    }
  };

  const extractDroppedPaths = (e: React.DragEvent): string[] => {
    const files = Array.from(e.dataTransfer.files || []);
    return files
      .map((f) => (f as unknown as { path?: string }).path)
      .filter((p): p is string => !!p);
  };

  const handleFilesDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setFilesDragOver(false);
    const paths = extractDroppedPaths(e);
    if (!paths.length || !id) return;

    const addRes = await window.veilo.files.add(id, paths);
    if (addRes.success) {
      addNotification({ type: 'success', title: 'Files Added', message: `Added ${paths.length} file(s).` });
      const updated = await window.veilo.projects.get(id);
      if (updated.success && updated.project) {
        const proj = updated.project as Project;
        setProject(proj);
        updateProject(proj);
      }
    } else {
      addNotification({ type: 'error', title: 'Error', message: addRes.error || 'Failed to add files' });
    }
  };

  const handleCarriersDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCarriersDragOver(false);
    const paths = extractDroppedPaths(e).filter((p) => SUPPORTED_IMAGE_EXTENSIONS.some(ext => p.toLowerCase().endsWith(`.${ext}`)));
    if (!paths.length || !id) {
      if (id) addNotification({ type: 'error', title: 'Unsupported Format', message: 'Supported: PNG, JPG, BMP, TIFF, GIF — they will be converted to PNG.' });
      return;
    }

    const addRes = await window.veilo.steganography.addCarrier(id, paths);
    if (addRes.success) {
      const count = (addRes.carriers as unknown[])?.length || 0;
      const skipped = (addRes.skipped as string[]) || [];
      addNotification({
        type: skipped.length ? 'warning' : 'success',
        title: 'Carrier Added',
        message: skipped.length
          ? `${count} converted to PNG. Skipped unsupported: ${skipped.join(', ')}`
          : `${count} carrier image(s) converted to PNG and added.`,
      });
      const updated = await window.veilo.projects.get(id);
      if (updated.success && updated.project) {
        const proj = updated.project as Project;
        setProject(proj);
        updateProject(proj);
      }
    } else {
      addNotification({ type: 'error', title: 'Error', message: addRes.error || 'Failed to add carrier' });
    }
  };

  const handleEncode = async () => {
    if (!id || !selectedCarrier || !project) return;
    setEncoding(true);
    try {
      const res = await window.veilo.steganography.encode({
        projectId: id,
        carrierId: selectedCarrier,
        password: encodePassword || undefined,
        algorithm,
        compress: true,
      });
      if (res.success) {
        setEncodeResult({
          outputPath: res.outputPath!,
          psnr: res.psnr!,
          ssim: res.ssim!,
          encodeTime: res.encodeTime!,
          usagePercent: res.usagePercent!,
          originalSize: res.originalSize,
          compressedSize: res.compressedSize,
          compressionRatio: res.compressionRatio,
          bytesSaved: res.bytesSaved,
        });
        addNotification({ type: 'success', title: 'Encoded!', message: `PSNR: ${res.psnr?.toFixed(2)} dB · SSIM: ${res.ssim?.toFixed(4)}` });
        const updated = await window.veilo.projects.get(id);
        if (updated.success && updated.project) {
          const proj = updated.project as Project;
          setProject(proj);
          updateProject(proj);
        }
      } else {
        addNotification({ type: 'error', title: 'Encoding Failed', message: res.error || '' });
      }
    } finally {
      setEncoding(false);
    }
  };

  const handleEncodeSplit = async () => {
    if (!id) return;
    setEncoding(true);
    try {
      const res = await window.veilo.steganography.encodeSplit({
        projectId: id,
        algorithm,
        password: encodePassword || undefined,
      });
      if (res.success) {
        setSplitResult({
          groupId: res.groupId!, totalParts: res.totalParts!, compressionRatio: res.compressionRatio!,
          bytesSaved: res.bytesSaved!, parts: res.parts!,
        });
        addNotification({
          type: 'success',
          title: 'Split Across Images',
          message: `Backup split across ${res.totalParts} image(s). Keep all of them together to restore.`,
        });
        const updated = await window.veilo.projects.get(id);
        if (updated.success && updated.project) {
          const proj = updated.project as Project;
          setProject(proj);
          updateProject(proj);
        }
      } else {
        addNotification({ type: 'error', title: 'Split Encoding Failed', message: res.error || '' });
      }
    } finally {
      setEncoding(false);
    }
  };

  const handleExportImage = async (carrierId: string) => {
    if (!id) return;
    const res = await window.veilo.steganography.saveEncodedImage(id, carrierId);
    if (res.success) {
      addNotification({ type: 'success', title: 'Exported', message: `Saved to ${res.path}` });
    } else {
      addNotification({ type: 'error', title: 'Export Failed', message: res.error || '' });
    }
  };

  const handleDeleteCarrier = async () => {
    if (!id || !deleteCarrierTarget) return;
    setDeletingCarrier(true);
    try {
      const res = await window.veilo.steganography.removeCarrier(id, deleteCarrierTarget.id);
      if (res.success) {
        addNotification({ type: 'success', title: 'Carrier Removed', message: `${deleteCarrierTarget.name} was deleted.` });
        const updated = await window.veilo.projects.get(id);
        if (updated.success && updated.project) {
          const proj = updated.project as Project;
          setProject(proj);
          updateProject(proj);
        }
        setDeleteCarrierTarget(null);
      } else {
        addNotification({ type: 'error', title: 'Delete Failed', message: res.error || '' });
      }
    } finally {
      setDeletingCarrier(false);
    }
  };

  const handleVerifyCarrier = async () => {
    if (!id || !verifyTarget) return;
    setVerifying(true);
    setVerifyResult(null);
    try {
      const res = await window.veilo.steganography.verifyCarrier({
        projectId: id,
        carrierId: verifyTarget.id,
        password: verifyPassword || undefined,
      });
      if (res.success) {
        setVerifyResult({
          payloadIntact: res.payloadIntact,
          fileCount: res.fileCount,
          matchedCount: res.matchedCount,
          corruptedCount: res.corruptedCount,
          files: res.files,
        });
        if (res.payloadIntact && !res.corruptedCount) {
          addNotification({ type: 'success', title: 'Integrity Verified', message: 'All file hashes matched — no corruption detected.' });
        } else if (res.corruptedCount) {
          addNotification({ type: 'warning', title: 'Corruption Detected', message: `${res.corruptedCount} file(s) failed hash verification.` });
        }
      } else {
        setVerifyResult({ error: res.error });
        addNotification({ type: 'error', title: 'Verification Failed', message: res.error || '' });
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleExportMetadata = async () => {
    if (!id || !project) return;
    setExportMenuOpen(false);
    const res = await window.veilo.projects.export(id);
    if (res.success && res.report) {
      downloadFile(JSON.stringify(res.report, null, 2), `${project.name}-metadata.json`, 'application/json');
      addNotification({ type: 'success', title: 'Metadata Exported', message: 'Project metadata saved as JSON.' });
    } else {
      addNotification({ type: 'error', title: 'Export Failed', message: 'Could not export metadata.' });
    }
  };

  const handleExportBackupReport = async () => {
    if (!id || !project) return;
    setExportMenuOpen(false);
    const res = await window.veilo.projects.exportReport(id);
    if (res.success && res.html) {
      downloadFile(res.html, `${project.name}-backup-report.html`, 'text/html');
      addNotification({ type: 'success', title: 'Report Exported', message: 'Backup report saved as HTML.' });
    } else {
      addNotification({ type: 'error', title: 'Export Failed', message: res.error || 'Could not export report.' });
    }
  };

  const handleSaveProjectConfig = async () => {
    if (!id || !project) return;
    setExportMenuOpen(false);
    const res = await window.veilo.projects.saveConfig(id);
    if (res.success && res.config) {
      downloadFile(JSON.stringify(res.config, null, 2), `${project.name}.veilo-config.json`, 'application/json');
      addNotification({ type: 'success', title: 'Configuration Saved', message: 'Reusable project config saved.' });
    } else {
      addNotification({ type: 'error', title: 'Export Failed', message: res.error || 'Could not save configuration.' });
    }
  };

  if (!project) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-tx-muted">Project not found</p>
          <button onClick={() => navigate('/projects')} className="btn-secondary mt-3">
            <ArrowLeft size={15} /> Back to Projects
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/projects')} className="btn-ghost p-2">
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-tx-primary">{project.name}</h1>
            <span className={`badge ${
              project.status === 'encoded' ? 'badge-green' :
              project.status === 'archived' ? 'badge-gray' : 'badge-violet'
            }`}>
              {project.status}
            </span>
          </div>
          {project.description && (
            <p className="text-sm text-tx-muted mt-0.5">{project.description}</p>
          )}
        </div>
        {project.carriers.some(c => c.usedCapacity > 0) && (
          <button
            onClick={() => navigate('/restore', { state: { projectId: project.id } })}
            className="btn-secondary"
          >
            <Unlock size={15} />
            Restore This Project
          </button>
        )}
        <div className="relative" ref={exportMenuRef}>
          <button onClick={() => setExportMenuOpen((v) => !v)} className="btn-ghost p-2" title="Export">
            <MoreVertical size={16} />
          </button>
          {exportMenuOpen && (
            <div className="absolute right-0 top-full mt-1 w-56 rounded-xl bg-bg-surface border border-th-1 shadow-xl z-50 overflow-hidden py-1">
              <button onClick={handleExportMetadata} className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-tx-secondary hover:bg-bg-hover hover:text-tx-primary text-left">
                <FileJson size={14} /> Export Metadata (JSON)
              </button>
              <button onClick={handleExportBackupReport} className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-tx-secondary hover:bg-bg-hover hover:text-tx-primary text-left">
                <FileText size={14} /> Export Backup Report (HTML)
              </button>
              <button onClick={handleSaveProjectConfig} className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-tx-secondary hover:bg-bg-hover hover:text-tx-primary text-left">
                <Settings2 size={14} /> Save Project Configuration
              </button>
            </div>
          )}
        </div>
        <button onClick={() => setEncodeOpen(true)} className="btn-primary" disabled={project.files.length === 0 || project.carriers.length === 0}>
          <Lock size={15} />
          Encode & Hide
        </button>
      </div>

      <div className="grid grid-cols-3 gap-5">
        {/* Files */}
        <div className="col-span-2 space-y-4">
          <div
            className="card"
            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setFilesDragOver(true); }}
            onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setFilesDragOver(false); }}
            onDrop={handleFilesDrop}
            style={filesDragOver ? { boxShadow: 'inset 0 0 0 2px rgba(167,139,250,0.5)', background: 'rgba(129,140,248,0.04)' } : undefined}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-tx-primary">Files</h2>
                <p className="text-xs text-tx-muted">{project.files.length} files · {formatSize(project.totalSize)}</p>
              </div>
              <button onClick={handleAddFiles} className="btn-secondary text-xs px-3 py-1.5">
                <Plus size={13} /> Add Files
              </button>
            </div>

            {project.files.length === 0 ? (
              <div
                onClick={handleAddFiles}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setFilesDragOver(true); }}
                onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setFilesDragOver(false); }}
                onDrop={handleFilesDrop}
                className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all group"
                style={{
                  borderColor: filesDragOver ? 'rgba(167,139,250,0.6)' : 'var(--border-3)',
                  background: filesDragOver ? 'rgba(129,140,248,0.06)' : 'transparent',
                }}
              >
                <Upload size={24} className="text-tx-muted group-hover:text-violet-400 mx-auto mb-2 transition-colors"
                  style={{ color: filesDragOver ? '#A78BFA' : undefined }} />
                <p className="text-sm transition-colors"
                  style={{ color: filesDragOver ? '#A78BFA' : undefined }}>
                  {filesDragOver ? 'Release to add files' : 'Drop files here or click to add'}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {project.files.map((file: ProjectFile) => (
                  <div key={file.id} className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-bg-hover group">
                    <div className="w-8 h-8 rounded-lg bg-bg-hover flex items-center justify-center flex-shrink-0">
                      <File size={14} className="text-tx-muted" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-tx-primary truncate">{file.name}</p>
                      <p className="text-xs text-tx-muted">{formatSize(file.size)} · .{file.type}</p>
                    </div>
                    {file.hash && (
                      <span className="text-xs text-green-500 font-mono opacity-0 group-hover:opacity-100">
                        SHA256 ✓
                      </span>
                    )}
                    <button
                      onClick={() => handleRemoveFile(file.id)}
                      className="p-1.5 text-tx-muted hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Carrier Images */}
          <div
            className="card"
            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setCarriersDragOver(true); }}
            onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setCarriersDragOver(false); }}
            onDrop={handleCarriersDrop}
            style={carriersDragOver ? { boxShadow: 'inset 0 0 0 2px rgba(167,139,250,0.5)', background: 'rgba(129,140,248,0.04)' } : undefined}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-tx-primary">Carrier Images</h2>
                <p className="text-xs text-tx-muted">PNG, JPG, BMP, TIFF, GIF — auto-converted to lossless PNG</p>
              </div>
              <button onClick={handleAddCarrier} className="btn-secondary text-xs px-3 py-1.5">
                <Plus size={13} /> Add Image
              </button>
            </div>

            {project.carriers.length === 0 ? (
              <div
                onClick={handleAddCarrier}
                className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all group"
                style={{
                  borderColor: carriersDragOver ? 'rgba(167,139,250,0.6)' : 'var(--border-3)',
                  background: carriersDragOver ? 'rgba(129,140,248,0.06)' : 'transparent',
                }}
              >
                <Image size={24} className="text-tx-muted group-hover:text-violet-400 mx-auto mb-2 transition-colors"
                  style={{ color: carriersDragOver ? '#A78BFA' : undefined }} />
                <p className="text-sm transition-colors"
                  style={{ color: carriersDragOver ? '#A78BFA' : undefined }}>
                  {carriersDragOver ? 'Release to add image' : 'Drop an image here or click to add'}
                </p>
                <p className="text-xs text-tx-muted mt-1">Any format is converted to PNG automatically</p>
              </div>
            ) : (
              <div className="space-y-2">
                {project.carriers.map((carrier: CarrierImage) => {
                  const usage = carrier.usedCapacity > 0
                    ? (carrier.usedCapacity / carrier.capacity) * 100
                    : 0;
                  return (
                    <div key={carrier.id} className="p-3 rounded-xl bg-bg-surface border border-th-1">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 rounded-lg bg-bg-hover flex items-center justify-center">
                          <Image size={16} className="text-blue-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-medium text-tx-primary truncate">{carrier.name}</p>
                            {carrier.originalFormat && (
                              <span className="badge badge-violet text-xs flex-shrink-0">
                                converted from {carrier.originalFormat.toUpperCase()}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-tx-muted">
                            {carrier.width}×{carrier.height} · Cap: {formatSize(carrier.capacity)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          {carrier.usedCapacity > 0 && (
                            <>
                              <button
                                onClick={() => { setVerifyTarget(carrier); setVerifyResult(null); setVerifyPassword(''); }}
                                className="p-1.5 text-tx-muted hover:text-green-400 transition-colors"
                                title="Verify backup integrity"
                              >
                                <ShieldCheck size={14} />
                              </button>
                              <button
                                onClick={() => handleExportImage(carrier.id)}
                                className="p-1.5 text-tx-muted hover:text-violet-400 transition-colors"
                                title="Export encoded image"
                              >
                                <Download size={14} />
                              </button>
                              <span className="badge badge-green text-xs">Encoded</span>
                            </>
                          )}
                          <button
                            onClick={() => setDeleteCarrierTarget(carrier)}
                            className="p-1.5 text-tx-muted hover:text-red-400 transition-colors"
                            title="Delete carrier image"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      {carrier.usedCapacity > 0 && (
                        <div className="space-y-1.5">
                          <ProgressBar
                            value={usage}
                            label="Capacity Used"
                            color={usage > 80 ? 'red' : usage > 50 ? 'violet' : 'green'}
                            size="sm"
                          />
                          <div className="flex gap-4 text-xs text-tx-muted">
                            {carrier.psnr && <span>PSNR: <span className="text-tx-secondary">{carrier.psnr.toFixed(2)} dB</span></span>}
                            {carrier.ssim && <span>SSIM: <span className="text-tx-secondary">{carrier.ssim.toFixed(4)}</span></span>}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar info */}
        <div className="space-y-4">
          <div className="card">
            <h2 className="text-sm font-semibold text-tx-primary mb-3">Project Info</h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-tx-muted">Algorithm</span>
                <span className="text-violet-400 font-mono text-xs uppercase">{project.algorithm}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-tx-muted">Encryption</span>
                <span className={project.encryptionEnabled ? 'text-green-400' : 'text-tx-muted'}>
                  {project.encryptionEnabled ? 'AES-256-GCM' : 'Disabled'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-tx-muted">Files</span>
                <span className="text-tx-primary">{project.files.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-tx-muted">Total Size</span>
                <span className="text-tx-primary">{formatSize(project.totalSize)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-tx-muted">Encoded Size</span>
                <span className="text-tx-primary">
                  {formatSize(project.carriers.reduce((sum, c) => sum + (c.encodedSize || 0), 0))}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-tx-muted">Created</span>
                <span className="text-tx-primary">{new Date(project.createdAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-tx-muted">Last Modified</span>
                <span className="text-tx-primary">{new Date(project.modifiedAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-tx-muted">Carriers</span>
                <span className="text-tx-primary">{project.carriers.length}</span>
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="text-sm font-semibold text-tx-primary mb-3">Status</h2>
            <div className="space-y-2">
              <div className={`flex items-center gap-2 text-xs ${project.files.length > 0 ? 'text-green-400' : 'text-tx-muted'}`}>
                <CheckCircle size={13} />
                {project.files.length > 0 ? `${project.files.length} file(s) ready` : 'No files added'}
              </div>
              <div className={`flex items-center gap-2 text-xs ${project.carriers.length > 0 ? 'text-green-400' : 'text-tx-muted'}`}>
                <CheckCircle size={13} />
                {project.carriers.length > 0 ? `${project.carriers.length} carrier(s) ready` : 'No carrier images'}
              </div>
              <div className={`flex items-center gap-2 text-xs ${project.status === 'encoded' ? 'text-green-400' : 'text-tx-muted'}`}>
                <CheckCircle size={13} />
                {project.status === 'encoded' ? 'Successfully encoded' : 'Not yet encoded'}
              </div>
            </div>
          </div>

          {(project.files.length === 0 || project.carriers.length === 0) && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-yellow-900/10 border border-yellow-800/30">
              <AlertCircle size={14} className="text-yellow-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-yellow-400">
                {project.files.length === 0
                  ? 'Add files to encode before running steganography.'
                  : 'Add a carrier image to embed files into.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Encode Modal */}
      <Modal
        open={encodeOpen}
        onClose={() => { setEncodeOpen(false); setEncodeResult(null); setSplitResult(null); }}
        title="Encode & Hide"
      >
        {encodeResult ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 p-3 rounded-xl bg-green-900/20 border border-green-800/30">
              <CheckCircle size={18} className="text-green-400" />
              <div>
                <p className="text-sm font-semibold text-green-300">Encoding Successful!</p>
                <p className="text-xs text-green-400/70 mt-0.5">
                  Encoded in {encodeResult.encodeTime}ms
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-bg-surface border border-th-1">
                <p className="text-xs text-tx-muted">PSNR</p>
                <p className="text-lg font-bold text-tx-primary">{encodeResult.psnr.toFixed(2)}<span className="text-sm text-tx-muted font-normal"> dB</span></p>
                <p className="text-xs text-tx-muted">Higher = better quality</p>
              </div>
              <div className="p-3 rounded-xl bg-bg-surface border border-th-1">
                <p className="text-xs text-tx-muted">SSIM</p>
                <p className="text-lg font-bold text-tx-primary">{encodeResult.ssim.toFixed(4)}</p>
                <p className="text-xs text-tx-muted">1.0 = identical</p>
              </div>
            </div>
            <ProgressBar
              value={encodeResult.usagePercent}
              label="Carrier Capacity Used"
              color={encodeResult.usagePercent > 80 ? 'red' : 'violet'}
            />
            {encodeResult.originalSize !== undefined && encodeResult.compressedSize !== undefined && (
              <div className="p-3 rounded-xl bg-bg-surface border border-th-1">
                <p className="text-xs text-tx-muted mb-1">Compression</p>
                <p className="text-xs text-tx-secondary">
                  {formatSize(encodeResult.originalSize)} → {formatSize(encodeResult.compressedSize)}
                  <span className="text-green-400"> (saved {formatSize(encodeResult.bytesSaved || 0)}, −{((1 - (encodeResult.compressionRatio || 1)) * 100).toFixed(0)}%)</span>
                </p>
              </div>
            )}
            <div className="flex gap-3">
              <button
                onClick={() => handleExportImage(selectedCarrier)}
                className="btn-primary flex-1 justify-center"
              >
                <Download size={15} /> Export Image
              </button>
              <button onClick={() => { setEncodeOpen(false); setEncodeResult(null); }} className="btn-secondary">
                Close
              </button>
            </div>
          </div>
        ) : splitResult ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 p-3 rounded-xl bg-green-900/20 border border-green-800/30">
              <CheckCircle size={18} className="text-green-400" />
              <div>
                <p className="text-sm font-semibold text-green-300">Split Across {splitResult.totalParts} Image(s)</p>
                <p className="text-xs text-green-400/70 mt-0.5">
                  Compression saved {formatSize(splitResult.bytesSaved)} ({((1 - splitResult.compressionRatio) * 100).toFixed(0)}% smaller). Keep all {splitResult.totalParts} images together to restore.
                </p>
              </div>
            </div>
            <div className="space-y-1.5">
              {splitResult.parts.map((p) => (
                <div key={p.carrierId} className="flex items-center gap-3 p-2.5 rounded-lg bg-bg-surface border border-th-1">
                  <Image size={14} className="text-blue-400 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-tx-primary truncate">{p.name}</p>
                    <p className="text-xs text-tx-muted">PSNR {p.psnr.toFixed(2)} dB · SSIM {p.ssim.toFixed(4)} · {formatSize(p.encodedSize)}</p>
                  </div>
                  <button onClick={() => handleExportImage(p.carrierId)} className="p-1.5 text-tx-muted hover:text-violet-400">
                    <Download size={14} />
                  </button>
                </div>
              ))}
            </div>
            <button onClick={() => { setEncodeOpen(false); setSplitResult(null); }} className="btn-secondary w-full justify-center">
              Close
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-xl bg-bg-surface border border-th-1">
              <div>
                <p className="text-sm font-medium text-tx-primary">Split across multiple images</p>
                <p className="text-xs text-tx-muted">Auto-selects carrier images and divides the backup between them</p>
              </div>
              <button
                onClick={() => {
                  setSplitMode((v) => {
                    const next = !v;
                    if (next && (algorithm === 'dct' || algorithm === 'dwt')) setAlgorithm('lsb');
                    return next;
                  });
                  setSplitPlan(null);
                }}
                className="relative w-10 h-6 rounded-full transition-colors flex-shrink-0"
                style={{ background: splitMode ? 'linear-gradient(135deg, #A78BFA, #818CF8)' : 'var(--bg-hover)' }}
              >
                <span
                  className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform"
                  style={{ transform: splitMode ? 'translateX(16px)' : 'translateX(0)' }}
                />
              </button>
            </div>

            {!splitMode && (
              <div>
                <label className="label">Carrier Image</label>
                <select
                  className="input"
                  value={selectedCarrier}
                  onChange={(e) => setSelectedCarrier(e.target.value)}
                >
                  <option value="">Select carrier image...</option>
                  {project.carriers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.width}×{c.height})</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="label">
                Algorithm {splitMode && <span className="text-tx-muted">(DCT/DWT not available in split mode)</span>}
              </label>
              <select className="input" value={algorithm} onChange={(e) => setAlgorithm(e.target.value)}>
                <option value="lsb">LSB (Sequential)</option>
                <option value="lsb-random">LSB (Randomized)</option>
                <option value="lsb-edge">LSB (Edge-based)</option>
                {!splitMode && <option value="dct">DCT Embedding</option>}
                {!splitMode && <option value="dwt">DWT Embedding</option>}
              </select>
            </div>

            <div>
              <label className="label">
                Encryption Password <span className="text-tx-muted">(optional — AES-256-GCM)</span>
              </label>
              <input
                type="password"
                className="input"
                value={encodePassword}
                onChange={(e) => setEncodePassword(e.target.value)}
                placeholder="Leave blank for no encryption..."
              />
            </div>

            {!splitMode && capacityAnalysis && (
              <div className="p-3 rounded-xl bg-bg-surface border border-th-1 space-y-2">
                <p className="text-xs text-tx-muted font-medium">Capacity Analysis</p>
                <ProgressBar
                  value={(capacityAnalysis as { usagePercent: number }).usagePercent}
                  label="Estimated usage"
                  color={(capacityAnalysis as { canFit: boolean }).canFit ? 'violet' : 'red'}
                />
                <p className={`text-xs ${(capacityAnalysis as { canFit: boolean }).canFit ? 'text-green-400' : 'text-red-400'}`}>
                  {(capacityAnalysis as { canFit: boolean }).canFit ? '✓ Payload fits in carrier' : '✗ Payload too large for carrier'}
                </p>
              </div>
            )}

            {splitMode && (
              <div className="p-3 rounded-xl bg-bg-surface border border-th-1 space-y-2">
                <p className="text-xs text-tx-muted font-medium">Compression &amp; Multi-Image Plan</p>
                {planLoading && !splitPlan ? (
                  <p className="text-xs text-tx-muted flex items-center gap-1.5"><RefreshCw size={12} className="animate-spin" /> Analyzing...</p>
                ) : splitPlan ? (
                  <>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-tx-muted">Original</span>
                        <p className="text-tx-primary">{formatSize(splitPlan.originalSize)}</p>
                      </div>
                      <div>
                        <span className="text-tx-muted">Compressed</span>
                        <p className="text-tx-primary">{formatSize(splitPlan.compressedSize)} <span className="text-green-400">(−{((1 - splitPlan.compressionRatio) * 100).toFixed(0)}%)</span></p>
                      </div>
                    </div>
                    <ProgressBar
                      value={splitPlan.totalAvailableAcrossPool > 0 ? (splitPlan.finalPayloadSize / splitPlan.totalAvailableAcrossPool) * 100 : 0}
                      label={`Auto-selected ${splitPlan.requiredImages} image(s)`}
                      color={splitPlan.fits ? 'violet' : 'red'}
                    />
                    <p className={`text-xs ${splitPlan.fits ? 'text-green-400' : 'text-red-400'}`}>
                      {splitPlan.fits
                        ? `✓ Fits across ${splitPlan.requiredImages} carrier(s): ${splitPlan.selectedCarriers.map((c) => c.name).join(', ')}`
                        : '✗ Not enough combined capacity across available carriers — add more or larger images'}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-red-400">Could not compute plan.</p>
                )}
              </div>
            )}

            <div className="flex gap-3 justify-end">
              <button onClick={() => setEncodeOpen(false)} className="btn-secondary">Cancel</button>
              <button
                onClick={splitMode ? handleEncodeSplit : handleEncode}
                disabled={(splitMode ? !splitPlan?.fits : !selectedCarrier) || encoding}
                className="btn-primary"
              >
                {encoding ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    Encoding...
                  </>
                ) : (
                  <>
                    <Lock size={14} />
                    Encode & Hide
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Carrier Confirmation Modal */}
      <Modal open={!!deleteCarrierTarget} onClose={() => setDeleteCarrierTarget(null)} title="Delete Carrier Image">
        {deleteCarrierTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-900/10 border border-red-800/30">
              <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-300">
                {deleteCarrierTarget.usedCapacity > 0
                  ? `"${deleteCarrierTarget.name}" already contains an encoded backup. Deleting it will permanently remove that hidden data along with the image.`
                  : `Are you sure you want to delete "${deleteCarrierTarget.name}"? This cannot be undone.`}
              </p>
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setDeleteCarrierTarget(null)} className="btn-secondary">Cancel</button>
              <button onClick={handleDeleteCarrier} disabled={deletingCarrier} className="btn-primary !bg-red-600 hover:!bg-red-500">
                {deletingCarrier ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
                Delete
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Verify Integrity Modal */}
      <Modal open={!!verifyTarget} onClose={() => { setVerifyTarget(null); setVerifyResult(null); }} title="Verify Backup Integrity">
        {verifyTarget && (
          <div className="space-y-4">
            {!verifyResult && (
              <>
                <p className="text-sm text-tx-muted">
                  Checking <span className="text-tx-primary">{verifyTarget.name}</span> for payload integrity, file hash matches, and corruption.
                </p>
                {project.encryptionEnabled && (
                  <div>
                    <label className="label">Password <span className="text-tx-muted">(if this backup is encrypted)</span></label>
                    <input
                      type="password"
                      className="input"
                      value={verifyPassword}
                      onChange={(e) => setVerifyPassword(e.target.value)}
                      placeholder="Enter password used during encoding..."
                    />
                  </div>
                )}
                <div className="flex gap-3 justify-end">
                  <button onClick={() => setVerifyTarget(null)} className="btn-secondary">Cancel</button>
                  <button onClick={handleVerifyCarrier} disabled={verifying} className="btn-primary">
                    {verifying ? <RefreshCw size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                    Verify
                  </button>
                </div>
              </>
            )}

            {verifyResult && (
              <div className="space-y-4">
                {verifyResult.error ? (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-red-900/20 border border-red-800/30">
                    <XCircle size={18} className="text-red-400" />
                    <p className="text-sm text-red-300">{verifyResult.error}</p>
                  </div>
                ) : (
                  <>
                    <div className={`flex items-center gap-2 p-3 rounded-xl border ${
                      verifyResult.payloadIntact && !verifyResult.corruptedCount
                        ? 'bg-green-900/20 border-green-800/30'
                        : 'bg-yellow-900/10 border-yellow-800/30'
                    }`}>
                      {verifyResult.payloadIntact && !verifyResult.corruptedCount ? (
                        <CheckCircle size={18} className="text-green-400" />
                      ) : (
                        <AlertCircle size={18} className="text-yellow-500" />
                      )}
                      <div>
                        <p className={`text-sm font-semibold ${verifyResult.payloadIntact && !verifyResult.corruptedCount ? 'text-green-300' : 'text-yellow-400'}`}>
                          {verifyResult.payloadIntact
                            ? (verifyResult.corruptedCount ? `${verifyResult.corruptedCount} file(s) corrupted` : 'Backup integrity verified')
                            : 'Payload could not be verified'}
                        </p>
                        <p className="text-xs text-tx-muted mt-0.5">
                          {verifyResult.matchedCount ?? 0}/{verifyResult.fileCount ?? 0} files passed SHA-256 hash check
                        </p>
                      </div>
                    </div>

                    {verifyResult.files && verifyResult.files.length > 0 && (
                      <div className="space-y-1 max-h-56 overflow-y-auto">
                        {verifyResult.files.map((f) => (
                          <div key={f.name} className="flex items-center gap-2 p-2 rounded-lg bg-bg-surface border border-th-1">
                            {f.corrupted ? (
                              <XCircle size={13} className="text-red-400 flex-shrink-0" />
                            ) : (
                              <CheckCircle size={13} className="text-green-400 flex-shrink-0" />
                            )}
                            <span className="text-xs text-tx-primary truncate flex-1">{f.name}</span>
                            <span className="text-xs text-tx-muted">{formatSize(f.size)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
                <div className="flex gap-3 justify-end">
                  <button onClick={() => { setVerifyTarget(null); setVerifyResult(null); }} className="btn-secondary">Close</button>
                  <button onClick={() => setVerifyResult(null)} className="btn-secondary">
                    <RefreshCw size={13} /> Re-check
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

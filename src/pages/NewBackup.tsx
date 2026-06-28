import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderOpen, Upload, Shield, Zap, CheckCircle, ArrowRight } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import type { Project } from '../types';

const ALGORITHMS = [
  { id: 'lsb', name: 'LSB Sequential', desc: 'Standard LSB embedding, sequential pixel order' },
  { id: 'lsb-random', name: 'LSB Randomized', desc: 'Randomized pixel order using seeded PRNG' },
  { id: 'lsb-edge', name: 'LSB Edge-Based', desc: 'Embeds near edges for natural concealment' },
];

export default function NewBackup() {
  const navigate = useNavigate();
  const { addProject, addNotification } = useAppStore();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [algorithm, setAlgorithm] = useState('lsb');
  const [encryptionEnabled, setEncryptionEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [createdProject, setCreatedProject] = useState<Project | null>(null);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setLoading(true);
    try {
      const res = await window.veilo.projects.create({
        name,
        description: desc,
        algorithm,
        encryptionEnabled,
      });
      if (res.success && res.project) {
        const project = res.project as Project;
        addProject(project);
        setCreatedProject(project);
        addNotification({ type: 'success', title: 'Project Created', message: `"${name}" is ready for files.` });
        setStep(3);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6 animate-fade-in max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-tx-primary">New Backup</h1>
        <p className="text-sm text-tx-muted mt-0.5">Create a new steganography backup project</p>
      </div>

      {/* Steps */}
      <div className="flex items-center gap-2">
        {[1, 2, 3].map((s) => (
          <React.Fragment key={s}>
            <div className={`flex items-center gap-2 ${s === step ? 'text-violet-400' : s < step ? 'text-green-400' : 'text-tx-muted'}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 ${
                s === step ? 'border-violet-500 bg-violet-500/10 text-violet-400' :
                s < step ? 'border-green-500 bg-green-500/15 text-green-400' :
                'border-th-1 text-tx-muted'
              }`}>
                {s < step ? '✓' : s}
              </div>
              <span className="text-xs font-medium hidden sm:block">
                {s === 1 ? 'Name' : s === 2 ? 'Configure' : 'Ready'}
              </span>
            </div>
            {s < 3 && <div className={`flex-1 h-px ${s < step ? 'bg-green-700' : 'bg-bg-hover'}`} />}
          </React.Fragment>
        ))}
      </div>

      {/* Step 1: Name */}
      {step === 1 && (
        <div className="card space-y-4">
          <h2 className="font-semibold text-tx-primary">Name Your Project</h2>
          <div>
            <label className="label">Project Name *</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Personal Documents Backup"
              autoFocus
            />
          </div>
          <div>
            <label className="label">Description <span className="text-tx-muted">(optional)</span></label>
            <textarea
              className="input resize-none"
              rows={3}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="What are you backing up?"
            />
          </div>
          <div className="flex justify-end">
            <button
              onClick={() => setStep(2)}
              disabled={!name.trim()}
              className="btn-primary"
            >
              Next <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Configure */}
      {step === 2 && (
        <div className="card space-y-5">
          <h2 className="font-semibold text-tx-primary">Configure Options</h2>

          <div>
            <label className="label">Steganography Algorithm</label>
            <div className="space-y-2">
              {ALGORITHMS.map((alg) => (
                <div
                  key={alg.id}
                  onClick={() => setAlgorithm(alg.id)}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    algorithm === alg.id
                      ? 'border-violet-500/30 bg-violet-500/10'
                      : 'border-th-1 hover:border-th-4'
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 mt-0.5 transition-all ${
                    algorithm === alg.id ? 'border-violet-500 bg-violet-500' : 'border-th-3'
                  }`} />
                  <div>
                    <p className="text-sm font-medium text-tx-primary">{alg.name}</p>
                    <p className="text-xs text-tx-muted">{alg.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Encryption</label>
            <div
              onClick={() => setEncryptionEnabled(!encryptionEnabled)}
              className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${
                encryptionEnabled ? 'border-violet-500/30 bg-violet-500/10' : 'border-th-1'
              }`}
            >
              <div className="flex items-center gap-3">
                <Shield size={16} className={encryptionEnabled ? 'text-violet-400' : 'text-tx-muted'} />
                <div>
                  <p className="text-sm font-medium text-tx-primary">AES-256-GCM Encryption</p>
                  <p className="text-xs text-tx-muted">PBKDF2 key derivation, 600k iterations</p>
                </div>
              </div>
              <div className={`w-10 h-5 rounded-full transition-all relative ${encryptionEnabled ? 'bg-violet-500' : 'bg-bg-hover'}`}>
                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${encryptionEnabled ? 'right-0.5' : 'left-0.5'}`} />
              </div>
            </div>
          </div>

          <div className="flex gap-3 justify-between">
            <button onClick={() => setStep(1)} className="btn-secondary">← Back</button>
            <button onClick={handleCreate} disabled={loading} className="btn-primary">
              {loading ? (
                <><div className="w-4 h-4 border-2 border-th-4 border-t-white rounded-full animate-spin" /> Creating...</>
              ) : (
                <>Create Project <ArrowRight size={14} /></>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Ready */}
      {step === 3 && createdProject && (
        <div className="card space-y-5 text-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-green-900/30 flex items-center justify-center">
              <CheckCircle size={32} className="text-green-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-tx-primary">Project Created!</h2>
              <p className="text-sm text-tx-muted mt-1">
                "{createdProject.name}" is ready. Now add your files and a carrier image.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left">
            <div className="p-3 rounded-xl bg-bg-surface border border-th-1">
              <div className="flex items-center gap-2 mb-1">
                <Zap size={14} className="text-violet-400" />
                <span className="text-xs font-medium text-tx-secondary">Algorithm</span>
              </div>
              <p className="text-sm text-tx-primary">{algorithm.toUpperCase()}</p>
            </div>
            <div className="p-3 rounded-xl bg-bg-surface border border-th-1">
              <div className="flex items-center gap-2 mb-1">
                <Shield size={14} className="text-violet-400" />
                <span className="text-xs font-medium text-tx-secondary">Encryption</span>
              </div>
              <p className="text-sm text-tx-primary">{encryptionEnabled ? 'AES-256-GCM' : 'Disabled'}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              onClick={() => navigate(`/projects/${createdProject.id}`)}
              className="btn-primary w-full justify-center"
            >
              <Upload size={15} /> Add Files & Carrier Image
            </button>
            <button onClick={() => navigate('/projects')} className="btn-ghost w-full justify-center">
              <FolderOpen size={15} /> View All Projects
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

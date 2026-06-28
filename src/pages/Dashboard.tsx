import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderOpen, CheckCircle, HardDrive, Activity,
  Plus, RotateCcw, Shield, Clock, FlaskConical, ArrowRight
} from 'lucide-react';
import { useAppStore } from '../store/appStore';
import type { Project } from '../types';

function formatSize(bytes: number): string {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(diff / 86400000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  return `${d}d ago`;
}

function StatCard({
  label, value, sub, icon: Icon, color,
  onClick,
}: {
  label: string; value: string | number; sub: string;
  icon: React.ElementType; color: string; onClick?: () => void;
}) {
  return (
    <div
      className="card cursor-default"
      style={{ cursor: onClick ? 'pointer' : 'default' }}
      onClick={onClick}
    >
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs font-medium uppercase tracking-wide" style={{ color: 'var(--tx-muted)' }}>{label}</p>
        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'var(--border-0)' }}>
          <Icon size={15} style={{ color }} />
        </div>
      </div>
      <p className="text-2xl font-bold text-tx-primary">{value}</p>
      <p className="text-xs mt-1" style={{ color: 'var(--tx-muted)' }}>{sub}</p>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { projects, setProjects } = useAppStore();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (window.veilo) {
      window.veilo.projects.list().then((res) => {
        if (res.success && res.projects) setProjects(res.projects as Project[]);
        setLoading(false);
      });
    } else { setLoading(false); }
  }, []);

  const totalFiles    = projects.reduce((s, p) => s + (p.files?.length || 0), 0);
  const totalSize     = projects.reduce((s, p) => s + (p.totalSize || 0), 0);
  const encoded       = projects.filter((p) => p.status === 'encoded');
  const successRate   = projects.length > 0 ? Math.round((encoded.length / projects.length) * 100) : 0;
  const recentProjects = [...projects]
    .sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime())
    .slice(0, 6);

  const statusColor = (s: string) =>
    s === 'encoded' ? '#22C55E' : s === 'archived' ? 'var(--tx-muted)' : '#A78BFA';

  const statusBg = (s: string) =>
    s === 'encoded' ? 'rgba(34,197,94,0.1)' : s === 'archived' ? 'rgba(107,114,128,0.1)' : 'rgba(167,139,250,0.1)';

  return (
    <div className="p-7 space-y-7">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-tx-primary">Dashboard</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--tx-muted)' }}>
            {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => navigate('/restore')} className="btn-secondary">
            <RotateCcw size={14} /> Restore
          </button>
          <button onClick={() => navigate('/new-backup')} className="btn-primary">
            <Plus size={14} /> New Backup
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Projects" value={projects.length} sub={`${encoded.length} encoded`}
          icon={FolderOpen} color="#A78BFA" onClick={() => navigate('/projects')} />
        <StatCard label="Success Rate" value={`${successRate}%`} sub="encoding success"
          icon={CheckCircle} color="#22C55E" />
        <StatCard label="Storage Used" value={formatSize(totalSize)} sub={`${totalFiles} files`}
          icon={HardDrive} color="#60A5FA" />
        <StatCard label="Active" value={projects.filter(p => p.status === 'active').length}
          sub="pending encoding" icon={Activity} color="#F59E0B" />
      </div>

      <div className="grid grid-cols-5 gap-4">
        {/* Recent projects */}
        <div className="col-span-3 card" style={{ padding: '20px' }}>
          <div className="flex items-center justify-between mb-5">
            <p className="text-sm font-semibold text-tx-primary">Recent Projects</p>
            <button
              onClick={() => navigate('/projects')}
              className="flex items-center gap-1 text-xs transition-colors"
              style={{ color: '#818CF8' }}
            >
              View all <ArrowRight size={12} />
            </button>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1,2,3].map(i => <div key={i} className="h-12 skeleton rounded-xl" />)}
            </div>
          ) : recentProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FolderOpen size={36} style={{ color: 'var(--bg-hover)', marginBottom: 12 }} />
              <p className="text-sm font-medium text-tx-secondary">No projects yet</p>
              <p className="text-xs mt-1" style={{ color: 'var(--tx-muted)' }}>Create your first steganography project</p>
              <button onClick={() => navigate('/new-backup')} className="btn-primary mt-5">
                <Plus size={13} /> Create Project
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              {recentProjects.map((project) => (
                <div
                  key={project.id}
                  onClick={() => navigate(`/projects/${project.id}`)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all group"
                  style={{ background: 'transparent' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ background: statusBg(project.status) }}
                  >
                    <FolderOpen size={14} style={{ color: statusColor(project.status) }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-tx-primary truncate">{project.name}</p>
                    <p className="text-xs" style={{ color: 'var(--tx-muted)' }}>
                      {project.files?.length || 0} files · {formatSize(project.totalSize || 0)} · {timeAgo(project.modifiedAt)}
                    </p>
                  </div>
                  <span
                    className="badge"
                    style={{
                      background: statusBg(project.status),
                      color: statusColor(project.status),
                      border: `1px solid ${statusColor(project.status)}30`,
                    }}
                  >
                    {project.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="col-span-2 space-y-4">
          <div className="card" style={{ padding: '20px' }}>
            <p className="text-sm font-semibold text-tx-primary mb-4">Quick Actions</p>
            <div className="space-y-2">
              {[
                { label: 'New Backup',     icon: Plus,        path: '/new-backup',   accent: true },
                { label: 'Restore Data',   icon: RotateCcw,   path: '/restore',      accent: false },
                { label: 'Run Experiment', icon: FlaskConical, path: '/experiments', accent: false },
              ].map(({ label, icon: Icon, path, accent }) => (
                <button
                  key={path}
                  onClick={() => navigate(path)}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left"
                  style={accent ? {
                    background: 'rgba(129,140,248,0.1)',
                    border: '1px solid rgba(129,140,248,0.15)',
                    color: '#A78BFA',
                  } : {
                    background: 'transparent',
                    border: '1px solid var(--border-1)',
                    color: 'var(--tx-secondary)',
                  }}
                  onMouseEnter={e => { if (!accent) e.currentTarget.style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={e => { if (!accent) e.currentTarget.style.background = 'transparent'; }}
                >
                  <Icon size={14} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="card" style={{ padding: '20px' }}>
            <p className="text-sm font-semibold text-tx-primary mb-4">Security Status</p>
            <div className="space-y-3">
              {[
                { icon: Shield,  label: 'AES-256-GCM Active',    color: '#22C55E' },
                { icon: CheckCircle, label: 'PBKDF2 Key Derivation', color: '#22C55E' },
                { icon: Clock,   label: 'Auto-lock: 5 min',       color: '#A78BFA' },
              ].map(({ icon: Icon, label, color }) => (
                <div key={label} className="flex items-center gap-2.5">
                  <Icon size={13} style={{ color }} />
                  <span className="text-xs text-tx-secondary">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, FolderOpen, Trash2, Edit2, MoreVertical, Search, CheckCircle,
  LayoutGrid, List, ArrowUpDown, Tag, X,
} from 'lucide-react';
import { useAppStore } from '../store/appStore';
import Modal from '../components/ui/Modal';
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

const statusColor = (s: string) =>
  s === 'encoded' ? '#22C55E' : s === 'archived' ? 'var(--tx-muted)' : '#A78BFA';
const statusBg = (s: string) =>
  s === 'encoded' ? 'rgba(34,197,94,0.1)' : s === 'archived' ? 'rgba(107,114,128,0.1)' : 'rgba(167,139,250,0.1)';

type ViewMode = 'grid' | 'table';
type SortKey = 'modified' | 'created' | 'name' | 'size' | 'files';

const sortOptions: { key: SortKey; label: string }[] = [
  { key: 'modified', label: 'Last Modified' },
  { key: 'created',  label: 'Date Created' },
  { key: 'name',     label: 'Name' },
  { key: 'size',     label: 'Size' },
  { key: 'files',    label: 'File Count' },
];

function TagBadge({ tag, onRemove }: { tag: string; onRemove?: () => void }) {
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
      style={{ background: 'rgba(96,165,250,0.12)', color: '#60A5FA', border: '1px solid rgba(96,165,250,0.2)' }}
    >
      {tag}
      {onRemove && (
        <button onClick={(e) => { e.stopPropagation(); onRemove(); }} className="hover:opacity-70">
          <X size={10} />
        </button>
      )}
    </span>
  );
}

export default function Projects() {
  const navigate = useNavigate();
  const { projects, addProject, removeProject, updateProject, addNotification } = useAppStore();
  const [search, setSearch]           = useState('');
  const [createOpen, setCreateOpen]   = useState(false);
  const [renameOpen, setRenameOpen]   = useState(false);
  const [deleteOpen, setDeleteOpen]   = useState(false);
  const [tagsOpen, setTagsOpen]       = useState(false);
  const [selected, setSelected]       = useState<Project | null>(null);
  const [newName, setNewName]         = useState('');
  const [newDesc, setNewDesc]         = useState('');
  const [newTags, setNewTags]         = useState('');
  const [tagInput, setTagInput]       = useState('');
  const [editTags, setEditTags]       = useState<string[]>([]);
  const [loading, setLoading]         = useState(false);
  const [menuOpen, setMenuOpen]       = useState<string | null>(null);
  const [viewMode, setViewMode]       = useState<ViewMode>('grid');
  const [sortKey, setSortKey]         = useState<SortKey>('modified');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    projects.forEach(p => (p.tags || []).forEach(t => set.add(t)));
    return Array.from(set).sort();
  }, [projects]);

  const filtered = useMemo(() => {
    let list = projects.filter(p =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.tags || []).some(t => t.toLowerCase().includes(search.toLowerCase()))
    );
    if (activeTagFilter) {
      list = list.filter(p => (p.tags || []).includes(activeTagFilter));
    }
    const sorted = [...list].sort((a, b) => {
      switch (sortKey) {
        case 'name':    return a.name.localeCompare(b.name);
        case 'created': return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'size':    return (b.totalSize || 0) - (a.totalSize || 0);
        case 'files':   return (b.files?.length || 0) - (a.files?.length || 0);
        default:        return new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime();
      }
    });
    return sorted;
  }, [projects, search, activeTagFilter, sortKey]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setLoading(true);
    try {
      const tags = newTags.split(',').map(t => t.trim()).filter(Boolean);
      const res = await window.veilo.projects.create({ name: newName, description: newDesc, tags });
      if (res.success && res.project) {
        addProject(res.project as Project);
        addNotification({ type: 'success', title: 'Project Created', message: `"${newName}" is ready.` });
        setCreateOpen(false); setNewName(''); setNewDesc(''); setNewTags('');
      }
    } finally { setLoading(false); }
  };

  const handleRename = async () => {
    if (!selected || !newName.trim()) return;
    setLoading(true);
    try {
      const res = await window.veilo.projects.rename(selected.id, newName);
      if (res.success) {
        updateProject({ ...selected, name: newName });
        addNotification({ type: 'success', title: 'Renamed', message: `Project renamed to "${newName}".` });
        setRenameOpen(false);
      }
    } finally { setLoading(false); }
  };

  const handleDelete = async () => {
    if (!selected) return;
    setLoading(true);
    try {
      const res = await window.veilo.projects.delete(selected.id);
      if (res.success) {
        removeProject(selected.id);
        addNotification({ type: 'success', title: 'Deleted', message: 'Project removed.' });
        setDeleteOpen(false);
      }
    } finally { setLoading(false); }
  };

  const openTagsModal = (project: Project) => {
    setSelected(project);
    setEditTags(project.tags || []);
    setTagInput('');
    setTagsOpen(true);
  };

  const addTagToEdit = () => {
    const t = tagInput.trim();
    if (t && !editTags.includes(t)) setEditTags([...editTags, t]);
    setTagInput('');
  };

  const handleSaveTags = async () => {
    if (!selected) return;
    setLoading(true);
    try {
      const res = await window.veilo.projects.update(selected.id, { tags: editTags });
      if (res.success) {
        updateProject({ ...selected, tags: editTags });
        addNotification({ type: 'success', title: 'Tags Updated', message: `Tags saved for "${selected.name}".` });
        setTagsOpen(false);
      }
    } finally { setLoading(false); }
  };

  return (
    <div className="p-7 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-tx-primary">Projects</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--tx-muted)' }}>{projects.length} projects</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="btn-primary">
          <Plus size={14} /> New Project
        </button>
      </div>

      {/* Toolbar: search, sort, view toggle */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative max-w-xs flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--tx-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="input pl-10"
            placeholder="Search projects or tags..."
          />
        </div>

        {/* Sort dropdown */}
        <div className="relative">
          <button
            onClick={() => setSortMenuOpen(o => !o)}
            className="btn-secondary"
          >
            <ArrowUpDown size={13} />
            {sortOptions.find(o => o.key === sortKey)?.label}
          </button>
          {sortMenuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setSortMenuOpen(false)} />
              <div
                className="absolute right-0 top-full mt-2 w-44 rounded-xl shadow-xl z-20 overflow-hidden py-1"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border-3)' }}
              >
                {sortOptions.map(opt => (
                  <button
                    key={opt.key}
                    onClick={() => { setSortKey(opt.key); setSortMenuOpen(false); }}
                    className="w-full flex items-center justify-between px-3 py-2 text-sm text-left transition-colors"
                    style={{ color: sortKey === opt.key ? '#A78BFA' : 'var(--tx-secondary)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                    onMouseLeave={e => (e.currentTarget.style.background = '')}
                  >
                    {opt.label}
                    {sortKey === opt.key && <CheckCircle size={13} />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* View toggle */}
        <div className="flex items-center p-1 rounded-xl" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-2)' }}>
          {([
            { mode: 'grid' as ViewMode, icon: LayoutGrid },
            { mode: 'table' as ViewMode, icon: List },
          ]).map(({ mode, icon: Icon }) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className="flex items-center justify-center w-8 h-8 rounded-lg transition-all"
              style={{
                background: viewMode === mode ? 'rgba(129,140,248,0.14)' : 'transparent',
                color: viewMode === mode ? '#A78BFA' : 'var(--tx-muted)',
              }}
            >
              <Icon size={15} />
            </button>
          ))}
        </div>
      </div>

      {/* Tag filter chips */}
      {allTags.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <Tag size={13} style={{ color: 'var(--tx-muted)' }} />
          <button
            onClick={() => setActiveTagFilter(null)}
            className="px-2.5 py-1 rounded-full text-xs font-medium transition-all"
            style={{
              background: !activeTagFilter ? 'rgba(129,140,248,0.14)' : 'var(--bg-surface)',
              color: !activeTagFilter ? '#A78BFA' : 'var(--tx-muted)',
              border: `1px solid ${!activeTagFilter ? 'rgba(129,140,248,0.3)' : 'var(--border-2)'}`,
            }}
          >
            All
          </button>
          {allTags.map(tag => (
            <button
              key={tag}
              onClick={() => setActiveTagFilter(activeTagFilter === tag ? null : tag)}
              className="px-2.5 py-1 rounded-full text-xs font-medium transition-all"
              style={{
                background: activeTagFilter === tag ? 'rgba(96,165,250,0.18)' : 'var(--bg-surface)',
                color: activeTagFilter === tag ? '#60A5FA' : 'var(--tx-muted)',
                border: `1px solid ${activeTagFilter === tag ? 'rgba(96,165,250,0.35)' : 'var(--border-2)'}`,
              }}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <FolderOpen size={40} style={{ color: 'var(--bg-hover)', marginBottom: 12 }} />
          <p className="text-sm font-medium text-tx-secondary">No projects found</p>
          <p className="text-xs mt-1" style={{ color: 'var(--tx-muted)' }}>Create your first steganography project</p>
          <button onClick={() => setCreateOpen(true)} className="btn-primary mt-5">
            <Plus size={14} /> Create Project
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((project) => (
            <div
              key={project.id}
              className="card relative group transition-all duration-150"
              style={{ cursor: 'pointer' }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--border-4)')}
              onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border-1)')}
              onClick={() => navigate(`/projects/${project.id}`)}
            >
              <div className="flex items-start justify-between mb-4">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ background: statusBg(project.status) }}
                >
                  {project.status === 'encoded'
                    ? <CheckCircle size={18} style={{ color: statusColor(project.status) }} />
                    : <FolderOpen  size={18} style={{ color: statusColor(project.status) }} />
                  }
                </div>
                <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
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
                  <button
                    onClick={() => setMenuOpen(menuOpen === project.id ? null : project.id)}
                    className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                    style={{ color: 'var(--tx-muted)' }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)'; e.currentTarget.style.color = 'var(--tx-secondary)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = ''; e.currentTarget.style.color = 'var(--tx-muted)'; }}
                  >
                    <MoreVertical size={13} />
                  </button>
                  {menuOpen === project.id && (
                    <div
                      className="absolute right-3 top-14 w-40 rounded-xl shadow-xl z-20 overflow-hidden"
                      style={{ background: 'var(--bg-card)', border: '1px solid var(--border-3)' }}
                    >
                      <button
                        onClick={() => { openTagsModal(project); setMenuOpen(null); }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm transition-colors text-left"
                        style={{ color: 'var(--tx-secondary)' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
                        onMouseLeave={e => e.currentTarget.style.background = ''}
                      >
                        <Tag size={13} /> Edit Tags
                      </button>
                      <button
                        onClick={() => { setSelected(project); setNewName(project.name); setRenameOpen(true); setMenuOpen(null); }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm transition-colors text-left"
                        style={{ color: 'var(--tx-secondary)' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
                        onMouseLeave={e => e.currentTarget.style.background = ''}
                      >
                        <Edit2 size={13} /> Rename
                      </button>
                      <button
                        onClick={() => { setSelected(project); setDeleteOpen(true); setMenuOpen(null); }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm transition-colors text-left"
                        style={{ color: '#EF4444' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.08)'}
                        onMouseLeave={e => e.currentTarget.style.background = ''}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <h3 className="font-semibold text-tx-primary text-sm">{project.name}</h3>
              {project.description && (
                <p className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--tx-muted)' }}>{project.description}</p>
              )}

              {(project.tags || []).length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap mt-2.5" onClick={e => e.stopPropagation()}>
                  {project.tags.map(tag => <TagBadge key={tag} tag={tag} />)}
                </div>
              )}

              <div className="mt-4 flex items-center gap-3 text-xs" style={{ color: 'var(--tx-muted)' }}>
                <span>{project.files?.length || 0} files</span>
                <span style={{ color: 'var(--bg-hover)' }}>·</span>
                <span>{formatSize(project.totalSize || 0)}</span>
                <span style={{ color: 'var(--bg-hover)' }}>·</span>
                <span>{timeAgo(project.modifiedAt)}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Table view */
        <div className="card overflow-hidden" style={{ padding: 0 }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-2)' }}>
                {['Name', 'Tags', 'Status', 'Files', 'Size', 'Modified', ''].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wide"
                    style={{ color: 'var(--tx-muted)' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(project => (
                <tr
                  key={project.id}
                  className="cursor-pointer transition-colors"
                  style={{ borderBottom: '1px solid var(--border-1)' }}
                  onClick={() => navigate(`/projects/${project.id}`)}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{ background: statusBg(project.status) }}>
                        <FolderOpen size={13} style={{ color: statusColor(project.status) }} />
                      </div>
                      <span className="font-medium text-tx-primary">{project.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center gap-1 flex-wrap">
                      {(project.tags || []).slice(0, 3).map(tag => <TagBadge key={tag} tag={tag} />)}
                      {(project.tags || []).length === 0 && <span style={{ color: 'var(--tx-muted)' }}>—</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="badge" style={{
                      background: statusBg(project.status),
                      color: statusColor(project.status),
                      border: `1px solid ${statusColor(project.status)}30`,
                    }}>
                      {project.status}
                    </span>
                  </td>
                  <td className="px-4 py-3" style={{ color: 'var(--tx-secondary)' }}>{project.files?.length || 0}</td>
                  <td className="px-4 py-3" style={{ color: 'var(--tx-secondary)' }}>{formatSize(project.totalSize || 0)}</td>
                  <td className="px-4 py-3" style={{ color: 'var(--tx-muted)' }}>{timeAgo(project.modifiedAt)}</td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center gap-1 justify-end">
                      <button
                        onClick={() => openTagsModal(project)}
                        className="p-1.5 rounded-lg transition-all"
                        style={{ color: 'var(--tx-muted)' }}
                        onMouseEnter={e => (e.currentTarget.style.color = '#60A5FA')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'var(--tx-muted)')}
                      >
                        <Tag size={14} />
                      </button>
                      <button
                        onClick={() => { setSelected(project); setNewName(project.name); setRenameOpen(true); }}
                        className="p-1.5 rounded-lg transition-all"
                        style={{ color: 'var(--tx-muted)' }}
                        onMouseEnter={e => (e.currentTarget.style.color = 'var(--tx-secondary)')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'var(--tx-muted)')}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        onClick={() => { setSelected(project); setDeleteOpen(true); }}
                        className="p-1.5 rounded-lg transition-all"
                        style={{ color: 'var(--tx-muted)' }}
                        onMouseEnter={e => (e.currentTarget.style.color = '#EF4444')}
                        onMouseLeave={e => (e.currentTarget.style.color = 'var(--tx-muted)')}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Project">
        <div className="space-y-4">
          <div>
            <label className="label">Project Name</label>
            <input className="input" value={newName} onChange={e => setNewName(e.target.value)}
              placeholder="My Secret Project..." autoFocus onKeyDown={e => e.key === 'Enter' && handleCreate()} />
          </div>
          <div>
            <label className="label">Description <span style={{ color: 'var(--tx-muted)' }}>(optional)</span></label>
            <textarea className="input resize-none" rows={3} value={newDesc}
              onChange={e => setNewDesc(e.target.value)} placeholder="Optional description..." />
          </div>
          <div>
            <label className="label">Tags <span style={{ color: 'var(--tx-muted)' }}>(optional, comma-separated)</span></label>
            <input className="input" value={newTags} onChange={e => setNewTags(e.target.value)}
              placeholder="personal, photos, backup..." />
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <button onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
            <button onClick={handleCreate} disabled={loading || !newName.trim()} className="btn-primary">
              {loading ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Rename Modal */}
      <Modal open={renameOpen} onClose={() => setRenameOpen(false)} title="Rename Project">
        <div className="space-y-4">
          <div>
            <label className="label">New Name</label>
            <input className="input" value={newName} onChange={e => setNewName(e.target.value)}
              autoFocus onKeyDown={e => e.key === 'Enter' && handleRename()} />
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <button onClick={() => setRenameOpen(false)} className="btn-secondary">Cancel</button>
            <button onClick={handleRename} disabled={loading || !newName.trim()} className="btn-primary">
              {loading ? 'Renaming...' : 'Rename'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Tags Modal */}
      <Modal open={tagsOpen} onClose={() => setTagsOpen(false)} title="Edit Tags">
        <div className="space-y-4">
          <p className="text-sm text-tx-secondary">
            Tags for <strong className="text-tx-primary">"{selected?.name}"</strong> — used to help search and organize projects.
          </p>
          <div>
            <label className="label">Add Tag</label>
            <div className="flex gap-2">
              <input
                className="input"
                value={tagInput}
                onChange={e => setTagInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTagToEdit(); } }}
                placeholder="e.g. personal, confidential..."
              />
              <button onClick={addTagToEdit} className="btn-secondary flex-shrink-0">Add</button>
            </div>
          </div>
          {editTags.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap p-3 rounded-xl"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-1)' }}>
              {editTags.map(tag => (
                <TagBadge key={tag} tag={tag} onRemove={() => setEditTags(editTags.filter(t => t !== tag))} />
              ))}
            </div>
          )}
          <div className="flex gap-2 justify-end pt-1">
            <button onClick={() => setTagsOpen(false)} className="btn-secondary">Cancel</button>
            <button onClick={handleSaveTags} disabled={loading} className="btn-primary">
              {loading ? 'Saving...' : 'Save Tags'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Modal */}
      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete Project">
        <div className="space-y-4">
          <p className="text-sm text-tx-secondary">
            Are you sure you want to delete <strong className="text-tx-primary">"{selected?.name}"</strong>?
            This cannot be undone.
          </p>
          <div className="flex gap-2 justify-end pt-1">
            <button onClick={() => setDeleteOpen(false)} className="btn-secondary">Cancel</button>
            <button onClick={handleDelete} disabled={loading} className="btn-danger">
              {loading ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

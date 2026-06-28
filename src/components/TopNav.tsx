import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Plus, RotateCcw, FolderOpen, Settings,
  FlaskConical, Gauge, BarChart2, Scan, Lock, Shield,
  Search, X, ChevronRight, ChevronDown, TestTube2,
} from 'lucide-react';
import { useAppStore } from '../store/appStore';
import type { Project } from '../types';

// ── Nav structure ──────────────────────────────────────────────
const primaryNav = [
  { label: 'Dashboard',  icon: LayoutDashboard, path: '/dashboard' },
  { label: 'New Backup', icon: Plus,             path: '/new-backup' },
  { label: 'Restore',    icon: RotateCcw,        path: '/restore' },
  { label: 'Projects',   icon: FolderOpen,       path: '/projects' },
];

const testingNav = [
  { label: 'Experiments',   icon: FlaskConical, path: '/experiments',  desc: 'Run automated steganography tests' },
  { label: 'Benchmarks',    icon: Gauge,        path: '/benchmarks',   desc: 'Speed & efficiency measurements' },
  { label: 'Research',      icon: BarChart2,    path: '/research',    desc: 'Charts and analysis dashboard' },
  { label: 'Steg Explorer', icon: Scan,         path: '/steg-explorer', desc: 'Visualize hidden payload data' },
];

const testingPaths = testingNav.map(n => n.path);

// ── Search index ───────────────────────────────────────────────
function formatSize(bytes: number): string {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function buildSearchIndex(projects: Project[]) {
  const pages = [
    ...primaryNav.map(n => ({ kind: 'page' as const, label: n.label, icon: n.icon, path: n.path, category: 'Navigation', sub: '' })),
    ...testingNav.map(n => ({ kind: 'page' as const, label: n.label, icon: n.icon, path: n.path, category: 'Testing', sub: n.desc })),
    { kind: 'page' as const, label: 'Settings', icon: Settings, path: '/settings', category: 'System', sub: '' },
    { kind: 'action' as const, label: 'Lock Vault', icon: Lock, path: '__lock__', category: 'Actions', sub: 'Lock the application now' },
  ];
  const projectItems = projects.map(p => ({
    kind: 'project' as const,
    label: p.name,
    icon: FolderOpen,
    path: `/projects/${p.id}`,
    category: 'Projects',
    sub: `${p.files?.length || 0} files · ${formatSize(p.totalSize || 0)} · ${p.status}`,
  }));
  return [...projectItems, ...pages];
}

// ── Search palette ─────────────────────────────────────────────
function SearchPalette({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { setAuthenticated, setLocked, projects } = useAppStore();

  useEffect(() => { inputRef.current?.focus(); }, []);

  const index = buildSearchIndex(projects);
  const results = query.trim()
    ? index.filter(item =>
        item.label.toLowerCase().includes(query.toLowerCase()) ||
        item.category.toLowerCase().includes(query.toLowerCase()) ||
        item.sub.toLowerCase().includes(query.toLowerCase())
      )
    : index;

  useEffect(() => { setHighlighted(0); }, [query]);

  const execute = (item: typeof index[0]) => {
    if (item.path === '__lock__') {
      window.veilo?.auth.lock();
      setAuthenticated(false);
      setLocked(true);
    } else {
      navigate(item.path);
    }
    onClose();
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHighlighted(h => Math.min(h + 1, results.length - 1)); }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setHighlighted(h => Math.max(h - 1, 0)); }
    if (e.key === 'Enter' && results[highlighted]) execute(results[highlighted]);
    if (e.key === 'Escape') onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24"
      style={{ background: 'rgba(10,10,11,0.8)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg mx-4 animate-slide-up"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border-3)', borderRadius: 16, boxShadow: '0 32px 80px rgba(0,0,0,0.7)' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Input */}
        <div className="flex items-center gap-3 px-4 py-3.5" style={{ borderBottom: '1px solid var(--border-2)' }}>
          <Search size={16} style={{ color: 'var(--tx-muted)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKey}
            className="flex-1 bg-transparent text-sm text-tx-primary outline-none placeholder:text-tx-muted"
            placeholder="Search projects, pages, actions..."
          />
          <button onClick={onClose} style={{ color: 'var(--tx-muted)' }}><X size={14} /></button>
        </div>

        {/* Results */}
        <div className="py-2 max-h-96 overflow-y-auto">
          {results.length === 0 ? (
            <p className="text-center text-sm text-tx-muted py-8">No results for "{query}"</p>
          ) : (
            results.map((item, i) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path + item.label}
                  onClick={() => execute(item)}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                  style={{
                    background: i === highlighted ? 'var(--bg-hover)' : 'transparent',
                    color: i === highlighted ? 'var(--tx-primary)' : 'var(--tx-secondary)',
                  }}
                  onMouseEnter={() => setHighlighted(i)}
                >
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ background: item.kind === 'project' ? 'rgba(129,140,248,0.12)' : 'var(--border-1)' }}>
                    <Icon size={14} style={{ color: i === highlighted ? '#A78BFA' : item.kind === 'project' ? '#818CF8' : 'var(--tx-muted)' }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{item.label}</p>
                    <p className="text-xs truncate" style={{ color: 'var(--tx-muted)' }}>{item.sub || item.category}</p>
                  </div>
                  <span className="text-xs flex-shrink-0" style={{ color: 'var(--tx-muted)' }}>{item.category}</span>
                  <ChevronRight size={13} style={{ color: 'var(--tx-muted)', opacity: i === highlighted ? 1 : 0 }} />
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 flex items-center gap-4 text-xs"
          style={{ borderTop: '1px solid var(--border-2)', color: 'var(--tx-muted)' }}>
          <span><kbd style={kbdStyle}>↑↓</kbd> navigate</span>
          <span><kbd style={kbdStyle}>↵</kbd> open</span>
          <span><kbd style={kbdStyle}>Esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}

const kbdStyle: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  padding: '1px 5px', borderRadius: 5, fontSize: 10, fontFamily: 'monospace',
  background: 'var(--border-3)', border: '1px solid var(--border-4)',
  marginRight: 4,
};

// ── NavTab ─────────────────────────────────────────────────────
function NavTab({ label, icon: Icon, path }: { label: string; icon: React.ElementType; path: string }) {
  const location = useLocation();
  const active = location.pathname === path ||
    (path === '/projects' && location.pathname.startsWith('/projects'));

  return (
    <NavLink
      to={path}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-150 whitespace-nowrap flex-shrink-0"
      style={{
        color: active ? '#A78BFA' : 'var(--tx-muted)',
        background: active ? 'rgba(129,140,248,0.12)' : 'transparent',
        textDecoration: 'none',
      }}
      onMouseEnter={e => { if (!active) { (e.currentTarget as HTMLElement).style.color = 'var(--tx-secondary)'; (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; } }}
      onMouseLeave={e => { if (!active) { (e.currentTarget as HTMLElement).style.color = 'var(--tx-muted)'; (e.currentTarget as HTMLElement).style.background = 'transparent'; } }}
    >
      <Icon size={14} className="flex-shrink-0" />
      <span className="hidden md:inline">{label}</span>
    </NavLink>
  );
}

// ── Testing dropdown ────────────────────────────────────────────
function TestingDropdown() {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const active = testingPaths.includes(location.pathname);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        btnRef.current && !btnRef.current.contains(e.target as Node) &&
        menuRef.current && !menuRef.current.contains(e.target as Node)
      ) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const toggle = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setCoords({ top: rect.bottom + 8, left: rect.left });
    }
    setOpen(o => !o);
  };

  return (
    <div className="relative flex-shrink-0">
      <button
        ref={btnRef}
        onClick={toggle}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-150 whitespace-nowrap"
        style={{
          color: active || open ? '#A78BFA' : 'var(--tx-muted)',
          background: active || open ? 'rgba(129,140,248,0.12)' : 'transparent',
        }}
        onMouseEnter={e => { if (!active && !open) { (e.currentTarget as HTMLElement).style.color = 'var(--tx-secondary)'; (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; } }}
        onMouseLeave={e => { if (!active && !open) { (e.currentTarget as HTMLElement).style.color = 'var(--tx-muted)'; (e.currentTarget as HTMLElement).style.background = 'transparent'; } }}
      >
        <TestTube2 size={14} className="flex-shrink-0" />
        <span className="hidden md:inline">Testing</span>
        <ChevronDown size={12} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }} />
      </button>

      {open && createPortal(
        <div
          ref={menuRef}
          className="fixed py-1.5 z-50 animate-slide-up"
          style={{
            top: coords.top,
            left: coords.left,
            width: 240,
            background: 'var(--bg-card)',
            border: '1px solid var(--border-3)',
            borderRadius: 14,
            boxShadow: '0 16px 40px rgba(0,0,0,0.5)',
          }}
        >
          {testingNav.map(item => {
            const Icon = item.icon;
            const itemActive = location.pathname === item.path;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => setOpen(false)}
                className="flex items-start gap-2.5 px-3 py-2.5 transition-colors"
                style={{ color: itemActive ? '#A78BFA' : 'var(--tx-secondary)', textDecoration: 'none' }}
                onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)')}
                onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
              >
                <Icon size={15} className="flex-shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{item.label}</p>
                  <p className="text-xs truncate" style={{ color: 'var(--tx-muted)' }}>{item.desc}</p>
                </div>
              </NavLink>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
}

// ── TopNav ─────────────────────────────────────────────────────
export default function TopNav() {
  const [searchOpen, setSearchOpen] = useState(false);
  const { setAuthenticated, setLocked } = useAppStore();

  // ⌘K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setSearchOpen(true); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleLock = async () => {
    await window.veilo?.auth.lock();
    setAuthenticated(false);
    setLocked(true);
  };

  return (
    <>
      {/* Traffic-light strip — pure drag region, nothing else lives here */}
      <div className="flex-shrink-0 drag-region" style={{ height: 40, background: 'var(--bg-base)' }} />

      {/* Nav bar */}
      <header
        className="flex-shrink-0 flex items-center gap-1 px-4 min-w-0"
        style={{
          height: 54,
          margin: '0 16px 14px 16px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-2)',
          borderRadius: 16,
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-2 mr-2 flex-shrink-0">
          <div className="w-6 h-6 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #A78BFA, #6366F1)' }}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M1 2L6 10L11 2" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <span className="text-sm font-semibold text-tx-primary tracking-wide hidden sm:inline">Veilo</span>
        </div>

        {/* Primary nav (scrolls on overflow rather than breaking layout) */}
        <nav className="flex items-center gap-0.5 overflow-x-auto min-w-0" style={{ scrollbarWidth: 'none' }}>
          {primaryNav.map(item => <NavTab key={item.path} {...item} />)}
          <NavTab label="Settings" icon={Settings} path="/settings" />
          <TestingDropdown />
        </nav>

        {/* Spacer */}
        <div className="flex-1 min-w-2" />

        {/* Right side */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {/* Security status — collapses on small windows */}
          <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg flex-shrink-0"
            style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.15)' }}>
            <Shield size={12} style={{ color: '#22C55E' }} />
            <span className="text-xs font-medium" style={{ color: '#22C55E' }}>AES-256</span>
          </div>

          {/* Search */}
          <button
            onClick={() => setSearchOpen(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-all flex-shrink-0"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-2)',
              color: 'var(--tx-muted)',
              width: 160,
            }}
          >
            <Search size={13} className="flex-shrink-0" />
            <span className="flex-1 text-left text-xs truncate">Search...</span>
            <kbd style={{ ...kbdStyle, fontSize: 9, marginRight: 0 }}>⌘K</kbd>
          </button>

          {/* Lock */}
          <button
            onClick={handleLock}
            title="Lock Vault"
            className="flex items-center justify-center w-8 h-8 rounded-lg transition-all flex-shrink-0"
            style={{ color: 'var(--tx-muted)' }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = '#EF4444'; (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.08)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--tx-muted)'; (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
          >
            <Lock size={14} />
          </button>
        </div>
      </header>

      {searchOpen && <SearchPalette onClose={() => setSearchOpen(false)} />}
    </>
  );
}

import React, { useState, useEffect } from 'react';
import {
  Shield, Clock, Zap, Bell, HardDrive, Key, Save, RefreshCw,
  Palette, Lock, Fingerprint, RotateCw, AlertTriangle, Trash2,
  CheckCircle, XCircle, Info, FolderOpen, Cpu, Sparkles,
} from 'lucide-react';
import { useAppStore } from '../store/appStore';
import Modal from '../components/ui/Modal';

// ── Shared primitives ──────────────────────────────────────────
function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className="w-10 h-5 rounded-full transition-all relative flex-shrink-0"
      style={{ background: value ? 'linear-gradient(135deg, #A78BFA, #6366F1)' : 'var(--border-3)' }}
    >
      <div className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all"
        style={{ left: value ? 'calc(100% - 18px)' : '2px' }} />
    </button>
  );
}

function SettingRow({ icon: Icon, label, sub, children }: {
  icon: React.ElementType; label: string; sub: string; children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between p-3.5 rounded-xl"
      style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-1)' }}>
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon size={15} style={{ color: 'var(--tx-muted)', flexShrink: 0 }} />
        <div className="min-w-0">
          <p className="text-sm font-medium text-tx-primary">{label}</p>
          <p className="text-xs" style={{ color: 'var(--tx-muted)' }}>{sub}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function SectionCard({ title, icon: Icon, children }: {
  title: string; icon: React.ElementType; children: React.ReactNode;
}) {
  return (
    <div className="card space-y-5">
      <div className="flex items-center gap-2.5 pb-1" style={{ borderBottom: '1px solid var(--border-1)' }}>
        <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(129,140,248,0.12)' }}>
          <Icon size={14} style={{ color: '#A78BFA' }} />
        </div>
        <h2 className="text-sm font-semibold text-tx-primary">{title}</h2>
      </div>
      {children}
    </div>
  );
}

// ── Tabs ────────────────────────────────────────────────────────
type TabId = 'general' | 'security' | 'encryption' | 'notifications' | 'storage';

const tabs: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: 'general',       label: 'General',       icon: Palette },
  { id: 'security',       label: 'Security',       icon: Shield },
  { id: 'encryption',     label: 'Encryption',     icon: Key },
  { id: 'notifications',  label: 'Notifications',  icon: Bell },
  { id: 'storage',        label: 'Storage',        icon: HardDrive },
];

// ── General tab ─────────────────────────────────────────────────
function GeneralTab() {
  const { settings, updateSettings, addNotification } = useAppStore();
  const [vaultName, setVaultName] = useState(settings.vaultName);
  const [theme, setTheme] = useState(settings.theme);

  const handleSave = () => {
    updateSettings({ vaultName, theme });
    addNotification({ type: 'success', title: 'Settings Saved', message: 'General preferences updated.' });
  };

  return (
    <SectionCard title="General" icon={Palette}>
      <div>
        <label className="label">Vault Name</label>
        <input className="input" value={vaultName} onChange={e => setVaultName(e.target.value)} placeholder="My Vault" />
      </div>

      <div>
        <label className="label">Theme</label>
        <div className="grid grid-cols-3 gap-2">
          {(['dark', 'light', 'system'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium capitalize transition-all"
              style={{
                background: theme === t ? 'rgba(129,140,248,0.12)' : 'var(--bg-surface)',
                border: `1px solid ${theme === t ? 'rgba(129,140,248,0.3)' : 'var(--border-2)'}`,
                color: theme === t ? '#A78BFA' : 'var(--tx-secondary)',
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <p className="text-xs mt-2" style={{ color: 'var(--tx-muted)' }}>
          Veilo is designed dark-first; light/system themes are experimental.
        </p>
      </div>

      <div className="flex justify-end">
        <button onClick={handleSave} className="btn-primary"><Save size={14} /> Save Changes</button>
      </div>
    </SectionCard>
  );
}

// ── Security tab ─────────────────────────────────────────────────
function SecurityTab() {
  const { settings, updateSettings, addNotification, setAuthenticated, setLocked, setProjects } = useAppStore();
  const [autoLock, setAutoLock] = useState(settings.autoLockMinutes);
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);

  const handleSaveAutoLock = () => {
    updateSettings({ autoLockMinutes: autoLock });
    addNotification({ type: 'success', title: 'Saved', message: 'Auto-lock timeout updated.' });
  };

  const handleChangePw = async () => {
    if (newPw !== confirmPw) {
      addNotification({ type: 'error', title: 'Mismatch', message: 'New passwords do not match.' });
      return;
    }
    setPwLoading(true);
    try {
      const res = await window.veilo.auth.changePassword(oldPw, newPw);
      if (res.success) {
        addNotification({ type: 'success', title: 'Password Changed', message: 'Master password updated.' });
        setOldPw(''); setNewPw(''); setConfirmPw('');
      } else {
        addNotification({ type: 'error', title: 'Failed', message: res.error || 'Could not change password.' });
      }
    } finally { setPwLoading(false); }
  };

  const handleDeleteAll = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeleteLoading(true);
    try {
      const res = await window.veilo.auth.deleteAllData(deletePw);
      if (res.success) {
        setProjects([]);
        addNotification({ type: 'success', title: 'Data Deleted', message: 'All vault data has been erased.' });
        setDeleteOpen(false);
        setDeletePw(''); setDeleteConfirmText('');
        setAuthenticated(false);
        setLocked(true);
      } else {
        addNotification({ type: 'error', title: 'Failed', message: res.error || 'Could not delete data.' });
      }
    } finally { setDeleteLoading(false); }
  };

  return (
    <div className="space-y-5">
      <SectionCard title="Session" icon={Clock}>
        <div>
          <label className="label">Auto-lock Timeout</label>
          <select className="input" value={autoLock} onChange={e => setAutoLock(Number(e.target.value))}>
            <option value={1}>1 minute</option>
            <option value={5}>5 minutes</option>
            <option value={10}>10 minutes</option>
            <option value={30}>30 minutes</option>
            <option value={60}>1 hour</option>
            <option value={0}>Never</option>
          </select>
        </div>
        <div className="flex justify-end">
          <button onClick={handleSaveAutoLock} className="btn-primary"><Save size={14} /> Save</button>
        </div>
      </SectionCard>

      <SectionCard title="Master Password" icon={Key}>
        <p className="text-sm text-tx-secondary">Change the password used to unlock your vault.</p>
        {[
          { label: 'Current Password', val: oldPw, set: setOldPw, ph: 'Current master password...' },
          { label: 'New Password',     val: newPw, set: setNewPw, ph: 'New master password...' },
          { label: 'Confirm New',      val: confirmPw, set: setConfirmPw, ph: 'Confirm new password...' },
        ].map(({ label, val, set, ph }) => (
          <div key={label}>
            <label className="label">{label}</label>
            <input type="password" className="input" value={val} onChange={e => set(e.target.value)} placeholder={ph} />
          </div>
        ))}
        <div className="flex justify-end">
          <button onClick={handleChangePw} disabled={pwLoading || !oldPw || !newPw || !confirmPw} className="btn-primary">
            {pwLoading ? <RefreshCw size={14} className="animate-spin" /> : <Key size={14} />}
            {pwLoading ? 'Changing...' : 'Change Password'}
          </button>
        </div>
      </SectionCard>

      <SectionCard title="Danger Zone" icon={AlertTriangle}>
        <div className="flex items-center justify-between p-3.5 rounded-xl"
          style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)' }}>
          <div>
            <p className="text-sm font-medium" style={{ color: '#EF4444' }}>Delete All Data</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--tx-muted)' }}>
              Permanently erases all projects, files, carriers, and settings. Cannot be undone.
            </p>
          </div>
          <button onClick={() => setDeleteOpen(true)} className="btn-danger flex-shrink-0">
            <Trash2 size={13} /> Delete All
          </button>
        </div>
      </SectionCard>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete All Data">
        <div className="space-y-4">
          <div className="flex items-start gap-2 p-3 rounded-xl" style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
            <AlertTriangle size={15} style={{ color: '#EF4444', flexShrink: 0, marginTop: 2 }} />
            <p className="text-sm" style={{ color: '#EF4444' }}>
              This will permanently delete every project, file, carrier image, and setting. This action cannot be undone.
            </p>
          </div>
          <div>
            <label className="label">Confirm Master Password</label>
            <input type="password" className="input" value={deletePw} onChange={e => setDeletePw(e.target.value)} placeholder="Enter your master password..." />
          </div>
          <div>
            <label className="label">Type "DELETE" to confirm</label>
            <input className="input" value={deleteConfirmText} onChange={e => setDeleteConfirmText(e.target.value)} placeholder="DELETE" />
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <button onClick={() => setDeleteOpen(false)} className="btn-secondary">Cancel</button>
            <button
              onClick={handleDeleteAll}
              disabled={deleteLoading || !deletePw || deleteConfirmText !== 'DELETE'}
              className="btn-danger"
            >
              {deleteLoading ? 'Deleting...' : 'Delete Everything'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ── Encryption tab ───────────────────────────────────────────────
function EncryptionTab() {
  const { settings, updateSettings, addNotification } = useAppStore();
  const [cipher, setCipher] = useState(settings.cipher);
  const [kdf, setKdf] = useState(settings.kdf);
  const [defaultAlgo, setDefaultAlgo] = useState(settings.defaultAlgorithm);
  const [fingerprint, setFingerprint] = useState('----:----:----:----');
  const [keyVersion, setKeyVersion] = useState(1);
  const [rotatedAt, setRotatedAt] = useState<string | null>(null);
  const [rotateOpen, setRotateOpen] = useState(false);
  const [rotatePw, setRotatePw] = useState('');
  const [rotateLoading, setRotateLoading] = useState(false);

  const loadFingerprint = async () => {
    const res = await window.veilo?.auth.getFingerprint();
    if (res?.success) {
      setFingerprint(res.fingerprint || fingerprint);
      setKeyVersion(res.keyVersion || 1);
      setRotatedAt(res.rotatedAt || null);
    }
  };

  useEffect(() => { loadFingerprint(); }, []);

  const handleSave = () => {
    updateSettings({ cipher, kdf, defaultAlgorithm: defaultAlgo as never });
    addNotification({ type: 'success', title: 'Settings Saved', message: 'Encryption preferences updated.' });
  };

  const handleRotate = async () => {
    setRotateLoading(true);
    try {
      const res = await window.veilo.auth.rotateKey(rotatePw);
      if (res.success) {
        addNotification({ type: 'success', title: 'Key Rotated', message: 'Master key has been rotated successfully.' });
        await loadFingerprint();
        setRotateOpen(false);
        setRotatePw('');
      } else {
        addNotification({ type: 'error', title: 'Failed', message: res.error || 'Could not rotate key.' });
      }
    } finally { setRotateLoading(false); }
  };

  return (
    <div className="space-y-5">
      <SectionCard title="Cipher & Key Derivation" icon={Cpu}>
        <div>
          <label className="label">Cipher</label>
          <select className="input" value={cipher} onChange={e => setCipher(e.target.value)}>
            <option value="aes-256-gcm">AES-256-GCM</option>
            <option value="aes-256-cbc">AES-256-CBC</option>
            <option value="chacha20-poly1305">ChaCha20-Poly1305</option>
          </select>
        </div>
        <div>
          <label className="label">Key Derivation Function</label>
          <select className="input" value={kdf} onChange={e => setKdf(e.target.value)}>
            <option value="pbkdf2">PBKDF2 (600,000 iterations)</option>
            <option value="argon2id">Argon2id</option>
            <option value="scrypt">scrypt</option>
          </select>
        </div>
        <div>
          <label className="label">Default Steganography Algorithm</label>
          <select className="input" value={defaultAlgo} onChange={e => setDefaultAlgo(e.target.value as typeof defaultAlgo)}>
            <option value="lsb">LSB Sequential</option>
            <option value="lsb-random">LSB Randomized</option>
            <option value="lsb-edge">LSB Edge-Based</option>
          </select>
        </div>
        <div className="flex justify-end">
          <button onClick={handleSave} className="btn-primary"><Save size={14} /> Save Changes</button>
        </div>
      </SectionCard>

      <SectionCard title="Master Key" icon={Fingerprint}>
        <div className="p-3.5 rounded-xl" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-1)' }}>
          <p className="text-xs mb-1.5" style={{ color: 'var(--tx-muted)' }}>Master Key Fingerprint</p>
          <p className="text-sm font-mono text-tx-primary tracking-wider">{fingerprint}</p>
          <div className="flex items-center gap-3 mt-2 text-xs" style={{ color: 'var(--tx-muted)' }}>
            <span>Version {keyVersion}</span>
            {rotatedAt && <span>· Rotated {new Date(rotatedAt).toLocaleDateString()}</span>}
          </div>
        </div>
        <div className="flex items-center justify-between p-3.5 rounded-xl"
          style={{ background: 'rgba(129,140,248,0.06)', border: '1px solid rgba(129,140,248,0.15)' }}>
          <div>
            <p className="text-sm font-medium text-tx-primary">Rotate Master Key</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--tx-muted)' }}>
              Re-derives your key material with a fresh salt. Your password stays the same.
            </p>
          </div>
          <button onClick={() => setRotateOpen(true)} className="btn-secondary flex-shrink-0">
            <RotateCw size={13} /> Rotate Key
          </button>
        </div>
      </SectionCard>

      <Modal open={rotateOpen} onClose={() => setRotateOpen(false)} title="Rotate Master Key">
        <div className="space-y-4">
          <p className="text-sm text-tx-secondary">
            Enter your current password to confirm rotating the master key. This re-derives your encryption key with a new salt.
          </p>
          <div>
            <label className="label">Current Password</label>
            <input type="password" className="input" value={rotatePw} onChange={e => setRotatePw(e.target.value)} placeholder="Current master password..." />
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <button onClick={() => setRotateOpen(false)} className="btn-secondary">Cancel</button>
            <button onClick={handleRotate} disabled={rotateLoading || !rotatePw} className="btn-primary">
              {rotateLoading ? 'Rotating...' : 'Rotate Key'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ── Notifications tab ─────────────────────────────────────────────
function NotificationsTab() {
  const { settings, updateSettings, addNotification } = useAppStore();
  const [master, setMaster] = useState(settings.notifications);
  const [types, setTypes] = useState(settings.notificationTypes);

  const handleSave = () => {
    updateSettings({ notifications: master, notificationTypes: types });
    addNotification({ type: 'success', title: 'Settings Saved', message: 'Notification preferences updated.' });
  };

  const typeRows: { key: keyof typeof types; icon: React.ElementType; label: string; sub: string; color: string }[] = [
    { key: 'success', icon: CheckCircle, label: 'Success', sub: 'Completed operations, encoding, exports', color: '#22C55E' },
    { key: 'error',   icon: XCircle,     label: 'Error',   sub: 'Failed operations and validation errors', color: '#EF4444' },
    { key: 'warning', icon: AlertTriangle, label: 'Warning', sub: 'Capacity limits, weak passwords, risks', color: '#F59E0B' },
    { key: 'info',    icon: Info,        label: 'Info',    sub: 'General status and background updates', color: '#60A5FA' },
  ];

  return (
    <SectionCard title="Notifications" icon={Bell}>
      <SettingRow icon={Bell} label="Enable Notifications" sub="Master switch for all in-app notifications">
        <Toggle value={master} onChange={setMaster} />
      </SettingRow>

      <div>
        <label className="label">Notification Types</label>
        <div className="space-y-2">
          {typeRows.map(({ key, icon: Icon, label, sub, color }) => (
            <div
              key={key}
              className="flex items-center justify-between p-3 rounded-xl"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-1)', opacity: master ? 1 : 0.5 }}
            >
              <div className="flex items-center gap-2.5">
                <Icon size={15} style={{ color }} />
                <div>
                  <p className="text-sm font-medium text-tx-primary">{label}</p>
                  <p className="text-xs" style={{ color: 'var(--tx-muted)' }}>{sub}</p>
                </div>
              </div>
              <Toggle
                value={types[key]}
                onChange={(v) => { if (master) setTypes(t => ({ ...t, [key]: v })); }}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={handleSave} className="btn-primary"><Save size={14} /> Save Changes</button>
      </div>
    </SectionCard>
  );
}

// ── Storage tab ────────────────────────────────────────────────────
function StorageTab() {
  const { settings, updateSettings, addNotification } = useAppStore();
  const [compression, setCompression] = useState(settings.compressionEnabled);
  const [dataPath, setDataPath] = useState('');

  useEffect(() => { window.veilo?.shell.getUserDataPath().then(setDataPath); }, []);

  const handleSave = () => {
    updateSettings({ compressionEnabled: compression });
    addNotification({ type: 'success', title: 'Settings Saved', message: 'Storage preferences updated.' });
  };

  return (
    <div className="space-y-5">
      <SectionCard title="Compression" icon={Sparkles}>
        <SettingRow icon={HardDrive} label="Compress Before Storing" sub="Gzip compression to reduce payload size before encryption">
          <Toggle value={compression} onChange={setCompression} />
        </SettingRow>
        <div className="flex justify-end">
          <button onClick={handleSave} className="btn-primary"><Save size={14} /> Save Changes</button>
        </div>
      </SectionCard>

      <SectionCard title="Storage Location" icon={FolderOpen}>
        <div className="p-3 rounded-xl" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-1)' }}>
          <p className="text-xs mb-1.5" style={{ color: 'var(--tx-muted)' }}>App Data Directory</p>
          <p className="text-xs font-mono break-all text-tx-secondary">{dataPath || 'Loading...'}</p>
        </div>
        <button onClick={() => dataPath && window.veilo.shell.openFile(dataPath)} className="btn-secondary">
          <FolderOpen size={13} /> Open Data Folder
        </button>
      </SectionCard>

      <SectionCard title="About Veilo" icon={Shield}>
        <div className="space-y-2 text-sm text-tx-secondary">
          <div className="flex justify-between"><span style={{ color: 'var(--tx-muted)' }}>Version</span><span>1.0.0</span></div>
          <div className="flex justify-between"><span style={{ color: 'var(--tx-muted)' }}>Encryption</span><span>AES-256-GCM · PBKDF2</span></div>
          <div className="flex justify-between"><span style={{ color: 'var(--tx-muted)' }}>Algorithms</span><span>LSB · Randomized · Edge</span></div>
          <div className="flex justify-between"><span style={{ color: 'var(--tx-muted)' }}>Formats</span><span>PNG (lossless)</span></div>
        </div>
      </SectionCard>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────
export default function Settings() {
  const [activeTab, setActiveTab] = useState<TabId>('general');

  return (
    <div className="p-7 animate-fade-in max-w-3xl">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-tx-primary">Settings</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--tx-muted)' }}>Configure Veilo preferences and security</p>
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-1 mb-6 p-1 rounded-xl overflow-x-auto"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-1)', width: 'fit-content' }}>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap"
            style={{
              background: activeTab === id ? 'rgba(129,140,248,0.14)' : 'transparent',
              color: activeTab === id ? '#A78BFA' : 'var(--tx-muted)',
            }}
            onMouseEnter={e => { if (activeTab !== id) (e.currentTarget as HTMLElement).style.color = 'var(--tx-secondary)'; }}
            onMouseLeave={e => { if (activeTab !== id) (e.currentTarget as HTMLElement).style.color = 'var(--tx-muted)'; }}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'general'       && <GeneralTab />}
      {activeTab === 'security'      && <SecurityTab />}
      {activeTab === 'encryption'    && <EncryptionTab />}
      {activeTab === 'notifications' && <NotificationsTab />}
      {activeTab === 'storage'       && <StorageTab />}
    </div>
  );
}

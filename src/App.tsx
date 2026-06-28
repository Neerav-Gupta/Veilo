import React, { useEffect, useRef } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAppStore } from './store/appStore';
import Layout from './components/Layout';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import NewBackup from './pages/NewBackup';
import Restore from './pages/Restore';
import Projects from './pages/Projects';
import ProjectDetail from './pages/ProjectDetail';
import Settings from './pages/Settings';
import Experiments from './pages/Experiments';
import Benchmarks from './pages/Benchmarks';
import ResearchDashboard from './pages/ResearchDashboard';
import StegExplorer from './pages/StegExplorer';
import Notifications from './components/ui/Notifications';

declare global {
  interface Window {
    veilo: {
      auth: {
        setup: (password: string) => Promise<{ success: boolean; error?: string }>;
        login: (password: string) => Promise<{ success: boolean; error?: string }>;
        lock: () => Promise<{ success: boolean }>;
        unlock: (password: string) => Promise<{ success: boolean; error?: string }>;
        checkStatus: () => Promise<{ isSetup: boolean; isLocked: boolean }>;
        changePassword: (oldPw: string, newPw: string) => Promise<{ success: boolean; error?: string }>;
        getFingerprint: () => Promise<{ success: boolean; fingerprint?: string; keyVersion?: number; rotatedAt?: string }>;
        rotateKey: (currentPassword: string) => Promise<{ success: boolean; fingerprint?: string; keyVersion?: number; error?: string }>;
        deleteAllData: (currentPassword: string) => Promise<{ success: boolean; error?: string }>;
      };
      appSettings: {
        get: () => Promise<{ success: boolean; settings?: Record<string, unknown> }>;
        set: (patch: Record<string, unknown>) => Promise<{ success: boolean; settings?: Record<string, unknown> }>;
      };
      projects: {
        create: (data: unknown) => Promise<{ success: boolean; project?: unknown; error?: string }>;
        list: () => Promise<{ success: boolean; projects?: unknown[] }>;
        get: (id: string) => Promise<{ success: boolean; project?: unknown }>;
        rename: (id: string, name: string) => Promise<{ success: boolean }>;
        delete: (id: string) => Promise<{ success: boolean }>;
        update: (id: string, data: unknown) => Promise<{ success: boolean; project?: unknown }>;
        export: (id: string) => Promise<{ success: boolean; report?: unknown }>;
        exportReport: (id: string) => Promise<{ success: boolean; html?: string; error?: string }>;
        saveConfig: (id: string) => Promise<{ success: boolean; config?: unknown; error?: string }>;
      };
      files: {
        add: (projectId: string, paths: string[]) => Promise<{ success: boolean; files?: unknown[]; error?: string }>;
        remove: (projectId: string, fileId: string) => Promise<{ success: boolean }>;
        list: (projectId: string) => Promise<{ success: boolean; files?: unknown[] }>;
        getMetadata: (path: string) => Promise<{ success: boolean; metadata?: unknown }>;
        pickFiles: () => Promise<{ cancelled: boolean; paths: string[] }>;
        pickFolder: () => Promise<{ cancelled: boolean; path: string }>;
        readFile: (path: string) => Promise<{ success: boolean; data?: string }>;
        computeHash: (path: string) => Promise<{ success: boolean; hash?: string }>;
      };
      steganography: {
        encode: (options: unknown) => Promise<{ success: boolean; outputPath?: string; psnr?: number; ssim?: number; encodeTime?: number; payloadSize?: number; encodedSize?: number; usagePercent?: number; originalSize?: number; compressedSize?: number; compressionRatio?: number; bytesSaved?: number; error?: string }>;
        decode: (options: unknown) => Promise<{ success: boolean; outputDir?: string; meta?: unknown; files?: unknown[]; decodeTime?: number; error?: string }>;
        analyze: (imagePath: string) => Promise<{ success: boolean; analysis?: unknown; error?: string }>;
        getCapacity: (imagePath: string, payloadSize: number) => Promise<{ success: boolean; analysis?: unknown }>;
        getPSNR: (orig: string, enc: string) => Promise<{ success: boolean; psnr?: number }>;
        getSSIM: (orig: string, enc: string) => Promise<{ success: boolean; ssim?: number }>;
        detectPayload: (imagePath: string) => Promise<{ success: boolean; hasPayload: boolean; algorithm?: string; payloadSize?: number; isEncrypted?: boolean; projectName?: string; fileCount?: number; isMultiPart?: boolean; groupId?: string; partIndex?: number; totalParts?: number }>;
        getHeatmap: (imagePath: string) => Promise<{ success: boolean; heatmap?: number[][]; modifiedPixels?: unknown[]; width?: number; height?: number }>;
        addCarrier: (projectId: string, paths: string[]) => Promise<{ success: boolean; carriers?: unknown[]; skipped?: string[]; error?: string }>;
        removeCarrier: (projectId: string, carrierId: string) => Promise<{ success: boolean; error?: string }>;
        verifyCarrier: (options: unknown) => Promise<{
          success: boolean; payloadIntact?: boolean; fileCount?: number; matchedCount?: number;
          corruptedCount?: number; files?: Array<{ name: string; size: number; expectedHash: string; actualHash: string; hashMatch: boolean; corrupted: boolean }>;
          verifiedAt?: string; error?: string;
        }>;
        planSplit: (options: unknown) => Promise<{
          success: boolean; originalSize?: number; compressedSize?: number; finalPayloadSize?: number;
          compressionRatio?: number; bytesSaved?: number; requiredImages?: number; fits?: boolean;
          totalAvailableAcrossPool?: number; selectedCarriers?: Array<{ id: string; name: string; capacity: number }>;
          error?: string;
        }>;
        encodeSplit: (options: unknown) => Promise<{
          success: boolean; groupId?: string; totalParts?: number; originalSize?: number; compressedSize?: number;
          finalPayloadSize?: number; compressionRatio?: number; bytesSaved?: number;
          parts?: Array<{ carrierId: string; name: string; outputPath: string; psnr: number; ssim: number; encodedSize: number; partIndex: number }>;
          error?: string;
        }>;
        decodeSplit: (options: unknown) => Promise<{
          success: boolean; decodeTime?: number; outputDir?: string; meta?: unknown; files?: unknown[];
          totalParts?: number; groupId?: string; collected?: number; error?: string;
        }>;
        pickCarriers: () => Promise<{ cancelled: boolean; paths: string[] }>;
        saveEncodedImage: (projectId: string, carrierId: string, outputPath?: string) => Promise<{ success: boolean; path?: string; error?: string }>;
      };
      encryption: {
        encrypt: (data: string, password: string) => Promise<{ success: boolean; data?: string }>;
        decrypt: (data: string, password: string) => Promise<{ success: boolean; data?: string }>;
        verify: (password: string) => Promise<{ success: boolean }>;
        generateKey: () => Promise<{ success: boolean; key?: string }>;
      };
      experiments: {
        run: (config: unknown) => Promise<{ success: boolean; results?: unknown[]; error?: string }>;
        benchmark: (algorithm: string, iterations: number) => Promise<{ success: boolean; benchmark?: unknown }>;
        getResults: () => Promise<{ success: boolean; results?: unknown[] }>;
        clearResults: () => Promise<{ success: boolean }>;
        exportReport: (format: 'json' | 'html') => Promise<{ success: boolean; data?: string; mimeType?: string }>;
        runComparison: (algorithms: string[], imagePath: string, payloadSize: number) => Promise<{ success: boolean; results?: unknown[] }>;
      };
      shell: {
        openFile: (path: string) => Promise<void>;
        openExternal: (url: string) => Promise<void>;
        saveDialog: (opts: unknown) => Promise<{ cancelled: boolean; path?: string }>;
        getAppVersion: () => Promise<string>;
        getUserDataPath: () => Promise<string>;
      };
      window: {
        minimize: () => Promise<void>;
        maximize: () => Promise<void>;
        close: () => Promise<void>;
        isMaximized: () => Promise<boolean>;
        onStateChange: (cb: (state: string) => void) => void;
        offStateChange: (cb: (state: string) => void) => void;
      };
      on: (channel: string, cb: (...args: unknown[]) => void) => void;
      off: (channel: string, cb: (...args: unknown[]) => void) => void;
    };
  }
}

const AUTO_LOCK_CHECK = 30_000; // check every 30s

function App() {
  const {
    isAuthenticated, isSetup, isLocked,
    settings, lastActivity,
    setIsSetup, setAuthenticated, setLocked, updateActivity,
    setProjects, updateSettings,
  } = useAppStore();

  const activityTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Apply theme (dark / light / system) to the document root
  useEffect(() => {
    const apply = () => {
      const isLight = settings.theme === 'light' ||
        (settings.theme === 'system' && !window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('theme-light', isLight);
    };
    apply();
    if (settings.theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [settings.theme]);

  // Check auth status on mount
  useEffect(() => {
    if (window.veilo) {
      window.veilo.auth.checkStatus().then((status) => {
        setIsSetup(status.isSetup);
        if (!status.isSetup) {
          // First run, not locked
        }
      });
      window.veilo.appSettings.get().then((res) => {
        if (res.success && res.settings) {
          useAppStore.setState((s) => ({ settings: { ...s.settings, ...res.settings } }));
        }
      });
    }
  }, []);

  // Load projects when authenticated
  useEffect(() => {
    if (isAuthenticated && window.veilo) {
      window.veilo.projects.list().then((res) => {
        if (res.success && res.projects) {
          setProjects(res.projects as never);
        }
      });
    }
  }, [isAuthenticated]);

  // Auto-lock timer
  useEffect(() => {
    if (!isAuthenticated) return;
    if (activityTimer.current) clearInterval(activityTimer.current);

    activityTimer.current = setInterval(() => {
      const elapsed = Date.now() - lastActivity;
      const lockMs = settings.autoLockMinutes * 60_000;
      if (elapsed >= lockMs) {
        setLocked(true);
        setAuthenticated(false);
      }
    }, AUTO_LOCK_CHECK);

    return () => {
      if (activityTimer.current) clearInterval(activityTimer.current);
    };
  }, [isAuthenticated, lastActivity, settings.autoLockMinutes]);

  // Activity listener
  useEffect(() => {
    const handleActivity = () => updateActivity();
    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('keydown', handleActivity);
    return () => {
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
    };
  }, []);

  // Prevent Electron's default "navigate to dropped file" behavior outside dropzones
  useEffect(() => {
    const preventDefault = (e: DragEvent) => e.preventDefault();
    window.addEventListener('dragover', preventDefault);
    window.addEventListener('drop', preventDefault);
    return () => {
      window.removeEventListener('dragover', preventDefault);
      window.removeEventListener('drop', preventDefault);
    };
  }, []);

  if (!isAuthenticated || isLocked) {
    return (
      <>
        <Auth />
        <Notifications />
      </>
    );
  }

  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="new-backup" element={<NewBackup />} />
          <Route path="restore" element={<Restore />} />
          <Route path="projects" element={<Projects />} />
          <Route path="projects/:id" element={<ProjectDetail />} />
          <Route path="settings" element={<Settings />} />
          <Route path="experiments" element={<Experiments />} />
          <Route path="benchmarks" element={<Benchmarks />} />
          <Route path="research" element={<ResearchDashboard />} />
          <Route path="steg-explorer" element={<StegExplorer />} />
        </Route>
      </Routes>
      <Notifications />
    </HashRouter>
  );
}

export default App;

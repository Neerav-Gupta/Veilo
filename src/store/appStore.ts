import { create } from 'zustand';
import type {
  Project,
  AppSettings,
  Notification,
  ExperimentResult,
  BenchmarkResult,
  OperationProgress,
} from '../types';

interface AppState {
  // Auth
  isAuthenticated: boolean;
  isSetup: boolean;
  isLocked: boolean;
  lastActivity: number;

  // Projects
  projects: Project[];
  activeProject: Project | null;

  // Settings
  settings: AppSettings;

  // Notifications
  notifications: Notification[];

  // Experiments
  experimentResults: ExperimentResult[];
  benchmarkResults: BenchmarkResult[];

  // Progress
  currentOperation: OperationProgress | null;

  // UI state
  sidebarOpen: boolean;
  activePage: string;

  // Actions
  setAuthenticated: (v: boolean) => void;
  setIsSetup: (v: boolean) => void;
  setLocked: (v: boolean) => void;
  updateActivity: () => void;

  setProjects: (projects: Project[]) => void;
  addProject: (project: Project) => void;
  updateProject: (project: Project) => void;
  removeProject: (id: string) => void;
  setActiveProject: (project: Project | null) => void;

  updateSettings: (settings: Partial<AppSettings>) => void;

  addNotification: (n: Omit<Notification, 'id' | 'timestamp'>) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;

  setExperimentResults: (results: ExperimentResult[]) => void;
  addExperimentResult: (result: ExperimentResult) => void;
  setBenchmarkResults: (results: BenchmarkResult[]) => void;

  setCurrentOperation: (op: OperationProgress | null) => void;

  setSidebarOpen: (v: boolean) => void;
  setActivePage: (page: string) => void;
}

const defaultSettings: AppSettings = {
  theme: 'dark',
  vaultName: 'My Vault',
  autoLockMinutes: 5,
  defaultAlgorithm: 'lsb',
  defaultEncryption: true,
  dataDir: '',
  notifications: true,
  notificationTypes: { success: true, error: true, warning: true, info: true },
  compressionEnabled: true,
  cipher: 'aes-256-gcm',
  kdf: 'pbkdf2',
};

export const useAppStore = create<AppState>((set, get) => ({
  isAuthenticated: false,
  isSetup: false,
  isLocked: false,
  lastActivity: Date.now(),

  projects: [],
  activeProject: null,

  settings: defaultSettings,

  notifications: [],

  experimentResults: [],
  benchmarkResults: [],

  currentOperation: null,

  sidebarOpen: true,
  activePage: 'dashboard',

  setAuthenticated: (v) => set({ isAuthenticated: v }),
  setIsSetup: (v) => set({ isSetup: v }),
  setLocked: (v) => set({ isLocked: v }),
  updateActivity: () => set({ lastActivity: Date.now() }),

  setProjects: (projects) => set({ projects }),
  addProject: (project) =>
    set((s) => ({ projects: [...s.projects, project] })),
  updateProject: (project) =>
    set((s) => ({
      projects: s.projects.map((p) => (p.id === project.id ? project : p)),
      activeProject:
        s.activeProject?.id === project.id ? project : s.activeProject,
    })),
  removeProject: (id) =>
    set((s) => ({
      projects: s.projects.filter((p) => p.id !== id),
      activeProject: s.activeProject?.id === id ? null : s.activeProject,
    })),
  setActiveProject: (project) => set({ activeProject: project }),

  updateSettings: (settings) => {
    set((s) => ({ settings: { ...s.settings, ...settings } }));
    window.veilo?.appSettings.set(settings as Record<string, unknown>);
  },

  addNotification: (n) => {
    const { settings } = get();
    if (!settings.notifications) return;
    if (settings.notificationTypes && settings.notificationTypes[n.type] === false) return;
    const notification: Notification = {
      ...n,
      id: crypto.randomUUID(),
      timestamp: Date.now(),
    };
    set((s) => ({ notifications: [notification, ...s.notifications].slice(0, 20) }));
    // Auto-remove after 5 seconds
    setTimeout(() => {
      get().removeNotification(notification.id);
    }, 5000);
  },
  removeNotification: (id) =>
    set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) })),
  clearNotifications: () => set({ notifications: [] }),

  setExperimentResults: (results) => set({ experimentResults: results }),
  addExperimentResult: (result) =>
    set((s) => ({ experimentResults: [...s.experimentResults, result] })),
  setBenchmarkResults: (results) => set({ benchmarkResults: results }),

  setCurrentOperation: (op) => set({ currentOperation: op }),

  setSidebarOpen: (v) => set({ sidebarOpen: v }),
  setActivePage: (page) => set({ activePage: page }),
}));

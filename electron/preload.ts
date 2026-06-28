import { contextBridge, ipcRenderer } from 'electron';

const invoke = (channel: string, ...args: unknown[]) =>
  ipcRenderer.invoke(channel, ...args);

const on = (channel: string, callback: (...args: unknown[]) => void) => {
  ipcRenderer.on(channel, (_event, ...args) => callback(...args));
};

const off = (channel: string, callback: (...args: unknown[]) => void) => {
  ipcRenderer.removeListener(channel, callback as never);
};

contextBridge.exposeInMainWorld('veilo', {
  auth: {
    setup: (password: string) => invoke('auth-setup', password),
    login: (password: string) => invoke('auth-login', password),
    lock: () => invoke('auth-lock'),
    unlock: (password: string) => invoke('auth-unlock', password),
    checkStatus: () => invoke('auth-check-status'),
    changePassword: (oldPw: string, newPw: string) =>
      invoke('auth-change-password', oldPw, newPw),
    getFingerprint: () => invoke('auth-get-fingerprint'),
    rotateKey: (currentPassword: string) => invoke('auth-rotate-key', currentPassword),
    deleteAllData: (currentPassword: string) => invoke('auth-delete-all-data', currentPassword),
  },
  appSettings: {
    get: () => invoke('settings-get'),
    set: (patch: unknown) => invoke('settings-set', patch),
  },
  projects: {
    create: (data: unknown) => invoke('projects-create', data),
    list: () => invoke('projects-list'),
    get: (id: string) => invoke('projects-get', id),
    rename: (id: string, name: string) => invoke('projects-rename', id, name),
    delete: (id: string) => invoke('projects-delete', id),
    update: (id: string, data: unknown) => invoke('projects-update', id, data),
    export: (id: string) => invoke('projects-export', id),
    exportReport: (id: string) => invoke('projects-export-report', id),
    saveConfig: (id: string) => invoke('projects-save-config', id),
  },
  files: {
    add: (projectId: string, filePaths: string[]) =>
      invoke('files-add', projectId, filePaths),
    remove: (projectId: string, fileId: string) =>
      invoke('files-remove', projectId, fileId),
    list: (projectId: string) => invoke('files-list', projectId),
    getMetadata: (filePath: string) => invoke('files-get-metadata', filePath),
    pickFiles: () => invoke('files-pick'),
    pickFolder: () => invoke('files-pick-folder'),
    readFile: (filePath: string) => invoke('files-read', filePath),
    computeHash: (filePath: string) => invoke('files-hash', filePath),
  },
  steganography: {
    encode: (options: unknown) => invoke('steg-encode', options),
    decode: (options: unknown) => invoke('steg-decode', options),
    analyze: (imagePath: string) => invoke('steg-analyze', imagePath),
    getCapacity: (imagePath: string, payloadSize: number) =>
      invoke('steg-capacity', imagePath, payloadSize),
    getPSNR: (original: string, encoded: string) =>
      invoke('steg-psnr', original, encoded),
    getSSIM: (original: string, encoded: string) =>
      invoke('steg-ssim', original, encoded),
    detectPayload: (imagePath: string) => invoke('steg-detect', imagePath),
    getHeatmap: (imagePath: string) => invoke('steg-heatmap', imagePath),
    addCarrier: (projectId: string, imagePaths: string[]) =>
      invoke('steg-add-carrier', projectId, imagePaths),
    removeCarrier: (projectId: string, carrierId: string) =>
      invoke('steg-remove-carrier', projectId, carrierId),
    verifyCarrier: (options: unknown) => invoke('steg-verify-carrier', options),
    planSplit: (options: unknown) => invoke('steg-plan-split', options),
    encodeSplit: (options: unknown) => invoke('steg-encode-split', options),
    decodeSplit: (options: unknown) => invoke('steg-decode-split', options),
    pickCarriers: () => invoke('steg-pick-carriers'),
    saveEncodedImage: (projectId: string, carrierId: string, outputPath?: string) =>
      invoke('steg-save-encoded', projectId, carrierId, outputPath),
  },
  encryption: {
    encrypt: (data: string, password: string) =>
      invoke('enc-encrypt', data, password),
    decrypt: (data: string, password: string) =>
      invoke('enc-decrypt', data, password),
    verify: (password: string) => invoke('enc-verify', password),
    generateKey: () => invoke('enc-generate-key'),
  },
  experiments: {
    run: (config: unknown) => invoke('exp-run', config),
    benchmark: (algorithm: string, iterations: number) =>
      invoke('exp-benchmark', algorithm, iterations),
    getResults: () => invoke('exp-get-results'),
    clearResults: () => invoke('exp-clear-results'),
    exportReport: (format: 'json' | 'html') => invoke('exp-export-report', format),
    runComparison: (algorithms: string[], imagePath: string, payloadSize: number) =>
      invoke('exp-compare', algorithms, imagePath, payloadSize),
  },
  shell: {
    openFile: (filePath: string) => invoke('shell-show-item', filePath),
    openExternal: (url: string) => invoke('shell-open-external', url),
    saveDialog: (options: unknown) => invoke('shell-save-dialog', options),
    getAppVersion: () => invoke('get-app-version'),
    getUserDataPath: () => invoke('get-user-data-path'),
  },
  window: {
    minimize: () => invoke('window-minimize'),
    maximize: () => invoke('window-maximize'),
    close: () => invoke('window-close'),
    isMaximized: () => invoke('window-is-maximized'),
    onStateChange: (cb: (state: string) => void) => on('window-state-changed', cb as never),
    offStateChange: (cb: (state: string) => void) => off('window-state-changed', cb as never),
  },
  on: (channel: string, callback: (...args: unknown[]) => void) =>
    on(channel, callback),
  off: (channel: string, callback: (...args: unknown[]) => void) =>
    off(channel, callback),
});

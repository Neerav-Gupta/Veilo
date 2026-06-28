import { IpcMain } from 'electron';
// @ts-ignore
import Store from 'electron-store';

const store = new Store({ name: 'veilo-settings' });

const defaultSettings = {
  theme: 'dark',
  vaultName: 'My Vault',
  autoLockMinutes: 5,
  defaultAlgorithm: 'lsb',
  defaultEncryption: true,
  notifications: true,
  notificationTypes: { success: true, error: true, warning: true, info: true },
  compressionEnabled: true,
  cipher: 'aes-256-gcm',
  kdf: 'pbkdf2',
};

export function registerSettingsHandlers(ipcMain: IpcMain) {
  ipcMain.handle('settings-get', () => {
    return { success: true, settings: { ...defaultSettings, ...(store.get('settings', {}) as object) } };
  });

  ipcMain.handle('settings-set', (_evt, patch: Record<string, unknown>) => {
    const current = { ...defaultSettings, ...(store.get('settings', {}) as object) };
    const updated = { ...current, ...patch };
    store.set('settings', updated);
    return { success: true, settings: updated };
  });
}

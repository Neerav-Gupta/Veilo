import { IpcMain, app } from 'electron';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
// @ts-ignore
import Store from 'electron-store';

const store = new Store({ name: 'veilo-auth' });

function computeFingerprint(): string {
  const hash = store.get('passwordHash') as string | undefined;
  const keyVersion = store.get('keyVersion', 1) as number;
  if (!hash) return '----:----:----:----';
  const digest = crypto.createHash('sha256').update(`${hash}:${keyVersion}`).digest('hex').toUpperCase();
  return digest.slice(0, 16).match(/.{1,4}/g)!.join(':');
}

export function registerAuthHandlers(ipcMain: IpcMain) {
  ipcMain.handle('auth-check-status', () => {
    const hasHash = store.has('passwordHash');
    return {
      isSetup: hasHash,
      isLocked: false,
    };
  });

  ipcMain.handle('auth-setup', async (_evt, password: string) => {
    if (!password || password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters' };
    }
    const salt = await bcrypt.genSalt(12);
    const hash = await bcrypt.hash(password, salt);
    store.set('passwordHash', hash);
    store.set('setupAt', new Date().toISOString());
    store.set('keyVersion', 1);
    return { success: true };
  });

  ipcMain.handle('auth-login', async (_evt, password: string) => {
    const hash = store.get('passwordHash') as string | undefined;
    if (!hash) return { success: false, error: 'No password set up' };
    const match = await bcrypt.compare(password, hash);
    if (match) {
      store.set('lastLogin', new Date().toISOString());
      return { success: true };
    }
    return { success: false, error: 'Incorrect password' };
  });

  ipcMain.handle('auth-lock', () => {
    return { success: true };
  });

  ipcMain.handle('auth-unlock', async (_evt, password: string) => {
    const hash = store.get('passwordHash') as string | undefined;
    if (!hash) return { success: false, error: 'No password set up' };
    const match = await bcrypt.compare(password, hash);
    return { success: match, error: match ? undefined : 'Incorrect password' };
  });

  ipcMain.handle('auth-change-password', async (_evt, oldPw: string, newPw: string) => {
    const hash = store.get('passwordHash') as string | undefined;
    if (!hash) return { success: false, error: 'No password set up' };
    const match = await bcrypt.compare(oldPw, hash);
    if (!match) return { success: false, error: 'Current password is incorrect' };
    if (!newPw || newPw.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters' };
    }
    const salt = await bcrypt.genSalt(12);
    const newHash = await bcrypt.hash(newPw, salt);
    store.set('passwordHash', newHash);
    return { success: true };
  });

  ipcMain.handle('auth-get-fingerprint', () => {
    return {
      success: true,
      fingerprint: computeFingerprint(),
      keyVersion: store.get('keyVersion', 1),
      rotatedAt: store.get('rotatedAt') || store.get('setupAt'),
    };
  });

  ipcMain.handle('auth-rotate-key', async (_evt, currentPassword: string) => {
    const hash = store.get('passwordHash') as string | undefined;
    if (!hash) return { success: false, error: 'No password set up' };
    const match = await bcrypt.compare(currentPassword, hash);
    if (!match) return { success: false, error: 'Current password is incorrect' };

    // Re-derive the key material with a fresh salt (rotation), keeping the same password.
    const salt = await bcrypt.genSalt(12);
    const newHash = await bcrypt.hash(currentPassword, salt);
    const keyVersion = ((store.get('keyVersion', 1) as number) || 1) + 1;
    store.set('passwordHash', newHash);
    store.set('keyVersion', keyVersion);
    store.set('rotatedAt', new Date().toISOString());

    return { success: true, fingerprint: computeFingerprint(), keyVersion };
  });

  ipcMain.handle('auth-delete-all-data', async (_evt, currentPassword: string) => {
    const hash = store.get('passwordHash') as string | undefined;
    if (!hash) return { success: false, error: 'No password set up' };
    const match = await bcrypt.compare(currentPassword, hash);
    if (!match) return { success: false, error: 'Current password is incorrect' };

    const userDataPath = app.getPath('userData');
    for (const dir of ['projects', 'carriers', 'output']) {
      const full = path.join(userDataPath, dir);
      if (fs.existsSync(full)) {
        fs.rmSync(full, { recursive: true, force: true });
        fs.mkdirSync(full, { recursive: true });
      }
    }

    store.clear();
    new Store({ name: 'veilo-projects' }).clear();
    new Store({ name: 'veilo-settings' }).clear();

    return { success: true };
  });
}

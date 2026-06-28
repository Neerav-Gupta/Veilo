import { IpcMain } from 'electron';
import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_LEN = 32;
const SALT_LEN = 32;
const IV_LEN = 16;
const TAG_LEN = 16;
const PBKDF2_ITERATIONS = 600000;
const PBKDF2_DIGEST = 'sha256';

function deriveKey(password: string, salt: Buffer): Buffer {
  return crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_LEN, PBKDF2_DIGEST);
}

export function encryptBuffer(data: Buffer, password: string): Buffer {
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const key = deriveKey(password, salt);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  const tag = cipher.getAuthTag();

  // Layout: [salt(32)][iv(16)][tag(16)][encrypted]
  return Buffer.concat([salt, iv, tag, encrypted]);
}

export function decryptBuffer(data: Buffer, password: string): Buffer {
  if (data.length < SALT_LEN + IV_LEN + TAG_LEN) {
    throw new Error('Invalid encrypted data');
  }
  const salt = data.subarray(0, SALT_LEN);
  const iv = data.subarray(SALT_LEN, SALT_LEN + IV_LEN);
  const tag = data.subarray(SALT_LEN + IV_LEN, SALT_LEN + IV_LEN + TAG_LEN);
  const encrypted = data.subarray(SALT_LEN + IV_LEN + TAG_LEN);

  const key = deriveKey(password, salt);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

export function registerEncryptionHandlers(ipcMain: IpcMain) {
  ipcMain.handle('enc-encrypt', async (_evt, dataB64: string, password: string) => {
    try {
      const data = Buffer.from(dataB64, 'base64');
      const encrypted = encryptBuffer(data, password);
      return { success: true, data: encrypted.toString('base64') };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('enc-decrypt', async (_evt, dataB64: string, password: string) => {
    try {
      const data = Buffer.from(dataB64, 'base64');
      const decrypted = decryptBuffer(data, password);
      return { success: true, data: decrypted.toString('base64') };
    } catch (err: unknown) {
      return { success: false, error: 'Decryption failed - wrong password or corrupted data' };
    }
  });

  ipcMain.handle('enc-verify', async (_evt, password: string) => {
    // Used to verify a password without actually encrypting anything
    return { success: password.length >= 6 };
  });

  ipcMain.handle('enc-generate-key', () => {
    const key = crypto.randomBytes(KEY_LEN);
    return { success: true, key: key.toString('hex') };
  });
}

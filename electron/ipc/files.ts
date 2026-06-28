import { IpcMain, App, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
// @ts-ignore
import Store from 'electron-store';

const store = new Store({ name: 'veilo-projects' });

function computeFileHash(filePath: string): string {
  const data = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(data).digest('hex');
}

function getFileSize(filePath: string): number {
  try {
    return fs.statSync(filePath).size;
  } catch {
    return 0;
  }
}

export function registerFileHandlers(ipcMain: IpcMain, app: App) {
  ipcMain.handle('files-pick', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      title: 'Select Files to Add',
    });
    return { cancelled: result.canceled, paths: result.filePaths };
  });

  ipcMain.handle('files-pick-folder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select Folder',
    });
    return { cancelled: result.canceled, path: result.filePaths[0] };
  });

  ipcMain.handle('shell-save-dialog', async (_evt, options: Electron.SaveDialogOptions) => {
    const result = await dialog.showSaveDialog(options || {});
    return { cancelled: result.canceled, path: result.filePath };
  });

  ipcMain.handle('files-add', async (_evt, projectId: string, filePaths: string[]) => {
    const projects = store.get('projects', []) as Array<Record<string, unknown>>;
    const idx = projects.findIndex((p) => p['id'] === projectId);
    if (idx === -1) return { success: false, error: 'Project not found' };

    const dataDir = app.getPath('userData');
    const projectDir = path.join(dataDir, 'projects', projectId, 'files');
    if (!fs.existsSync(projectDir)) fs.mkdirSync(projectDir, { recursive: true });

    const addedFiles: unknown[] = [];
    for (const filePath of filePaths) {
      if (!fs.existsSync(filePath)) continue;
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) continue;

      const fileId = crypto.randomUUID();
      const fileName = path.basename(filePath);
      const destPath = path.join(projectDir, `${fileId}_${fileName}`);
      fs.copyFileSync(filePath, destPath);

      const hash = computeFileHash(destPath);
      const fileRecord = {
        id: fileId,
        name: fileName,
        path: destPath,
        size: stat.size,
        type: path.extname(fileName).slice(1) || 'unknown',
        hash,
        addedAt: new Date().toISOString(),
      };
      addedFiles.push(fileRecord);
    }

    const existing = (projects[idx]['files'] as unknown[]) || [];
    projects[idx]['files'] = [...existing, ...addedFiles];

    // Recalculate total size
    const allFiles = projects[idx]['files'] as Array<{ size: number }>;
    projects[idx]['totalSize'] = allFiles.reduce((sum, f) => sum + f.size, 0);
    projects[idx]['modifiedAt'] = new Date().toISOString();

    store.set('projects', projects);
    return { success: true, files: addedFiles };
  });

  ipcMain.handle('files-remove', (_evt, projectId: string, fileId: string) => {
    const projects = store.get('projects', []) as Array<Record<string, unknown>>;
    const idx = projects.findIndex((p) => p['id'] === projectId);
    if (idx === -1) return { success: false, error: 'Project not found' };

    const files = (projects[idx]['files'] as Array<{ id: string; path: string }>) || [];
    const file = files.find((f) => f.id === fileId);
    if (file && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }

    projects[idx]['files'] = files.filter((f) => f.id !== fileId);
    const remaining = projects[idx]['files'] as Array<{ size: number }>;
    projects[idx]['totalSize'] = remaining.reduce((sum, f) => sum + f.size, 0);
    projects[idx]['modifiedAt'] = new Date().toISOString();

    store.set('projects', projects);
    return { success: true };
  });

  ipcMain.handle('files-list', (_evt, projectId: string) => {
    const projects = store.get('projects', []) as Array<Record<string, unknown>>;
    const project = projects.find((p) => p['id'] === projectId);
    if (!project) return { success: false, error: 'Project not found' };
    return { success: true, files: project['files'] || [] };
  });

  ipcMain.handle('files-get-metadata', (_evt, filePath: string) => {
    if (!fs.existsSync(filePath)) return { success: false, error: 'File not found' };
    const stat = fs.statSync(filePath);
    return {
      success: true,
      metadata: {
        name: path.basename(filePath),
        size: stat.size,
        created: stat.birthtime.toISOString(),
        modified: stat.mtime.toISOString(),
        type: path.extname(filePath).slice(1),
      },
    };
  });

  ipcMain.handle('files-read', (_evt, filePath: string) => {
    try {
      const data = fs.readFileSync(filePath);
      return { success: true, data: data.toString('base64') };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('files-hash', (_evt, filePath: string) => {
    try {
      const hash = computeFileHash(filePath);
      return { success: true, hash };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });
}

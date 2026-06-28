import { IpcMain, App } from 'electron';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
// @ts-ignore
import Store from 'electron-store';

const store = new Store({ name: 'veilo-projects' });

export function registerProjectHandlers(ipcMain: IpcMain, app: App) {
  const dataDir = app.getPath('userData');

  ipcMain.handle('projects-create', async (_evt, data: {
    name: string;
    description?: string;
    algorithm?: string;
    encryptionEnabled?: boolean;
    tags?: string[];
  }) => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const project = {
      id,
      name: data.name,
      description: data.description || '',
      createdAt: now,
      modifiedAt: now,
      files: [],
      encryptionEnabled: data.encryptionEnabled ?? true,
      carriers: [],
      algorithm: data.algorithm || 'lsb',
      tags: data.tags || [],
      totalSize: 0,
      status: 'active',
    };

    const projects = (store.get('projects', []) as unknown[]);
    store.set('projects', [...projects, project]);

    // Create project directory
    const projectDir = path.join(dataDir, 'projects', id);
    if (!fs.existsSync(projectDir)) fs.mkdirSync(projectDir, { recursive: true });

    return { success: true, project };
  });

  ipcMain.handle('projects-list', () => {
    const projects = store.get('projects', []) as unknown[];
    return { success: true, projects };
  });

  ipcMain.handle('projects-get', (_evt, id: string) => {
    const projects = store.get('projects', []) as Array<{ id: string }>;
    const project = projects.find((p) => p.id === id);
    if (!project) return { success: false, error: 'Project not found' };
    return { success: true, project };
  });

  ipcMain.handle('projects-rename', (_evt, id: string, name: string) => {
    const projects = store.get('projects', []) as Array<{ id: string; name: string; modifiedAt: string }>;
    const idx = projects.findIndex((p) => p.id === id);
    if (idx === -1) return { success: false, error: 'Project not found' };
    projects[idx].name = name;
    projects[idx].modifiedAt = new Date().toISOString();
    store.set('projects', projects);
    return { success: true, project: projects[idx] };
  });

  ipcMain.handle('projects-delete', async (_evt, id: string) => {
    const projects = store.get('projects', []) as Array<{ id: string }>;
    const filtered = projects.filter((p) => p.id !== id);
    store.set('projects', filtered);

    // Remove project files
    const projectDir = path.join(dataDir, 'projects', id);
    if (fs.existsSync(projectDir)) {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }

    return { success: true };
  });

  ipcMain.handle('projects-update', (_evt, id: string, data: Record<string, unknown>) => {
    const projects = store.get('projects', []) as Array<Record<string, unknown>>;
    const idx = projects.findIndex((p) => p['id'] === id);
    if (idx === -1) return { success: false, error: 'Project not found' };
    projects[idx] = { ...projects[idx], ...data, modifiedAt: new Date().toISOString() };
    store.set('projects', projects);
    return { success: true, project: projects[idx] };
  });

  // Export project metadata (creation date, modified date, file count, sizes, tags, etc.)
  ipcMain.handle('projects-export', (_evt, id: string) => {
    const projects = store.get('projects', []) as Array<Record<string, unknown>>;
    const project = projects.find((p) => p['id'] === id);
    if (!project) return { success: false, error: 'Project not found' };

    const files = (project['files'] as Array<{ name: string; size: number; type: string; hash: string; addedAt: string }>) || [];
    const carriers = (project['carriers'] as Array<{
      name: string; width: number; height: number; capacity: number; usedCapacity: number;
      psnr?: number; ssim?: number; encodedSize?: number; encodedAt?: string;
    }>) || [];
    const encodedSize = carriers.reduce((sum, c) => sum + (c.encodedSize || 0), 0);

    const metadata = {
      id: project['id'],
      name: project['name'],
      description: project['description'],
      tags: project['tags'] || [],
      status: project['status'],
      algorithm: project['algorithm'],
      encryptionEnabled: project['encryptionEnabled'],
      createdAt: project['createdAt'],
      modifiedAt: project['modifiedAt'],
      fileCount: files.length,
      originalSize: project['totalSize'] || 0,
      encodedSize,
      carrierCount: carriers.length,
      files: files.map((f) => ({ name: f.name, size: f.size, type: f.type, hash: f.hash, addedAt: f.addedAt })),
      carriers: carriers.map((c) => ({
        name: c.name, width: c.width, height: c.height, capacity: c.capacity,
        usedCapacity: c.usedCapacity, psnr: c.psnr, ssim: c.ssim, encodedSize: c.encodedSize, encodedAt: c.encodedAt,
      })),
    };

    const report = {
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
      metadata,
    };
    return { success: true, report };
  });

  // Generate a human-readable backup report (HTML) for a project
  ipcMain.handle('projects-export-report', (_evt, id: string) => {
    const projects = store.get('projects', []) as Array<Record<string, unknown>>;
    const project = projects.find((p) => p['id'] === id);
    if (!project) return { success: false, error: 'Project not found' };

    const files = (project['files'] as Array<{ name: string; size: number; type: string; hash: string }>) || [];
    const carriers = (project['carriers'] as Array<{
      name: string; width: number; height: number; capacity: number; usedCapacity: number;
      psnr?: number; ssim?: number; encodedSize?: number; encodedAt?: string;
    }>) || [];
    const fmtSize = (b: number) => {
      if (!b) return '0 B';
      const k = 1024; const sizes = ['B', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(b) / Math.log(k));
      return `${(b / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
    };

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Veilo Backup Report — ${project['name']}</title>
<style>
  body { font-family: -apple-system, Inter, system-ui, sans-serif; background:#0A0A0B; color:#fff; padding:40px; max-width:800px; margin:0 auto; }
  h1 { font-size:24px; margin-bottom:4px; } h2 { font-size:15px; color:#A78BFA; margin-top:32px; border-bottom:1px solid #222; padding-bottom:8px; }
  .meta { color:#8b8f9c; font-size:13px; margin-bottom:24px; }
  table { width:100%; border-collapse:collapse; font-size:13px; margin-top:12px; }
  th { text-align:left; color:#8b8f9c; font-weight:500; padding:8px; border-bottom:1px solid #222; }
  td { padding:8px; border-bottom:1px solid #161616; }
  .badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; background:rgba(129,140,248,.15); color:#A78BFA; }
  .hash { font-family: monospace; font-size:11px; color:#777; }
</style></head>
<body>
  <h1>Veilo Backup Report</h1>
  <p class="meta">Project: <strong>${project['name']}</strong> &middot; Generated ${new Date().toLocaleString()}</p>

  <h2>Project Metadata</h2>
  <table>
    <tr><td>Created</td><td>${new Date(project['createdAt'] as string).toLocaleString()}</td></tr>
    <tr><td>Last Modified</td><td>${new Date(project['modifiedAt'] as string).toLocaleString()}</td></tr>
    <tr><td>Status</td><td><span class="badge">${project['status']}</span></td></tr>
    <tr><td>Algorithm</td><td>${(project['algorithm'] as string || '').toUpperCase()}</td></tr>
    <tr><td>Encryption</td><td>${project['encryptionEnabled'] ? 'AES-256-GCM' : 'Disabled'}</td></tr>
    <tr><td>Tags</td><td>${((project['tags'] as string[]) || []).join(', ') || '—'}</td></tr>
    <tr><td>Original Size</td><td>${fmtSize(project['totalSize'] as number || 0)}</td></tr>
    <tr><td>Encoded Size</td><td>${fmtSize(carriers.reduce((s, c) => s + (c.encodedSize || 0), 0))}</td></tr>
  </table>

  <h2>Files (${files.length})</h2>
  <table>
    <tr><th>Name</th><th>Type</th><th>Size</th><th>SHA-256</th></tr>
    ${files.map(f => `<tr><td>${f.name}</td><td>${f.type}</td><td>${fmtSize(f.size)}</td><td class="hash">${f.hash}</td></tr>`).join('')}
  </table>

  <h2>Carrier Images (${carriers.length})</h2>
  <table>
    <tr><th>Name</th><th>Dimensions</th><th>Capacity Used</th><th>PSNR</th><th>SSIM</th><th>Encoded Size</th></tr>
    ${carriers.map(c => `<tr><td>${c.name}</td><td>${c.width}×${c.height}</td><td>${c.usedCapacity ? fmtSize(c.usedCapacity) : '—'}</td><td>${c.psnr ? c.psnr.toFixed(2) + ' dB' : '—'}</td><td>${c.ssim ? c.ssim.toFixed(4) : '—'}</td><td>${c.encodedSize ? fmtSize(c.encodedSize) : '—'}</td></tr>`).join('')}
  </table>
</body></html>`;

    return { success: true, html };
  });

  // Save a reusable project configuration (settings only, no file payloads)
  ipcMain.handle('projects-save-config', (_evt, id: string) => {
    const projects = store.get('projects', []) as Array<Record<string, unknown>>;
    const project = projects.find((p) => p['id'] === id);
    if (!project) return { success: false, error: 'Project not found' };

    const config = {
      configVersion: '1.0.0',
      name: project['name'],
      description: project['description'],
      tags: project['tags'] || [],
      algorithm: project['algorithm'],
      encryptionEnabled: project['encryptionEnabled'],
    };
    return { success: true, config };
  });
}

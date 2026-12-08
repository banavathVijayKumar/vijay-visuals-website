import * as fs from 'node:fs';
import * as path from 'node:path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

function resolveFirebaseProjectId(): string {
  const envProjectId = String(process.env.FIREBASE_PROJECT_ID || '').trim();
  if (envProjectId) return envProjectId;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      return String(parsed.projectId || '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

const projectId = resolveFirebaseProjectId();
if (!getApps().length && projectId) {
  initializeApp({ projectId });
}

export const adminAuth: Auth | null = getApps().length ? getAuth() : null;

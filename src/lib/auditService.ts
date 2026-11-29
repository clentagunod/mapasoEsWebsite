import { auth } from './firebase';
import { callAppsScript } from './gasTransport';

export type AuditAction = 'LOGIN' | 'LOGOUT' | 'PROFILE_UPDATE' | 'SECTION_ADD' | 'SECTION_UPDATE' | 'SECTION_DELETE' | 'FOLDER_ADD' | 'FOLDER_UPDATE' | 'FOLDER_DELETE' | 'FILE_UPLOAD' | 'FILE_DELETE'
  | 'HR_SECTION_ADD' | 'HR_FOLDER_ADD';
export async function recordAuditEvent(action: AuditAction, details: { sheet: string; recordId?: string; oldValue?: unknown; newValue?: unknown }) {
  try {
    const endpoint = import.meta.env.VITE_AUDIT_SCRIPT_URL as string | undefined;
    const user = auth?.currentUser;
    if (!endpoint || !user) return;
    await callAppsScript(endpoint, { action: 'recordAuditEvent', auditAction: action, token: await user.getIdToken(), ...details });
  } catch { /* Audit service outages must not block portal work. */ }
}

import { auth } from './firebase';
import { callAppsScript } from './gasTransport';

export type AuditAction = 'LOGIN' | 'LOGOUT' | 'PROFILE_UPDATE' | 'SECTION_ADD' | 'SECTION_UPDATE' | 'SECTION_DELETE' | 'FOLDER_ADD' | 'FOLDER_UPDATE' | 'FOLDER_DELETE' | 'FILE_UPLOAD' | 'FILE_DELETE'
  | 'HR_SECTION_ADD' | 'HR_FOLDER_ADD'
  // Leave Management. Each name must also be listed in gscripts/AuditLog.gs.
  | 'LEAVE_FILE' | 'LEAVE_CANCEL' | 'LEAVE_UPDATE' | 'LEAVE_APPROVE' | 'LEAVE_DISAPPROVE' | 'LEAVE_DELETE'
  | 'LEAVE_SETTINGS_UPDATE' | 'LEAVE_CARD_ADD' | 'LEAVE_CARD_UPDATE' | 'LEAVE_CARD_DELETE' | 'LEAVE_SIGNATORIES_UPDATE'
  // Property Custodian. Each name must also be listed in gscripts/AuditLog.gs.
  | 'PROPERTY_ADD' | 'PROPERTY_UPDATE' | 'PROPERTY_DELETE' | 'PROPERTY_IMPORT' | 'PROPERTY_RETURN' | 'PROPERTY_TRANSFER'
  | 'PROPERTY_DISPOSE' | 'PROPERTY_SETTINGS_UPDATE'
  // Personnel Records. Must also be listed in gscripts/AuditLog.gs.
  | 'PERSONNEL_STATUS_UPDATE';
export async function recordAuditEvent(action: AuditAction, details: { sheet: string; recordId?: string; oldValue?: unknown; newValue?: unknown }) {
  try {
    const endpoint = import.meta.env.VITE_AUDIT_SCRIPT_URL as string | undefined;
    const user = auth?.currentUser;
    if (!endpoint || !user) return;
    await callAppsScript(endpoint, { action: 'recordAuditEvent', auditAction: action, token: await user.getIdToken(), ...details });
  } catch { /* Audit service outages must not block portal work. */ }
}

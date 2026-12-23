import {
  collection,
  doc,
  Firestore,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db as primaryDb } from '../lib/firebase';
import { AdminAuditAction, AdminAuditLogRecord } from '../types/league';
import { sanitizeId, truncateString } from '../utils/validation';

const LOCAL_AUDIT_LOG_KEY = 'bd_fc_pro_admin_audit_logs_v1';
const MAX_LOCAL_LOGS = 40;
const MAX_SNAPSHOT_CHARS = 180_000;

export function loadLocalAuditLogs(): AdminAuditLogRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_AUDIT_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminAuditLogRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalAuditLogs(logs: AdminAuditLogRecord[]): void {
  try {
    window.localStorage.setItem(LOCAL_AUDIT_LOG_KEY, JSON.stringify(logs.slice(0, MAX_LOCAL_LOGS)));
  } catch {
    // Ignore localStorage quota limits
  }
}

export async function recordAdminAuditLog(
  params: {
    action: AdminAuditAction;
    actorUid: string;
    actorName: string;
    summary: string;
    snapshotJson?: string | null;
    canUndo?: boolean;
    syncCloud?: boolean;
  },
  targetDb: Firestore = primaryDb
): Promise<AdminAuditLogRecord> {
  const id = sanitizeId(`audit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const safeSnapshot =
    params.snapshotJson && params.snapshotJson.length <= MAX_SNAPSHOT_CHARS
      ? params.snapshotJson
      : null;

  const entry: AdminAuditLogRecord = {
    id,
    action: params.action,
    actorUid: truncateString(params.actorUid || 'admin', 128),
    actorName: truncateString(params.actorName || 'Admin', 80),
    summary: truncateString(params.summary, 280),
    createdAtMs: Date.now(),
    canUndo: Boolean(params.canUndo && safeSnapshot),
    undone: false,
    snapshotJson: safeSnapshot,
  };

  const current = loadLocalAuditLogs();
  saveLocalAuditLogs([entry, ...current]);

  if (params.syncCloud) {
    try {
      await setDoc(doc(targetDb, 'auditLogs', id), {
        id: entry.id,
        action: entry.action,
        actorUid: entry.actorUid,
        actorName: entry.actorName,
        summary: entry.summary,
        createdAtMs: entry.createdAtMs,
        canUndo: Boolean(entry.canUndo),
        undone: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      // Non-blocking: local log stays intact even if cloud rule restricts non-Master Admin
      console.warn('Cloud audit log skipped:', err);
    }
  }

  return entry;
}

export async function fetchCloudAuditLogs(
  targetDb: Firestore = primaryDb,
  maxItems = 30
): Promise<AdminAuditLogRecord[]> {
  try {
    const q = query(
      collection(targetDb, 'auditLogs'),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        action: (data.action || 'UNDO_APPLIED') as AdminAuditAction,
        actorUid: String(data.actorUid || ''),
        actorName: String(data.actorName || 'Admin'),
        summary: String(data.summary || ''),
        createdAtMs: Number(data.createdAtMs || Date.now()),
        canUndo: Boolean(data.canUndo),
        undone: Boolean(data.undone),
        snapshotJson: null,
      };
    });
  } catch {
    return [];
  }
}

export async function markAuditLogUndone(
  logId: string,
  syncCloud = false,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const local = loadLocalAuditLogs().map((l) =>
    l.id === logId ? { ...l, undone: true, canUndo: false } : l
  );
  saveLocalAuditLogs(local);

  if (syncCloud) {
    try {
      await updateDoc(doc(targetDb, 'auditLogs', sanitizeId(logId)), {
        undone: true,
        canUndo: false,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking
    }
  }
}

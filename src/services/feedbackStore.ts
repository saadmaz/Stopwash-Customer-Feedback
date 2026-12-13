import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BackupConfig,
  DEFAULT_OUTLETS,
  FEEDBACK_CONSTRAINTS,
  FeedbackDraft,
  FeedbackSubmission,
} from '../types/feedback';

const LOCAL_RECORDS_KEY = 'stopwash_feedback_records_v1';
const LOCAL_OUTLET_KEY = 'stopwash_active_outlet_v1';
const LOCAL_OUTLETS_LIST_KEY = 'stopwash_outlets_list_v1';
const LOCAL_BACKUP_CONFIG_KEY = 'stopwash_backup_config_v1';
const LOCAL_KIOSK_PIN_KEY = 'stopwash_kiosk_pin_v1';

export function generateFeedbackId(): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `sw_${Date.now()}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function sanitizeDraft(draft: FeedbackDraft): FeedbackDraft {
  const cleanOutlet = draft.outletName
    .trim()
    .slice(0, FEEDBACK_CONSTRAINTS.outletMaxLength) || DEFAULT_OUTLETS[0];
  const cleanPhone = draft.phoneNumber
    .replace(/[^0-9+\-()\s]/g, '')
    .trim()
    .slice(0, FEEDBACK_CONSTRAINTS.phoneMaxLength);
  const cleanComment = draft.comment
    .trim()
    .slice(0, FEEDBACK_CONSTRAINTS.commentMaxLength);

  const clampRating = (val: number) => {
    const n = Math.round(Number(val) || 0);
    return Math.min(FEEDBACK_CONSTRAINTS.maxRating, Math.max(FEEDBACK_CONSTRAINTS.minRating, n));
  };

  return {
    outletName: cleanOutlet,
    sentiment: draft.sentiment,
    serviceQualityRating: clampRating(draft.serviceQualityRating),
    customerServiceRating: clampRating(draft.customerServiceRating),
    outletQualityRating: clampRating(draft.outletQualityRating),
    phoneNumber: cleanPhone,
    comment: cleanComment,
  };
}

export function loadLocalRecords(): FeedbackSubmission[] {
  try {
    const raw = localStorage.getItem(LOCAL_RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch {
    return [];
  }
}

export function saveLocalRecords(records: FeedbackSubmission[]): void {
  try {
    const sorted = [...records]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 1000);
    localStorage.setItem(LOCAL_RECORDS_KEY, JSON.stringify(sorted));
  } catch (err) {
    console.error('Failed to persist local feedback queue:', err);
  }
}

export function getActiveOutlet(): string {
  try {
    return localStorage.getItem(LOCAL_OUTLET_KEY) || DEFAULT_OUTLETS[0];
  } catch {
    return DEFAULT_OUTLETS[0];
  }
}

export function setActiveOutlet(name: string): void {
  try {
    localStorage.setItem(LOCAL_OUTLET_KEY, name.slice(0, FEEDBACK_CONSTRAINTS.outletMaxLength));
  } catch {
    // ignore storage quota error
  }
}

export function getOutletsList(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_OUTLETS_LIST_KEY);
    if (!raw) return DEFAULT_OUTLETS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_OUTLETS;
  } catch {
    return DEFAULT_OUTLETS;
  }
}

export function saveOutletsList(outlets: string[]): void {
  try {
    localStorage.setItem(LOCAL_OUTLETS_LIST_KEY, JSON.stringify(outlets.slice(0, 20)));
  } catch {
    // ignore
  }
}

export function getKioskLockPin(): string | null {
  try {
    return localStorage.getItem(LOCAL_KIOSK_PIN_KEY);
  } catch {
    return null;
  }
}

export function setKioskLockPin(pin: string | null): void {
  try {
    if (!pin) {
      localStorage.removeItem(LOCAL_KIOSK_PIN_KEY);
    } else {
      localStorage.setItem(LOCAL_KIOSK_PIN_KEY, pin);
    }
  } catch {
    // ignore
  }
}

export function loadLocalBackupConfig(): BackupConfig | null {
  try {
    const raw = localStorage.getItem(LOCAL_BACKUP_CONFIG_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BackupConfig;
  } catch {
    return null;
  }
}

export function saveLocalBackupConfig(config: BackupConfig): void {
  try {
    localStorage.setItem(LOCAL_BACKUP_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

async function writeSubmissionToFirestore(
  record: FeedbackSubmission,
  user: User
): Promise<void> {
  const path = 'feedback_submissions';
  try {
    await setDoc(doc(db, path, record.id), {
      id: record.id,
      kioskOwnerId: user.uid,
      outletName: record.outletName,
      sentiment: record.sentiment,
      serviceQualityRating: record.serviceQualityRating,
      customerServiceRating: record.customerServiceRating,
      outletQualityRating: record.outletQualityRating,
      phoneNumber: record.phoneNumber,
      comment: record.comment,
      clientCreatedAt: record.clientCreatedAt,
      createdAt: serverTimestamp(),
      syncedToSheets: record.syncedToSheets,
      sheetSyncedAt: record.sheetSyncedAt,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${record.id}`);
  }
}

export async function submitCustomerFeedback(
  draft: FeedbackDraft,
  user: User | null,
  isOnline: boolean
): Promise<{ record: FeedbackSubmission; allRecords: FeedbackSubmission[] }> {
  const clean = sanitizeDraft(draft);
  const now = new Date();
  const id = generateFeedbackId();

  const record: FeedbackSubmission = {
    id,
    kioskOwnerId: user?.uid || 'local_kiosk',
    outletName: clean.outletName,
    sentiment: clean.sentiment,
    serviceQualityRating: clean.serviceQualityRating,
    customerServiceRating: clean.customerServiceRating,
    outletQualityRating: clean.outletQualityRating,
    phoneNumber: clean.phoneNumber,
    comment: clean.comment,
    clientCreatedAt: now.toISOString(),
    createdAtMs: now.getTime(),
    syncedToFirestore: false,
    syncedToSheets: false,
    sheetSyncedAt: '',
  };

  // 1. Always save locally first so offline tablets never lose a single response
  const existing = loadLocalRecords();
  const updated = [record, ...existing];
  saveLocalRecords(updated);

  // 2. If online and authenticated with verified email, push immediately to Firebase
  if (isOnline && user && user.emailVerified) {
    try {
      await writeSubmissionToFirestore(record, user);
      record.syncedToFirestore = true;
      record.kioskOwnerId = user.uid;
      const refreshed = updated.map((r) => (r.id === record.id ? record : r));
      saveLocalRecords(refreshed);
      return { record, allRecords: refreshed };
    } catch (err) {
      // Permission errors bubble through handleFirestoreError; network errors stay queued offline
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        throw err;
      }
      return { record, allRecords: updated };
    }
  }

  return { record, allRecords: updated };
}

export async function syncPendingToFirestore(
  user: User
): Promise<{ syncedCount: number; records: FeedbackSubmission[] }> {
  if (!user.emailVerified || !navigator.onLine) {
    return { syncedCount: 0, records: loadLocalRecords() };
  }

  const local = loadLocalRecords();
  const pending = local.filter((r) => !r.syncedToFirestore);
  let syncedCount = 0;

  const updatedMap = new Map<string, FeedbackSubmission>();
  for (const item of local) {
    updatedMap.set(item.id, item);
  }

  for (const item of pending) {
    const recordToUpload: FeedbackSubmission = {
      ...item,
      kioskOwnerId: user.uid,
    };
    await writeSubmissionToFirestore(recordToUpload, user);
    recordToUpload.syncedToFirestore = true;
    updatedMap.set(recordToUpload.id, recordToUpload);
    syncedCount += 1;
  }

  const nextRecords = Array.from(updatedMap.values()).sort(
    (a, b) => b.createdAtMs - a.createdAtMs
  );
  saveLocalRecords(nextRecords);
  return { syncedCount, records: nextRecords };
}

export async function fetchFirestoreFeedback(
  user: User
): Promise<FeedbackSubmission[]> {
  const local = loadLocalRecords();
  if (!user.emailVerified || !navigator.onLine) {
    return local;
  }

  const path = 'feedback_submissions';
  try {
    const isBootstrappedAdmin = user.email === 'info.stopwash@gmail.com';
    const q = isBootstrappedAdmin
      ? query(collection(db, path), limit(250))
      : query(
          collection(db, path),
          where('kioskOwnerId', '==', user.uid),
          limit(250)
        );

    const snapshot = await getDocs(q);
    const merged = new Map<string, FeedbackSubmission>();

    // Start with unsynced local offline items
    for (const item of local) {
      merged.set(item.id, item);
    }

    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const createdAtVal = data.createdAt;
      let createdAtMs = Date.parse(String(data.clientCreatedAt || ''));
      if (createdAtVal instanceof Timestamp) {
        createdAtMs = createdAtVal.toMillis();
      } else if (Number.isNaN(createdAtMs)) {
        createdAtMs = Date.now();
      }

      const remoteRecord: FeedbackSubmission = {
        id: String(data.id || docSnap.id),
        kioskOwnerId: String(data.kioskOwnerId || user.uid),
        outletName: String(data.outletName || DEFAULT_OUTLETS[0]),
        sentiment:
          data.sentiment === 'happy' ||
          data.sentiment === 'neutral' ||
          data.sentiment === 'sad'
            ? data.sentiment
            : 'happy',
        serviceQualityRating: Number(data.serviceQualityRating || 0),
        customerServiceRating: Number(data.customerServiceRating || 0),
        outletQualityRating: Number(data.outletQualityRating || 0),
        phoneNumber: String(data.phoneNumber || ''),
        comment: String(data.comment || ''),
        clientCreatedAt: String(data.clientCreatedAt || new Date(createdAtMs).toISOString()),
        createdAtMs,
        syncedToFirestore: true,
        syncedToSheets: Boolean(data.syncedToSheets),
        sheetSyncedAt: String(data.sheetSyncedAt || ''),
      };
      merged.set(remoteRecord.id, remoteRecord);
    });

    const combined = Array.from(merged.values()).sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
    saveLocalRecords(combined);
    return combined;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markRecordsSheetSynced(
  ids: string[],
  sheetSyncedAt: string,
  user: User | null
): Promise<FeedbackSubmission[]> {
  const local = loadLocalRecords();
  const idSet = new Set(ids);
  const updated = local.map((r) =>
    idSet.has(r.id) ? { ...r, syncedToSheets: true, sheetSyncedAt } : r
  );
  saveLocalRecords(updated);

  if (user && user.emailVerified && navigator.onLine) {
    for (const id of ids) {
      const item = updated.find((r) => r.id === id);
      if (!item || !item.syncedToFirestore) continue;
      const docPath = `feedback_submissions/${id}`;
      try {
        await updateDoc(doc(db, 'feedback_submissions', id), {
          syncedToSheets: true,
          sheetSyncedAt,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, docPath);
      }
    }
  }

  return updated;
}

export async function fetchBackupConfig(user: User): Promise<BackupConfig | null> {
  const local = loadLocalBackupConfig();
  if (!user.emailVerified || !navigator.onLine) {
    return local;
  }
  const path = `backup_configs/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'backup_configs', user.uid));
    if (!snap.exists()) return local;
    const data = snap.data();
    const config: BackupConfig = {
      ownerId: String(data.ownerId || user.uid),
      spreadsheetId: String(data.spreadsheetId || ''),
      spreadsheetUrl: String(data.spreadsheetUrl || ''),
      lastBackupDate: String(data.lastBackupDate || ''),
      lastBackupAt: String(data.lastBackupAt || ''),
      autoDailyBackup: Boolean(data.autoDailyBackup),
    };
    saveLocalBackupConfig(config);
    return config;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveBackupConfig(
  config: BackupConfig,
  user: User | null
): Promise<void> {
  saveLocalBackupConfig(config);
  if (!user || !user.emailVerified || !navigator.onLine) return;

  const path = `backup_configs/${user.uid}`;
  try {
    await setDoc(doc(db, 'backup_configs', user.uid), {
      ownerId: user.uid,
      spreadsheetId: config.spreadsheetId.slice(0, 160),
      spreadsheetUrl: config.spreadsheetUrl.slice(0, 300),
      lastBackupDate: config.lastBackupDate.slice(0, 20),
      lastBackupAt: config.lastBackupAt.slice(0, 40),
      autoDailyBackup: Boolean(config.autoDailyBackup),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

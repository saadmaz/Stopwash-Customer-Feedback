export type SentimentType = 'happy' | 'neutral' | 'sad';

export const FEEDBACK_CONSTRAINTS = {
  idMinLength: 8,
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  outletMinLength: 1,
  outletMaxLength: 80,
  phoneMaxLength: 24,
  phonePattern: /^[0-9+\-()\s]*$/,
  commentMaxLength: 500,
  minRating: 0,
  maxRating: 5,
} as const;

export interface FeedbackSubmission {
  id: string;
  kioskOwnerId: string;
  outletName: string;
  sentiment: SentimentType;
  serviceQualityRating: number;
  customerServiceRating: number;
  outletQualityRating: number;
  phoneNumber: string;
  comment: string;
  clientCreatedAt: string;
  createdAtMs: number;
  syncedToFirestore: boolean;
  syncedToSheets: boolean;
  sheetSyncedAt: string;
}

export interface FeedbackDraft {
  outletName: string;
  sentiment: SentimentType;
  serviceQualityRating: number;
  customerServiceRating: number;
  outletQualityRating: number;
  phoneNumber: string;
  comment: string;
}

export interface BackupConfig {
  ownerId: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  lastBackupDate: string;
  lastBackupAt: string;
  autoDailyBackup: boolean;
}

export const DEFAULT_OUTLETS = [
  'Katubedda Flagship',
  'Colombo 03 Express',
  'Nugegoda Hub',
  'Kandy City Outlet',
];

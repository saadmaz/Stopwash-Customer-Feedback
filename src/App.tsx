import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence } from 'motion/react';
import { BarChart2, Maximize2, Minimize2, WifiOff } from 'lucide-react';
import { googleSignIn, initAuth, logout } from './firebase';
import {
  fetchBackupConfig,
  fetchFirestoreFeedback,
  getActiveOutlet,
  getKioskLockPin,
  getOutletsList,
  loadLocalBackupConfig,
  loadLocalRecords,
  markRecordsSheetSynced,
  saveBackupConfig,
  saveOutletsList,
  setActiveOutlet,
  setKioskLockPin,
  submitCustomerFeedback,
  syncPendingToFirestore,
} from './services/feedbackStore';
import {
  downloadFormattedExcel,
  findOrCreateBackupSpreadsheet,
  syncFeedbackToGoogleSheet,
} from './services/googleSheetsBackup';
import {
  BackupConfig,
  FeedbackDraft,
  FeedbackSubmission,
  SentimentType,
} from './types/feedback';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { FeedbackKiosk } from './components/FeedbackKiosk';
import { CompletionOverlay } from './components/CompletionOverlay';
import { ManagerDashboard } from './components/ManagerDashboard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ErrorBoundary } from './components/ErrorBoundary';

type AppView = 'kiosk' | 'dashboard';

function StopwashApp() {
  const isOnline = useOnlineStatus();
  const [view, setView] = useState<AppView>('kiosk');
  const [kioskStep, setKioskStep] = useState<1 | 2>(1);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);

  const [records, setRecords] = useState<FeedbackSubmission[]>(() =>
    loadLocalRecords()
  );
  const [outlets, setOutlets] = useState<string[]>(() => getOutletsList());
  const [activeOutlet, setActiveOutletState] = useState<string>(() =>
    getActiveOutlet()
  );
  const [kioskPin, setKioskPinState] = useState<string | null>(() =>
    getKioskLockPin()
  );
  const [backupConfig, setBackupConfig] = useState<BackupConfig | null>(() =>
    loadLocalBackupConfig()
  );

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSyncingFirestore, setIsSyncingFirestore] = useState<boolean>(false);
  const [isSyncingSheets, setIsSyncingSheets] = useState<boolean>(false);

  const [completionState, setCompletionState] = useState<{
    sentiment: SentimentType;
    syncedToCloud: boolean;
  } | null>(null);

  const [showPinModal, setShowPinModal] = useState<boolean>(false);
  const [pinAttempt, setPinAttempt] = useState<string>('');
  const [pinError, setPinError] = useState<string>('');
  const autoBackupRunningRef = useRef<boolean>(false);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = initAuth((authUser, token) => {
      setUser(authUser);
      setAccessToken(token);
    });
    return unsubscribe;
  }, []);

  // Track Fullscreen status
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if iframe restricts fullscreen
    }
  };

  // Sync offline queue & load Firestore data whenever online and authenticated
  const handleSyncFirestore = useCallback(async () => {
    if (!user || !user.emailVerified || !isOnline) return;
    setIsSyncingFirestore(true);
    try {
      await syncPendingToFirestore(user);
      const merged = await fetchFirestoreFeedback(user);
      setRecords(merged);

      const remoteConfig = await fetchBackupConfig(user);
      if (remoteConfig) {
        setBackupConfig(remoteConfig);
      }
    } finally {
      setIsSyncingFirestore(false);
    }
  }, [user, isOnline]);

  useEffect(() => {
    if (user && user.emailVerified && isOnline) {
      void handleSyncFirestore();
    }
  }, [user, isOnline, handleSyncFirestore]);

  const executeSheetBackup = useCallback(
    async (mode: 'Manual Sync' | 'Daily Auto-Backup') => {
      if (!accessToken || !isOnline) {
        throw new Error(
          'Connect Google Drive and ensure internet connectivity before backing up.'
        );
      }
      setIsSyncingSheets(true);
      try {
        const sheetInfo = await findOrCreateBackupSpreadsheet(
          accessToken,
          backupConfig?.spreadsheetId
        );
        const result = await syncFeedbackToGoogleSheet(
          accessToken,
          sheetInfo.spreadsheetId,
          records,
          mode
        );

        const updatedRecords = await markRecordsSheetSynced(
          result.syncedIds,
          result.syncedAt,
          user
        );
        setRecords(updatedRecords);

        const todayDate = result.syncedAt.slice(0, 10);
        const nextConfig: BackupConfig = {
          ownerId: user?.uid || 'local_operator',
          spreadsheetId: sheetInfo.spreadsheetId,
          spreadsheetUrl: sheetInfo.spreadsheetUrl,
          lastBackupDate: todayDate,
          lastBackupAt: result.syncedAt,
          autoDailyBackup: backupConfig?.autoDailyBackup ?? true,
        };
        setBackupConfig(nextConfig);
        await saveBackupConfig(nextConfig, user);
      } finally {
        setIsSyncingSheets(false);
      }
    },
    [accessToken, isOnline, backupConfig, records, user]
  );

  // Automatic daily Google Sheets backup when a new calendar day starts and Workspace is connected
  useEffect(() => {
    if (!backupConfig?.autoDailyBackup || !accessToken || !isOnline) return;
    if (autoBackupRunningRef.current || isSyncingSheets) return;

    const todayDate = new Date().toISOString().slice(0, 10);
    const hasPendingForSheets = records.some((r) => !r.syncedToSheets);
    if (backupConfig.lastBackupDate !== todayDate && hasPendingForSheets) {
      autoBackupRunningRef.current = true;
      void executeSheetBackup('Daily Auto-Backup')
        .catch((err) => {
          console.warn('Automatic daily Google Drive backup skipped:', err);
        })
        .finally(() => {
          autoBackupRunningRef.current = false;
        });
    }
  }, [
    backupConfig,
    accessToken,
    isOnline,
    records,
    isSyncingSheets,
    executeSheetBackup,
  ]);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setAccessToken(result.accessToken);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setAccessToken(null);
  };

  const handleSubmitFeedback = async (draft: FeedbackDraft) => {
    setIsSubmitting(true);
    try {
      const { record, allRecords } = await submitCustomerFeedback(
        draft,
        user,
        isOnline
      );
      setRecords(allRecords);
      setCompletionState({
        sentiment: record.sentiment,
        syncedToCloud: record.syncedToFirestore,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangeOutlet = (outlet: string) => {
    setActiveOutletState(outlet);
    setActiveOutlet(outlet);
  };

  const handleAddOutlet = (name: string) => {
    if (outlets.includes(name)) {
      handleChangeOutlet(name);
      return;
    }
    const next = [...outlets, name];
    setOutlets(next);
    saveOutletsList(next);
    handleChangeOutlet(name);
  };

  const handleUpdateKioskPin = (pin: string | null) => {
    setKioskPinState(pin);
    setKioskLockPin(pin);
  };

  const handleToggleAutoDailyBackup = async (enabled: boolean) => {
    const nextConfig: BackupConfig = {
      ownerId: user?.uid || 'local_operator',
      spreadsheetId: backupConfig?.spreadsheetId || '',
      spreadsheetUrl: backupConfig?.spreadsheetUrl || '',
      lastBackupDate: backupConfig?.lastBackupDate || '',
      lastBackupAt: backupConfig?.lastBackupAt || '',
      autoDailyBackup: enabled,
    };
    setBackupConfig(nextConfig);
    await saveBackupConfig(nextConfig, user);
  };

  const handleNavigateDashboard = () => {
    if (view === 'dashboard') {
      setView('kiosk');
      return;
    }
    if (kioskPin) {
      setPinAttempt('');
      setPinError('');
      setShowPinModal(true);
      return;
    }
    setView('dashboard');
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinAttempt === kioskPin) {
      setShowPinModal(false);
      setView('dashboard');
    } else {
      setPinError('Incorrect staff PIN.');
    }
  };

  const pendingOfflineCount = records.filter((r) => !r.syncedToFirestore).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB]">
      {/* STOPWASH.lk Navy Top Bar */}
      <header className="sticky top-0 z-30 bg-[#081C38] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setView('kiosk');
              setKioskStep(1);
            }}
            className="flex items-center gap-3 font-display text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            <svg viewBox="0 0 36 36" className="h-8 w-8 shrink-0" aria-hidden="true">
              <circle
                cx="18"
                cy="18"
                r="16"
                fill="#0B1F3A"
                stroke="#84CC16"
                strokeWidth="2.2"
              />
              <path
                d="M18 9 C18 9 12.5 15.5 12.5 19.5 C12.5 22.5 15 25 18 25 C21 25 23.5 22.5 23.5 19.5 C23.5 15.5 18 9 18 9 Z"
                fill="#9EE617"
              />
            </svg>
            <span className="flex items-baseline">
              <span className="text-white">STOP</span>
              <span className="text-[#9EE617]">WASH</span>
              <span className="text-slate-300 font-semibold text-sm">.lk</span>
            </span>
          </button>

          {/* Right Action Area */}
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleNavigateDashboard}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-[#24436D] bg-[#0E274A] hover:bg-[#153562] px-4 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BarChart2 className="h-3.5 w-3.5 text-[#9EE617]" />
              <span>{view === 'kiosk' ? 'Results' : 'Kiosk'}</span>
            </button>
          </div>
        </div>

        {/* Bottom Lime Progress Bar */}
        <div className="h-[3px] w-full bg-[#061326]">
          <div
            className="h-full bg-[#84CC16] transition-all duration-300 ease-out"
            style={{
              width:
                view === 'dashboard'
                  ? '100%'
                  : kioskStep === 2
                  ? '68%'
                  : '100%',
            }}
          />
        </div>
      </header>

      {/* Real Connectivity & Offline Sync Notice */}
      {!isOnline && (
        <div className="bg-amber-400 text-[#0B1F3A] px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            Offline Mode Active — Responses saved on tablet ({pendingOfflineCount} queued) and will sync automatically when online.
          </span>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col px-4 sm:px-6 py-6 md:py-8">
        {view === 'kiosk' ? (
          <FeedbackKiosk
            activeOutlet={activeOutlet}
            onStepChange={setKioskStep}
            onSubmit={handleSubmitFeedback}
            isSubmitting={isSubmitting}
          />
        ) : (
          <ManagerDashboard
            records={records}
            user={user}
            accessToken={accessToken}
            isOnline={isOnline}
            isLoggingIn={isLoggingIn}
            isSyncingFirestore={isSyncingFirestore}
            isSyncingSheets={isSyncingSheets}
            backupConfig={backupConfig}
            outlets={outlets}
            activeOutlet={activeOutlet}
            kioskPin={kioskPin}
            onGoogleLogin={handleGoogleLogin}
            onLogout={handleLogout}
            onSyncFirestore={handleSyncFirestore}
            onConfirmSheetBackup={executeSheetBackup}
            onToggleAutoDailyBackup={handleToggleAutoDailyBackup}
            onDownloadExcel={() => downloadFormattedExcel(records)}
            onAddOutlet={handleAddOutlet}
            onChangeOutlet={handleChangeOutlet}
            onUpdateKioskPin={handleUpdateKioskPin}
            onGoToKiosk={() => setView('kiosk')}
          />
        )}
      </main>

      {/* Minimal Kiosk Footer */}
      <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 flex items-center justify-between text-xs text-slate-400">
        <div>
          <span>stopwash.lk</span>
          <span aria-hidden="true" className="mx-1.5">
            ·
          </span>
          <span>{activeOutlet}</span>
        </div>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex items-center gap-1.5 text-slate-500 hover:text-[#0B1F3A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {isFullscreen ? (
            <>
              <Minimize2 className="h-3.5 w-3.5" />
              <span>Exit Fullscreen</span>
            </>
          ) : (
            <>
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Fullscreen</span>
            </>
          )}
        </button>
      </footer>

      {/* Animated Completion Overlay */}
      <AnimatePresence>
        {completionState && (
          <CompletionOverlay
            sentiment={completionState.sentiment}
            syncedToCloud={completionState.syncedToCloud}
            onReset={() => setCompletionState(null)}
          />
        )}
      </AnimatePresence>

      {/* Staff PIN Unlock Modal */}
      {showPinModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061326]/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Enter staff PIN"
        >
          <form
            onSubmit={handleVerifyPin}
            className="w-full max-w-xs rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
              Staff PIN Required
            </h3>
            <p className="text-xs text-slate-600">
              Enter your tablet kiosk PIN to access STOPWASH results and Google Drive backups.
            </p>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              maxLength={6}
              value={pinAttempt}
              onChange={(e) => {
                setPinAttempt(e.target.value.replace(/\D/g, ''));
                setPinError('');
              }}
              placeholder="Enter PIN"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 font-mono text-lg text-center tracking-widest text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
            />
            {pinError && (
              <p className="text-xs font-medium text-rose-600">{pinError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPinModal(false)}
                className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#0B1F3A] px-5 text-sm font-semibold text-white hover:bg-[#122D52] cursor-pointer"
              >
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StopwashApp />
    </ErrorBoundary>
  );
}

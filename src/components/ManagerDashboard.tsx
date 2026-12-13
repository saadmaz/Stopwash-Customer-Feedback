import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CalendarClock,
  CloudUpload,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Star,
  Unlock,
} from 'lucide-react';
import { BackupConfig, FeedbackSubmission, SentimentType } from '../types/feedback';
import { GoogleSignInButton } from './GoogleSignInButton';

interface ManagerDashboardProps {
  records: FeedbackSubmission[];
  user: User | null;
  accessToken: string | null;
  isOnline: boolean;
  isLoggingIn: boolean;
  isSyncingFirestore: boolean;
  isSyncingSheets: boolean;
  backupConfig: BackupConfig | null;
  outlets: string[];
  activeOutlet: string;
  kioskPin: string | null;
  onGoogleLogin: () => Promise<void>;
  onLogout: () => Promise<void>;
  onSyncFirestore: () => Promise<void>;
  onConfirmSheetBackup: (mode: 'Manual Sync' | 'Daily Auto-Backup') => Promise<void>;
  onToggleAutoDailyBackup: (enabled: boolean) => Promise<void>;
  onDownloadExcel: () => void;
  onAddOutlet: (name: string) => void;
  onChangeOutlet: (name: string) => void;
  onUpdateKioskPin: (pin: string | null) => void;
  onGoToKiosk: () => void;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  records,
  user,
  accessToken,
  isOnline,
  isLoggingIn,
  isSyncingFirestore,
  isSyncingSheets,
  backupConfig,
  outlets,
  activeOutlet,
  kioskPin,
  onGoogleLogin,
  onLogout,
  onSyncFirestore,
  onConfirmSheetBackup,
  onToggleAutoDailyBackup,
  onDownloadExcel,
  onAddOutlet,
  onChangeOutlet,
  onUpdateKioskPin,
  onGoToKiosk,
}) => {
  const [sentimentFilter, setSentimentFilter] = useState<'all' | SentimentType>('all');
  const [outletFilter, setOutletFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [newOutletName, setNewOutletName] = useState<string>('');
  const [pinDraft, setPinDraft] = useState<string>(kioskPin || '1234');
  const [showSyncConfirmModal, setShowSyncConfirmModal] = useState<boolean>(false);
  const [showAutoConfirmModal, setShowAutoConfirmModal] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string>('');

  const stats = useMemo(() => {
    const total = records.length;
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayCount = records.filter((r) => r.clientCreatedAt.startsWith(todayStr)).length;
    const happyCount = records.filter((r) => r.sentiment === 'happy').length;
    const neutralCount = records.filter((r) => r.sentiment === 'neutral').length;
    const sadCount = records.filter((r) => r.sentiment === 'sad').length;
    const happinessRate = total > 0 ? Math.round((happyCount / total) * 100) : 0;

    const avgFor = (getter: (r: FeedbackSubmission) => number) => {
      const vals = records.map(getter).filter((v) => v > 0);
      if (vals.length === 0) return 0;
      return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
    };

    const avgService = avgFor((r) => r.serviceQualityRating);
    const avgCustomer = avgFor((r) => r.customerServiceRating);
    const avgOutlet = avgFor((r) => r.outletQualityRating);
    const nonZeroAvgs = [avgService, avgCustomer, avgOutlet].filter((v) => v > 0);
    const overallStars =
      nonZeroAvgs.length > 0
        ? Number((nonZeroAvgs.reduce((a, b) => a + b, 0) / nonZeroAvgs.length).toFixed(1))
        : 0;

    const pendingFirestore = records.filter((r) => !r.syncedToFirestore).length;
    const pendingSheets = records.filter((r) => !r.syncedToSheets).length;

    return {
      total,
      todayCount,
      happyCount,
      neutralCount,
      sadCount,
      happinessRate,
      avgService,
      avgCustomer,
      avgOutlet,
      overallStars,
      pendingFirestore,
      pendingSheets,
    };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (sentimentFilter !== 'all' && r.sentiment !== sentimentFilter) return false;
      if (outletFilter !== 'all' && r.outletName !== outletFilter) return false;
      if (q) {
        const matchPhone = r.phoneNumber.toLowerCase().includes(q);
        const matchComment = r.comment.toLowerCase().includes(q);
        const matchOutlet = r.outletName.toLowerCase().includes(q);
        if (!matchPhone && !matchComment && !matchOutlet) return false;
      }
      return true;
    });
  }, [records, sentimentFilter, outletFilter, searchQuery]);

  const handleAddOutletSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newOutletName.trim();
    if (!trimmed) return;
    onAddOutlet(trimmed);
    setNewOutletName('');
  };

  const handleConfirmSheetSync = async () => {
    setShowSyncConfirmModal(false);
    setSyncNotice('');
    try {
      await onConfirmSheetBackup('Manual Sync');
      setSyncNotice('Google Sheet backup updated successfully.');
    } catch (err) {
      setSyncNotice(
        err instanceof Error ? err.message : 'Unable to sync to Google Sheets right now.'
      );
    }
  };

  const handleConfirmEnableAuto = async () => {
    setShowAutoConfirmModal(false);
    await onToggleAutoDailyBackup(true);
    setSyncNotice('Automatic daily Google Drive backup is enabled.');
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-8">
      {/* Top Manager Action Bar */}
      <div className="bg-[#0B1F3A] text-white rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div>
          <p className="text-xs font-semibold text-[#A3E635] tracking-wider uppercase">
            STOPWASH Operations & Backup
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">
            Feedback Ledger & Google Drive Backup Dashboard
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span>{isOnline ? 'Connected to Network' : 'Offline Mode Active'}</span>
            <span aria-hidden="true">·</span>
            <span>
              {user ? `Signed in as ${user.email}` : 'Firebase sign-in required for cloud sync'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!user || !accessToken ? (
            <GoogleSignInButton
              onClick={onGoogleLogin}
              disabled={isLoggingIn || !isOnline}
              label={user && !accessToken ? 'Reconnect Google Drive' : 'Sign in with Google'}
            />
          ) : (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-sm font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          )}

          <button
            type="button"
            onClick={onGoToKiosk}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#A3E635] px-5 py-2 text-sm font-bold text-[#0B1F3A] hover:bg-[#84CC16] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Open Customer Kiosk</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Total Feedback</div>
          <div className="mt-2 font-display text-3xl font-bold text-[#0B1F3A] tabular-nums">
            {stats.total}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {stats.todayCount} collected today
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Customer Happiness</div>
          <div className="mt-2 font-display text-3xl font-bold text-[#0B1F3A] tabular-nums">
            {stats.happinessRate}%
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
            <span>{stats.happyCount} Happy</span>
            <span aria-hidden="true">·</span>
            <span>{stats.neutralCount} Neutral</span>
            <span aria-hidden="true">·</span>
            <span>{stats.sadCount} Sad</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Overall Star Score</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold text-[#0B1F3A] tabular-nums">
              {stats.overallStars > 0 ? stats.overallStars.toFixed(1) : '—'}
            </span>
            <span className="text-sm text-slate-500">/ 5.0</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
            <span>Service {stats.avgService || '—'}</span>
            <span aria-hidden="true">·</span>
            <span>Staff {stats.avgCustomer || '—'}</span>
            <span aria-hidden="true">·</span>
            <span>Outlet {stats.avgOutlet || '—'}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Cloud & Drive Backup</div>
          <div className="mt-2 font-display text-2xl font-bold text-[#0B1F3A] tabular-nums">
            {stats.pendingSheets === 0 && stats.pendingFirestore === 0
              ? 'All Synced'
              : `${stats.pendingSheets} Pending`}
          </div>
          <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {stats.pendingFirestore > 0
              ? `${stats.pendingFirestore} queued offline for Firebase`
              : backupConfig?.lastBackupDate
              ? `Last Drive backup ${backupConfig.lastBackupDate}`
              : 'Drive sheet not synced yet'}
          </div>
        </div>
      </div>

      {/* Google Sheets & Daily Drive Backup Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-[#65A30D]" />
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                Formatted Google Sheets & Excel Backup on Drive
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Creates and maintains the formatted{' '}
              <span className="font-semibold text-[#0B1F3A]">
                STOPWASH Customer Feedback Backup
              </span>{' '}
              spreadsheet in your Google Drive (<span className="font-mono text-xs">STOPWASH Backups</span>{' '}
              folder) with Executive Summary formulas, Feedback Records, and Daily Backup Logs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {stats.pendingFirestore > 0 && user && isOnline && (
              <button
                type="button"
                onClick={onSyncFirestore}
                disabled={isSyncingFirestore}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0B1F3A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <CloudUpload className="h-4 w-4" />
                <span>
                  {isSyncingFirestore
                    ? 'Syncing Firebase...'
                    : `Sync ${stats.pendingFirestore} Queued to Firebase`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onDownloadExcel}
              disabled={records.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0B1F3A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Download Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSyncConfirmModal(true)}
              disabled={!accessToken || !isOnline || isSyncingSheets}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0B1F3A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#122D52] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncingSheets ? 'animate-spin' : ''}`} />
              <span>{isSyncingSheets ? 'Backing Up...' : 'Sync Now to Drive'}</span>
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="inline-flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(backupConfig?.autoDailyBackup)}
                onChange={(e) => {
                  if (e.target.checked) {
                    setShowAutoConfirmModal(true);
                  } else {
                    void onToggleAutoDailyBackup(false);
                  }
                }}
                className="h-5 w-5 rounded border-slate-300 text-[#0B1F3A] focus:ring-[#A3E635]"
              />
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A]">
                <CalendarClock className="h-4 w-4 text-[#65A30D]" />
                <span>Enable Daily Auto-Backup to Google Drive</span>
              </span>
            </label>
            <span className="text-xs text-slate-500">
              Automatically appends new daily records whenever connected on a new calendar day.
            </span>
          </div>

          {backupConfig?.spreadsheetUrl && (
            <a
              href={backupConfig.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1F3A] hover:text-[#65A30D] underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              <span>Open Backup Sheet in Google Drive</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>

        {syncNotice && (
          <div className="rounded-xl bg-[#F7FEE7] border border-[#BEF264] px-4 py-3 text-sm font-medium text-[#0B1F3A]">
            {syncNotice}
          </div>
        )}
      </div>

      {/* Spreadsheet Backup Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
            {(['all', 'happy', 'neutral', 'sad'] as const).map((filterVal) => (
              <button
                key={filterVal}
                type="button"
                onClick={() => setSentimentFilter(filterVal)}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sentimentFilter === filterVal
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                {filterVal === 'all'
                  ? 'All Responses'
                  : filterVal.charAt(0).toUpperCase() + filterVal.slice(1)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter by outlet"
              value={outletFilter}
              onChange={(e) => setOutletFilter(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
            >
              <option value="all">All Outlets</option>
              {outlets.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search phone or notes..."
                aria-label="Search feedback records"
                className="min-h-[40px] w-56 rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-[#0B1F3A] placeholder:text-slate-400 focus:outline-none focus:border-[#0B1F3A]"
              />
            </div>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
              No feedback records match this view
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Switch to the Customer Kiosk to log your first STOPWASH customer response.
            </p>
            <button
              type="button"
              onClick={onGoToKiosk}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#A3E635] px-5 py-2 text-sm font-bold text-[#0B1F3A] hover:bg-[#84CC16] transition-colors cursor-pointer"
            >
              Collect First Feedback
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0B1F3A] text-white text-xs font-semibold">
                  <th className="py-3 px-4 whitespace-nowrap">Date & Time</th>
                  <th className="py-3 px-4 whitespace-nowrap">Outlet</th>
                  <th className="py-3 px-4 whitespace-nowrap">Sentiment</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Service</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Staff</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Outlet</th>
                  <th className="py-3 px-4 whitespace-nowrap">Phone</th>
                  <th className="py-3 px-4 whitespace-nowrap">Notes</th>
                  <th className="py-3 px-4 whitespace-nowrap">Backup Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRecords.map((item) => {
                  const dt = new Date(item.clientCreatedAt);
                  const dateFormatted = Number.isNaN(dt.getTime())
                    ? item.clientCreatedAt
                    : `${dt.toISOString().slice(0, 10)} ${dt.toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`;

                  const sentimentLabel =
                    item.sentiment === 'happy'
                      ? 'Happy'
                      : item.sentiment === 'neutral'
                      ? 'Neutral'
                      : 'Sad';

                  const sentimentColor =
                    item.sentiment === 'happy'
                      ? 'text-[#4D7C0F] font-semibold'
                      : item.sentiment === 'neutral'
                      ? 'text-amber-700 font-semibold'
                      : 'text-rose-700 font-semibold';

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {dateFormatted}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#0B1F3A] whitespace-nowrap">
                        {item.outletName}
                      </td>
                      <td className={`py-3 px-4 whitespace-nowrap ${sentimentColor}`}>
                        {sentimentLabel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {item.serviceQualityRating > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            {item.serviceQualityRating}
                            <Star className="h-3.5 w-3.5 text-[#84CC16]" fill="currentColor" />
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {item.customerServiceRating > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            {item.customerServiceRating}
                            <Star className="h-3.5 w-3.5 text-[#84CC16]" fill="currentColor" />
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {item.outletQualityRating > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            {item.outletQualityRating}
                            <Star className="h-3.5 w-3.5 text-[#84CC16]" fill="currentColor" />
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {item.phoneNumber || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                        {item.comment || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <span>{item.syncedToFirestore ? 'Firebase' : 'Offline Queue'}</span>
                        <span aria-hidden="true" className="mx-1.5">
                          ·
                        </span>
                        <span>{item.syncedToSheets ? 'Drive Synced' : 'Sheet Pending'}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Tablet Outlet & Kiosk Lock Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#0B1F3A]">
            Manage STOPWASH Outlets
          </h3>
          <p className="text-xs text-slate-500">
            Select which outlet this tablet represents or add a new branch.
          </p>
          <div className="flex flex-wrap gap-2">
            {outlets.map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => onChangeOutlet(o)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  activeOutlet === o
                    ? 'bg-[#0B1F3A] text-[#A3E635] border-[#0B1F3A]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {o}
              </button>
            ))}
          </div>
          <form onSubmit={handleAddOutletSubmit} className="flex gap-2 pt-1">
            <input
              type="text"
              value={newOutletName}
              maxLength={80}
              onChange={(e) => setNewOutletName(e.target.value)}
              placeholder="New outlet name (e.g. STOPWASH North)"
              className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-4 text-sm font-semibold text-white hover:bg-[#122D52] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Outlet</span>
            </button>
          </form>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#0B1F3A]">
              Tablet Kiosk Lock
            </h3>
            <span className="text-xs font-semibold text-slate-600">
              {kioskPin ? 'PIN Lock Enabled' : 'Unlocked'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Require a 4-digit staff PIN before leaving the customer feedback screen on shop-floor tablets.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
              placeholder="4-digit PIN"
              aria-label="Staff Kiosk PIN"
              className="w-36 min-h-[44px] rounded-xl border border-slate-300 px-3.5 font-mono text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
            />
            {kioskPin ? (
              <button
                type="button"
                onClick={() => onUpdateKioskPin(null)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-[#0B1F3A] hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Unlock className="h-4 w-4" />
                <span>Disable Kiosk Lock</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (pinDraft.length >= 4) onUpdateKioskPin(pinDraft);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0B1F3A] px-4 text-sm font-semibold text-white hover:bg-[#122D52] transition-colors cursor-pointer"
              >
                <Lock className="h-4 w-4 text-[#A3E635]" />
                <span>Enable Kiosk Lock</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Google Drive / Sheets Mutation */}
      {showSyncConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061326]/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Google Drive Backup"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
              Sync backup to Google Sheets on Drive?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              This will update{' '}
              <span className="font-semibold text-[#0B1F3A]">
                STOPWASH Customer Feedback Backup
              </span>{' '}
              in your Google Drive with{' '}
              <span className="font-semibold text-[#0B1F3A] tabular-nums">
                {stats.pendingSheets}
              </span>{' '}
              unsynced feedback record(s) and log today&apos;s backup timestamp.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowSyncConfirmModal(false)}
                className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSheetSync}
                className="min-h-[44px] rounded-xl bg-[#0B1F3A] px-5 text-sm font-semibold text-white hover:bg-[#122D52] transition-colors cursor-pointer"
              >
                Confirm & Sync
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Enabling Daily Auto-Backup */}
      {showAutoConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061326]/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Daily Auto-Backup"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
              Enable daily automatic Drive backups?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              When enabled and signed into Google, STOPWASH will automatically append new feedback records to your{' '}
              <span className="font-semibold text-[#0B1F3A]">
                STOPWASH Customer Feedback Backup
              </span>{' '}
              Google Sheet once per calendar day.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAutoConfirmModal(false)}
                className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmEnableAuto}
                className="min-h-[44px] rounded-xl bg-[#A3E635] px-5 text-sm font-bold text-[#0B1F3A] hover:bg-[#84CC16] transition-colors cursor-pointer"
              >
                Enable Auto-Backup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

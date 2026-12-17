import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Clock,
  CloudUpload,
  Download,
  ExternalLink,
  FolderOpen,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  AutoBackupConfig,
  AutoBackupFrequency,
  AutoBackupSnapshot,
} from '../hooks/useAutoBackup';
import {
  DriveScopeMissingError,
  getAccessTokenForEmail,
  googleSignIn,
} from '../services/googleDriveAuth';
import { ShopState } from '../types';
import { buildShopBackupPdf, parseBackupFile } from '../utils/backupPdf';
import {
  formatDateBn,
  formatFullDateBn,
  formatNumberBn,
  formatTimeBn,
} from '../utils/format';
import { BackupShareSheet } from './BackupShareSheet';
import { DriveDestinationPickerModal } from './DriveDestinationPickerModal';

const LAST_BACKUP_STORAGE_KEY = 'khatapotro_last_backup_at_v1';
const LAST_BACKUP_PLACE_KEY = 'khatapotro_last_backup_place_v1';

interface BackupModalProps {
  isOpen: boolean;
  shopState: ShopState;
  autoBackupConfig: AutoBackupConfig;
  autoSnapshots: AutoBackupSnapshot[];
  isAutoSyncingDrive: boolean;
  onUpdateAutoConfig: (patch: Partial<AutoBackupConfig>) => void;
  onSyncAutoDriveNow: () => Promise<boolean>;
  onCreateSnapshotNow: () => void;
  onClose: () => void;
  onRestoreData: (next: ShopState) => void;
}

function formatLastBackupBn(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
  const time24 = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(
    2,
    '0'
  )}`;
  return `${formatFullDateBn(dateStr)}, ${formatTimeBn(time24)}`;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  shopState,
  autoBackupConfig,
  autoSnapshots,
  isAutoSyncingDrive,
  onUpdateAutoConfig,
  onSyncAutoDriveNow,
  onCreateSnapshotNow,
  onClose,
  onRestoreData,
}) => {
  const [lastBackupAt, setLastBackupAt] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_BACKUP_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [lastBackupPlace, setLastBackupPlace] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_BACKUP_PLACE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [showAutoFolderPicker, setShowAutoFolderPicker] = useState(false);
  const [isConnectingAutoDrive, setIsConnectingAutoDrive] = useState(false);
  const [downloadingSnapshotId, setDownloadingSnapshotId] = useState<string | null>(null);
  const [showGoogle403Help, setShowGoogle403Help] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [driveOpenUrl, setDriveOpenUrl] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    data: ShopState;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMessage('');
    setDriveOpenUrl('');
    setErrorMessage('');
    setShowGoogle403Help(false);
    setPendingRestore(null);
    setShowShareSheet(false);
    setShowAutoFolderPicker(false);
    try {
      setLastBackupAt(localStorage.getItem(LAST_BACKUP_STORAGE_KEY) ?? '');
      setLastBackupPlace(localStorage.getItem(LAST_BACKUP_PLACE_KEY) ?? '');
    } catch {
      // ignore
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const markBackupSuccess = (placeText?: string) => {
    const nowIso = new Date().toISOString();
    setLastBackupAt(nowIso);
    if (placeText) {
      setLastBackupPlace(placeText);
    }
    try {
      localStorage.setItem(LAST_BACKUP_STORAGE_KEY, nowIso);
      if (placeText) {
        localStorage.setItem(LAST_BACKUP_PLACE_KEY, placeText);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleBackupNow = () => {
    setErrorMessage('');
    setStatusMessage('');
    setDriveOpenUrl('');
    setShowShareSheet(true);
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage('');
    setStatusMessage('');

    try {
      const parsed = await parseBackupFile(file);
      setPendingRestore({
        fileName: file.name,
        data: parsed,
      });
    } catch (err) {
      setPendingRestore(null);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'ব্যাকআপ ফাইলটি পড়া যায়নি। সঠিক পিডিএফ বা ব্যাকআপ ফাইল বাছুন।'
      );
    }
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    onRestoreData(pendingRestore.data);
    setPendingRestore(null);
    setErrorMessage('');
    setStatusMessage('ব্যাকআপ থেকে সব হিসাব সফলভাবে ফিরিয়ে আনা হয়েছে।');
  };

  const handleConnectAutoDrive = async (): Promise<string | null> => {
    setErrorMessage('');
    setShowGoogle403Help(false);
    setIsConnectingAutoDrive(true);
    try {
      const result = await googleSignIn({ requireDriveScope: true });
      const email = result.user.email?.trim() ?? '';
      if (email) {
        onUpdateAutoConfig({
          enabled: true,
          driveAutoSync: true,
          driveEmail: email,
          lastAutoDriveStatus: `জিমেইল সংযুক্ত হয়েছে (${email})`,
        });
      }
      return result.accessToken;
    } catch (err) {
      if (err instanceof DriveScopeMissingError) {
        setErrorMessage(err.message);
      } else {
        const code = (err as { code?: string })?.code;
        setShowGoogle403Help(true);
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          setErrorMessage(
            'অন্য জিমেইলে Google Error 403 দেখালে নিচের Test Users তালিকায় ওই জিমেইলটি যোগ করুন।'
          );
          return null;
        }
        setErrorMessage(
          'অন্য জিমেইল দিয়ে সংযুক্ত না হলে Chrome ট্যাবে খুলুন অথবা Test Users তালিকায় জিমেইলটি যোগ করুন।'
        );
      }
      return null;
    } finally {
      setIsConnectingAutoDrive(false);
    }
  };

  const handleRunAutoDriveNow = async () => {
    setErrorMessage('');
    const ok = await onSyncAutoDriveNow();
    if (ok) {
      try {
        setLastBackupAt(localStorage.getItem(LAST_BACKUP_STORAGE_KEY) ?? '');
        setLastBackupPlace(localStorage.getItem(LAST_BACKUP_PLACE_KEY) ?? '');
      } catch {
        // ignore
      }
      setStatusMessage(
        `Google Drive-এ অটোমেটিক ব্যাকআপ সম্পন্ন হয়েছে (${autoBackupConfig.driveEmail} → ${autoBackupConfig.driveFolderName})।`
      );
    }
  };

  const handleDownloadSnapshotPdf = async (snap: AutoBackupSnapshot) => {
    setErrorMessage('');
    setDownloadingSnapshotId(snap.id);
    try {
      const blob = await buildShopBackupPdf(snap.state);
      const fileName = `দোকান খাতা অটো ব্যাকআপ-${snap.date}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(
        `ফোনের Downloads (ডাউনলোডস) ফোল্ডারে সেভ হয়েছে: ‘${fileName}’।`
      );
    } catch {
      setErrorMessage('অটো ব্যাকআপ পিডিএফ তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setDownloadingSnapshotId(null);
    }
  };

  const formattedLastBackup = lastBackupAt ? formatLastBackupBn(lastBackupAt) : '';
  const activeAutoToken = autoBackupConfig.driveEmail
    ? getAccessTokenForEmail(autoBackupConfig.driveEmail)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-[#F7F9F7] sm:bg-slate-900/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-screen-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg bg-[#F7F9F7] sm:rounded-2xl sm:shadow-xl overflow-hidden h-full sm:h-auto sm:max-h-[92vh] flex flex-col">
        {/* Top Bar */}
        <div className="flex items-center gap-2 px-3 sm:px-5 py-3 bg-[#F7F9F7] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-slate-900 hover:bg-slate-200/60 transition-colors shrink-0"
            aria-label="পিছনে যান"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 id="backup-screen-title" className="text-lg font-bold text-slate-900">
            ব্যাকআপ
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-8 pt-1 space-y-4">
          {/* Top Last-Backup Status Banner */}
          <div className="rounded-2xl bg-[#E6F4EA] px-4 py-3.5 flex items-start gap-3">
            <BadgeCheck className="w-6 h-6 text-[#0B7D2B] shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium text-slate-800 leading-snug tabular-nums">
                {formattedLastBackup
                  ? `শেষ ব্যাকআপ: ${formattedLastBackup}`
                  : 'এখনো ম্যানুয়াল ব্যাকআপ নেওয়া হয়নি'}
              </p>
              {lastBackupPlace && (
                <p className="text-xs text-slate-700 leading-snug break-words">
                  সেভের জায়গা: {lastBackupPlace}
                </p>
              )}
            </div>
          </div>

          {statusMessage && (
            <div className="text-xs font-medium text-[#0B7D2B] bg-white border border-emerald-200 px-4 py-3 rounded-2xl space-y-2">
              <p className="leading-relaxed">{statusMessage}</p>
              {driveOpenUrl && (
                <a
                  href={driveOpenUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E8F0FE] font-semibold text-[#0B57D0] hover:bg-[#d3e3fd] transition-colors"
                >
                  <span>Google Drive খুলুন</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {errorMessage && (
            <p className="text-xs font-medium text-[#C42525] bg-[#FDECEC] border border-rose-200 px-4 py-3 rounded-2xl">
              {errorMessage}
            </p>
          )}

          {/* Card 1: Take Backup (ব্যাকআপ নিন) */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4">
            <div className="space-y-2">
              <h3 className="text-base font-bold text-slate-900">ব্যাকআপ নিন</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                সব হিসাব একটি পিডিএফ ফাইলে রাখা হবে। ফাইলটি গুগল ড্রাইভ, হোয়াটসঅ্যাপ বা ইমেইলে
                নিজের কাছে পাঠিয়ে রাখুন।
              </p>
            </div>

            <button
              type="button"
              onClick={handleBackupNow}
              disabled={showShareSheet}
              className="w-full py-3.5 px-5 bg-[#0B7D2B] hover:bg-[#096723] active:scale-[0.99] disabled:bg-slate-200 disabled:text-slate-500 text-white text-base font-semibold rounded-2xl flex items-center justify-center gap-2.5 transition-all"
            >
              <CloudUpload className="w-5 h-5" />
              <span>ব্যাকআপ নিন</span>
            </button>
          </div>

          {/* Card 2: Automatic Backup (অটোমেটিক ব্যাকআপ) */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">অটোমেটিক ব্যাকআপ</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  হিসাব বদলালেই স্বয়ংক্রিয়ভাবে প্রতিদিনের ব্যাকআপ কপি জমা হবে (সর্বশেষ ৭ দিন)।
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoBackupConfig.enabled}
                onClick={() => {
                  const nextEnabled = !autoBackupConfig.enabled;
                  onUpdateAutoConfig({ enabled: nextEnabled });
                  if (nextEnabled) {
                    onCreateSnapshotNow();
                  }
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  autoBackupConfig.enabled ? 'bg-[#0B7D2B]' : 'bg-slate-300'
                }`}
                aria-label="অটোমেটিক ব্যাকআপ চালু বা বন্ধ করুন"
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    autoBackupConfig.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {autoBackupConfig.enabled && (
              <div className="space-y-4 pt-2 border-t border-slate-100">
                {/* Auto Google Drive Sync Controls */}
                <div className="rounded-xl bg-[#F7F9F7] border border-slate-200/80 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">
                        Google Drive অটো-সিঙ্ক
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">
                        {autoBackupConfig.driveEmail
                          ? `${autoBackupConfig.driveEmail} · ${autoBackupConfig.driveFolderName}`
                          : 'জিমেইল সংযুক্ত করলে অটো Drive-এ সেভ হবে'}
                      </p>
                    </div>
                    {activeAutoToken ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B7D2B]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>সক্রিয়</span>
                        </span>
                        <button
                          type="button"
                          disabled={isConnectingAutoDrive}
                          onClick={() => void handleConnectAutoDrive()}
                          className="text-[11px] font-semibold text-[#0B57D0] hover:underline disabled:opacity-60"
                        >
                          বদলান
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isConnectingAutoDrive}
                        onClick={() => void handleConnectAutoDrive()}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B57D0] hover:bg-[#0842A0] rounded-lg disabled:opacity-60 shrink-0"
                      >
                        {isConnectingAutoDrive ? 'খুলছে...' : 'জিমেইল সংযুক্ত করুন'}
                      </button>
                    )}
                  </div>

                  {showGoogle403Help && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 space-y-2 leading-relaxed">
                      <p>
                        অ্যাপটি Google Cloud-এ <strong>Testing</strong> অবস্থায় থাকায় অন্য কোনো
                        জিমেইল দিয়ে সরাসরি ড্রাইভ লগইন নিতে চাইলে <strong>Test users</strong>{' '}
                        তালিকায় সেই জিমেইলটি যোগ করতে হবে।
                      </p>
                      <a
                        href="https://console.cloud.google.com/auth/audience?project=gen-lang-client-0442668334"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Test Users-এ জিমেইল যোগ করুন</span>
                      </a>
                    </div>
                  )}

                  {autoBackupConfig.driveEmail && (
                    <div className="space-y-2.5 pt-2 border-t border-slate-200/70">
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={autoBackupConfig.frequency}
                          onChange={(e) =>
                            onUpdateAutoConfig({
                              frequency: e.target.value as AutoBackupFrequency,
                            })
                          }
                          className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B7D2B]"
                          aria-label="অটো ব্যাকআপের সময়"
                        >
                          <option value="daily">দিনে ১ বার অটো</option>
                          <option value="on_change">প্রতিবার হিসাব বদলালে</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => setShowAutoFolderPicker(true)}
                          className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg flex items-center justify-between gap-1.5 text-slate-800 hover:border-[#0B57D0] truncate"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                          <span className="truncate">{autoBackupConfig.driveFolderName}</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-600 truncate">
                          {autoBackupConfig.lastAutoDriveAt
                            ? `শেষ ড্রাইভ সিঙ্ক: ${formatLastBackupBn(
                                autoBackupConfig.lastAutoDriveAt
                              )}`
                            : autoBackupConfig.lastAutoDriveStatus || 'এখনো অটো আপলোড হয়নি'}
                        </span>
                        {activeAutoToken && (
                          <button
                            type="button"
                            disabled={isAutoSyncingDrive}
                            onClick={() => void handleRunAutoDriveNow()}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B7D2B] bg-[#E6F4EA] hover:bg-[#d5ecd9] rounded-lg disabled:opacity-60 shrink-0"
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${isAutoSyncingDrive ? 'animate-spin' : ''}`}
                            />
                            <span>{isAutoSyncingDrive ? 'সিঙ্ক হচ্ছে...' : 'এখনই সিঙ্ক'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Saved Auto Snapshots List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">
                      ফোনে অটো-সেভ করা কপি ({formatNumberBn(autoSnapshots.length)}টি)
                    </span>
                    <button
                      type="button"
                      onClick={onCreateSnapshotNow}
                      className="text-xs font-semibold text-[#0B7D2B] hover:underline"
                    >
                      এখনই কপি রাখুন
                    </button>
                  </div>

                  {autoSnapshots.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      আপনার হিসাব যুক্ত করলে এখানে স্বয়ংক্রিয়ভাবে ব্যাকআপ জমা হবে।
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      {autoSnapshots.map((snap) => (
                        <li
                          key={snap.id}
                          className="px-3 py-2.5 flex items-center justify-between gap-2 bg-white"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5 tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-[#0B7D2B] shrink-0" />
                              <span>{formatDateBn(snap.date)}</span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate tabular-nums mt-0.5">
                              লেনদেন {formatNumberBn(snap.summary.txCount)}টি · ক্রেতা{' '}
                              {formatNumberBn(snap.summary.partyCount)}টি · পণ্য{' '}
                              {formatNumberBn(snap.summary.productCount)}টি
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={downloadingSnapshotId === snap.id}
                              onClick={() => void handleDownloadSnapshotPdf(snap)}
                              className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1 disabled:opacity-60"
                              title="পিডিএফ সেভ করুন"
                            >
                              <Download className="w-3 h-3" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingRestore({
                                  fileName: `অটো ব্যাকআপ (${formatDateBn(snap.date)})`,
                                  data: snap.state,
                                })
                              }
                              className="px-2.5 py-1.5 text-[11px] font-semibold text-[#0B7D2B] bg-[#E6F4EA] hover:bg-[#d5ecd9] rounded-lg"
                            >
                              ফিরান
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Card 3: Restore Backup (ব্যাকআপ ফিরিয়ে আনুন) */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4">
            <div className="space-y-2">
              <h3 className="text-base font-bold text-slate-900">ব্যাকআপ ফিরিয়ে আনুন</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                আগে নেওয়া ব্যাকআপ ফাইল বাছুন। ফিরিয়ে আনার আগে ফাইলটি ঠিক আছে কি না যাচাই করা হবে
                এবং আপনাকে জিজ্ঞেস করা হবে।
              </p>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3.5 px-5 bg-white hover:bg-slate-50 active:scale-[0.99] border border-slate-300 text-[#0B7D2B] text-base font-semibold rounded-2xl flex items-center justify-center gap-2.5 transition-all"
            >
              <RotateCcw className="w-5 h-5" />
              <span>ব্যাকআপ ফিরিয়ে আনুন</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.json,.txt,application/pdf,application/json,text/plain"
              onChange={(e) => void handleSelectRestoreFile(e)}
              className="hidden"
            />

            {pendingRestore && (
              <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900">
                    ফাইল যাচাই সফল: {pendingRestore.fileName}
                  </p>
                  <p className="text-xs text-slate-700 tabular-nums">
                    দোকান: {pendingRestore.data.profile.shopName} · লেনদেন{' '}
                    {formatNumberBn(pendingRestore.data.transactions.length)}টি · ক্রেতা/মহাজন{' '}
                    {formatNumberBn(pendingRestore.data.parties.length)}টি · পণ্য{' '}
                    {formatNumberBn(pendingRestore.data.products.length)}টি
                  </p>
                  <p className="text-xs text-amber-900">
                    আপনি কি বর্তমান হিসাব বদলে এই ব্যাকআপ ফিরিয়ে আনতে চান?
                  </p>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingRestore(null)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl"
                  >
                    বাতিল
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRestore}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0B7D2B] hover:bg-[#096723] rounded-xl"
                  >
                    হ্যাঁ, ফিরিয়ে আনুন
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <BackupShareSheet
        isOpen={showShareSheet}
        shopState={shopState}
        autoBackupConfig={autoBackupConfig}
        autoSnapshots={autoSnapshots}
        isAutoSyncingDrive={isAutoSyncingDrive}
        onUpdateAutoConfig={onUpdateAutoConfig}
        onSyncAutoDriveNow={onSyncAutoDriveNow}
        onCreateSnapshotNow={onCreateSnapshotNow}
        onRestoreSnapshot={(snap) =>
          setPendingRestore({
            fileName: `অটো ব্যাকআপ (${formatDateBn(snap.date)})`,
            data: snap.state,
          })
        }
        onClose={() => setShowShareSheet(false)}
        onBackupSuccess={(msg, driveUrl) => {
          markBackupSuccess(msg);
          setStatusMessage(msg);
          setDriveOpenUrl(driveUrl ?? '');
        }}
      />

      <DriveDestinationPickerModal
        isOpen={showAutoFolderPicker}
        accessToken={activeAutoToken}
        accountEmail={autoBackupConfig.driveEmail || 'My Drive'}
        initialFolder={{
          id: autoBackupConfig.driveFolderId || 'root',
          name: autoBackupConfig.driveFolderName || 'দোকান ব্যাকআপ',
        }}
        onClose={() => setShowAutoFolderPicker(false)}
        onSelect={(folder) => {
          onUpdateAutoConfig({
            driveFolderId: folder.id,
            driveFolderName: folder.name,
          });
          setShowAutoFolderPicker(false);
        }}
        onConnectAccount={handleConnectAutoDrive}
      />
    </div>
  );
};

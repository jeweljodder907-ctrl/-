import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FolderDown,
  FolderOpen,
  Mail,
  MessageCircle,
  RefreshCw,
  Share2,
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
import { buildShopBackupPdf } from '../utils/backupPdf';
import { formatDateBn, formatNumberBn, getTodayISO } from '../utils/format';
import { DriveDestinationPickerModal } from './DriveDestinationPickerModal';
import { UploadToDriveModal } from './UploadToDriveModal';

interface BackupShareSheetProps {
  isOpen: boolean;
  shopState: ShopState;
  autoBackupConfig?: AutoBackupConfig;
  autoSnapshots?: AutoBackupSnapshot[];
  isAutoSyncingDrive?: boolean;
  onUpdateAutoConfig?: (patch: Partial<AutoBackupConfig>) => void;
  onSyncAutoDriveNow?: () => Promise<boolean>;
  onCreateSnapshotNow?: () => void;
  onRestoreSnapshot?: (snap: AutoBackupSnapshot) => void;
  onClose: () => void;
  onBackupSuccess: (message: string, driveUrl?: string) => void;
}

export const BackupShareSheet: React.FC<BackupShareSheetProps> = ({
  isOpen,
  shopState,
  autoBackupConfig,
  autoSnapshots = [],
  isAutoSyncingDrive = false,
  onUpdateAutoConfig,
  onSyncAutoDriveNow,
  onCreateSnapshotNow,
  onRestoreSnapshot,
  onClose,
  onBackupSuccess,
}) => {
  const [sheetError, setSheetError] = useState('');
  const [copiedDone, setCopiedDone] = useState(false);
  const [isPreparingPdf, setIsPreparingPdf] = useState(false);
  const [showUploadToDrive, setShowUploadToDrive] = useState(false);
  const [showAutoBackupPanel, setShowAutoBackupPanel] = useState(false);
  const [showAutoFolderPicker, setShowAutoFolderPicker] = useState(false);
  const [isConnectingDrive, setIsConnectingDrive] = useState(false);
  const [showGoogle403Help, setShowGoogle403Help] = useState(false);
  const [downloadingSnapId, setDownloadingSnapId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setShowUploadToDrive(false);
      setShowAutoBackupPanel(false);
      setShowAutoFolderPicker(false);
      setShowGoogle403Help(false);
      setSheetError('');
      setCopiedDone(false);
      setIsPreparingPdf(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const today = getTodayISO();
  const pdfFileName = `দোকান খাতা ব্যাকআপ-${today}.pdf`;
  const jsonText = JSON.stringify(shopState, null, 2);

  const summaryText = [
    `${shopState.profile.shopName} — খাতা-পত্তর ব্যাকআপ`,
    `তারিখ: ${formatDateBn(today)}`,
    `লেনদেন: ${formatNumberBn(shopState.transactions.length)}টি`,
    `ক্রেতা ও মহাজন: ${formatNumberBn(shopState.parties.length)}টি`,
    `মালপত্র: ${formatNumberBn(shopState.products.length)}টি`,
    '',
    `ব্যাকআপ পিডিএফ: ${pdfFileName}`,
  ].join('\n');

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
  const mailtoHref = `mailto:?subject=${encodeURIComponent(
    `${shopState.profile.shopName} — খাতা-পত্তর ব্যাকআপ (${today})`
  )}&body=${encodeURIComponent(summaryText)}`;

  const triggerPdfDownload = async () => {
    setIsPreparingPdf(true);
    try {
      const pdfBlob = await buildShopBackupPdf(shopState);
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = pdfFileName;
      a.click();
      URL.revokeObjectURL(url);
      return true;
    } catch {
      setSheetError('পিডিএফ তৈরি করতে সমস্যা হয়েছে।');
      return false;
    } finally {
      setIsPreparingPdf(false);
    }
  };

  const handleSaveToDevice = async () => {
    setSheetError('');
    const ok = await triggerPdfDownload();
    if (!ok) return;
    onBackupSuccess(
      `ফোনের Downloads (ডাউনলোডস) ফোল্ডারে সেভ হয়েছে: ‘${pdfFileName}’। ফাইল ম্যানেজার বা Chrome Downloads-এ পাবেন।`
    );
    onClose();
  };

  const handleCopyBackup = async () => {
    setSheetError('');
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopiedDone(true);
      onBackupSuccess('ব্যাকআপ ডাটা কপি হয়েছে—হোয়াটসঅ্যাপ, ইমো বা নোটে পেস্ট করে রাখুন।');
      setTimeout(() => {
        setCopiedDone(false);
        onClose();
      }, 650);
    } catch {
      await handleSaveToDevice();
    }
  };

  const handleSystemShare = async () => {
    setSheetError('');
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      setSheetError('এই ব্রাউজারে সিস্টেম শেয়ার সাপোর্ট করছে না—উপরের যেকোনো অপশন বেছে নিন।');
      return;
    }

    setIsPreparingPdf(true);
    try {
      const pdfBlob = await buildShopBackupPdf(shopState);
      const pdfFile = new File([pdfBlob], pdfFileName, {
        type: 'application/pdf',
      });

      if (!navigator.canShare || navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          title: `${shopState.profile.shopName} — ব্যাকআপ`,
          files: [pdfFile],
        });
      } else {
        await navigator.share({
          title: `${shopState.profile.shopName} — ব্যাকআপ`,
          text: `${summaryText}\n\n${jsonText}`,
        });
      }
      onBackupSuccess('ব্যাকআপ পিডিএফ শেয়ার সম্পন্ন হয়েছে।');
      onClose();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setSheetError(
        'এই ব্রাউজারে সিস্টেম শেয়ার চালু করা যাচ্ছে না—উপরে ড্রাইভ, হোয়াটসঅ্যাপ, জিমেইল বা ফাইল সেভ ব্যবহার করুন।'
      );
    } finally {
      setIsPreparingPdf(false);
    }
  };

  const activeAutoToken = autoBackupConfig?.driveEmail
    ? getAccessTokenForEmail(autoBackupConfig.driveEmail)
    : null;

  const handleConnectAutoDrive = async (): Promise<string | null> => {
    setSheetError('');
    setShowGoogle403Help(false);
    setIsConnectingDrive(true);
    try {
      const result = await googleSignIn({ requireDriveScope: true });
      const email = result.user.email?.trim() ?? '';
      if (email && onUpdateAutoConfig) {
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
        setSheetError(err.message);
      } else {
        const code = (err as { code?: string })?.code;
        setShowGoogle403Help(true);
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          setSheetError(
            'অন্য জিমেইলে Google Error 403 দেখালে নিচের Test Users তালিকায় ওই জিমেইলটি যোগ করুন।'
          );
          return null;
        }
        setSheetError(
          'অন্য জিমেইল দিয়ে সংযুক্ত না হলে Chrome ট্যাবে খুলুন অথবা Test Users তালিকায় জিমেইল যোগ করুন।'
        );
      }
      return null;
    } finally {
      setIsConnectingDrive(false);
    }
  };

  const handleDownloadSnapPdf = async (snap: AutoBackupSnapshot) => {
    setSheetError('');
    setDownloadingSnapId(snap.id);
    try {
      const blob = await buildShopBackupPdf(snap.state);
      const fileName = `দোকান খাতা অটো ব্যাকআপ-${snap.date}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      onBackupSuccess(
        `ফোনের Downloads (ডাউনলোডস) ফোল্ডারে সেভ হয়েছে: ‘${fileName}’।`
      );
      onClose();
    } catch {
      setSheetError('অটো ব্যাকআপ পিডিএফ তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setDownloadingSnapId(null);
    }
  };

  return (
    <>
      {!showUploadToDrive && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="backup-share-sheet-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl px-5 pt-3 pb-6 space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-200">
            {/* Top Handle + Share Title matching Android Share Sheet */}
            <div className="space-y-2.5 text-center">
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto" />
              <h3 id="backup-share-sheet-title" className="text-base font-bold text-slate-900">
                Share
              </h3>
              <p className="text-xs text-slate-500 truncate">{pdfFileName}</p>
            </div>

            {sheetError && (
              <p className="text-xs text-[#C42525] bg-[#FDECEC] border border-rose-200 rounded-2xl px-3.5 py-2.5 text-center">
                {sheetError}
              </p>
            )}

            {showAutoBackupPanel && autoBackupConfig && onUpdateAutoConfig ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAutoBackupPanel(false)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>পিছনে</span>
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoBackupConfig.enabled}
                    onClick={() => {
                      const next = !autoBackupConfig.enabled;
                      onUpdateAutoConfig({ enabled: next });
                      if (next && onCreateSnapshotNow) onCreateSnapshotNow();
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      autoBackupConfig.enabled ? 'bg-[#0B7D2B]' : 'bg-slate-300'
                    }`}
                    aria-label="অটোমেটিক ব্যাকআপ চালু বা বন্ধ করুন"
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                        autoBackupConfig.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="rounded-2xl bg-[#F7F9F7] border border-slate-200 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">Google Drive অটো-সিঙ্ক</p>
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
                          disabled={isConnectingDrive}
                          onClick={() => void handleConnectAutoDrive()}
                          className="text-[11px] font-semibold text-[#0B57D0] hover:underline"
                        >
                          বদলান
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isConnectingDrive}
                        onClick={() => void handleConnectAutoDrive()}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B57D0] hover:bg-[#0842A0] rounded-lg disabled:opacity-60 shrink-0"
                      >
                        {isConnectingDrive ? 'খুলছে...' : 'জিমেইল সংযুক্ত'}
                      </button>
                    )}
                  </div>

                  {showGoogle403Help && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-950 space-y-1.5">
                      <p>
                        অন্য জিমেইলে Error 403 এলে <strong>Test users</strong> তালিকায় ওই জিমেইল
                        যোগ করুন:
                      </p>
                      <a
                        href="https://console.cloud.google.com/auth/audience?project=gen-lang-client-0442668334"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-amber-700 rounded-md"
                      >
                        <span>Test Users-এ যোগ করুন</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}

                  {autoBackupConfig.driveEmail && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <select
                        value={autoBackupConfig.frequency}
                        onChange={(e) =>
                          onUpdateAutoConfig({
                            frequency: e.target.value as AutoBackupFrequency,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="daily">দিনে ১ বার অটো</option>
                        <option value="on_change">প্রতিবার বদলালে</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setShowAutoFolderPicker(true)}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg flex items-center gap-1.5 truncate"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                        <span className="truncate">{autoBackupConfig.driveFolderName}</span>
                      </button>
                    </div>
                  )}

                  {activeAutoToken && onSyncAutoDriveNow && (
                    <button
                      type="button"
                      disabled={isAutoSyncingDrive}
                      onClick={async () => {
                        const ok = await onSyncAutoDriveNow();
                        if (ok) {
                          onBackupSuccess(
                            `Google Drive-এ অটোমেটিক ব্যাকআপ সেভ হয়েছে (${autoBackupConfig.driveEmail} → ${autoBackupConfig.driveFolderName})।`
                          );
                          onClose();
                        }
                      }}
                      className="w-full py-2 text-xs font-semibold text-[#0B7D2B] bg-[#E6F4EA] hover:bg-[#d5ecd9] rounded-xl inline-flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isAutoSyncingDrive ? 'animate-spin' : ''}`} />
                      <span>{isAutoSyncingDrive ? 'আপলোড হচ্ছে...' : 'এখনই Drive-এ অটো সিঙ্ক করুন'}</span>
                    </button>
                  )}
                </div>

                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-xs font-semibold text-slate-700">
                      ফোনে অটো-সেভ কপি ({formatNumberBn(autoSnapshots.length)}টি)
                    </span>
                    {onCreateSnapshotNow && (
                      <button
                        type="button"
                        onClick={onCreateSnapshotNow}
                        className="text-[11px] font-semibold text-[#0B7D2B] hover:underline"
                      >
                        + এখনই কপি রাখুন
                      </button>
                    )}
                  </div>
                  {autoSnapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className="px-3 py-2 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 tabular-nums">
                          {formatDateBn(snap.date)}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          লেনদেন {formatNumberBn(snap.summary.txCount)}টি
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={downloadingSnapId === snap.id}
                          onClick={() => void handleDownloadSnapPdf(snap)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 rounded-lg inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>PDF</span>
                        </button>
                        {onRestoreSnapshot && (
                          <button
                            type="button"
                            onClick={() => {
                              onRestoreSnapshot(snap);
                              onClose();
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold text-[#0B7D2B] bg-[#E6F4EA] rounded-lg"
                          >
                            ফিরান
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* 4-column app grid matching reference screenshot */
              <div className="grid grid-cols-4 gap-x-2 gap-y-4 text-center">
                {/* Google Drive -> opens Upload to Drive screen */}
                <button
                  type="button"
                  disabled={isPreparingPdf}
                  onClick={() => setShowUploadToDrive(true)}
                  className="flex flex-col items-center gap-1.5 group disabled:opacity-60"
                >
                  <div className="w-13 h-13 rounded-2xl bg-slate-50 border border-slate-200 group-hover:bg-slate-100 flex items-center justify-center transition-colors">
                    <CloudUpload className="w-6 h-6 text-[#0B7D2B]" />
                  </div>
                  <span className="text-xs font-medium text-slate-800 leading-tight">Drive</span>
                </button>

                {/* Copy to / Save PDF File */}
                <button
                  type="button"
                  disabled={isPreparingPdf}
                  onClick={() => void handleSaveToDevice()}
                  className="flex flex-col items-center gap-1.5 group disabled:opacity-60"
                >
                  <div className="w-13 h-13 rounded-2xl bg-amber-50 border border-amber-200/70 group-hover:bg-amber-100/80 flex items-center justify-center transition-colors">
                    <FolderDown className="w-6 h-6 text-amber-600" />
                  </div>
                  <span className="text-xs font-medium text-slate-800 leading-tight">
                    {isPreparingPdf ? 'তৈরি হচ্ছে...' : 'পিডিএফ সেভ'}
                  </span>
                </button>

                {/* WhatsApp */}
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void triggerPdfDownload();
                    onBackupSuccess(
                      `ফোনের Downloads ফোল্ডারে ‘${pdfFileName}’ সেভ হয়েছে—WhatsApp-এ ফাইলটি পাঠিয়ে দিন।`
                    );
                    onClose();
                  }}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <div className="w-13 h-13 rounded-2xl bg-[#E6F4EA] border border-emerald-200/70 group-hover:bg-[#d7eedd] flex items-center justify-center transition-colors">
                    <MessageCircle className="w-6 h-6 text-[#0B7D2B]" />
                  </div>
                  <span className="text-xs font-medium text-slate-800 leading-tight">WhatsApp</span>
                </a>

                {/* Gmail / Email */}
                <a
                  href={mailtoHref}
                  onClick={() => {
                    void triggerPdfDownload();
                    onBackupSuccess(
                      `ফোনের Downloads ফোল্ডারে ‘${pdfFileName}’ সেভ হয়েছে—ইমেইলে ফাইলটি সংযুক্ত করে পাঠান।`
                    );
                    onClose();
                  }}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <div className="w-13 h-13 rounded-2xl bg-[#FDECEC] border border-rose-200/70 group-hover:bg-rose-100 flex items-center justify-center transition-colors">
                    <Mail className="w-6 h-6 text-[#C42525]" />
                  </div>
                  <span className="text-xs font-medium text-slate-800 leading-tight">Gmail</span>
                </a>

                {/* Auto Backup inside ব্যাকআপ নিন */}
                {autoBackupConfig && onUpdateAutoConfig && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetError('');
                      setShowAutoBackupPanel(true);
                    }}
                    className="flex flex-col items-center gap-1.5 group"
                  >
                    <div className="w-13 h-13 rounded-2xl bg-emerald-50 border border-emerald-200/70 group-hover:bg-emerald-100 flex items-center justify-center transition-colors">
                      <Clock className="w-6 h-6 text-[#0B7D2B]" />
                    </div>
                    <span className="text-xs font-medium text-slate-800 leading-tight">
                      অটো ব্যাকআপ
                    </span>
                  </button>
                )}

                {/* Copy JSON */}
                <button
                  type="button"
                  disabled={isPreparingPdf}
                  onClick={() => void handleCopyBackup()}
                  className="flex flex-col items-center gap-1.5 group disabled:opacity-60"
                >
                  <div className="w-13 h-13 rounded-2xl bg-sky-50 border border-sky-200/70 group-hover:bg-sky-100 flex items-center justify-center transition-colors">
                    {copiedDone ? (
                      <Check className="w-6 h-6 text-[#0B7D2B]" />
                    ) : (
                      <Copy className="w-6 h-6 text-sky-600" />
                    )}
                  </div>
                  <span className="text-xs font-medium text-slate-800 leading-tight">
                    {copiedDone ? 'কপি হয়েছে' : 'কপি করুন'}
                  </span>
                </button>

                {/* Other Apps / System Share */}
                <button
                  type="button"
                  disabled={isPreparingPdf}
                  onClick={() => void handleSystemShare()}
                  className="flex flex-col items-center gap-1.5 group disabled:opacity-60"
                >
                  <div className="w-13 h-13 rounded-2xl bg-indigo-50 border border-indigo-200/70 group-hover:bg-indigo-100 flex items-center justify-center transition-colors">
                    <Share2 className="w-6 h-6 text-indigo-600" />
                  </div>
                  <span className="text-xs font-medium text-slate-800 leading-tight">অন্য অ্যাপ</span>
                </button>
              </div>
            )}

            {/* Cancel button matching screenshot */}
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-800 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <UploadToDriveModal
        isOpen={showUploadToDrive}
        shopState={shopState}
        onClose={() => {
          setShowUploadToDrive(false);
          onClose();
        }}
        onUploadSuccess={(msg, driveUrl) => {
          setShowUploadToDrive(false);
          onBackupSuccess(msg, driveUrl);
          onClose();
        }}
      />

      {autoBackupConfig && onUpdateAutoConfig && (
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
      )}
    </>
  );
};

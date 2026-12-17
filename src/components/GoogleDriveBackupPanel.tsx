import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  Cloud,
  CloudUpload,
  ExternalLink,
  LogOut,
  RefreshCw,
  RotateCcw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { GoogleDriveAuthState } from '../hooks/useGoogleDriveAuth';
import {
  DriveAuthError,
  DriveBackupFile,
  DriveScopeError,
  deleteDriveBackup,
  downloadDriveBackup,
  listDriveBackups,
  overwriteDriveBackup,
  uploadNewDriveBackup,
} from '../services/googleDriveApi';
import { ShopState } from '../types';
import { formatNumberBn, getTodayISO } from '../utils/format';

interface GoogleDriveBackupPanelProps {
  driveAuth: GoogleDriveAuthState;
  shopState: ShopState;
  onRestoreData: (next: ShopState) => void;
}

type PendingAction =
  | { type: 'overwrite'; file: DriveBackupFile }
  | { type: 'restore'; file: DriveBackupFile }
  | { type: 'delete'; file: DriveBackupFile };

function formatDriveTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('bn-BD', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatFileSize(sizeStr?: string): string {
  const bytes = Number(sizeStr) || 0;
  if (bytes <= 0) return '';
  if (bytes < 1024) return `${formatNumberBn(bytes)} B`;
  return `${formatNumberBn(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

export const GoogleSignInButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}> = ({ onClick, disabled, label = 'Sign in with Google' }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="gsi-material-button inline-flex items-center justify-center gap-3 px-4 py-2.5 bg-white border border-slate-300 rounded-lg shadow-xs hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 transition-colors text-sm font-medium text-slate-800 cursor-pointer"
  >
    <div className="gsi-material-button-icon w-5 h-5 shrink-0">
      <svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        style={{ display: 'block' }}
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
        <path fill="none" d="M0 0h48v48H0z" />
      </svg>
    </div>
    <span className="gsi-material-button-contents whitespace-nowrap">
      {disabled ? 'সংযোগ হচ্ছে...' : label}
    </span>
  </button>
);

export const GoogleDriveBackupPanel: React.FC<GoogleDriveBackupPanelProps> = ({
  driveAuth,
  shopState,
  onRestoreData,
}) => {
  const {
    isCheckingAuth,
    user,
    token,
    isSigningIn,
    authNotice,
    signIn,
    signOut,
    handleTokenExpired,
    handleScopeMissing,
  } = driveAuth;

  const [files, setFiles] = useState<DriveBackupFile[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [isInIframe, setIsInIframe] = useState(false);
  const [show403Help, setShow403Help] = useState(false);

  const handleShareOrDownloadBackup = async () => {
    setErrorMsg('');
    const today = getTodayISO();
    const jsonText = JSON.stringify(shopState, null, 2);
    const jsonFile = new File([jsonText], `khatapotro-backup-${today}.json`, {
      type: 'application/json',
    });
    const txtFile = new File([jsonText], `khatapotro-backup-${today}.txt`, {
      type: 'text/plain',
    });

    const shareableFile =
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (!navigator.canShare || navigator.canShare({ files: [jsonFile] }))
        ? jsonFile
        : typeof navigator !== 'undefined' &&
            typeof navigator.share === 'function' &&
            navigator.canShare?.({ files: [txtFile] })
          ? txtFile
          : null;

    if (shareableFile) {
      try {
        await navigator.share({
          title: `${shopState.profile.shopName} — হিসাব ব্যাকআপ`,
          text: 'দোকানের হিসাবের ব্যাকআপ ফাইল',
          files: [shareableFile],
        });
        setStatusMsg('শেয়ার মেনু থেকে আপনার পছন্দের Google Drive-এ ব্যাকআপ পাঠানো হয়েছে।');
        setTimeout(() => setStatusMsg(''), 4000);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khatapotro-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('ব্যাকআপ ফাইল ডাউনলোড হয়েছে — এখন ফোনের যেকোনো Google Drive-এ আপলোড করতে পারবেন।');
    setTimeout(() => setStatusMsg(''), 4500);
  };

  useEffect(() => {
    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }
  }, []);

  const fetchBackups = useCallback(async () => {
    if (!token) {
      setFiles([]);
      return;
    }
    setIsLoadingFiles(true);
    setErrorMsg('');
    try {
      const list = await listDriveBackups(token);
      setFiles(list);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        handleTokenExpired();
      } else if (err instanceof DriveScopeError) {
        handleScopeMissing(err.message);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Google Drive থেকে ব্যাকআপ তালিকা আনা যায়নি।'
        );
      }
    } finally {
      setIsLoadingFiles(false);
    }
  }, [token, handleTokenExpired, handleScopeMissing]);

  useEffect(() => {
    fetchBackups();
  }, [fetchBackups]);

  const handleSaveNewBackup = async () => {
    if (!token) return;
    setIsBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const created = await uploadNewDriveBackup(token, shopState);
      setFiles((prev) => [created, ...prev]);
      setStatusMsg(
        `আপনার জিমেইল (${user?.email ?? 'Google Drive'})-এ নতুন ব্যাকআপ সফলভাবে সেভ হয়েছে।`
      );
      setTimeout(() => setStatusMsg(''), 4000);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        handleTokenExpired();
      } else if (err instanceof DriveScopeError) {
        handleScopeMissing(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'ব্যাকআপ আপলোড করা যায়নি।');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingAction || !token) return;
    const action = pendingAction;
    setPendingAction(null);
    setIsBusy(true);
    setErrorMsg('');
    setStatusMsg('');

    try {
      if (action.type === 'overwrite') {
        const updated = await overwriteDriveBackup(token, action.file.id, shopState);
        setFiles((prev) => [
          updated,
          ...prev.filter((f) => f.id !== action.file.id),
        ]);
        setStatusMsg(`"${action.file.name}" ফাইলে বর্তমান হিসাব আপডেট হয়েছে।`);
      } else if (action.type === 'restore') {
        const restored = await downloadDriveBackup(token, action.file.id);
        onRestoreData(restored);
        setStatusMsg(`"${action.file.name}" থেকে দোকানের সব হিসাব রিস্টোর হয়েছে।`);
      } else if (action.type === 'delete') {
        await deleteDriveBackup(token, action.file.id);
        setFiles((prev) => prev.filter((f) => f.id !== action.file.id));
        setStatusMsg(`"${action.file.name}" Google Drive থেকে মুছে ফেলা হয়েছে।`);
      }
      setTimeout(() => setStatusMsg(''), 4500);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        handleTokenExpired();
      } else if (err instanceof DriveScopeError) {
        handleScopeMissing(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'কাজটি সম্পন্ন করা যায়নি।');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const confirmDialog =
    pendingAction && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPendingAction(null);
            }}
          >
            <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl shadow-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-base font-semibold text-slate-900">
                  {pendingAction.type === 'delete'
                    ? 'Google Drive থেকে ব্যাকআপ মুছবেন?'
                    : pendingAction.type === 'overwrite'
                    ? 'পুরোনো ব্যাকআপ ফাইল আপডেট করবেন?'
                    : 'Google Drive থেকে হিসাব রিস্টোর করবেন?'}
                </h4>
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">
                {pendingAction.type === 'delete' && (
                  <>
                    আপনার <strong>{user?.email}</strong>-এর Google Drive থেকে{' '}
                    <strong className="text-slate-900">{pendingAction.file.name}</strong> ফাইলটি
                    স্থায়ীভাবে মুছে যাবে।
                  </>
                )}
                {pendingAction.type === 'overwrite' && (
                  <>
                    <strong>{user?.email}</strong>-এর Google Drive-এ থাকা{' '}
                    <strong className="text-slate-900">{pendingAction.file.name}</strong> ফাইলের
                    আগের ডাটা বদলে এখনকার দোকানের সব হিসাব সেভ হবে।
                  </>
                )}
                {pendingAction.type === 'restore' && (
                  <>
                    ফোনে বর্তমানে থাকা হিসাবের বদলে{' '}
                    <strong className="text-slate-900">{pendingAction.file.name}</strong> ফাইলের
                    সংরক্ষিত হিসাবগুলো লোড হবে।
                  </>
                )}
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={executeConfirmedAction}
                  className={`px-4 py-2 text-sm font-semibold text-white rounded-lg ${
                    pendingAction.type === 'delete'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-teal-700 hover:bg-teal-800'
                  }`}
                >
                  {pendingAction.type === 'delete'
                    ? 'হ্যাঁ, মুছুন'
                    : pendingAction.type === 'overwrite'
                    ? 'হ্যাঁ, আপডেট করুন'
                    : 'হ্যাঁ, রিস্টোর করুন'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-lg bg-teal-50 text-teal-700 shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              জিমেইল ভিত্তিক Google Drive ব্যাকআপ
            </h3>
            <p className="text-xs text-slate-500">
              পছন্দের যেকোনো জিমেইল বেছে নিয়ে সরাসরি সেই জিমেইলের Google Drive-এ হিসাব সেভ ও
              রিস্টোর করুন
            </p>
          </div>
        </div>
      </div>

      {authNotice && (
        <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 px-3 py-2.5 rounded-lg">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{authNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 px-3 py-2.5 rounded-lg">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2.5 rounded-lg">
          <Check className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>{statusMsg}</span>
        </div>
      )}

      {isCheckingAuth ? (
        <div className="p-4 border border-slate-200 rounded-lg space-y-2 animate-pulse">
          <div className="h-4 bg-slate-200 rounded w-1/3" />
          <div className="h-3 bg-slate-100 rounded w-2/3" />
        </div>
      ) : !token ? (
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
          {user?.email ? (
            <p className="text-xs text-slate-700">
              আগের জিমেইল: <strong className="text-slate-900">{user.email}</strong> — Google Drive
              ব্যবহার করতে আবার সাইন ইন করুন অথবা অন্য জিমেইল বেছে নিন।
            </p>
          ) : (
            <p className="text-xs text-slate-600">
              নিচের বোতামে চাপলে আপনার ফোনের সব জিমেইল অ্যাকাউন্ট দেখাবে—পছন্দের জিমেইল বেছে নিয়ে
              অনুমতি স্ক্রিনে <strong>Google Drive</strong> পারমিশন বক্সে টিক দিয়ে Continue করুন।
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <GoogleSignInButton onClick={signIn} disabled={isSigningIn} />
            <button
              type="button"
              onClick={handleShareOrDownloadBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
            >
              <Share2 className="w-3.5 h-3.5 text-[#0B7D2B]" />
              <span>শেয়ার / ফাইল ব্যাকআপ</span>
            </button>
            {isInIframe && typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-teal-800 bg-white border border-teal-300 rounded-lg hover:bg-teal-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>নতুন ট্যাবে খুলুন</span>
              </a>
            )}
          </div>
          {isInIframe && (
            <p className="text-[11px] text-slate-500">
              প্রিভিউ ফ্রেমের ভেতর Google পপআপ আটকে গেলে &ldquo;নতুন ট্যাবে খুলুন&rdquo; চেপে Chrome-এ
              সাইন ইন করুন।
            </p>
          )}

          <div className="pt-2 border-t border-slate-200/80">
            <button
              type="button"
              onClick={() => setShow403Help((v) => !v)}
              className="text-xs font-semibold text-amber-800 hover:underline"
            >
              {show403Help
                ? 'সমাধান নির্দেশিকা লুকান ▲'
                : 'অন্য জিমেইলে Error 403: access_denied দেখালে সমাধান দেখুন ▼'}
            </button>

            {show403Help && (
              <div className="mt-2.5 p-3 bg-amber-50/90 border border-amber-200 rounded-lg text-xs text-amber-950 space-y-2 leading-relaxed">
                <p>
                  অ্যাপটি বর্তমানে Google Cloud-এ <strong>Testing</strong> অবস্থায় থাকায় শুধু অনুমোদিত
                  জিমেইল থেকেই সরাসরি ড্রাইভ সাইন-ইন কাজ করে।
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    আপনার মূল জিমেইল দিয়ে সরাসরি <strong>Sign in with Google</strong> কাজ করবে।
                  </li>
                  <li>
                    অন্য জিমেইল ব্যবহার করতে চাইলে নিচের লিংকে গিয়ে <strong>Test users</strong>{' '}
                    তালিকায় সেই জিমেইলটি যোগ করুন (অথবা <strong>Publish App</strong> করুন):
                  </li>
                </ol>
                <a
                  href="https://console.cloud.google.com/auth/audience?project=gen-lang-client-0442668334"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-md"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Google Cloud Test Users-এ জিমেইল যোগ করুন</span>
                </a>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Active Gmail Identity Banner */}
          <div className="p-3.5 bg-teal-50/70 border border-teal-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-medium text-teal-800">
                সংযুক্ত জিমেইল অ্যাকাউন্ট (এই জিমেইলের ড্রাইভে সেভ হবে):
              </span>
              <p className="text-sm font-bold text-slate-900 truncate">
                {user?.email ?? 'Google Account'}
              </p>
              {user?.displayName && (
                <p className="text-xs text-slate-600 truncate">{user.displayName}</p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={signIn}
                disabled={isSigningIn || isBusy}
                className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-white border border-teal-300 rounded-lg hover:bg-teal-50 whitespace-nowrap"
              >
                জিমেইল বদলান
              </button>
              <button
                type="button"
                onClick={signOut}
                disabled={isBusy}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                লগআউট
              </button>
            </div>
          </div>

          {/* Primary Save to Drive Action */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSaveNewBackup}
              disabled={isBusy}
              className="flex-1 min-w-[210px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              <CloudUpload className="w-4 h-4" />
              <span>{isBusy ? 'অপেক্ষা করুন...' : 'এই জিমেইলের ড্রাইভে ব্যাকআপ সেভ করুন'}</span>
            </button>
            <button
              type="button"
              onClick={fetchBackups}
              disabled={isLoadingFiles || isBusy}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100"
              title="তালিকা রিফ্রেশ করুন"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
              <span>রিফ্রেশ</span>
            </button>
          </div>

          {/* Saved Backups List in Selected Gmail's Drive */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                এই জিমেইলের Google Drive-এ থাকা ব্যাকআপ ফাইলসমূহ
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {formatNumberBn(files.length)} টি
              </span>
            </div>

            {isLoadingFiles ? (
              <div className="p-4 space-y-2.5 animate-pulse">
                <div className="h-10 bg-slate-100 rounded-md" />
                <div className="h-10 bg-slate-100 rounded-md" />
              </div>
            ) : files.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500">
                এই জিমেইলের Google Drive-এ এখনো কোনো খাতা-পত্তর ব্যাকআপ সেভ করা হয়নি। উপরের বোতামে
                চাপ দিয়ে প্রথম ব্যাকআপ সেভ করুন।
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {files.map((file) => (
                  <li
                    key={file.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{file.name}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {formatDriveTime(file.modifiedTime)}
                        {file.size ? ` · ${formatFileSize(file.size)}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setPendingAction({ type: 'overwrite', file })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        <span>আপডেট</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setPendingAction({ type: 'restore', file })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>রিস্টোর</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setPendingAction({ type: 'delete', file })}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md"
                        title="ড্রাইভ থেকে মুছুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {confirmDialog}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileText,
  HardDrive,
  PlusCircle,
  X,
  XCircle,
} from 'lucide-react';
import {
  DriveAuthError,
  DriveScopeError,
  uploadNewDriveBackup,
} from '../services/googleDriveApi';
import {
  DriveScopeMissingError,
  clearAccessToken,
  getAccessTokenForEmail,
  googleSignIn,
} from '../services/googleDriveAuth';
import { ShopState } from '../types';
import { buildShopBackupPdf } from '../utils/backupPdf';
import {
  DriveDestinationPickerModal,
  SelectedDriveFolder,
} from './DriveDestinationPickerModal';

const DRIVE_ACCOUNTS_STORAGE_KEY = 'khatapotro_drive_accounts_v1';
const DRIVE_SELECTED_ACCOUNT_KEY = 'khatapotro_drive_selected_account_v1';
const DEFAULT_ACCOUNTS = ['jeweljodder4907@gmail.com'];

interface UploadToDriveModalProps {
  isOpen: boolean;
  shopState: ShopState;
  onClose: () => void;
  onUploadSuccess: (message: string, driveUrl?: string) => void;
}

export const UploadToDriveModal: React.FC<UploadToDriveModalProps> = ({
  isOpen,
  shopState,
  onClose,
  onUploadSuccess,
}) => {
  const [fileName, setFileName] = useState('দোকান খাতা ব্যাকআপ');
  const [selectedFolder, setSelectedFolder] = useState<SelectedDriveFolder>({
    id: 'root',
    name: 'My Drive',
  });
  const [showDestinationPicker, setShowDestinationPicker] = useState(false);
  const [accounts, setAccounts] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DRIVE_ACCOUNTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter((x): x is string => typeof x === 'string' && x.includes('@'));
          if (valid.length > 0) return valid;
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_ACCOUNTS;
  });
  const [selectedAccount, setSelectedAccount] = useState<string>(() => {
    try {
      return localStorage.getItem(DRIVE_SELECTED_ACCOUNT_KEY) || DEFAULT_ACCOUNTS[0];
    } catch {
      return DEFAULT_ACCOUNTS[0];
    }
  });
  const [isAddingAccount, setIsAddingAccount] = useState(false);
  const [newAccountEmail, setNewAccountEmail] = useState('');
  const [isPickingGoogleAccount, setIsPickingGoogleAccount] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [accountTokenVersion, setAccountTokenVersion] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setFileName('দোকান খাতা ব্যাকআপ');
    setSelectedFolder({ id: 'root', name: 'My Drive' });
    setShowDestinationPicker(false);
    setIsAddingAccount(false);
    setNewAccountEmail('');
    setErrorMsg('');
    setAccountTokenVersion((v) => v + 1);
  }, [isOpen]);

  if (!isOpen) return null;

  const saveAccountsList = (nextAccounts: string[], activeEmail: string) => {
    setAccounts(nextAccounts);
    setSelectedAccount(activeEmail);
    try {
      localStorage.setItem(DRIVE_ACCOUNTS_STORAGE_KEY, JSON.stringify(nextAccounts));
      localStorage.setItem(DRIVE_SELECTED_ACCOUNT_KEY, activeEmail);
    } catch {
      // ignore storage errors
    }
  };

  const [showGoogle403Help, setShowGoogle403Help] = useState(false);

  const handlePickFromPhoneGoogle = async (): Promise<string | null> => {
    setErrorMsg('');
    setShowGoogle403Help(false);
    setIsPickingGoogleAccount(true);
    try {
      const result = await googleSignIn({ requireDriveScope: true });
      const pickedEmail = result.user.email?.trim();
      if (pickedEmail) {
        const nextAccounts = Array.from(new Set([pickedEmail, ...accounts]));
        saveAccountsList(nextAccounts, pickedEmail);
        setIsAddingAccount(false);
        setAccountTokenVersion((v) => v + 1);
      }
      return result.accessToken;
    } catch (err) {
      if (err instanceof DriveScopeMissingError) {
        setErrorMsg(err.message);
      } else {
        const code = (err as { code?: string })?.code;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          setShowGoogle403Help(true);
          setErrorMsg(
            'অন্য জিমেইলে Google Error 403 দেখালে নিচের নিয়ম দেখুন অথবা "+ হাতে জিমেইল লিখুন" দিয়ে যোগ করুন।'
          );
          return null;
        }
        if (
          code === 'auth/popup-blocked' ||
          code === 'auth/unauthorized-domain' ||
          code === 'auth/operation-not-supported-in-this-environment'
        ) {
          setShowGoogle403Help(true);
          setErrorMsg(
            'এই ব্রাউজার ফ্রেমে Google অ্যাকাউন্ট পপআপ আটকে গেছে। Chrome-এ নতুন ট্যাবে খুলুন অথবা নিচে "+ হাতে জিমেইল লিখুন" দিয়ে জিমেইল যোগ করুন।'
          );
        } else {
          setShowGoogle403Help(true);
          setErrorMsg(
            err instanceof Error ? err.message : 'অন্য জিমেইলটি Google দিয়ে সংযুক্ত করা যায়নি।'
          );
        }
      }
      return null;
    } finally {
      setIsPickingGoogleAccount(false);
    }
  };

  const handleAccountSelectChange = (value: string) => {
    setErrorMsg('');
    setShowGoogle403Help(false);
    if (value === '__pick_phone_google__') {
      void handlePickFromPhoneGoogle();
      return;
    }
    if (value === '__add_new__') {
      setIsAddingAccount(true);
      setNewAccountEmail('');
      return;
    }
    setIsAddingAccount(false);
    setSelectedAccount(value);
    try {
      localStorage.setItem(DRIVE_SELECTED_ACCOUNT_KEY, value);
    } catch {
      // ignore storage errors
    }
  };

  const commitManualEmail = (): string | null => {
    const trimmed = newAccountEmail.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setErrorMsg('সঠিক জিমেইল ঠিকানা লিখুন (যেমন: name@gmail.com)');
      return null;
    }
    setErrorMsg('');
    setShowGoogle403Help(false);
    const nextAccounts = Array.from(new Set([trimmed, ...accounts]));
    saveAccountsList(nextAccounts, trimmed);
    setIsAddingAccount(false);
    setNewAccountEmail('');
    return trimmed;
  };

  const handleSaveNewAccount = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    commitManualEmail();
  };

  const activeAccessToken =
    accountTokenVersion >= 0 ? getAccessTokenForEmail(selectedAccount) : null;
  const hasDirectDriveToken = Boolean(activeAccessToken);

  const isRealFolderId =
    selectedFolder.id !== 'root' && !selectedFolder.id.startsWith('local:');

  const driveAccountUrl = isRealFolderId
    ? `https://drive.google.com/drive/folders/${encodeURIComponent(
        selectedFolder.id
      )}?authuser=${encodeURIComponent(selectedAccount)}`
    : `https://drive.google.com/drive/my-drive?authuser=${encodeURIComponent(
        selectedAccount
      )}`;

  const handleUpload = async () => {
    const cleanName = fileName.trim();
    if (!cleanName) {
      setErrorMsg('দয়া করে ফাইলের নাম লিখুন।');
      return;
    }

    let accountToUse = selectedAccount;
    if (isAddingAccount && newAccountEmail.trim()) {
      const saved = commitManualEmail();
      if (!saved) return;
      accountToUse = saved;
    }

    setErrorMsg('');
    setIsUploading(true);

    const downloadName = cleanName.toLowerCase().endsWith('.pdf')
      ? cleanName
      : `${cleanName.replace(/\.(json|pdf)$/i, '')}.pdf`;

    try {
      const pdfBlob = await buildShopBackupPdf(shopState);

      const token = getAccessTokenForEmail(accountToUse);
      if (token) {
        try {
          const uploaded = await uploadNewDriveBackup(token, shopState, {
            customFileName: cleanName,
            folderName: selectedFolder.name,
            folderId: selectedFolder.id,
            pdfBlob,
          });
          const uploadedViewUrl = isRealFolderId
            ? driveAccountUrl
            : `https://drive.google.com/file/d/${encodeURIComponent(
                uploaded.id
              )}/view?authuser=${encodeURIComponent(accountToUse)}`;
          onUploadSuccess(
            `Google Drive-এ সেভ হয়েছে — অ্যাকাউন্ট: ${accountToUse} · ফোল্ডার: ${selectedFolder.name} · ফাইল: ${downloadName}`,
            uploadedViewUrl
          );
          onClose();
          return;
        } catch (err) {
          if (err instanceof DriveAuthError || err instanceof DriveScopeError) {
            clearAccessToken(accountToUse);
            setAccountTokenVersion((v) => v + 1);
            setErrorMsg(
              `${accountToUse}-এর ড্রাইভ সেশন শেষ হয়েছে। আবার "অন্য জিমেইল বাছুন" চেপে অনুমতি দিন অথবা আবার Upload চাপলে ফোনের Downloads ফোল্ডারে সেভ হবে।`
            );
            return;
          }
          throw err;
        }
      }

      let isInIframe = false;
      try {
        isInIframe = window.self !== window.top;
      } catch {
        isInIframe = true;
      }

      if (!isInIframe && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const pdfFile = new File([pdfBlob], downloadName, { type: 'application/pdf' });
        if (!navigator.canShare || navigator.canShare({ files: [pdfFile] })) {
          try {
            await navigator.share({
              title: cleanName,
              files: [pdfFile],
            });
            onUploadSuccess(
              `ফোনের Share মেনুর মাধ্যমে ‘${downloadName}’ পিডিএফ পাঠানো হয়েছে (${selectedAccount} · ${selectedFolder.name})।`
            );
            onClose();
            return;
          } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') {
              return;
            }
          }
        }
      }

      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadName;
      a.click();
      URL.revokeObjectURL(url);

      onUploadSuccess(
        `ফোনের Downloads (ডাউনলোডস) ফোল্ডারে সেভ হয়েছে: ‘${downloadName}’। ড্রাইভে রাখতে চাইলে নিচের "Google Drive খুলুন" বাটনে চাপ দিয়ে ${selectedFolder.name}-এ আপলোড করুন।`,
        driveAccountUrl
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'পিডিএফ আপলোড করতে সমস্যা হয়েছে।');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-stretch sm:items-center justify-center bg-[#F8FAFD] sm:bg-slate-900/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-drive-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md bg-[#F8FAFD] sm:rounded-3xl sm:shadow-2xl overflow-hidden h-full sm:h-auto flex flex-col">
        {/* Top Bar matching "Upload to Drive" screenshot */}
        <div className="px-4 py-3.5 flex items-center justify-between gap-3 bg-[#F8FAFD] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-800 hover:bg-slate-200/70 transition-colors shrink-0"
              aria-label="বন্ধ করুন"
            >
              <X className="w-5 h-5" />
            </button>
            <h2
              id="upload-drive-title"
              className="text-[19px] font-normal text-slate-900 truncate"
            >
              Upload to Drive
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void handleUpload()}
            disabled={isUploading}
            className="px-5 py-2 rounded-full bg-[#0B57D0] hover:bg-[#0842A0] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-medium transition-all shrink-0"
          >
            {isUploading ? 'Uploading...' : 'Upload'}
          </button>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto px-6 pb-8 pt-4 space-y-6">
          {/* Document Preview Box */}
          <div className="w-52 h-52 mx-auto bg-white border border-slate-300/90 rounded-2xl flex items-center justify-center">
            <div className="w-12 h-14 rounded-lg bg-[#1A73E8]/12 flex items-center justify-center">
              <FileText className="w-8 h-8 text-[#1A73E8] fill-[#1A73E8]/15" />
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-[#C42525] bg-[#FDECEC] border border-rose-200 rounded-xl px-3.5 py-2.5 text-center leading-relaxed">
              {errorMsg}
            </p>
          )}

          {/* Material Outlined Fields */}
          <div className="space-y-5">
            {/* Field 1: File name */}
            <div className="relative bg-white border border-slate-500/80 rounded-lg px-3.5 py-3 flex items-center gap-3 focus-within:border-[#0B57D0] focus-within:ring-1 focus-within:ring-[#0B57D0]">
              <span className="absolute -top-2.5 left-3 bg-[#F8FAFD] px-1 text-xs font-normal text-slate-700 rounded">
                File name
              </span>
              <FileText className="w-5 h-5 text-[#1A73E8] fill-[#1A73E8]/20 shrink-0" />
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="ফাইলের নাম লিখুন"
                className="flex-1 min-w-0 text-[15px] text-slate-900 bg-transparent focus:outline-none"
              />
              {fileName && (
                <button
                  type="button"
                  onClick={() => setFileName('')}
                  className="text-slate-600 hover:text-slate-900 p-0.5 shrink-0"
                  aria-label="নাম মুছুন"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Field 2: Location (opens Select destination picker) */}
            <button
              type="button"
              onClick={() => setShowDestinationPicker(true)}
              className="w-full text-left relative bg-white border border-slate-500/80 hover:border-[#0B57D0] rounded-lg px-3.5 py-3 flex items-center gap-3 transition-colors"
            >
              <span className="absolute -top-2.5 left-3 bg-[#F8FAFD] px-1 text-xs font-normal text-slate-700 rounded">
                Location
              </span>
              <HardDrive className="w-5 h-5 text-slate-700 shrink-0" />
              <span className="flex-1 min-w-0 text-[15px] text-slate-900 truncate">
                {selectedFolder.name}
              </span>
              <ChevronDown className="w-4 h-4 text-slate-600 shrink-0" />
            </button>

            {/* Field 3: Account */}
            <div className="space-y-2.5">
              <div className="relative bg-white border border-slate-500/80 rounded-lg px-3.5 py-3 flex items-center gap-3 focus-within:border-[#0B57D0]">
                <span className="absolute -top-2.5 left-3 bg-[#F8FAFD] px-1 text-xs font-normal text-slate-700 rounded">
                  Account
                </span>
                <select
                  value={isAddingAccount ? '__add_new__' : selectedAccount}
                  onChange={(e) => handleAccountSelectChange(e.target.value)}
                  className="flex-1 min-w-0 text-[15px] text-slate-900 bg-transparent appearance-none focus:outline-none cursor-pointer"
                  aria-label="Account"
                >
                  {accounts.map((acc) => {
                    const ready = Boolean(getAccessTokenForEmail(acc));
                    return (
                      <option key={acc} value={acc}>
                        {ready ? `${acc} (ড্রাইভ সংযুক্ত)` : acc}
                      </option>
                    );
                  })}
                  <option value="__pick_phone_google__">
                    ফোনের অন্য জিমেইল বাছুন (Google)...
                  </option>
                  <option value="__add_new__">+ হাতে জিমেইল লিখুন...</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-600 pointer-events-none shrink-0" />
              </div>

              {/* Quick status + always-accessible buttons to switch/add Gmail */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handlePickFromPhoneGoogle()}
                    disabled={isPickingGoogleAccount}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0B57D0] hover:underline disabled:opacity-60"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>
                      {isPickingGoogleAccount
                        ? 'খোলা হচ্ছে...'
                        : 'ফোনের অন্য জিমেইল বাছুন'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingAccount((v) => !v);
                      setErrorMsg('');
                    }}
                    className="text-xs font-medium text-slate-700 hover:text-[#0B57D0] hover:underline"
                  >
                    {isAddingAccount ? 'বাতিল করুন' : '+ হাতে জিমেইল লিখুন'}
                  </button>
                </div>

                <a
                  href={driveAccountUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#0B57D0]"
                >
                  <span>Drive খুলুন</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {hasDirectDriveToken && (
                <p className="px-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#0B7D2B]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{selectedAccount} সরাসরি ড্রাইভের সাথে সংযুক্ত</span>
                </p>
              )}

              {showGoogle403Help && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 space-y-2 leading-relaxed">
                  <p>
                    অ্যাপটি Google Cloud-এ <strong>Testing</strong> অবস্থায় থাকায় নতুন জিমেইল
                    দিয়ে সরাসরি লগইন করতে <strong>Test users</strong> তালিকায় ওই জিমেইল যোগ করতে
                    হবে (অথবা নিচে <strong>+ হাতে জিমেইল লিখুন</strong> ব্যবহার করুন)।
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

              {isAddingAccount && (
                <form onSubmit={handleSaveNewAccount} className="flex items-center gap-2 pt-0.5">
                  <input
                    type="email"
                    inputMode="email"
                    enterKeyHint="done"
                    value={newAccountEmail}
                    onChange={(e) => setNewAccountEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    className="flex-1 min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B57D0]"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-[#0B57D0] rounded-lg hover:bg-[#0842A0] shrink-0"
                  >
                    যোগ করুন
                  </button>
                </form>
              )}
              {/* Clear indication of where Upload will save */}
              <div className="rounded-xl bg-[#F0F4F9] px-3.5 py-2.5 text-[11px] text-slate-700 leading-relaxed">
                {hasDirectDriveToken ? (
                  <span>
                    সেভ হবে: <strong>Google Drive</strong> → {selectedAccount} →{' '}
                    <strong>{selectedFolder.name}</strong>
                  </span>
                ) : (
                  <span>
                    এখন Upload চাপলে ফোনের <strong>Downloads ফোল্ডারে</strong> পিডিএফ সেভ হবে
                    (সরাসরি Drive-এ সেভ করতে উপরে{' '}
                    <strong>“ফোনের সব জিমেইল থেকে বেছে নিন”</strong> চাপুন)।
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <DriveDestinationPickerModal
        isOpen={showDestinationPicker}
        accessToken={activeAccessToken}
        accountEmail={selectedAccount}
        initialFolder={selectedFolder}
        onClose={() => setShowDestinationPicker(false)}
        onSelect={(folder) => {
          setSelectedFolder(folder);
          setShowDestinationPicker(false);
        }}
        onConnectAccount={handlePickFromPhoneGoogle}
      />
    </div>
  );
};

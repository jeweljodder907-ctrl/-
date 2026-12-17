import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const modalContent =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
          >
            <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl shadow-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">
                  মোবাইলে অ্যাপ হিসেবে সেভ করুন
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isInIframe && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1.5">
                  <p className="font-semibold">
                    আপনি এখন প্রিভিউ বক্সের ভেতরে আছেন, তাই সরাসরি ইনস্টল পপআপ আসবে না।
                  </p>
                  <p>
                    নিচের লিংকটি কপি করে বা উপরের <strong>Open in new tab</strong> দিয়ে ফোনের{' '}
                    <strong>Chrome ব্রাউজারে</strong> খুলুন।
                  </p>
                </div>
              )}

              {isIOS ? (
                <ol className="space-y-2 text-sm text-slate-700 list-decimal pl-5">
                  <li>
                    Safari ব্রাউজারের নিচের <strong>Share (শেয়ার)</strong> আইকনে ট্যাপ করুন।
                  </li>
                  <li>
                    নিচে স্ক্রল করে <strong>Add to Home Screen</strong> চাপুন।
                  </li>
                  <li>
                    উপরে <strong>Add</strong> চাপলে হোম স্ক্রিনে অ্যাপ আইকন চলে আসবে।
                  </li>
                </ol>
              ) : (
                <div className="space-y-3">
                  <ol className="space-y-2 text-sm text-slate-700 list-decimal pl-5">
                    <li>
                      Android ফোনের <strong>Chrome ব্রাউজারে</strong> পাবলিশ করা লিংকটি খুলুন।
                    </li>
                    <li>
                      উপরের ডান কোনায় <strong>⋮ (তিন ডট মেনু)</strong>-তে ট্যাপ করুন।
                    </li>
                    <li>
                      <strong>Install app</strong> অথবা <strong>Add to Home screen</strong> চাপুন—তাহলে
                      ফোনে অ্যাপ হিসেবে সেভ হয়ে অফলাইনেও চলবে।
                    </li>
                  </ol>

                  <div className="rounded-xl bg-[#F7F9F7] border border-slate-200 p-3 text-xs text-slate-700 space-y-1">
                    <p className="font-semibold text-slate-900">
                      ফ্রিতে আলাদা .apk ফাইল বানাতে চাইলে:
                    </p>
                    <p>
                      অ্যাপটি Publish করে লিংকটি কপি করুন, তারপর{' '}
                      <span className="font-semibold text-[#0B7D2B]">pwabuilder.com</span>-এ
                      পেস্ট করে Android `.apk` ডাউনলোড করতে পারবেন।
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#0B7D2B]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? 'লিংক কপি হয়েছে' : 'অ্যাপের লিংক কপি করুন'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-[#0B7D2B] rounded-lg hover:bg-[#096723] transition-colors"
                >
                  বুঝেছি
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className={
          isInstallable
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0'
            : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200/70 transition-colors whitespace-nowrap shrink-0'
        }
      >
        {isInstallable ? (
          <>
            <Download className="w-3.5 h-3.5" />
            <span>অ্যাপ ইনস্টল</span>
          </>
        ) : (
          <>
            <Smartphone className="w-3.5 h-3.5 text-teal-700" />
            <span className="hidden sm:inline">ফোনে ইনস্টল</span>
            <span className="sm:hidden">ইনস্টল</span>
          </>
        )}
      </button>
      {modalContent}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-16 lg:bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-md">
      <WifiOff className="w-3.5 h-3.5" />
      <span>অফলাইন মোড — ফোনে সংরক্ষিত হিসাব চালু আছে</span>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { AlertCircle, BookOpen, Cloud, ExternalLink, ShieldCheck } from 'lucide-react';
import { GoogleSignInButton } from './GoogleDriveBackupPanel';

interface AuthGateScreenProps {
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => void;
}

export const AuthCheckingView: React.FC = () => (
  <div className="min-h-screen bg-[#F7F9F7] flex flex-col items-center justify-center p-6">
    <div className="w-12 h-12 rounded-2xl bg-[#E6F4EA] text-[#0B7D2B] flex items-center justify-center mb-3 animate-pulse">
      <BookOpen className="w-6 h-6" />
    </div>
    <p className="text-sm font-medium text-slate-600">অ্যাকাউন্ট যাচাই হচ্ছে...</p>
  </div>
);

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  isSigningIn,
  authNotice,
  onSignIn,
}) => {
  const [isInIframe, setIsInIframe] = useState(false);
  const [show403Help, setShow403Help] = useState(false);

  useEffect(() => {
    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#F7F9F7] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-white border border-slate-200/80 rounded-3xl shadow-sm p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E6F4EA] text-[#0B7D2B] flex items-center justify-center">
            <BookOpen className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">খাতা-পত্তর</h1>
            <p className="text-sm text-slate-600 mt-1">
              দোকানের দৈনন্দিন বেচাকেনা, বাকি খাতা ও লাভের হিসাব
            </p>
          </div>
        </div>

        <div className="space-y-2.5 bg-[#F7F9F7] rounded-2xl p-4 text-xs text-slate-700">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#0B7D2B] shrink-0 mt-0.5" />
            <span>আপনার জিমেইল অ্যাকাউন্ট দিয়ে নিরাপদ সাইন-আপ ও প্রবেশ</span>
          </div>
          <div className="flex items-start gap-2.5">
            <Cloud className="w-4 h-4 text-[#0B7D2B] shrink-0 mt-0.5" />
            <span>সরাসরি আপনার জিমেইলের Google Drive-এ হিসাব ব্যাকআপ ও রিস্টোর</span>
          </div>
        </div>

        {authNotice && (
          <div className="flex items-start gap-2 text-xs text-amber-950 bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>{authNotice}</span>
          </div>
        )}

        <div className="space-y-3 flex flex-col items-center">
          <p className="text-xs text-slate-500 text-center">
            অ্যাপে প্রবেশ করতে নিচের বোতামে চাপ দিয়ে আপনার জিমেইল নির্বাচন করুন
          </p>

          <div className="w-full flex justify-center">
            <GoogleSignInButton onClick={onSignIn} disabled={isSigningIn} />
          </div>

          {isInIframe && typeof window !== 'undefined' && (
            <div className="w-full pt-1 flex flex-col items-center gap-1.5">
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B7D2B] bg-[#E6F4EA] rounded-xl hover:bg-[#d5ecd9]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>নতুন ট্যাবে খুলুন</span>
              </a>
              <p className="text-[11px] text-slate-500 text-center">
                প্রিভিউ ফ্রেমে পপআপ আটকে গেলে নতুন ট্যাবে খুলে সাইন ইন করুন
              </p>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 text-center">
          <button
            type="button"
            onClick={() => setShow403Help((v) => !v)}
            className="text-xs font-medium text-amber-800 hover:underline"
          >
            {show403Help
              ? 'সহায়তা লুকান ▲'
              : 'অন্য জিমেইলে Error 403 দেখালে এখানে দেখুন ▼'}
          </button>

          {show403Help && (
            <div className="mt-2.5 p-3 bg-amber-50/90 border border-amber-200 rounded-xl text-left text-xs text-amber-950 space-y-2 leading-relaxed">
              <p>
                অ্যাপটি বর্তমানে Google Cloud-এ <strong>Testing</strong> অবস্থায় থাকায় মূল
                অ্যাকাউন্ট ছাড়া অন্য জিমেইল ব্যবহার করতে চাইলে <strong>Test users</strong> তালিকায়
                ওই জিমেইলটি যোগ করতে হবে:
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
        </div>
      </div>
    </div>
  );
};

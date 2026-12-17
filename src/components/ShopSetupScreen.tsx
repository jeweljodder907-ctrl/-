import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  MapPin,
  Phone,
  Store,
  Upload,
  User,
  Wallet,
} from 'lucide-react';
import { ShopProfile, ShopState } from '../types';
import { parseBackupFile } from '../utils/backupPdf';

interface ShopSetupScreenProps {
  initialProfile: ShopProfile;
  isDefaultProfile: boolean;
  onComplete: (profile: ShopProfile, openingBalance: number) => void;
  onRestoreBackup: (restoredState: ShopState) => void;
}

export const ShopSetupScreen: React.FC<ShopSetupScreenProps> = ({
  initialProfile,
  isDefaultProfile,
  onComplete,
  onRestoreBackup,
}) => {
  const [shopName, setShopName] = useState(
    isDefaultProfile ? '' : initialProfile.shopName
  );
  const [ownerName, setOwnerName] = useState(
    isDefaultProfile ? '' : initialProfile.ownerName
  );
  const [phone, setPhone] = useState(isDefaultProfile ? '' : initialProfile.phone);
  const [address, setAddress] = useState(isDefaultProfile ? '' : initialProfile.address);
  const [openingBalance, setOpeningBalance] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanShop = shopName.trim();
    const cleanOwner = ownerName.trim();

    if (!cleanShop) {
      setErrorMsg('অনুগ্রহ করে আপনার দোকানের নাম লিখুন।');
      return;
    }
    if (!cleanOwner) {
      setErrorMsg('অনুগ্রহ করে মালিকের নাম লিখুন।');
      return;
    }

    const numericBalance = Number(openingBalance);
    if (openingBalance.trim() !== '' && (Number.isNaN(numericBalance) || numericBalance < 0)) {
      setErrorMsg('সঠিক শুরুর ব্যালেন্স লিখুন।');
      return;
    }

    setErrorMsg(null);
    onComplete(
      {
        shopName: cleanShop,
        ownerName: cleanOwner,
        phone: phone.trim(),
        address: address.trim(),
      },
      numericBalance > 0 ? numericBalance : 0
    );
  };

  const handleBackupFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    setErrorMsg(null);
    try {
      const restored = await parseBackupFile(file);
      onRestoreBackup(restored);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ব্যাকআপ ফাইলটি পড়া যায়নি। সঠিক PDF বা JSON ফাইল বেছে নিন।'
      );
    } finally {
      setRestoring(false);
      e.target.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9F7] text-slate-900 flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 gap-6 lg:gap-8 items-center">
        {/* Brand & Feature Summary Column */}
        <div className="lg:col-span-2 space-y-5 text-center lg:text-left">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#E6F4EA] text-[#0B7D2B] mx-auto lg:mx-0">
            <BookOpen className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              খাতা-পত্তর
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-md mx-auto lg:mx-0">
              আপনার দোকানের তথ্য পূরণ করে <strong>শুরু করুন</strong> বাটনে চাপ দিলেই হিসাব শুরু
              হয়ে যাবে।
            </p>
          </div>

          <ul className="hidden lg:block space-y-3 pt-2 text-sm text-slate-700">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#0B7D2B] shrink-0 mt-0.5" />
              <span>প্রতিদিনের নগদ বিক্রি, খরচ ও ক্যাশ ব্যালেন্সের হিসাব</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#0B7D2B] shrink-0 mt-0.5" />
              <span>ক্রেতা ও মহাজনের বাকি খাতা এবং স্টক সতর্কতা</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#0B7D2B] shrink-0 mt-0.5" />
              <span>অফলাইনেও চলে এবং PDF ও Google Drive ব্যাকআপ সুবিধা</span>
            </li>
          </ul>
        </div>

        {/* Setup Form Card */}
        <div className="lg:col-span-3 w-full bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-7">
          <div className="mb-5">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">দোকানের তথ্য দিন</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              নিচের ঘরগুলো পূরণ করে অ্যাপ শুরু করুন (পরে যেকোনো সময় পরিবর্তন করা যাবে)
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="setup-shop-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                দোকানের নাম <span className="text-[#C42525]">*</span>
              </label>
              <div className="relative">
                <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="setup-shop-name"
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="যেমন: জদ্দার ফার্মেসি বা মায়ের দোয়া স্টোর"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B7D2B]/20 focus:border-[#0B7D2B]"
                  autoFocus
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="setup-owner-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  মালিকের নাম <span className="text-[#C42525]">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="setup-owner-name"
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="আপনার নাম"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B7D2B]/20 focus:border-[#0B7D2B]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="setup-phone"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  মোবাইল নম্বর
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="setup-phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B7D2B]/20 focus:border-[#0B7D2B]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="setup-address"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                দোকানের ঠিকানা
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="setup-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="বাজার / রাস্তা / এলাকার নাম"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B7D2B]/20 focus:border-[#0B7D2B]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="setup-opening-balance"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                হাতে থাকা ক্যাশ ব্যালেন্স (ঐচ্ছিক)
              </label>
              <div className="relative">
                <Wallet className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="setup-opening-balance"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  placeholder="০ টাকা"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B7D2B]/20 focus:border-[#0B7D2B]"
                />
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-[#C42525] bg-[#FDECEC] px-3.5 py-2.5 rounded-xl">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[48px] py-3 px-5 text-base font-bold text-white bg-[#0B7D2B] hover:bg-[#096824] active:scale-[0.99] rounded-2xl shadow-xs transition-all flex items-center justify-center gap-2"
            >
              <span>শুরু করুন</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-slate-100 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.json,application/pdf,application/json"
              onChange={handleBackupFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={restoring}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-[#0B7D2B] transition-colors disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {restoring
                  ? 'ব্যাকআপ লোড হচ্ছে...'
                  : 'আগের ব্যাকআপ ফাইল (.pdf / .json) থেকে ফিরিয়ে আনুন'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { BarChart3, ChevronRight, Cloud, Edit3, Store, Users } from 'lucide-react';
import { NavTab, Party, ShopProfile } from '../types';
import { formatNumberBn, formatTaka } from '../utils/format';
import { PWAInstallButton } from './PWAInstallButton';

interface MoreMenuViewProps {
  profile: ShopProfile;
  parties: Party[];
  onNavigate: (tab: NavTab) => void;
  onOpenProfile: () => void;
  onOpenDrive: () => void;
}

export const MoreMenuView: React.FC<MoreMenuViewProps> = ({
  profile,
  parties,
  onNavigate,
  onOpenProfile,
  onOpenDrive,
}) => {
  const dueCustomers = parties.filter((p) => p.role === 'customer' && p.balance > 0);
  const totalReceivable = dueCustomers.reduce((sum, p) => sum + p.balance, 0);

  return (
    <div className="space-y-4">
      {/* Shop Profile Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-[#E6F4EA] text-[#0B7D2B] flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate">{profile.shopName}</h2>
            <p className="text-xs text-slate-500 truncate">
              {profile.ownerName || 'দোকানের নাম ও তথ্য পরিবর্তন করুন'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenProfile}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B7D2B] bg-[#E6F4EA] rounded-xl hover:bg-[#d7eedd] shrink-0"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>নাম বদলান</span>
        </button>
      </div>

      {/* Quick Feature List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate('due')}
          className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#FDECEC] text-[#C42525] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">বাকি খাতা ও মহাজন হিসাব</p>
              <p className="text-xs text-slate-500 truncate">
                পাওনা {formatTaka(totalReceivable)} · {formatNumberBn(dueCustomers.length)} জন ক্রেতা
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#E6F4EA] text-[#0B7D2B] flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">রিপোর্ট, ব্যাকআপ ও এক্সেল</p>
              <p className="text-xs text-slate-500 truncate">
                প্রতিদিনের ক্যাশ ব্যালেন্স, লাভ ও JSON ব্যাকআপ
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenDrive}
          className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">ব্যাকআপ</p>
              <p className="text-xs text-slate-500 truncate">
                ড্রাইভ, হোয়াটসঅ্যাপ বা ইমেইলে ব্যাকআপ নিন ও ফিরিয়ে আনুন
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </div>

      {/* App Install Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">অ্যান্ড্রয়েড অ্যাপ ইনস্টল</p>
          <p className="text-xs text-slate-500">হোম স্ক্রিনে রাখলে অফলাইনেও চলবে</p>
        </div>
        <PWAInstallButton />
      </div>
    </div>
  );
};

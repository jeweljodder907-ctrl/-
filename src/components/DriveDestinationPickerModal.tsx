import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  FileText,
  Folder,
  FolderPlus,
  LayoutGrid,
  List,
  Search,
  X,
} from 'lucide-react';
import {
  DriveAuthError,
  DriveItem,
  DriveScopeError,
  createDriveFolder,
  listDriveFolderContents,
} from '../services/googleDriveApi';
import { formatDateBn } from '../utils/format';

const CUSTOM_FOLDERS_KEY = 'khatapotro_custom_drive_folders_v1';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export interface SelectedDriveFolder {
  id: string;
  name: string;
}

interface DriveDestinationPickerModalProps {
  isOpen: boolean;
  accessToken: string | null;
  accountEmail: string;
  initialFolder: SelectedDriveFolder;
  onClose: () => void;
  onSelect: (folder: SelectedDriveFolder) => void;
  onConnectAccount: () => Promise<string | null>;
}

type DriveTab = 'my-drive' | 'computers' | 'shared' | 'starred';

const DEFAULT_LOCAL_FOLDERS: DriveItem[] = [
  { id: 'local:দোকান ব্যাকআপ', name: 'দোকান ব্যাকআপ', mimeType: FOLDER_MIME },
  { id: 'local:খাতা-পত্তর', name: 'খাতা-পত্তর', mimeType: FOLDER_MIME },
];

function loadCustomLocalFolders(): DriveItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FOLDERS_KEY);
    if (!raw) return DEFAULT_LOCAL_FOLDERS;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      const valid = parsed.filter(
        (x): x is string => typeof x === 'string' && x.trim().length > 0
      );
      if (valid.length > 0) {
        return valid.map((name) => ({
          id: `local:${name}`,
          name,
          mimeType: FOLDER_MIME,
        }));
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCAL_FOLDERS;
}

function saveCustomLocalFolder(name: string) {
  try {
    const current = loadCustomLocalFolders().map((f) => f.name);
    const next = Array.from(new Set([name, ...current]));
    localStorage.setItem(CUSTOM_FOLDERS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export const DriveDestinationPickerModal: React.FC<DriveDestinationPickerModalProps> = ({
  isOpen,
  accessToken,
  accountEmail,
  initialFolder,
  onClose,
  onSelect,
  onConnectAccount,
}) => {
  const [activeTab, setActiveTab] = useState<DriveTab>('my-drive');
  const [breadcrumbs, setBreadcrumbs] = useState<SelectedDriveFolder[]>([
    { id: 'root', name: 'My Drive' },
  ]);
  const [highlightedFolder, setHighlightedFolder] = useState<SelectedDriveFolder | null>(
    initialFolder.id !== 'root' ? initialFolder : null
  );
  const [items, setItems] = useState<DriveItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sortAsc, setSortAsc] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1];

  const loadFolderItems = useCallback(
    async (tokenOverride?: string | null) => {
      const activeToken = tokenOverride !== undefined ? tokenOverride : accessToken;
      setErrorMsg('');

      if (!activeToken) {
        if (activeTab === 'my-drive' && currentFolder.id === 'root') {
          setItems(loadCustomLocalFolders());
        } else {
          setItems([]);
        }
        return;
      }

      setIsLoading(true);
      try {
        const fetched = await listDriveFolderContents(activeToken, {
          parentId: currentFolder.id,
          tab: activeTab,
        });
        if (activeTab === 'my-drive' && currentFolder.id === 'root' && fetched.length === 0) {
          setItems(loadCustomLocalFolders());
        } else {
          setItems(fetched);
        }
      } catch (err) {
        if (err instanceof DriveAuthError || err instanceof DriveScopeError) {
          setErrorMsg(err.message);
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'ড্রাইভ ফোল্ডার লোড করা যায়নি।'
          );
        }
        if (activeTab === 'my-drive' && currentFolder.id === 'root') {
          setItems(loadCustomLocalFolders());
        } else {
          setItems([]);
        }
      } finally {
        setIsLoading(false);
      }
    },
    [accessToken, activeTab, currentFolder.id]
  );

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('my-drive');
    setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
    setHighlightedFolder(initialFolder.id !== 'root' ? initialFolder : null);
    setShowSearch(false);
    setSearchQuery('');
    setShowNewFolder(false);
    setNewFolderName('');
  }, [isOpen, initialFolder]);

  useEffect(() => {
    if (!isOpen) return;
    void loadFolderItems();
  }, [isOpen, loadFolderItems]);

  const sortedAndFilteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q ? items.filter((item) => item.name.toLowerCase().includes(q)) : items;
    const folders = filtered.filter((item) => item.mimeType === FOLDER_MIME);
    const files = filtered.filter((item) => item.mimeType !== FOLDER_MIME);

    const compare = (a: DriveItem, b: DriveItem) => {
      const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      return sortAsc ? cmp : -cmp;
    };

    return [...folders.sort(compare), ...files.sort(compare)];
  }, [items, searchQuery, sortAsc]);

  if (!isOpen) return null;

  const destinationTarget: SelectedDriveFolder = highlightedFolder ?? currentFolder;

  const handleOpenSubfolder = (folder: DriveItem) => {
    if (folder.mimeType !== FOLDER_MIME) return;
    setHighlightedFolder(null);
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  };

  const handleStepBack = () => {
    if (breadcrumbs.length <= 1) {
      onClose();
      return;
    }
    setHighlightedFolder(null);
    setBreadcrumbs((prev) => prev.slice(0, -1));
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;

    setIsCreatingFolder(true);
    setErrorMsg('');
    try {
      if (accessToken && !currentFolder.id.startsWith('local:')) {
        const created = await createDriveFolder(accessToken, trimmed, currentFolder.id);
        setItems((prev) => [created, ...prev]);
        setHighlightedFolder({ id: created.id, name: created.name });
      } else {
        saveCustomLocalFolder(trimmed);
        const createdLocal: DriveItem = {
          id: `local:${trimmed}`,
          name: trimmed,
          mimeType: FOLDER_MIME,
        };
        setItems((prev) => [createdLocal, ...prev.filter((i) => i.id !== createdLocal.id)]);
        setHighlightedFolder({ id: createdLocal.id, name: createdLocal.name });
      }
      setShowNewFolder(false);
      setNewFolderName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'নতুন ফোল্ডার তৈরি করা যায়নি।');
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleConnectDriveFolders = async () => {
    setErrorMsg('');
    const token = await onConnectAccount();
    if (token) {
      await loadFolderItems(token);
    }
  };

  const formatModifiedDate = (iso?: string) => {
    if (!iso) return 'Drive folder';
    return `Modified ${formatDateBn(iso.slice(0, 10))}`;
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-stretch sm:items-center justify-center bg-white sm:bg-slate-900/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="select-destination-title"
    >
      <div className="w-full sm:max-w-md bg-white sm:rounded-3xl sm:shadow-2xl overflow-hidden h-full sm:h-[640px] flex flex-col">
        {/* Top Bar matching "Select destination" screenshot */}
        <div className="px-3 py-3 flex items-center justify-between gap-2 bg-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleStepBack}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-800 hover:bg-slate-100 transition-colors shrink-0"
              aria-label={breadcrumbs.length > 1 ? 'পিছনে যান' : 'বন্ধ করুন'}
            >
              {breadcrumbs.length > 1 ? (
                <ArrowLeft className="w-5 h-5" />
              ) : (
                <X className="w-5 h-5" />
              )}
            </button>
            <h2
              id="select-destination-title"
              className="text-[19px] font-normal text-slate-900 truncate"
            >
              {breadcrumbs.length > 1 ? currentFolder.name : 'Select destination'}
            </h2>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowNewFolder((v) => !v);
                setShowSearch(false);
              }}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="নতুন ফোল্ডার"
              title="নতুন ফোল্ডার তৈরি করুন"
            >
              <FolderPlus className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSearch((v) => !v);
                setShowNewFolder(false);
              }}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="খুঁজুন"
              title="ফোল্ডার খুঁজুন"
            >
              <Search className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Inline Search or New Folder Input */}
        {showSearch && (
          <div className="px-4 pb-2.5">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ফোল্ডারের নাম লিখে খুঁজুন..."
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#0B57D0]"
              autoFocus
            />
          </div>
        )}

        {showNewFolder && (
          <form onSubmit={(e) => void handleCreateFolder(e)} className="px-4 pb-2.5 flex gap-2">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="নতুন ফোল্ডারের নাম..."
              className="flex-1 px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#0B57D0]"
              autoFocus
            />
            <button
              type="submit"
              disabled={isCreatingFolder || !newFolderName.trim()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B57D0] rounded-xl hover:bg-[#0842A0] disabled:opacity-50 shrink-0"
            >
              {isCreatingFolder ? '...' : 'তৈরি'}
            </button>
          </form>
        )}

        {/* Drive Category Tabs matching screenshot */}
        <div className="flex items-center border-b border-slate-200 px-2 overflow-x-auto no-scrollbar shrink-0">
          {(
            [
              { id: 'my-drive', label: 'My Drive' },
              { id: 'computers', label: 'Computers' },
              { id: 'shared', label: 'Shared with me' },
              { id: 'starred', label: 'Starred' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setBreadcrumbs([{ id: 'root', name: tab.label }]);
                  setHighlightedFolder(null);
                }}
                className={`relative px-3.5 py-3 text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive ? 'text-[#0B57D0]' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <span className="absolute bottom-0 left-3.5 right-3.5 h-[3px] rounded-t-full bg-[#0B57D0]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Sort & List/Grid Toggle Bar */}
        <div className="px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setSortAsc((v) => !v)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-800 hover:text-[#0B57D0]"
          >
            <span>Name</span>
            <span className="w-7 h-7 rounded-full bg-[#D3E3FD] text-[#041E49] flex items-center justify-center">
              {sortAsc ? (
                <ArrowUp className="w-3.5 h-3.5" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          <div className="inline-flex items-center rounded-full overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3.5 py-1.5 rounded-l-full flex items-center justify-center transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#0B57D0] text-white'
                  : 'bg-[#D3E3FD] text-[#041E49]'
              }`}
              aria-label="List view"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-3.5 py-1.5 rounded-r-full flex items-center justify-center transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#0B57D0] text-white'
                  : 'bg-[#D3E3FD] text-[#041E49]'
              }`}
              aria-label="Grid view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!accessToken && activeTab === 'my-drive' && (
          <div className="mx-4 mb-2 px-3 py-2 rounded-xl bg-[#F0F4F9] flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-700 truncate">
              {accountEmail}-এর আসল ফোল্ডার দেখতে সংযুক্ত করুন
            </span>
            <button
              type="button"
              onClick={() => void handleConnectDriveFolders()}
              className="font-semibold text-[#0B57D0] hover:underline whitespace-nowrap shrink-0"
            >
              লোড করুন
            </button>
          </div>
        )}

        {errorMsg && (
          <p className="mx-4 mb-2 text-xs text-[#C42525] bg-[#FDECEC] rounded-xl px-3 py-2">
            {errorMsg}
          </p>
        )}

        {/* Folder & File List Area */}
        <div className="flex-1 overflow-y-auto px-3 pb-3">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Drive ফোল্ডার লোড হচ্ছে...
            </div>
          ) : sortedAndFilteredItems.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <Folder className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-500">
                {activeTab === 'my-drive'
                  ? 'এখানে কোনো সাব-ফোল্ডার নেই। উপরে + আইকনে চাপ দিয়ে ফোল্ডার বানাতে পারেন অথবা নিচে Select চাপুন।'
                  : 'এই তালিকায় কোনো ফোল্ডার পাওয়া যায়নি।'}
              </p>
            </div>
          ) : viewMode === 'list' ? (
            <div className="space-y-1">
              {sortedAndFilteredItems.map((item) => {
                const isFolder = item.mimeType === FOLDER_MIME;
                const isSelected = highlightedFolder?.id === item.id;

                if (!isFolder) {
                  return (
                    <div
                      key={item.id}
                      className="px-2 py-2.5 flex items-center gap-3.5 opacity-45 select-none"
                    >
                      <div className="w-9 h-9 rounded-lg bg-rose-50 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5 text-rose-500" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] text-slate-700 truncate">{item.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {formatModifiedDate(item.modifiedTime)}
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl px-2 py-2.5 flex items-center gap-3 transition-colors ${
                      isSelected ? 'bg-[#E8F0FE]' : 'hover:bg-slate-100/80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setHighlightedFolder(
                          isSelected ? null : { id: item.id, name: item.name }
                        )
                      }
                      onDoubleClick={() => handleOpenSubfolder(item)}
                      className="flex-1 min-w-0 flex items-center gap-3.5 text-left"
                    >
                      <div className="w-9 h-9 flex items-center justify-center shrink-0 relative">
                        <Folder
                          className={`w-7 h-7 ${
                            isSelected
                              ? 'text-[#0B57D0] fill-[#0B57D0]'
                              : 'text-slate-700 fill-slate-700'
                          }`}
                        />
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-white absolute" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[15px] font-normal truncate ${
                            isSelected ? 'text-[#0B57D0] font-medium' : 'text-slate-900'
                          }`}
                        >
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {formatModifiedDate(item.modifiedTime)}
                        </p>
                      </div>
                    </button>

                    {!item.id.startsWith('local:') && (
                      <button
                        type="button"
                        onClick={() => handleOpenSubfolder(item)}
                        className="p-2 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-200/60 shrink-0"
                        title="ভেতরে যান"
                        aria-label={`${item.name} খুলুন`}
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {sortedAndFilteredItems.map((item) => {
                const isFolder = item.mimeType === FOLDER_MIME;
                const isSelected = highlightedFolder?.id === item.id;
                if (!isFolder) {
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 opacity-45 flex items-center gap-2"
                    >
                      <FileText className="w-4 h-4 text-rose-500 shrink-0" />
                      <span className="text-xs text-slate-700 truncate">{item.name}</span>
                    </div>
                  );
                }
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setHighlightedFolder(
                        isSelected ? null : { id: item.id, name: item.name }
                      )
                    }
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                      isSelected
                        ? 'bg-[#E8F0FE] border-[#0B57D0] text-[#0B57D0]'
                        : 'bg-slate-50 border-slate-200 text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Folder
                      className={`w-5 h-5 shrink-0 ${
                        isSelected
                          ? 'text-[#0B57D0] fill-[#0B57D0]'
                          : 'text-slate-700 fill-slate-700'
                      }`}
                    />
                    <span className="text-xs font-medium truncate">{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Cancel + Select Bar matching screenshot */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500 truncate min-w-0">
            ফোল্ডার:{' '}
            <span className="font-medium text-slate-800">{destinationTarget.name}</span>
          </p>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#0B57D0] hover:bg-[#0B57D0]/10 rounded-full transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onSelect(destinationTarget)}
              className="px-6 py-2 text-sm font-medium text-white bg-[#0B57D0] hover:bg-[#0842A0] active:scale-[0.98] rounded-full transition-all"
            >
              Select
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

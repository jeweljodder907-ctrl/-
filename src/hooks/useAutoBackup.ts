import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DriveAuthError,
  DriveScopeError,
  uploadNewDriveBackup,
} from '../services/googleDriveApi';
import { clearAccessToken, getAccessTokenForEmail } from '../services/googleDriveAuth';
import { ShopState } from '../types';
import { buildShopBackupPdf } from '../utils/backupPdf';
import { getTodayISO } from '../utils/format';

const AUTO_BACKUP_CONFIG_KEY = 'khatapotro_auto_backup_config_v1';
const AUTO_BACKUP_SNAPSHOTS_KEY = 'khatapotro_auto_backups_v1';
const LAST_BACKUP_STORAGE_KEY = 'khatapotro_last_backup_at_v1';
const LAST_BACKUP_PLACE_KEY = 'khatapotro_last_backup_place_v1';
const MAX_DAILY_SNAPSHOTS = 7;
const ON_CHANGE_DRIVE_COOLDOWN_MS = 3 * 60 * 1000;

export type AutoBackupFrequency = 'daily' | 'on_change';

export interface AutoBackupConfig {
  enabled: boolean;
  driveAutoSync: boolean;
  frequency: AutoBackupFrequency;
  driveEmail: string;
  driveFolderId: string;
  driveFolderName: string;
  lastAutoSnapshotAt: string;
  lastAutoDriveAt: string;
  lastAutoDriveStatus: string;
}

export interface AutoBackupSnapshot {
  id: string;
  date: string; // YYYY-MM-DD
  savedAt: string; // ISO
  summary: {
    shopName: string;
    txCount: number;
    partyCount: number;
    productCount: number;
  };
  state: ShopState;
}

const DEFAULT_CONFIG: AutoBackupConfig = {
  enabled: true,
  driveAutoSync: false,
  frequency: 'daily',
  driveEmail: '',
  driveFolderId: 'local:দোকান ব্যাকআপ',
  driveFolderName: 'দোকান ব্যাকআপ',
  lastAutoSnapshotAt: '',
  lastAutoDriveAt: '',
  lastAutoDriveStatus: '',
};

function loadConfig(): AutoBackupConfig {
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AutoBackupConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function saveConfig(config: AutoBackupConfig) {
  try {
    localStorage.setItem(AUTO_BACKUP_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

function loadSnapshots(): AutoBackupSnapshot[] {
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AutoBackupSnapshot =>
        Boolean(item && typeof item === 'object' && 'id' in item && 'date' in item && 'state' in item)
    );
  } catch {
    return [];
  }
}

function persistSnapshots(snapshots: AutoBackupSnapshot[]): AutoBackupSnapshot[] {
  let trimmed = snapshots.slice(0, MAX_DAILY_SNAPSHOTS);
  while (trimmed.length > 0) {
    try {
      localStorage.setItem(AUTO_BACKUP_SNAPSHOTS_KEY, JSON.stringify(trimmed));
      return trimmed;
    } catch {
      trimmed = trimmed.slice(0, trimmed.length - 1);
    }
  }
  return [];
}

export function useAutoBackup(state: ShopState, setupCompleted: boolean) {
  const [config, setConfig] = useState<AutoBackupConfig>(loadConfig);
  const [snapshots, setSnapshots] = useState<AutoBackupSnapshot[]>(loadSnapshots);
  const [isAutoSyncingDrive, setIsAutoSyncingDrive] = useState(false);

  const configRef = useRef(config);
  configRef.current = config;

  const isDriveUploadingRef = useRef(false);
  const lastStateFingerprintRef = useRef<string>('');

  const updateConfig = useCallback((patch: Partial<AutoBackupConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveConfig(next);
      return next;
    });
  }, []);

  const syncToDriveNow = useCallback(
    async (targetState: ShopState, overrideConfig?: AutoBackupConfig): Promise<boolean> => {
      const activeCfg = overrideConfig ?? configRef.current;
      if (!activeCfg.driveEmail || isDriveUploadingRef.current) return false;

      const token = getAccessTokenForEmail(activeCfg.driveEmail);
      if (!token) {
        updateConfig({
          lastAutoDriveStatus:
            'অটো ড্রাইভ ব্যাকআপের জন্য এই সেশনে জিমেইল আবার সংযুক্ত করতে হবে।',
        });
        return false;
      }

      isDriveUploadingRef.current = true;
      setIsAutoSyncingDrive(true);
      try {
        const today = getTodayISO();
        const folderName = activeCfg.driveFolderName || 'দোকান ব্যাকআপ';
        const pdfBlob = await buildShopBackupPdf(targetState);
        await uploadNewDriveBackup(token, targetState, {
          customFileName: `দোকান খাতা অটো ব্যাকআপ-${today}`,
          folderName,
          folderId: activeCfg.driveFolderId,
          pdfBlob,
        });
        const nowIso = new Date().toISOString();
        const placeText = `Google Drive (অটোমেটিক) → ${activeCfg.driveEmail} → ${folderName}`;
        try {
          localStorage.setItem(LAST_BACKUP_STORAGE_KEY, nowIso);
          localStorage.setItem(LAST_BACKUP_PLACE_KEY, placeText);
        } catch {
          // ignore storage errors
        }
        updateConfig({
          lastAutoDriveAt: nowIso,
          lastAutoDriveStatus: `সর্বশেষ অটো আপলোড সফল (${folderName})`,
        });
        return true;
      } catch (err) {
        if (err instanceof DriveAuthError || err instanceof DriveScopeError) {
          clearAccessToken(activeCfg.driveEmail);
          updateConfig({
            lastAutoDriveStatus:
              'ড্রাইভ অনুমতির সময় শেষ হয়েছে — অটো সিঙ্ক চালু রাখতে জিমেইল পুনরায় সংযুক্ত করুন।',
          });
        } else {
          updateConfig({
            lastAutoDriveStatus:
              err instanceof Error ? err.message : 'অটো ড্রাইভ আপলোডে সমস্যা হয়েছে।',
          });
        }
        return false;
      } finally {
        isDriveUploadingRef.current = false;
        setIsAutoSyncingDrive(false);
      }
    },
    [updateConfig]
  );

  // Automatic local snapshot + optional scheduled Google Drive upload whenever shop data changes
  useEffect(() => {
    if (!setupCompleted || !config.enabled) return;

    const fingerprint = JSON.stringify({
      p: state.profile,
      t: state.transactions.length,
      t0: state.transactions[0]?.id ?? '',
      t0u: state.transactions[0]?.totalAmount ?? 0,
      pa: state.parties.length,
      paSum: state.parties.reduce((s, p) => s + p.balance, 0),
      pr: state.products.length,
      prSum: state.products.reduce((s, p) => s + p.stock, 0),
    });

    if (fingerprint === lastStateFingerprintRef.current) {
      return;
    }

    const timer = setTimeout(() => {
      lastStateFingerprintRef.current = fingerprint;
      const today = getTodayISO();
      const nowIso = new Date().toISOString();

      const newSnap: AutoBackupSnapshot = {
        id: `auto-${today}`,
        date: today,
        savedAt: nowIso,
        summary: {
          shopName: state.profile.shopName,
          txCount: state.transactions.length,
          partyCount: state.parties.length,
          productCount: state.products.length,
        },
        state,
      };

      setSnapshots((prev) => {
        const filtered = prev.filter((item) => item.date !== today);
        return persistSnapshots([newSnap, ...filtered]);
      });

      updateConfig({ lastAutoSnapshotAt: nowIso });

      // If Drive auto-sync is active and token is ready, check schedule
      const currentCfg = configRef.current;
      if (currentCfg.driveAutoSync && currentCfg.driveEmail) {
        const token = getAccessTokenForEmail(currentCfg.driveEmail);
        if (token) {
          const lastDriveDate = currentCfg.lastAutoDriveAt
            ? currentCfg.lastAutoDriveAt.slice(0, 10)
            : '';
          const elapsedMs = currentCfg.lastAutoDriveAt
            ? Date.now() - new Date(currentCfg.lastAutoDriveAt).getTime()
            : Number.POSITIVE_INFINITY;

          const shouldSyncDaily = currentCfg.frequency === 'daily' && lastDriveDate !== today;
          const shouldSyncOnChange =
            currentCfg.frequency === 'on_change' && elapsedMs >= ON_CHANGE_DRIVE_COOLDOWN_MS;

          if (shouldSyncDaily || shouldSyncOnChange) {
            void syncToDriveNow(state, currentCfg);
          }
        }
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [state, setupCompleted, config.enabled, updateConfig, syncToDriveNow]);

  const createManualAutoSnapshot = useCallback(() => {
    const today = getTodayISO();
    const nowIso = new Date().toISOString();
    const newSnap: AutoBackupSnapshot = {
      id: `auto-${today}`,
      date: today,
      savedAt: nowIso,
      summary: {
        shopName: state.profile.shopName,
        txCount: state.transactions.length,
        partyCount: state.parties.length,
        productCount: state.products.length,
      },
      state,
    };
    setSnapshots((prev) => {
      const filtered = prev.filter((item) => item.date !== today);
      return persistSnapshots([newSnap, ...filtered]);
    });
    updateConfig({ lastAutoSnapshotAt: nowIso });
  }, [state, updateConfig]);

  return {
    config,
    snapshots,
    isAutoSyncingDrive,
    updateConfig,
    syncToDriveNow: () => syncToDriveNow(state),
    createManualAutoSnapshot,
  };
}

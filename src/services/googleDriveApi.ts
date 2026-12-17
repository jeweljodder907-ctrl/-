import { ShopState } from '../types';

export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
}

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
}

export class DriveAuthError extends Error {
  constructor(message = 'গুগল ড্রাইভ সেশন শেষ হয়েছে, অনুগ্রহ করে আবার সাইন ইন করুন।') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export class DriveScopeError extends Error {
  constructor(
    message = 'Google Drive পারমিশন (Checkbox) দেওয়া হয়নি। অনুগ্রহ করে আবার সাইন ইন করে Drive পারমিশনে টিক দিন।'
  ) {
    super(message);
    this.name = 'DriveScopeError';
  }
}

const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

async function parseDriveError(res: Response): Promise<never> {
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  let detail = '';
  let reason = '';
  try {
    const body = (await res.json()) as {
      error?: {
        message?: string;
        errors?: Array<{ reason?: string }>;
      };
    };
    detail = body?.error?.message ?? '';
    reason = body?.error?.errors?.[0]?.reason ?? '';
  } catch {
    // Ignore parse error
  }

  const lower = `${detail} ${reason}`.toLowerCase();
  if (
    res.status === 403 &&
    (lower.includes('insufficient') ||
      lower.includes('scope') ||
      reason === 'insufficientPermissions')
  ) {
    throw new DriveScopeError();
  }
  if (res.status === 403 && lower.includes('storagequotaexceeded')) {
    throw new Error('আপনার এই জিমেইলের Google Drive স্টোরেজ পূর্ণ হয়ে গেছে।');
  }
  if (res.status === 403 && (lower.includes('accessnotconfigured') || lower.includes('disabled'))) {
    throw new Error('Google Drive API চালু করা নেই।');
  }

  throw new Error(detail || `Google Drive ত্রুটি (${res.status})`);
}

export async function listDriveBackups(accessToken: string): Promise<DriveBackupFile[]> {
  const query = encodeURIComponent("trashed = false and mimeType = 'application/json'");
  const fields = encodeURIComponent('files(id,name,modifiedTime,size)');
  const orderBy = encodeURIComponent('modifiedTime desc');

  const res = await fetch(
    `${DRIVE_FILES_URL}?q=${query}&fields=${fields}&orderBy=${orderBy}&pageSize=30`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    await parseDriveError(res);
  }

  const data = (await res.json()) as { files?: DriveBackupFile[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function listDriveFolderContents(
  accessToken: string,
  options?: { parentId?: string; tab?: 'my-drive' | 'computers' | 'shared' | 'starred' }
): Promise<DriveItem[]> {
  const tab = options?.tab ?? 'my-drive';
  let q = "trashed = false and 'root' in parents";

  if (tab === 'shared') {
    q = 'trashed = false and sharedWithMe = true';
  } else if (tab === 'starred') {
    q = 'trashed = false and starred = true';
  } else if (tab === 'computers') {
    return [];
  } else if (options?.parentId && options.parentId !== 'root') {
    const safeId = options.parentId.replace(/'/g, "\\'");
    q = `trashed = false and '${safeId}' in parents`;
  }

  const query = encodeURIComponent(q);
  const fields = encodeURIComponent('files(id,name,mimeType,modifiedTime)');
  const orderBy = encodeURIComponent('folder,name');

  const res = await fetch(
    `${DRIVE_FILES_URL}?q=${query}&fields=${fields}&orderBy=${orderBy}&pageSize=100`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    await parseDriveError(res);
  }

  const data = (await res.json()) as { files?: DriveItem[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function createDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<DriveItem> {
  const body: Record<string, unknown> = {
    name: folderName.trim(),
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId && parentId !== 'root') {
    body.parents = [parentId];
  }

  const res = await fetch(`${DRIVE_FILES_URL}?fields=id,name,mimeType,modifiedTime`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    await parseDriveError(res);
  }

  return (await res.json()) as DriveItem;
}

async function ensureDriveFolder(accessToken: string, folderName: string): Promise<string | null> {
  const safeName = folderName.replace(/'/g, "\\'");
  const query = encodeURIComponent(
    `trashed = false and mimeType = 'application/vnd.google-apps.folder' and name = '${safeName}'`
  );
  const res = await fetch(`${DRIVE_FILES_URL}?q=${query}&fields=files(id,name)&pageSize=1`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }

  const createRes = await fetch(DRIVE_FILES_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) return null;
  const created = (await createRes.json()) as { id?: string };
  return created.id ?? null;
}

export async function uploadNewDriveBackup(
  accessToken: string,
  state: ShopState,
  options?: { customFileName?: string; folderName?: string; folderId?: string; pdfBlob?: Blob }
): Promise<DriveBackupFile> {
  const now = new Date();
  const stamp = `${now.toISOString().slice(0, 10)}_${String(now.getHours()).padStart(2, '0')}-${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const isPdf = Boolean(options?.pdfBlob);
  const ext = isPdf ? '.pdf' : '.json';
  const rawName = options?.customFileName?.trim();
  const fileName = rawName
    ? rawName.toLowerCase().endsWith(ext)
      ? rawName
      : `${rawName.replace(/\.(json|pdf)$/i, '')}${ext}`
    : `khatapotro-backup-${stamp}${ext}`;

  const explicitFolderId =
    options?.folderId && options.folderId !== 'root' && !options.folderId.startsWith('local:')
      ? options.folderId
      : null;

  const folderName = options?.folderName?.trim();
  const parentId =
    explicitFolderId ??
    (folderName && folderName !== 'My Drive'
      ? await ensureDriveFolder(accessToken, folderName)
      : null);

  const mimeType = isPdf ? 'application/pdf' : 'application/json';
  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType,
    description: `${state.profile.shopName} — খাতা-পত্তর দোকানের হিসাব ব্যাকআপ`,
    appProperties: {
      app: 'khatapotro',
    },
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const boundary = `khatapotro_${Date.now()}`;
  const headPart =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;

  const bodyBlob = options?.pdfBlob
    ? new Blob([headPart, options.pdfBlob, `\r\n--${boundary}--`], {
        type: `multipart/related; boundary=${boundary}`,
      })
    : new Blob([headPart, JSON.stringify(state, null, 2), `\r\n--${boundary}--`], {
        type: `multipart/related; boundary=${boundary}`,
      });

  const fields = encodeURIComponent('id,name,modifiedTime,size');
  const res = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=${fields}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: bodyBlob,
  });

  if (!res.ok) {
    await parseDriveError(res);
  }

  return (await res.json()) as DriveBackupFile;
}

export async function overwriteDriveBackup(
  accessToken: string,
  fileId: string,
  state: ShopState
): Promise<DriveBackupFile> {
  const fields = encodeURIComponent('id,name,modifiedTime,size');
  const res = await fetch(
    `${DRIVE_UPLOAD_URL}/${encodeURIComponent(fileId)}?uploadType=media&fields=${fields}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(state, null, 2),
    }
  );

  if (!res.ok) {
    await parseDriveError(res);
  }

  return (await res.json()) as DriveBackupFile;
}

export async function downloadDriveBackup(
  accessToken: string,
  fileId: string
): Promise<ShopState> {
  const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    await parseDriveError(res);
  }

  const parsed = (await res.json()) as Partial<ShopState>;
  if (
    !parsed ||
    !parsed.profile ||
    !Array.isArray(parsed.transactions) ||
    !Array.isArray(parsed.parties) ||
    !Array.isArray(parsed.products)
  ) {
    throw new Error('এই ফাইলটি খাতা-পত্তরের সঠিক ব্যাকআপ ফাইল নয়।');
  }

  return parsed as ShopState;
}

export async function deleteDriveBackup(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    await parseDriveError(res);
  }
}

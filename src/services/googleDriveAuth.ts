import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
// Always prompt account selection + consent so user can pick any Gmail and grant Drive permission
provider.setCustomParameters({ prompt: 'select_account consent' });

export class DriveScopeMissingError extends Error {
  constructor(
    message = 'Google Drive-এ ফাইল সেভ করার অনুমতি (Checkbox) টিক দেওয়া হয়নি। আবার Sign in with Google চেপে Drive পারমিশনে টিক দিয়ে Continue করুন।'
  ) {
    super(message);
    this.name = 'DriveScopeMissingError';
  }
}

let isSigningIn = false;
let cachedAccessToken: string | null = null;
const tokenByEmail = new Map<string, string>();

async function verifyDriveScope(accessToken: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) return true; // Let actual Drive API call decide if tokeninfo fails transiently
    const info = (await res.json()) as { scope?: string };
    if (!info.scope) return true;
    return (
      info.scope.includes('https://www.googleapis.com/auth/drive.file') ||
      info.scope.includes('https://www.googleapis.com/auth/drive')
    );
  } catch {
    return true;
  }
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      const emailKey = user.email?.toLowerCase() ?? '';
      const tokenForUser = (emailKey && tokenByEmail.get(emailKey)) || cachedAccessToken;
      if (tokenForUser) {
        onAuthSuccess?.(user, tokenForUser);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const googleSignIn = async (options?: {
  requireDriveScope?: boolean;
}): Promise<{ user: User; accessToken: string | null }> => {
  const requireDriveScope = options?.requireDriveScope ?? true;
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;

    if (!accessToken) {
      if (requireDriveScope) {
        throw new Error('Google Drive অ্যাক্সেস টোকেন পাওয়া যায়নি।');
      }
      cachedAccessToken = null;
      return { user: result.user, accessToken: null };
    }

    const hasScope = await verifyDriveScope(accessToken);
    if (!hasScope) {
      cachedAccessToken = null;
      if (requireDriveScope) {
        throw new DriveScopeMissingError();
      }
      return { user: result.user, accessToken: null };
    }

    cachedAccessToken = accessToken;
    if (result.user.email) {
      tokenByEmail.set(result.user.email.toLowerCase(), accessToken);
    }
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const getAccessTokenForEmail = (email: string): string | null => {
  const key = email.trim().toLowerCase();
  if (!key) return null;
  return tokenByEmail.get(key) ?? null;
};

export const clearAccessToken = (email?: string) => {
  if (email) {
    tokenByEmail.delete(email.trim().toLowerCase());
  } else {
    tokenByEmail.clear();
  }
  cachedAccessToken = null;
};

export const logout = async () => {
  cachedAccessToken = null;
  tokenByEmail.clear();
  await auth.signOut();
};

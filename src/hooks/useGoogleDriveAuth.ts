import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  DriveScopeMissingError,
  clearAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from '../services/googleDriveAuth';

export interface GoogleDriveAuthState {
  isCheckingAuth: boolean;
  user: User | null;
  token: string | null;
  isSigningIn: boolean;
  authNotice: string | null;
  signIn: () => Promise<void>;
  signInForApp: () => Promise<void>;
  signOut: () => Promise<void>;
  handleTokenExpired: () => void;
  handleScopeMissing: (message?: string) => void;
}

export function useGoogleDriveAuth(): GoogleDriveAuthState {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setIsCheckingAuth(false);
      },
      (signedInUserWithoutToken) => {
        setUser(signedInUserWithoutToken);
        setToken(null);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const performSignIn = useCallback(async (requireDriveScope: boolean) => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn({ requireDriveScope });
      setUser(result.user);
      setToken(result.accessToken);
    } catch (err) {
      if (err instanceof DriveScopeMissingError) {
        setToken(null);
        setAuthNotice(err.message);
        return;
      }
      const code = (err as { code?: string })?.code;
      const rawMessage = err instanceof Error ? err.message : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice(
          'সাইন-ইন পপআপ বন্ধ হয়ে গেছে। অ্যাপটি প্রিভিউ ফ্রেমে থাকলে নিচের "নতুন ট্যাবে খুলুন" দিয়ে চেষ্টা করুন অথবা আবার Sign in with Google চাপুন।'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice(
          'ব্রাউজারে পপআপ ব্লক করা আছে। পপআপ Allow করুন অথবা নিচের "নতুন ট্যাবে খুলুন" বোতাম দিয়ে Chrome-এ খুলে সাইন ইন করুন।'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthNotice(
          'এই ডোমেইন থেকে Google Sign-In অনুমোদিত নয় (auth/unauthorized-domain)। নিচের "নতুন ট্যাবে খুলুন" চেষ্টা করুন।'
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthNotice('ইন্টারনেট সংযোগ পাওয়া যায়নি। নেটওয়ার্ক দেখে আবার চেষ্টা করুন।');
      } else if (code === 'auth/operation-not-supported-in-this-environment') {
        setAuthNotice(
          'এই ভিউয়ে পপআপ সাপোর্ট করছে না। অনুগ্রহ করে অ্যাপটি Chrome-এ নতুন ট্যাবে খুলে সাইন ইন করুন।'
        );
      } else {
        setAuthNotice(
          `Google সাইন-ইন সম্পন্ন করা যায়নি${code ? ` (${code})` : rawMessage ? `: ${rawMessage}` : ''}।`
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signIn = useCallback(() => performSignIn(true), [performSignIn]);
  const signInForApp = useCallback(() => performSignIn(false), [performSignIn]);

  const signOut = useCallback(async () => {
    await logout();
    setUser(null);
    setToken(null);
    setAuthNotice(null);
  }, []);

  const handleTokenExpired = useCallback(() => {
    clearAccessToken();
    setToken(null);
    setAuthNotice('Google Drive সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার Sign in with Google চাপুন।');
  }, []);

  const handleScopeMissing = useCallback((message?: string) => {
    clearAccessToken();
    setToken(null);
    setAuthNotice(
      message ||
        'Google Drive-এ ব্যাকআপ রাখার পারমিশন দেওয়া হয়নি। অনুগ্রহ করে আবার সাইন ইন করে Drive পারমিশন বক্সে টিক দিয়ে Continue করুন।'
    );
  }, []);

  return {
    isCheckingAuth,
    user,
    token,
    isSigningIn,
    authNotice,
    signIn,
    signInForApp,
    signOut,
    handleTokenExpired,
    handleScopeMissing,
  };
}

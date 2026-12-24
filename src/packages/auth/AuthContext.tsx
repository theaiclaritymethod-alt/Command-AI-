import * as React from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { enableNetwork } from 'firebase/firestore';
import { auth, db, googleAuthProvider, isFirestoreOfflineError } from '../database/firebase.ts';
import { syncUserAccount } from '../database/repository.ts';
import { logger, observability } from '../shared/logger.ts';

const ALLOWED_OWNER_EMAIL = 'theaiclaritymethod@gmail.com';
const OWNER_ONLY_ERROR =
  'Access to this private CommandAI workspace is restricted to the owner Google account.';

function isAuthorizedOwner(candidate: User | null): boolean {
  if (!candidate) return false;
  return (
    candidate.emailVerified &&
    (candidate.email ?? '').trim().toLowerCase() === ALLOWED_OWNER_EMAIL
  );
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  confirmReset: (oobCode: string, newPassword: string) => Promise<boolean>;
  signOutUser: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled in this Firebase project yet. Use Continue with Google below for instant access.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please verify your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Sign in instead.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completion.';
    case 'auth/expired-action-code':
    case 'auth/invalid-action-code':
      return 'This password reset link is invalid or has expired. Request a new reset link.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null);
  const [authReady, setAuthReady] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let disposed = false;
    let retryTimer: number | null = null;
    let onlineHandler: (() => void) | null = null;

    const cleanupRetry = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (onlineHandler) {
        window.removeEventListener('online', onlineHandler);
        onlineHandler = null;
      }
    };

    const runSyncWithRetry = async (targetUser: User, attempt = 0) => {
      try {
        await syncUserAccount(targetUser);
      } catch (err) {
        if (disposed) return;
        if (isFirestoreOfflineError(err) && attempt < 2) {
          logger.warn({ attempt }, 'sync_user_account_offline_retry');
          cleanupRetry();
          const retry = () => {
            if (disposed) return;
            cleanupRetry();
            void enableNetwork(db).finally(() => {
              if (!disposed) void runSyncWithRetry(targetUser, attempt + 1);
            });
          };
          onlineHandler = retry;
          window.addEventListener('online', retry, { once: true });
          retryTimer = window.setTimeout(retry, 4000 * (attempt + 1));
          return;
        }
        logger.error({ err }, 'sync_user_account_failed');
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      cleanupRetry();
      if (nextUser && !isAuthorizedOwner(nextUser)) {
        setUser(null);
        setAuthReady(true);
        setAuthError(OWNER_ONLY_ERROR);
        void signOut(auth);
        return;
      }
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void runSyncWithRetry(nextUser);
      }
    });

    return () => {
      disposed = true;
      cleanupRetry();
      unsubscribe();
    };
  }, []);

  const clearAuthError = React.useCallback(() => setAuthError(null), []);

  const signInWithGoogle = React.useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      if (!isAuthorizedOwner(cred.user)) {
        await signOut(auth);
        setAuthError(OWNER_ONLY_ERROR);
        return false;
      }
      await syncUserAccount(cred.user);
      observability.trackEvent('user_signed_in', { method: 'google' });
      return true;
    } catch (error) {
      setAuthError(formatFirebaseAuthError(error));
      return false;
    }
  }, []);

  const signInWithEmail = React.useCallback(
    async (_email: string, _password: string): Promise<boolean> => {
      setAuthError('Email/password sign-in is disabled. Use Continue with Google.');
      return false;
    },
    []
  );

  const registerWithEmail = React.useCallback(
    async (_displayName: string, _email: string, _password: string): Promise<boolean> => {
      setAuthError('New account registration is disabled on this private workspace.');
      return false;
    },
    []
  );

  const sendPasswordReset = React.useCallback(async (_email: string): Promise<boolean> => {
    setAuthError('Manage your password and 2-Step Verification directly in your Google Account.');
    return false;
  }, []);

  const confirmReset = React.useCallback(
    async (_oobCode: string, _newPassword: string): Promise<boolean> => {
      setAuthError('Manage your password and 2-Step Verification directly in your Google Account.');
      return false;
    },
    []
  );

  const signOutUser = React.useCallback(async () => {
    await signOut(auth);
    observability.trackEvent('user_signed_out');
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      authError,
      clearAuthError,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      confirmReset,
      signOutUser,
    }),
    [
      user,
      authReady,
      authError,
      clearAuthError,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      confirmReset,
      signOutUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}

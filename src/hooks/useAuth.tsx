import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import {
  fetchPendingInvitationForEmail,
  fetchUserWorkspace,
} from '../services/firestoreService.ts';
import type { Business, BusinessMember, Invitation, UserProfile } from '../types/stockflow.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  workspaceLoading: boolean;
  profile: UserProfile | null;
  business: Business | null;
  member: BusinessMember | null;
  pendingInvitation: Invitation | null;
  authError: string | null;
  otpLastSentAt: number | null;
  otpCooldownSeconds: number;
  otpError: string | null;
  otpNeedsFallback: boolean;
  clearAuthError: () => void;
  clearOtpError: () => void;
  signInWithGoogle: (remember?: boolean) => Promise<void>;
  signInWithEmail: (email: string, password: string, remember?: boolean) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  sendVerificationCode: () => Promise<boolean>;
  verifyEmailCode: (code: string) => Promise<void>;
  sendVerificationLinkFallback: () => Promise<void>;
  sendResetPassword: (email: string) => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function translateFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Adresse e-mail ou mot de passe incorrect.';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cette adresse e-mail.';
    case 'auth/weak-password':
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    case 'auth/invalid-email':
      return "Le format de l'adresse e-mail est invalide.";
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Veuillez patienter quelques instants avant de réessayer.';
    case 'auth/popup-closed-by-user':
      return 'La fenêtre de connexion Google a été fermée avant la validation.';
    case 'auth/unauthorized-domain':
      return "Ce domaine n'est pas encore autorisé dans Firebase Authentication. Ajoutez votre nom de domaine Vercel dans Firebase Console > Authentication > Paramètres > Domaines autorisés.";
    case 'auth/operation-not-allowed':
      return "La connexion par e-mail/mot de passe n'est pas encore activée dans la console Firebase (Authentication > Méthodes de connexion). Utilisez « Continuer avec Google » ou activez le fournisseur E-mail/Mot de passe dans Firebase.";
    case 'auth/requires-recent-login':
      return 'Par sécurité, veuillez vous reconnecter avant de modifier votre mot de passe.';
    case 'auth/network-request-failed':
      return 'Connexion Internet indisponible. Vérifiez votre réseau et réessayez.';
    default:
      return err instanceof Error
        ? err.message
        : 'Une erreur est survenue lors de la connexion.';
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [member, setMember] = useState<BusinessMember | null>(null);
  const [pendingInvitation, setPendingInvitation] = useState<Invitation | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [otpChallengeToken, setOtpChallengeToken] = useState<string | null>(null);
  const [otpLastSentAt, setOtpLastSentAt] = useState<number | null>(null);
  const [otpCooldownSeconds, setOtpCooldownSeconds] = useState<number>(45);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpNeedsFallback, setOtpNeedsFallback] = useState<boolean>(false);

  const loadWorkspace = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      setBusiness(null);
      setMember(null);
      setPendingInvitation(null);
      return;
    }

    setWorkspaceLoading(true);
    try {
      const ws = await fetchUserWorkspace(user.uid);
      setProfile(ws.profile);
      setBusiness(ws.business);
      setMember(ws.member);
      if (!ws.profile && user.email && user.emailVerified) {
        const inv = await fetchPendingInvitationForEmail(user.email);
        setPendingInvitation(inv);
      } else {
        setPendingInvitation(null);
      }
    } catch (err) {
      console.error('Erreur chargement espace de travail:', err);
      setAuthError('Impossible de charger votre espace commerce.');
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      await loadWorkspace(user);
    });
    return unsub;
  }, [loadWorkspace]);

  const refreshWorkspace = useCallback(async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      setFirebaseUser(auth.currentUser);
    }
    await loadWorkspace(auth.currentUser);
  }, [loadWorkspace]);

  const requestOtpForUser = useCallback(
    async (user: User, fullNameOverride?: string): Promise<boolean> => {
      setOtpError(null);
      try {
        const idToken = await user.getIdToken();
        const res = await fetch('/api/auth/send-verification-code', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            fullName: fullNameOverride ?? user.displayName ?? '',
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          alreadyVerified?: boolean;
          fallbackRequired?: boolean;
          challengeToken?: string;
          cooldownSeconds?: number;
          retryAfterSeconds?: number;
          code?: string;
          error?: string;
        };

        if (data.alreadyVerified) {
          await refreshWorkspace();
          return true;
        }

        if (!res.ok || data.ok === false) {
          if (typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0) {
            setOtpCooldownSeconds(data.retryAfterSeconds);
            setOtpLastSentAt(Date.now());
          }
          if (
            data.fallbackRequired ||
            data.code === 'EMAIL_PROVIDER_NOT_CONFIGURED' ||
            data.code === 'EMAIL_DELIVERY_FAILED' ||
            res.status >= 500
          ) {
            setOtpNeedsFallback(true);
          }
          if (data.code !== 'EMAIL_PROVIDER_NOT_CONFIGURED') {
            setOtpError(data.error || "Impossible d'envoyer le code de validation.");
          }
          return false;
        }

        setOtpNeedsFallback(false);
        if (typeof data.challengeToken === 'string') {
          setOtpChallengeToken(data.challengeToken);
        }
        setOtpCooldownSeconds(typeof data.cooldownSeconds === 'number' ? data.cooldownSeconds : 45);
        setOtpLastSentAt(Date.now());
        return true;
      } catch {
        setOtpNeedsFallback(true);
        setOtpError("Impossible de contacter le serveur pour envoyer le code à 4 chiffres.");
        return false;
      }
    },
    [refreshWorkspace]
  );

  const sendVerificationCode = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) {
      setOtpError('Utilisateur non connecté.');
      return false;
    }
    return requestOtpForUser(auth.currentUser);
  }, [requestOtpForUser]);

  const verifyEmailCode = useCallback(
    async (code: string): Promise<void> => {
      if (!auth.currentUser) {
        throw new Error('Utilisateur non connecté.');
      }
      setOtpError(null);

      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch('/api/auth/verify-verification-code', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          code: code.trim(),
          challengeToken: otpChallengeToken ?? '',
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        fallbackRequired?: boolean;
        code?: string;
        error?: string;
      };

      if (!res.ok || data.ok === false) {
        if (
          data.fallbackRequired ||
          data.code === 'FIREBASE_ADMIN_NOT_CONFIGURED' ||
          res.status >= 500
        ) {
          setOtpNeedsFallback(true);
        }
        const msg = data.error || 'Code de validation incorrect.';
        setOtpError(msg);
        throw new Error(msg);
      }

      setOtpChallengeToken(null);
      setOtpLastSentAt(null);
      setOtpError(null);
      setOtpNeedsFallback(false);
      await refreshWorkspace();
    },
    [otpChallengeToken, refreshWorkspace]
  );

  const sendVerificationLinkFallback = useCallback(async (): Promise<void> => {
    if (!auth.currentUser) {
      throw new Error('Utilisateur non connecté.');
    }
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      throw new Error(translateFirebaseAuthError(err));
    }
  }, []);

  const signInWithGoogle = async (remember = true) => {
    setAuthError(null);
    try {
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(translateFirebaseAuthError(err));
      throw err;
    }
  };

  const signInWithEmail = async (email: string, password: string, remember = true) => {
    setAuthError(null);
    setOtpError(null);
    try {
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = translateFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const signUpWithEmail = async (fullName: string, email: string, password: string) => {
    setAuthError(null);
    setOtpError(null);
    setOtpNeedsFallback(false);
    setOtpChallengeToken(null);
    setOtpLastSentAt(null);
    try {
      const cleanName = fullName.trim();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: cleanName });
      setFirebaseUser(cred.user);
      await requestOtpForUser(cred.user, cleanName);
    } catch (err) {
      const msg = translateFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const sendResetPassword = async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const msg = translateFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const changePassword = async (newPassword: string) => {
    if (!auth.currentUser) throw new Error('Utilisateur non connecté.');
    try {
      await updatePassword(auth.currentUser, newPassword);
    } catch (err) {
      throw new Error(translateFirebaseAuthError(err));
    }
  };

  const signOut = async () => {
    setAuthError(null);
    setOtpError(null);
    setOtpNeedsFallback(false);
    setOtpChallengeToken(null);
    setOtpLastSentAt(null);
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        authReady,
        workspaceLoading,
        profile,
        business,
        member,
        pendingInvitation,
        authError,
        otpLastSentAt,
        otpCooldownSeconds,
        otpError,
        otpNeedsFallback,
        clearAuthError: () => setAuthError(null),
        clearOtpError: () => setOtpError(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendVerificationCode,
        verifyEmailCode,
        sendVerificationLinkFallback,
        sendResetPassword,
        changePassword,
        signOut,
        refreshWorkspace,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth doit être utilisé dans un AuthProvider.');
  }
  return ctx;
}

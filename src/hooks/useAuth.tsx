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
  userDisplayName: string;
  emailVerified: boolean;
  authReady: boolean;
  workspaceLoading: boolean;
  workspaceError: string | null;
  profile: UserProfile | null;
  business: Business | null;
  member: BusinessMember | null;
  pendingInvitation: Invitation | null;
  authError: string | null;
  clearAuthError: () => void;
  clearWorkspaceError: () => void;
  signInWithGoogle: (remember?: boolean) => Promise<void>;
  signInWithEmail: (email: string, password: string, remember?: boolean) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  sendResetPassword: (email: string) => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshWorkspace: () => Promise<boolean>;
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
  const [userDisplayName, setUserDisplayName] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [member, setMember] = useState<BusinessMember | null>(null);
  const [pendingInvitation, setPendingInvitation] = useState<Invitation | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (user: User | null) => {
    setWorkspaceError(null);
    if (!user || !user.emailVerified) {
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
      if (!ws.profile && user.email) {
        const inv = await fetchPendingInvitationForEmail(user.email);
        setPendingInvitation(inv);
      } else {
        setPendingInvitation(null);
      }
    } catch (err) {
      console.error('Erreur chargement espace de travail:', err);
      setWorkspaceError(
        'Impossible de charger votre espace commerce. Vérifiez votre connexion et réessayez.'
      );
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setUserDisplayName((prev) => user?.displayName?.trim() || (user ? prev : ''));
      setEmailVerified(Boolean(user?.emailVerified));
      setAuthReady(true);
      await loadWorkspace(user);
    });
    return unsub;
  }, [loadWorkspace]);

  const refreshWorkspace = useCallback(async (): Promise<boolean> => {
    let verified = false;
    if (auth.currentUser) {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      verified = Boolean(auth.currentUser.emailVerified);
      setFirebaseUser(auth.currentUser);
      setUserDisplayName(auth.currentUser.displayName?.trim() || '');
      setEmailVerified(verified);
    } else {
      setEmailVerified(false);
      setUserDisplayName('');
    }
    await loadWorkspace(auth.currentUser);
    return verified;
  }, [loadWorkspace]);

  const resendVerificationEmail = useCallback(async (): Promise<void> => {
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
    try {
      const cleanName = fullName.trim();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: cleanName });
      setFirebaseUser(cred.user);
      setUserDisplayName(cleanName);
      await sendEmailVerification(cred.user);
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
    setWorkspaceError(null);
    setUserDisplayName('');
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userDisplayName,
        emailVerified,
        authReady,
        workspaceLoading,
        workspaceError,
        profile,
        business,
        member,
        pendingInvitation,
        authError,
        clearAuthError: () => setAuthError(null),
        clearWorkspaceError: () => setWorkspaceError(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resendVerificationEmail,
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

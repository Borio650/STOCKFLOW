import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.tsx';
import { onboardingSchema } from '../../lib/validation.ts';
import {
  acceptEmployeeInvitation,
  bootstrapOwnerWorkspace,
} from '../../services/firestoreService.ts';
import type { CurrencyCode } from '../../types/stockflow.ts';
import { z } from 'zod';

type OnboardingForm = z.infer<typeof onboardingSchema>;

export const LoginPage: React.FC = () => {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendResetPassword,
    authError,
    clearAuthError,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [videoPaused, setVideoPaused] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const desktopVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const mobileVideoRef = React.useRef<HTMLVideoElement | null>(null);

  const toggleVideoPlayback = () => {
    const nextPaused = !videoPaused;
    setVideoPaused(nextPaused);
    [desktopVideoRef.current, mobileVideoRef.current].forEach((vid) => {
      if (!vid) return;
      if (nextPaused) {
        vid.pause();
      } else {
        vid.play().catch(() => {});
      }
    });
  };

  const displayError = localError || authError;

  const handleGoogle = async () => {
    setLocalError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      await signInWithGoogle(remember);
    } catch {
      // L'erreur traduite est gérée par AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);
    clearAuthError();

    if (!email.trim()) {
      setLocalError('Veuillez saisir votre adresse e-mail.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'reset') {
        await sendResetPassword(email);
        setInfoMessage(
          'Un lien de réinitialisation a été envoyé si un compte correspond à cette adresse.'
        );
      } else if (mode === 'register') {
        if (fullName.trim().length < 2) {
          setLocalError('Veuillez saisir votre nom complet.');
          setSubmitting(false);
          return;
        }
        if (password.length < 6) {
          setLocalError('Le mot de passe doit contenir au moins 6 caractères.');
          setSubmitting(false);
          return;
        }
        await signUpWithEmail(fullName, email, password);
        setInfoMessage(
          'Compte créé. Un code de validation à 4 chiffres vient de vous être envoyé par e-mail.'
        );
      } else {
        if (!password) {
          setLocalError('Veuillez saisir votre mot de passe.');
          setSubmitting(false);
          return;
        }
        await signInWithEmail(email, password, remember);
      }
    } catch {
      // Erreur affichée via authError
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--sf-bg)] grid grid-cols-1 lg:grid-cols-12">
      {/* Colonne éditoriale gauche (Desktop) : vidéo portrait en arrière-plan pleine hauteur */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#172B4D] overflow-hidden flex-col justify-between p-12 text-white">
        {videoError ? (
          <img
            src="/src/assets/images/login_store_editorial_1796775650086.jpg"
            alt="Rayonnage organisé d'un magasin avec inventaire numérisé"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        ) : (
          <video
            ref={desktopVideoRef}
            src="/assets/aistudio/Anime_cette_image_24ac1ac7_5e73be35.mp4"
            poster="/src/assets/images/login_store_editorial_1796775650086.jpg"
            autoPlay
            loop
            muted
            playsInline
            onError={() => setVideoError(true)}
            aria-label="Responsable logistique scannant des colis et déplaçant un chariot dans l'entrepôt"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.38] opacity-75"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0B172C]/95 via-[#172B4D]/60 to-[#172B4D]/45"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/icon.svg"
              alt="Logo STOCKFLOW"
              className="w-9 h-9 rounded-xl border border-white/15"
            />
            <span className="font-display text-xl font-bold tracking-tight">STOCKFLOW</span>
          </div>

          {!videoError && (
            <button
              type="button"
              onClick={toggleVideoPlayback}
              aria-label={videoPaused ? 'Lire la vidéo' : 'Mettre la vidéo en pause'}
              className="sf-focus grid h-9 w-9 place-items-center rounded-full bg-[#0B172C]/55 text-white backdrop-blur-sm border border-white/20 hover:bg-[#172B4D]/85 transition-colors"
            >
              {videoPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          )}
        </div>

        <div className="relative z-10 max-w-lg space-y-6 mt-auto mb-8">
          <h1 className="font-display text-4xl font-bold leading-tight text-white">
            Remplacez vos cahiers de stock par un suivi précis et transparent.
          </h1>
          <p className="text-base text-slate-100 leading-relaxed">
            Suivez vos quantités en temps réel, enregistrez chaque entrée et sortie sans erreur, et
            réalisez vos inventaires en quelques minutes sur ordinateur ou téléphone.
          </p>
          <div className="grid grid-cols-3 gap-6 pt-4 border-t border-white/20 text-sm">
            <div>
              <p className="font-display font-semibold text-white">Temps réel</p>
              <p className="text-xs text-slate-200 mt-1">Alertes rupture & seuils bas</p>
            </div>
            <div>
              <p className="font-display font-semibold text-white">Traçabilité</p>
              <p className="text-xs text-slate-200 mt-1">Historique complet par employé</p>
            </div>
            <div>
              <p className="font-display font-semibold text-white">Rapports FCFA</p>
              <p className="text-xs text-slate-200 mt-1">Exports CSV, Excel et PDF</p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-200">
          STOCKFLOW · Gestion commerciale fiable pour boutiques, dépôts et magasins
        </p>
      </div>

      {/* Colonne connexion droite + bannière portrait mobile pleine largeur */}
      <div className="lg:col-span-6 flex flex-col lg:items-center lg:justify-center lg:p-10">
        {/* En-tête vidéo portrait plein écran sur mobile */}
        <div className="relative lg:hidden w-full aspect-[3/4] max-h-[420px] bg-[#172B4D] overflow-hidden flex flex-col justify-between p-6 pb-10 text-white">
          {videoError ? (
            <img
              src="/src/assets/images/login_store_editorial_1796775650086.jpg"
              alt="Rayonnage organisé d'un magasin avec inventaire numérisé"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
          ) : (
            <video
              ref={mobileVideoRef}
              src="/assets/aistudio/Anime_cette_image_24ac1ac7_5e73be35.mp4"
              poster="/src/assets/images/login_store_editorial_1796775650086.jpg"
              autoPlay
              loop
              muted
              playsInline
              onError={() => setVideoError(true)}
              aria-label="Responsable logistique scannant des colis et déplaçant un chariot dans l'entrepôt"
              className="absolute inset-0 w-full h-full object-cover object-center scale-[1.38] opacity-75"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0B172C]/95 via-[#172B4D]/55 to-[#172B4D]/45"
          />

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/icon.svg"
                alt="Logo STOCKFLOW"
                className="w-9 h-9 rounded-xl border border-white/15"
              />
              <span className="font-display text-xl font-bold tracking-tight">STOCKFLOW</span>
            </div>
            {!videoError && (
              <button
                type="button"
                onClick={toggleVideoPlayback}
                aria-label={videoPaused ? 'Lire la vidéo' : 'Mettre la vidéo en pause'}
                className="sf-focus grid h-9 w-9 place-items-center rounded-full bg-[#0B172C]/55 text-white backdrop-blur-sm border border-white/20"
              >
                {videoPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
            )}
          </div>

          <div className="relative z-10 space-y-2 max-w-md">
            <h1 className="font-display text-2xl font-bold leading-snug text-white">
              Remplacez vos cahiers de stock par un suivi précis.
            </h1>
            <p className="text-xs text-slate-200 leading-relaxed">
              Quantités en temps réel, entrées, sorties et inventaires rapides.
            </p>
          </div>
        </div>

        <div className="-mt-6 lg:mt-0 relative z-10 mx-auto w-full max-w-md px-4 pb-8 lg:p-0">
          <div className="w-full bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[24px] p-6 sm:p-8 shadow-[var(--sf-shadow)] space-y-6">

          <div>
            <h2 className="font-display text-2xl font-bold text-[var(--sf-fg)]">
              {mode === 'login' && 'Connexion à votre espace'}
              {mode === 'register' && 'Créer un compte'}
              {mode === 'reset' && 'Mot de passe oublié'}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--sf-fg-muted)]">
              {mode === 'login' && 'Accédez au stock de votre commerce en toute sécurité.'}
              {mode === 'register' && 'Créez votre accès pour démarrer la gestion de votre magasin.'}
              {mode === 'reset' && 'Recevez un lien pour définir un nouveau mot de passe.'}
            </p>
          </div>

          {displayError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#D94A4A]/10 border border-[#D94A4A]/25 text-xs text-[var(--sf-out)] leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{displayError}</span>
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#15966B]/10 border border-[#15966B]/25 text-xs text-[var(--sf-ok)] leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMessage}</span>
            </div>
          )}

          {/* Bouton Google principal */}
          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogle}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-full bg-[#172B4D] text-white text-sm font-medium hover:bg-[#1E3A6E] transition-colors disabled:opacity-60 min-h-[46px]"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#CBD5E1"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#94A3B8"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#E2E8F0"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continuer avec Google
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-[var(--sf-border)]" />
            <span className="px-3 text-xs text-[var(--sf-fg-muted)]">ou par adresse e-mail</span>
            <div className="flex-grow border-t border-[var(--sf-border)]" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1.5">
                  Nom complet
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. Moussa Traoré"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--sf-input)] border border-[var(--sf-border)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30 focus:border-[#3267D6]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1.5">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--sf-fg-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@commerce.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[var(--sf-input)] border border-[var(--sf-border)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30 focus:border-[#3267D6]"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1.5">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--sf-fg-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[var(--sf-input)] border border-[var(--sf-border)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30 focus:border-[#3267D6]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-[var(--sf-fg-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="rounded border-[var(--sf-border)] text-[#3267D6] focus:ring-[#3267D6]"
                  />
                  Se souvenir de la session
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setLocalError(null);
                    clearAuthError();
                  }}
                  className="text-[var(--sf-mark)] font-medium hover:underline"
                >
                  Mot de passe oublié ?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="sf-primary w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium transition-opacity disabled:opacity-60 min-h-[44px]"
            >
              {submitting
                ? 'Patientez...'
                : mode === 'login'
                ? 'Se connecter'
                : mode === 'register'
                ? 'Créer mon compte'
                : 'Envoyer le lien'}
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="pt-3 border-t border-[var(--sf-border)] text-xs text-[var(--sf-fg-muted)] flex items-center justify-between">
            {mode === 'login' ? (
              <>
                <span>Nouveau commerce sur STOCKFLOW ?</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setLocalError(null);
                    clearAuthError();
                  }}
                  className="text-[var(--sf-mark)] font-medium hover:underline"
                >
                  Créer un compte
                </button>
              </>
            ) : (
              <>
                <span>Déjà inscrit ?</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setLocalError(null);
                    clearAuthError();
                  }}
                  className="text-[var(--sf-mark)] font-medium hover:underline"
                >
                  Retour à la connexion
                </button>
              </>
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const OnboardingPage: React.FC = () => {
  const {
    firebaseUser,
    pendingInvitation,
    refreshWorkspace,
    signOut,
    sendVerificationCode,
    verifyEmailCode,
    sendVerificationLinkFallback,
    otpLastSentAt,
    otpCooldownSeconds,
    otpError,
    otpNeedsFallback,
    clearOtpError,
  } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [digits, setDigits] = useState<string[]>(['', '', '', '']);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [fallbackSending, setFallbackSending] = useState(false);
  const [fallbackSent, setFallbackSent] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const digitRefs = React.useRef<Array<HTMLInputElement | null>>([]);

  React.useEffect(() => {
    if (!otpLastSentAt) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpLastSentAt]);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<OnboardingForm>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      fullName: firebaseUser?.displayName || '',
      businessName: '',
      phone: '',
      address: '',
      currency: 'XOF',
    },
  });

  React.useEffect(() => {
    if (firebaseUser?.displayName && !getValues('fullName')) {
      setValue('fullName', firebaseUser.displayName);
    }
  }, [firebaseUser?.displayName, getValues, setValue]);

  if (!firebaseUser) return null;

  if (!firebaseUser.emailVerified) {
    const code = digits.join('');
    const cooldownRemaining = otpLastSentAt
      ? Math.max(0, Math.ceil((otpLastSentAt + otpCooldownSeconds * 1000 - nowMs) / 1000))
      : 0;
    const displayOtpError = error || otpError;

    const handleDigitChange = (index: number, raw: string) => {
      const cleaned = raw.replace(/\D/g, '');
      setError(null);
      clearOtpError();
      setResendMessage(null);

      if (cleaned.length > 1) {
        const next = ['', '', '', ''];
        for (let i = 0; i < 4; i += 1) {
          next[i] = cleaned[i] || '';
        }
        setDigits(next);
        const focusIdx = Math.min(cleaned.length, 3);
        digitRefs.current[focusIdx]?.focus();
        return;
      }

      const next = [...digits];
      next[index] = cleaned;
      setDigits(next);
      if (cleaned && index < 3) {
        digitRefs.current[index + 1]?.focus();
      }
    };

    const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Backspace' && !digits[index] && index > 0) {
        e.preventDefault();
        const next = [...digits];
        next[index - 1] = '';
        setDigits(next);
        digitRefs.current[index - 1]?.focus();
      } else if (e.key === 'ArrowLeft' && index > 0) {
        digitRefs.current[index - 1]?.focus();
      } else if (e.key === 'ArrowRight' && index < 3) {
        digitRefs.current[index + 1]?.focus();
      }
    };

    const handleDigitPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
      const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
      if (!pasted) return;
      e.preventDefault();
      const next = ['', '', '', ''];
      for (let i = 0; i < 4; i += 1) {
        next[i] = pasted[i] || '';
      }
      setDigits(next);
      setError(null);
      clearOtpError();
      digitRefs.current[Math.min(pasted.length - 1, 3)]?.focus();
    };

    const handleVerifySubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      clearOtpError();
      setResendMessage(null);

      if (!/^\d{4}$/.test(code)) {
        setError('Saisissez les 4 chiffres du code reçu par e-mail.');
        return;
      }

      setSubmitting(true);
      try {
        await verifyEmailCode(code);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Code de validation incorrect.');
      } finally {
        setSubmitting(false);
      }
    };

    const handleResendCode = async () => {
      if (resending || cooldownRemaining > 0) return;
      setError(null);
      clearOtpError();
      setResendMessage(null);
      setResending(true);
      try {
        const sent = await sendVerificationCode();
        if (sent) {
          setDigits(['', '', '', '']);
          setResendMessage('Un nouveau code à 4 chiffres vient de vous être envoyé.');
          digitRefs.current[0]?.focus();
        }
      } finally {
        setResending(false);
      }
    };

    const handleSendFallbackLink = async () => {
      if (fallbackSending) return;
      setError(null);
      clearOtpError();
      setResendMessage(null);
      setFallbackSending(true);
      try {
        await sendVerificationLinkFallback();
        setFallbackSent(true);
        setResendMessage(
          'Un lien de confirmation Firebase vient de vous être envoyé. Cliquez dessus puis validez ci-dessous.'
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Impossible d'envoyer le lien de confirmation Firebase."
        );
      } finally {
        setFallbackSending(false);
      }
    };

    return (
      <div className="min-h-screen bg-[var(--sf-bg)] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[24px] p-7 sm:p-8 space-y-5 shadow-[var(--sf-shadow)]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img src="/icon.svg" alt="STOCKFLOW" className="w-8 h-8 rounded-xl" />
              <h1 className="font-display text-xl font-bold text-[var(--sf-fg)]">
                Validez votre adresse e-mail
              </h1>
            </div>
          </div>

          <p className="text-sm text-[var(--sf-fg-muted)] leading-relaxed">
            Saisissez le code à 4 chiffres envoyé à{' '}
            <strong className="text-[var(--sf-fg)]">{firebaseUser.email}</strong> pour activer
            votre compte. Pensez à vérifier vos courriers indésirables si besoin.
          </p>

          {displayOtpError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#D94A4A]/10 border border-[#D94A4A]/25 text-xs text-[var(--sf-out)] leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{displayOtpError}</span>
            </div>
          )}

          {resendMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#15966B]/10 border border-[#15966B]/25 text-xs text-[var(--sf-ok)] leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{resendMessage}</span>
            </div>
          )}

          <form onSubmit={handleVerifySubmit} className="space-y-5">
            <div className="grid grid-cols-4 gap-3" role="group" aria-label="Code à 4 chiffres">
              {digits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    digitRefs.current[index] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  maxLength={1}
                  aria-label={`Chiffre ${index + 1} sur 4`}
                  value={digit}
                  onChange={(e) => handleDigitChange(index, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(index, e)}
                  onPaste={handleDigitPaste}
                  className="h-14 w-full text-center font-mono text-2xl font-bold rounded-2xl bg-[var(--sf-input)] border border-[var(--sf-border)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/35 focus:border-[#3267D6]"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting || code.length < 4}
              className="sf-primary w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium disabled:opacity-60 min-h-[44px]"
            >
              {submitting ? 'Vérification...' : 'Valider le code'}
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {(otpNeedsFallback || fallbackSent) && (
            <div className="p-3.5 rounded-2xl bg-[var(--sf-bg)] border border-[var(--sf-border)] space-y-2.5">
              <p className="text-xs text-[var(--sf-fg-muted)] leading-relaxed">
                En attendant la configuration complète de l&apos;envoi de code à 4 chiffres, vous
                pouvez confirmer votre compte via le lien Firebase :
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={fallbackSending}
                  onClick={handleSendFallbackLink}
                  className="sf-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium disabled:opacity-55"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {fallbackSending ? 'Envoi...' : 'Recevoir le lien Firebase'}
                </button>
                {fallbackSent && (
                  <button
                    type="button"
                    onClick={refreshWorkspace}
                    className="sf-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    J&apos;ai confirmé mon e-mail
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-[var(--sf-border)] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={resending || cooldownRemaining > 0}
              onClick={handleResendCode}
              className="sf-ghost inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium disabled:opacity-55"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
              {resending
                ? 'Envoi...'
                : cooldownRemaining > 0
                ? `Renvoyer le code (${cooldownRemaining}s)`
                : otpLastSentAt
                ? 'Renvoyer le code'
                : 'Envoyer un code'}
            </button>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)]"
            >
              <LogOut className="w-3.5 h-3.5" />
              Déconnexion
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (pendingInvitation) {
    const handleAccept = async () => {
      setSubmitting(true);
      setError(null);
      try {
        await acceptEmployeeInvitation({
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          fullName: firebaseUser.displayName || pendingInvitation.fullName,
          invitation: pendingInvitation,
        });
        await refreshWorkspace();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Impossible d'accepter l'invitation.");
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="min-h-screen bg-[var(--sf-bg)] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[24px] p-7 space-y-5 shadow-[var(--sf-shadow)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#172B4D] text-white flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-[var(--sf-fg)]">
                Invitation reçue
              </h1>
              <p className="text-xs text-[var(--sf-fg-muted)]">{pendingInvitation.businessName}</p>
            </div>
          </div>
          <p className="text-sm text-[var(--sf-fg-muted)] leading-relaxed">
            Vous avez été invité en tant qu&apos;employé sur{' '}
            <strong className="text-[var(--sf-fg)]">{pendingInvitation.businessName}</strong>.
          </p>
          {error && (
            <div className="p-3 rounded-xl bg-[#D94A4A]/10 text-xs text-[var(--sf-out)]">{error}</div>
          )}
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={handleAccept}
              className="sf-primary flex-1 py-2.5 px-4 rounded-full text-sm font-medium disabled:opacity-60"
            >
              {submitting ? 'Connexion...' : "Rejoindre l'équipe"}
            </button>
            <button
              type="button"
              onClick={signOut}
              className="sf-ghost py-2.5 px-4 rounded-full text-sm font-medium"
            >
              Quitter
            </button>
          </div>
        </div>
      </div>
    );
  }

  const onSubmit = async (values: OnboardingForm) => {
    setSubmitting(true);
    setError(null);
    try {
      await bootstrapOwnerWorkspace({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        fullName: values.fullName,
        businessName: values.businessName,
        phone: values.phone,
        address: values.address,
        currency: values.currency as CurrencyCode,
      });
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de créer l'espace commerce.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--sf-bg)] flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[24px] p-7 sm:p-8 space-y-6 shadow-[var(--sf-shadow)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="STOCKFLOW" className="w-8 h-8 rounded-xl" />
            <div>
              <h1 className="font-display text-xl font-bold text-[var(--sf-fg)]">
                Configurer votre commerce
              </h1>
              <p className="text-xs text-[var(--sf-fg-muted)]">
                Connecté : {firebaseUser.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="text-xs font-medium text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)]"
          >
            Déconnexion
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[#D94A4A]/10 text-xs text-[var(--sf-out)]">{error}</div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Votre nom complet *
              </label>
              <input
                {...register('fullName')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                placeholder="Ex. Aminata Diallo"
              />
              {errors.fullName && (
                <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.fullName.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Devise par défaut *
              </label>
              <select
                {...register('currency')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)]"
              >
                <option value="XOF">FCFA — Afrique de l&apos;Ouest (XOF)</option>
                <option value="XAF">FCFA — Afrique Centrale (XAF)</option>
                <option value="EUR">Euro (EUR)</option>
                <option value="USD">Dollar US (USD)</option>
                <option value="MAD">Dirham marocain (MAD)</option>
                <option value="GNF">Franc guinéen (GNF)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
              Nom du magasin ou commerce *
            </label>
            <input
              {...register('businessName')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
              placeholder="Ex. Quincaillerie du Plateau"
            />
            {errors.businessName && (
              <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.businessName.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Téléphone
              </label>
              <input
                {...register('phone')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                placeholder="+225 07 00 00 00"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Adresse
              </label>
              <input
                {...register('address')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                placeholder="Quartier, ville"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="sf-primary w-full py-2.5 px-5 rounded-full text-sm font-medium disabled:opacity-60 min-h-[44px]"
          >
            {submitting ? 'Initialisation...' : 'Démarrer avec STOCKFLOW'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const DisabledAccountPage: React.FC = () => {
  const { signOut } = useAuth();
  return (
    <div className="min-h-screen bg-[var(--sf-bg)] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[24px] p-7 space-y-4 shadow-[var(--sf-shadow)]">
        <h1 className="font-display text-xl font-bold text-[var(--sf-fg)]">Compte désactivé</h1>
        <p className="text-sm text-[var(--sf-fg-muted)] leading-relaxed">
          Votre accès à cet espace commerce a été suspendu par le propriétaire. Contactez votre
          responsable pour réactiver votre compte.
        </p>
        <button
          type="button"
          onClick={signOut}
          className="sf-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium"
        >
          <LogOut className="w-4 h-4" />
          Se déconnecter
        </button>
      </div>
    </div>
  );
};

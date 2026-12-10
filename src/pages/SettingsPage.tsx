import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Moon, Sun } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../hooks/useAuth.tsx';
import { businessSettingsSchema } from '../lib/validation.ts';
import {
  updateBusinessSettings,
  updateOwnProfileName,
} from '../services/firestoreService.ts';
import { PWAInstallButton } from '../components/ui/DesignPrimitives.tsx';
import { MotionCard, RiseTitle } from '../components/ui/MotionPrimitives.tsx';
import type { Business, BusinessMember, CurrencyCode } from '../types/stockflow.ts';

type BizForm = z.infer<typeof businessSettingsSchema>;

interface SettingsProps {
  business: Business;
  member: BusinessMember;
  onRefresh: () => Promise<void>;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const SettingsPage: React.FC<SettingsProps> = ({
  business,
  member,
  onRefresh,
  theme,
  onToggleTheme,
}) => {
  const { firebaseUser, changePassword, refreshWorkspace } = useAuth();
  const [savingBiz, setSavingBiz] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [fullName, setFullName] = useState(member.fullName);
  const [newPassword, setNewPassword] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isPasswordUser = firebaseUser?.providerData.some(
    (p) => p.providerId === 'password'
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BizForm>({
    resolver: zodResolver(businessSettingsSchema),
    defaultValues: {
      name: business.name,
      logoUrl: business.logoUrl ?? '',
      phone: business.phone ?? '',
      address: business.address ?? '',
      currency: business.currency,
      compactTables: Boolean(business.compactTables),
    },
  });

  useEffect(() => {
    reset({
      name: business.name,
      logoUrl: business.logoUrl ?? '',
      phone: business.phone ?? '',
      address: business.address ?? '',
      currency: business.currency,
      compactTables: Boolean(business.compactTables),
    });
  }, [
    business.id,
    business.name,
    business.logoUrl,
    business.phone,
    business.address,
    business.currency,
    business.compactTables,
    reset,
  ]);

  useEffect(() => {
    setFullName(member.fullName);
  }, [member.fullName]);

  const onSaveBusiness = async (values: BizForm) => {
    setSavingBiz(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await updateBusinessSettings(
        business.id,
        { uid: member.uid, fullName: member.fullName },
        {
          name: values.name,
          logoUrl: values.logoUrl,
          phone: values.phone,
          address: values.address,
          currency: values.currency as CurrencyCode,
          compactTables: values.compactTables,
        }
      );
      await refreshWorkspace();
      await onRefresh();
      setFeedback("Paramètres de l'entreprise enregistrés.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSavingBiz(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const trimmedName = fullName.trim();
      if (trimmedName.length < 2) {
        throw new Error('Le nom affiché doit contenir au moins 2 caractères.');
      }
      if (trimmedName !== member.fullName) {
        await updateOwnProfileName(business.id, member.uid, trimmedName);
      }
      if (newPassword) {
        if (newPassword.length < 6) {
          throw new Error('Le nouveau mot de passe doit contenir au moins 6 caractères.');
        }
        await changePassword(newPassword);
        setNewPassword('');
      }
      await refreshWorkspace();
      setFeedback('Profil mis à jour.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de mettre à jour le profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <RiseTitle text="Paramètres" />
        <p className="mt-1 text-sm text-[var(--sf-fg-muted)]">
          Apparence de l&apos;interface, informations du commerce et sécurité du compte
        </p>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-[#15966B]/10 border border-[#15966B]/25 text-xs text-[var(--sf-ok)]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-[#D94A4A]/10 border border-[#D94A4A]/25 text-xs text-[var(--sf-out)]">
          {errorMsg}
        </div>
      )}

      {/* Apparence */}
      <MotionCard className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--sf-fg)]">Apparence</h2>
          <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5">
            Choisissez le mode clair ou sombre de STOCKFLOW
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="sf-ghost inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold min-h-[40px]"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4 text-[#E89A35]" />
              Passer en thème clair
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 text-[#3267D6]" />
              Passer en thème sombre
            </>
          )}
        </button>
      </MotionCard>

      {/* Informations de l'entreprise */}
      <MotionCard className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--sf-fg)]">
              Informations du commerce
            </h2>
            <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5">
              Coordonnées, devise et affichage des tableaux
            </p>
          </div>
          <PWAInstallButton />
        </div>

        <form onSubmit={handleSubmit(onSaveBusiness)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Nom de l&apos;entreprise *
              </label>
              <input
                disabled={member.role !== 'OWNER'}
                {...register('name')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] disabled:opacity-60"
              />
              {errors.name && (
                <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Devise *
              </label>
              <select
                disabled={member.role !== 'OWNER'}
                {...register('currency')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)] disabled:opacity-60"
              >
                <option value="XOF">FCFA — Afrique de l&apos;Ouest (XOF)</option>
                <option value="XAF">FCFA — Afrique Centrale (XAF)</option>
                <option value="EUR">Euro (EUR)</option>
                <option value="USD">Dollar US (USD)</option>
                <option value="MAD">Dirham (MAD)</option>
                <option value="GNF">Franc guinéen (GNF)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Téléphone
              </label>
              <input
                disabled={member.role !== 'OWNER'}
                {...register('phone')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Adresse
              </label>
              <input
                disabled={member.role !== 'OWNER'}
                {...register('address')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
              URL du logo (facultatif)
            </label>
            <input
              disabled={member.role !== 'OWNER'}
              {...register('logoUrl')}
              placeholder="https://..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] disabled:opacity-60"
            />
            {errors.logoUrl && (
              <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.logoUrl.message}</p>
            )}
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[var(--sf-fg)]">
            <input
              type="checkbox"
              disabled={member.role !== 'OWNER'}
              {...register('compactTables')}
              className="rounded border-[var(--sf-border)] text-[#3267D6]"
            />
            Affichage compact des tableaux de produits
          </label>

          {member.role === 'OWNER' && (
            <button
              type="submit"
              disabled={savingBiz}
              className="sf-primary px-5 py-2.5 rounded-full text-sm font-medium disabled:opacity-60"
            >
              {savingBiz ? 'Enregistrement...' : 'Enregistrer les paramètres'}
            </button>
          )}
        </form>
      </MotionCard>

      {/* Mon profil */}
      <MotionCard className="space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--sf-fg)]">Mon profil</h2>
          <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5">{member.email}</p>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
              Nom affiché
            </label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
            />
          </div>

          {isPasswordUser && (
            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Nouveau mot de passe (laisser vide pour conserver l&apos;actuel)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 caractères"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={savingProfile}
            className="sf-primary px-5 py-2.5 rounded-full text-sm font-medium disabled:opacity-60"
          >
            {savingProfile ? 'Mise à jour...' : 'Mettre à jour le profil'}
          </button>
        </form>
      </MotionCard>
    </div>
  );
};

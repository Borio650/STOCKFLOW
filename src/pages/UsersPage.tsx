import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck, Trash2, UserPlus, Users, X } from 'lucide-react';
import { z } from 'zod';
import { formatDateTimeLocal } from '../lib/format.ts';
import { inviteEmployeeSchema } from '../lib/validation.ts';
import {
  inviteEmployee,
  listAuditLogs,
  listBusinessInvitations,
  revokeInvitation,
  updateMemberAccess,
} from '../services/firestoreService.ts';
import { ConfirmModal } from '../components/ui/DesignPrimitives.tsx';
import { MagneticButton, MotionCard, RiseTitle } from '../components/ui/MotionPrimitives.tsx';
import type {
  AuditLog,
  Business,
  BusinessMember,
  Invitation,
} from '../types/stockflow.ts';

type InviteForm = z.infer<typeof inviteEmployeeSchema>;

interface UsersProps {
  business: Business;
  member: BusinessMember;
  members: BusinessMember[];
  onRefresh: () => Promise<void>;
}

export const UsersPage: React.FC<UsersProps> = ({
  business,
  member,
  members,
  onRefresh,
}) => {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<BusinessMember | null>(null);

  const loadExtra = async () => {
    try {
      const [invs, logs] = await Promise.all([
        listBusinessInvitations(business.id),
        listAuditLogs(business.id),
      ]);
      setInvitations(invs.filter((i) => i.status === 'PENDING'));
      setAuditLogs(logs);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Impossible de charger les invitations et le journal d'activité."
      );
    }
  };

  useEffect(() => {
    loadExtra();
  }, [business.id]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteForm>({
    resolver: zodResolver(inviteEmployeeSchema),
    defaultValues: {
      fullName: '',
      email: '',
      canRecordIn: true,
      canRecordOut: true,
      canManageProducts: false,
      canRunInventory: false,
      canViewReports: false,
    },
  });

  if (member.role !== 'OWNER') {
    return (
      <MotionCard className="text-sm text-[var(--sf-fg-muted)]">
        Accès réservé au propriétaire du commerce.
      </MotionCard>
    );
  }

  const onInviteSubmit = async (values: InviteForm) => {
    setSaving(true);
    setModalError(null);
    setFeedback(null);
    try {
      await inviteEmployee(business, member.uid, member.fullName, values);
      setFeedback(
        `Invitation créée pour ${values.fullName} (${values.email}). Lorsque cet employé se connectera avec cette adresse e-mail, il rejoindra automatiquement votre commerce.`
      );
      setModalOpen(false);
      reset();
      await loadExtra();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Impossible d'envoyer l'invitation.");
    } finally {
      setSaving(false);
    }
  };

  const handlePermissionToggle = async (
    target: BusinessMember,
    perm:
      | 'canRecordIn'
      | 'canRecordOut'
      | 'canManageProducts'
      | 'canRunInventory'
      | 'canViewReports'
  ) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateMemberAccess(
        business.id,
        target.uid,
        { uid: member.uid, fullName: member.fullName },
        {
          isActive: target.isActive,
          canRecordIn: perm === 'canRecordIn' ? !target.canRecordIn : target.canRecordIn,
          canRecordOut: perm === 'canRecordOut' ? !target.canRecordOut : target.canRecordOut,
          canManageProducts:
            perm === 'canManageProducts' ? !target.canManageProducts : target.canManageProducts,
          canRunInventory:
            perm === 'canRunInventory' ? !target.canRunInventory : target.canRunInventory,
          canViewReports:
            perm === 'canViewReports' ? !target.canViewReports : target.canViewReports,
        }
      );
      await onRefresh();
      await loadExtra();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossible de modifier les permissions.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggleActive = async () => {
    if (!toggleTarget) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateMemberAccess(
        business.id,
        toggleTarget.uid,
        { uid: member.uid, fullName: member.fullName },
        {
          isActive: !toggleTarget.isActive,
          canRecordIn: toggleTarget.canRecordIn,
          canRecordOut: toggleTarget.canRecordOut,
          canManageProducts: toggleTarget.canManageProducts,
          canRunInventory: toggleTarget.canRunInventory,
          canViewReports: toggleTarget.canViewReports,
        }
      );
      setToggleTarget(null);
      await onRefresh();
      await loadExtra();
    } catch (err) {
      setToggleTarget(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossible de modifier le statut du compte.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (inviteId: string) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await revokeInvitation(business.id, inviteId);
      setFeedback('Invitation révoquée.');
      await loadExtra();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Impossible de révoquer l'invitation."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <RiseTitle text="Équipe & Accès" />
          <p className="mt-1 text-sm text-[var(--sf-fg-muted)]">
            Gérez vos employés, leurs permissions et suivez leur activité
          </p>
        </div>
        <MagneticButton
          className="sf-primary"
          onClick={() => {
            setModalError(null);
            setErrorMsg(null);
            setModalOpen(true);
          }}
        >
          <UserPlus className="w-4 h-4" />
          Inviter un employé
        </MagneticButton>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-[#15966B]/10 border border-[#15966B]/25 text-xs text-[var(--sf-ok)]">
          {feedback}
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-[#D94A4A]/10 border border-[#D94A4A]/25 text-xs text-[var(--sf-out)]">
          {errorMsg}
        </div>
      )}

      {/* Membres actifs / désactivés */}
      <MotionCard className="!p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--sf-border)] flex items-center gap-2">
          <Users className="w-4 h-4 text-[var(--sf-mark)]" />
          <h2 className="font-display text-base font-bold text-[var(--sf-fg)]">
            Membres de l&apos;équipe ({members.length})
          </h2>
        </div>

        <div className="divide-y divide-[var(--sf-border-soft)]">
          {members.map((m) => {
            const isSelf = m.uid === member.uid;
            return (
              <div key={m.uid} className="p-4 sm:px-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-sm text-[var(--sf-fg)]">{m.fullName}</p>
                      <span className="text-xs text-[var(--sf-fg-muted)]">
                        · {m.role === 'OWNER' ? 'Propriétaire' : 'Employé'}
                      </span>
                      {!m.isActive && (
                        <span className="text-xs font-medium text-[var(--sf-out)]">
                          · Désactivé
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5">{m.email}</p>
                  </div>

                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => setToggleTarget(m)}
                      className={`px-3.5 py-1.5 rounded-full border text-xs font-medium min-h-[36px] ${
                        m.isActive
                          ? 'border-[#D94A4A]/35 text-[var(--sf-out)] hover:bg-[#D94A4A]/10'
                          : 'border-[#15966B]/35 text-[var(--sf-ok)] hover:bg-[#15966B]/10'
                      }`}
                    >
                      {m.isActive ? 'Désactiver le compte' : 'Réactiver le compte'}
                    </button>
                  )}
                </div>

                {m.role === 'EMPLOYEE' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(
                      [
                        ['canRecordIn', 'Entrées'],
                        ['canRecordOut', 'Sorties'],
                        ['canManageProducts', 'Produits & Catégories'],
                        ['canRunInventory', 'Inventaires'],
                        ['canViewReports', 'Rapports'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        disabled={saving}
                        onClick={() => handlePermissionToggle(m, key)}
                        className={`px-3.5 py-1.5 rounded-full border text-xs font-medium transition-colors ${
                          m[key]
                            ? 'bg-[var(--sf-soft)] border-[var(--sf-700)]/40 text-[var(--sf-mark)]'
                            : 'bg-[var(--sf-muted)] border-[var(--sf-border)] text-[var(--sf-fg-muted)]'
                        }`}
                      >
                        {m[key] ? '✓ ' : ''}
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </MotionCard>

      {/* Invitations en attente */}
      {invitations.length > 0 && (
        <MotionCard className="!p-0 overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--sf-border)]">
            <h3 className="font-display text-base font-bold text-[var(--sf-fg)]">
              Invitations en attente ({invitations.length})
            </h3>
          </div>
          <div className="divide-y divide-[var(--sf-border-soft)]">
            {invitations.map((inv) => (
              <div key={inv.id} className="p-4 sm:px-6 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[var(--sf-fg)]">{inv.fullName}</p>
                  <p className="text-xs text-[var(--sf-fg-muted)]">{inv.email}</p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleRevoke(inv.id)}
                  className="p-2 rounded-full border border-[var(--sf-border)] text-[var(--sf-out)] hover:bg-[#D94A4A]/10 disabled:opacity-50"
                  aria-label={`Révoquer l'invitation de ${inv.fullName}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </MotionCard>
      )}

      {/* Journal d'activité des employés */}
      <MotionCard className="!p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--sf-border)] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--sf-mark)]" />
          <h3 className="font-display text-base font-bold text-[var(--sf-fg)]">
            Journal d&apos;activité récente
          </h3>
        </div>
        {auditLogs.length === 0 ? (
          <p className="p-5 text-sm text-[var(--sf-fg-muted)]">Aucune activité enregistrée.</p>
        ) : (
          <div className="divide-y divide-[var(--sf-border-soft)]">
            {auditLogs.slice(0, 25).map((log) => (
              <div
                key={log.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div>
                  <strong className="text-[var(--sf-fg)]">{log.userName}</strong>{' '}
                  <span className="text-[var(--sf-fg-muted)]">— {log.details}</span>
                </div>
                <span className="text-[var(--sf-fg-muted)] tabular-nums whitespace-nowrap">
                  {formatDateTimeLocal(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </MotionCard>

      {/* Modale invitation */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E1A]/55 p-4">
          <div className="w-full max-w-md bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[22px] p-6 space-y-4 shadow-[var(--sf-pop)]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[var(--sf-fg)]">
                Inviter un employé
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-full text-[var(--sf-fg-muted)] hover:bg-[var(--sf-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {modalError && (
              <div className="p-3 rounded-xl bg-[#D94A4A]/10 text-xs text-[var(--sf-out)]">
                {modalError}
              </div>
            )}
            <form onSubmit={handleSubmit(onInviteSubmit)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Nom complet *
                </label>
                <input
                  {...register('fullName')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                  placeholder="Ex. Issa Koné"
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.fullName.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Adresse e-mail *
                </label>
                <input
                  type="email"
                  {...register('email')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                  placeholder="employe@gmail.com"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-xs font-medium text-[var(--sf-fg)]">Permissions accordées</p>
                {(
                  [
                    ['canRecordIn', 'Enregistrer des entrées'],
                    ['canRecordOut', 'Enregistrer des sorties'],
                    ['canManageProducts', 'Gérer les produits et catégories'],
                    ['canRunInventory', 'Effectuer des inventaires'],
                    ['canViewReports', 'Consulter et exporter les rapports'],
                  ] as const
                ).map(([field, label]) => (
                  <label
                    key={field}
                    className="flex items-center gap-2.5 text-xs text-[var(--sf-fg)]"
                  >
                    <input
                      type="checkbox"
                      {...register(field)}
                      className="rounded border-[var(--sf-border)] text-[#3267D6]"
                    />
                    {label}
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="sf-ghost px-4 py-2 rounded-full text-sm font-medium"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="sf-primary px-5 py-2 rounded-full text-sm font-medium disabled:opacity-60"
                >
                  {saving ? 'Envoi...' : "Créer l'invitation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={!!toggleTarget}
        title={
          toggleTarget?.isActive
            ? `Désactiver ${toggleTarget.fullName} ?`
            : `Réactiver ${toggleTarget?.fullName} ?`
        }
        description={
          toggleTarget?.isActive
            ? "Cet employé ne pourra plus accéder au stock ni enregistrer d'opérations."
            : 'Cet employé retrouvera son accès selon ses permissions.'
        }
        confirmLabel={toggleTarget?.isActive ? 'Désactiver' : 'Réactiver'}
        danger={toggleTarget?.isActive}
        loading={saving}
        onConfirm={handleConfirmToggleActive}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  );
};

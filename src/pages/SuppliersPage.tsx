import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, Edit3, Eye, Phone, Plus, Truck, X } from 'lucide-react';
import { z } from 'zod';
import { formatDateTimeLocal, formatMoney, formatQuantity } from '../lib/format.ts';
import { canMemberPerform } from '../lib/stockMath.ts';
import { supplierSchema } from '../lib/validation.ts';
import { createSupplier, updateSupplier } from '../services/firestoreService.ts';
import { EmptyState } from '../components/ui/DesignPrimitives.tsx';
import { MagneticButton, MotionCard, RiseTitle } from '../components/ui/MotionPrimitives.tsx';
import type {
  Business,
  BusinessMember,
  StockMovement,
  Supplier,
} from '../types/stockflow.ts';

type SupplierForm = z.infer<typeof supplierSchema>;

interface SuppliersProps {
  business: Business;
  member: BusinessMember;
  suppliers: Supplier[];
  movements: StockMovement[];
  searchQuery?: string;
  onRefresh: () => Promise<void>;
}

export const SuppliersPage: React.FC<SuppliersProps> = ({
  business,
  member,
  suppliers,
  movements,
  searchQuery = '',
  onRefresh,
}) => {
  const canEdit = canMemberPerform(member, 'PRODUCTS') || canMemberPerform(member, 'IN');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [viewingSupplierId, setViewingSupplierId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const viewingSupplier = useMemo(
    () => (viewingSupplierId ? suppliers.find((s) => s.id === viewingSupplierId) ?? null : null),
    [viewingSupplierId, suppliers]
  );

  const visibleSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.companyName && s.companyName.toLowerCase().includes(q)) ||
        s.phone.toLowerCase().includes(q)
    );
  }, [suppliers, searchQuery]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SupplierForm>({
    resolver: zodResolver(supplierSchema),
    defaultValues: { name: '', companyName: '', phone: '', email: '', address: '', notes: '' },
  });

  const openCreate = () => {
    setEditing(null);
    setModalError(null);
    setErrorMsg(null);
    reset({ name: '', companyName: '', phone: '', email: '', address: '', notes: '' });
    setModalOpen(true);
  };

  const openEdit = (sup: Supplier) => {
    setEditing(sup);
    setModalError(null);
    setErrorMsg(null);
    reset({
      name: sup.name,
      companyName: sup.companyName ?? '',
      phone: sup.phone,
      email: sup.email ?? '',
      address: sup.address ?? '',
      notes: sup.notes ?? '',
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: SupplierForm) => {
    setSaving(true);
    setModalError(null);
    try {
      if (editing) {
        await updateSupplier(business.id, editing.id, {
          ...values,
          isArchived: editing.isArchived,
        });
        setFeedback(`Fournisseur « ${values.name} » mis à jour.`);
      } else {
        await createSupplier(business.id, { uid: member.uid, fullName: member.fullName }, values);
        setFeedback(`Fournisseur « ${values.name} » ajouté.`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const toggleArchive = async (sup: Supplier) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateSupplier(business.id, sup.id, {
        name: sup.name,
        companyName: sup.companyName,
        phone: sup.phone,
        email: sup.email,
        address: sup.address,
        notes: sup.notes,
        isArchived: !sup.isArchived,
      });
      setFeedback(
        sup.isArchived ? `Fournisseur « ${sup.name} » restauré.` : `Fournisseur « ${sup.name} » archivé.`
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de modifier le fournisseur.');
    } finally {
      setSaving(false);
    }
  };

  const supplierSupplies = useMemo(() => {
    if (!viewingSupplier) return [];
    return movements.filter(
      (m) => m.movementType === 'IN' && m.supplierId === viewingSupplier.id
    );
  }, [viewingSupplier, movements]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <RiseTitle text="Fournisseurs" />
          <p className="mt-1 text-sm text-[var(--sf-fg-muted)] tabular-nums">
            {visibleSuppliers.length} fournisseur{visibleSuppliers.length > 1 ? 's' : ''}
          </p>
        </div>
        {canEdit && (
          <MagneticButton className="sf-primary" onClick={openCreate}>
            <Plus className="w-4 h-4" />
            Ajouter un fournisseur
          </MagneticButton>
        )}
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

      {visibleSuppliers.length === 0 ? (
        <EmptyState
          icon={<Truck className="w-5 h-5" />}
          title="Aucun fournisseur enregistré"
          description="Enregistrez vos grossistes et fournisseurs pour associer chaque entrée de stock à sa source."
          actionLabel={canEdit ? 'Ajouter un fournisseur' : undefined}
          onAction={canEdit ? openCreate : undefined}
        />
      ) : (
        <MotionCard className="!p-0 overflow-hidden divide-y divide-[var(--sf-border-soft)]">
          {visibleSuppliers.map((sup) => {
            const count = movements.filter(
              (m) => m.movementType === 'IN' && m.supplierId === sup.id
            ).length;
            return (
              <div
                key={sup.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3
                      className={`font-medium text-sm ${
                        sup.isArchived
                          ? 'text-[var(--sf-fg-muted)] line-through'
                          : 'text-[var(--sf-fg)]'
                      }`}
                    >
                      {sup.name}
                    </h3>
                    {sup.companyName && (
                      <span className="text-xs text-[var(--sf-fg-muted)]">
                        · {sup.companyName}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-[var(--sf-fg-muted)]">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Phone className="w-3 h-3" />
                      {sup.phone}
                    </span>
                    {sup.email && <span>· {sup.email}</span>}
                    {sup.address && <span>· {sup.address}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewingSupplierId(sup.id)}
                    className="sf-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-[var(--sf-mark)] min-h-[38px]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Approvisionnements ({count})
                  </button>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(sup)}
                        className="p-2 rounded-full border border-[var(--sf-border)] text-[var(--sf-fg)] hover:bg-[var(--sf-muted)] min-h-[38px] min-w-[38px] flex items-center justify-center"
                        aria-label={`Modifier ${sup.name}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => toggleArchive(sup)}
                        className="p-2 rounded-full border border-[var(--sf-border)] text-[var(--sf-fg-muted)] hover:bg-[var(--sf-muted)] min-h-[38px] min-w-[38px] flex items-center justify-center"
                        aria-label={`Archiver ${sup.name}`}
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </MotionCard>
      )}

      {/* Tiroir approvisionnements */}
      {viewingSupplier && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#080E1A]/50 backdrop-blur-[2px]">
          <div className="w-full max-w-md bg-[var(--sf-card)] h-full overflow-y-auto p-6 space-y-5 border-l border-[var(--sf-border)] shadow-[var(--sf-pop)]">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--sf-fg)]">
                  {viewingSupplier.name}
                </h3>
                <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5">
                  {viewingSupplier.companyName || viewingSupplier.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingSupplierId(null)}
                className="p-2 rounded-full text-[var(--sf-fg-muted)] hover:bg-[var(--sf-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {viewingSupplier.notes && (
              <p className="text-xs text-[var(--sf-fg-muted)] bg-[var(--sf-muted)] p-3 rounded-2xl border border-[var(--sf-border)]">
                {viewingSupplier.notes}
              </p>
            )}
            <div>
              <h4 className="text-xs font-medium text-[var(--sf-fg-muted)] mb-2">
                Historique des livraisons
              </h4>
              {supplierSupplies.length === 0 ? (
                <p className="text-sm text-[var(--sf-fg-muted)]">
                  Aucune entrée associée à ce fournisseur pour le moment.
                </p>
              ) : (
                <div className="divide-y divide-[var(--sf-border-soft)] border border-[var(--sf-border)] rounded-2xl">
                  {supplierSupplies.map((m) => (
                    <div key={m.id} className="p-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium text-[var(--sf-fg)]">{m.productName}</p>
                        <p className="text-[var(--sf-fg-muted)] mt-0.5">
                          {formatDateTimeLocal(m.createdAt)}
                          {m.reference ? ` · ${m.reference}` : ''}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-semibold text-[var(--sf-ok)]">
                          +{formatQuantity(m.quantity)}
                        </p>
                        {m.unitCost !== undefined && (
                          <p className="text-[var(--sf-fg-muted)]">
                            {formatMoney(m.unitCost, business.currency)}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modale création/édition */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E1A]/55 p-4">
          <div className="w-full max-w-lg bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[22px] p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-[var(--sf-pop)]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[var(--sf-fg)]">
                {editing ? 'Modifier le fournisseur' : 'Nouveau fournisseur'}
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
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Nom du contact *
                  </label>
                  <input
                    {...register('name')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                  />
                  {errors.name && (
                    <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.name.message}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Entreprise (facultatif)
                  </label>
                  <input
                    {...register('companyName')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Téléphone *
                  </label>
                  <input
                    {...register('phone')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                  />
                  {errors.phone && (
                    <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.phone.message}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    E-mail (facultatif)
                  </label>
                  <input
                    {...register('email')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                  />
                  {errors.email && (
                    <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.email.message}</p>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Adresse
                </label>
                <input
                  {...register('address')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">Notes</label>
                <textarea
                  rows={2}
                  {...register('notes')}
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)]"
                />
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
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

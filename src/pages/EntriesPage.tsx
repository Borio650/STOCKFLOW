import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowDownLeft, CheckCircle2, Package } from 'lucide-react';
import { z } from 'zod';
import {
  formatDateTimeLocal,
  formatMoney,
  formatQuantity,
  getTodayInputDate,
} from '../lib/format.ts';
import { stockEntrySchema } from '../lib/validation.ts';
import { recordStockEntry } from '../services/firestoreService.ts';
import { EmptyState } from '../components/ui/DesignPrimitives.tsx';
import { MotionCard, RiseTitle } from '../components/ui/MotionPrimitives.tsx';
import type {
  AppPage,
  Business,
  BusinessMember,
  Product,
  StockMovement,
  Supplier,
} from '../types/stockflow.ts';

type EntryFormValues = z.infer<typeof stockEntrySchema>;

interface EntriesProps {
  business: Business;
  member: BusinessMember;
  products: Product[];
  suppliers: Supplier[];
  movements: StockMovement[];
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export const EntriesPage: React.FC<EntriesProps> = ({
  business,
  member,
  products,
  suppliers,
  movements,
  onRefresh,
  onNavigate,
}) => {
  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);
  const activeSuppliers = useMemo(() => suppliers.filter((s) => !s.isArchived), [suppliers]);

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<EntryFormValues>({
    resolver: zodResolver(stockEntrySchema) as never,
    defaultValues: {
      productId: activeProducts[0]?.id ?? '',
      quantity: 1,
      unitCost: activeProducts[0]?.purchasePrice ?? 0,
      supplierId: '',
      occurredAt: getTodayInputDate(),
      reference: '',
      notes: '',
    },
  });

  const selectedProductId = watch('productId');
  const selectedProduct = activeProducts.find((p) => p.id === selectedProductId);

  useEffect(() => {
    if (activeProducts.length === 0) return;
    if (!selectedProductId || !activeProducts.some((p) => p.id === selectedProductId)) {
      setValue('productId', activeProducts[0].id);
      setValue('unitCost', activeProducts[0].purchasePrice);
    }
  }, [activeProducts, selectedProductId, setValue]);

  const handleProductChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    setValue('productId', id);
    const found = activeProducts.find((p) => p.id === id);
    if (found) {
      setValue('unitCost', found.purchasePrice);
    }
  };

  const onSubmit = async (values: EntryFormValues) => {
    setSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const supplier = activeSuppliers.find((s) => s.id === values.supplierId);
      await recordStockEntry(
        business.id,
        { uid: member.uid, fullName: member.fullName },
        {
          productId: values.productId,
          quantity: Number(values.quantity),
          unitCost: Number(values.unitCost),
          supplierId: supplier?.id,
          supplierName: supplier?.name,
          occurredAt: values.occurredAt,
          reference: values.reference,
          notes: values.notes,
        }
      );
      setSuccessMsg(
        `Entrée enregistrée : +${values.quantity} ${selectedProduct?.unit ?? ''} sur « ${
          selectedProduct?.name ?? ''
        } ». Stock mis à jour.`
      );
      reset({
        productId: values.productId,
        quantity: 1,
        unitCost: Number(values.unitCost),
        supplierId: '',
        occurredAt: getTodayInputDate(),
        reference: '',
        notes: '',
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setSubmitting(false);
    }
  };

  const recentEntries = useMemo(
    () => movements.filter((m) => m.movementType === 'IN').slice(0, 10),
    [movements]
  );

  if (activeProducts.length === 0) {
    return (
      <EmptyState
        icon={<Package className="w-5 h-5" />}
        title="Aucun produit actif"
        description="Créez d'abord au moins un produit dans le catalogue avant d'enregistrer une entrée de marchandise."
        actionLabel="Aller aux produits"
        onAction={() => onNavigate('products')}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <RiseTitle text="Entrées de stock" />
        <p className="mt-1 text-sm text-[var(--sf-fg-muted)]">
          Enregistrez les réceptions et approvisionnements fournisseurs
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Formulaire d'entrée */}
        <MotionCard className="lg:col-span-5 space-y-5 h-fit">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#15966B]/15 text-[var(--sf-ok)] flex items-center justify-center">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[var(--sf-fg)]">
                Nouvelle réception
              </h2>
              <p className="text-xs text-[var(--sf-fg-muted)]">
                Augmentation immédiate du stock
              </p>
            </div>
          </div>

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#15966B]/10 border border-[#15966B]/25 text-xs text-[var(--sf-ok)]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-[#D94A4A]/10 border border-[#D94A4A]/25 text-xs text-[var(--sf-out)]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Produit *
              </label>
              <select
                {...register('productId', { onChange: handleProductChange })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
              >
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
              {selectedProduct && (
                <p className="mt-1 text-xs text-[var(--sf-fg-muted)] tabular-nums">
                  Stock actuel :{' '}
                  <strong className="text-[var(--sf-fg)]">
                    {formatQuantity(selectedProduct.quantityOnHand)} {selectedProduct.unit}
                  </strong>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Quantité reçue *
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  {...register('quantity')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm font-mono text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                />
                {errors.quantity && (
                  <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.quantity.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Prix d&apos;achat unitaire *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  {...register('unitCost')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm font-mono text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                />
                {errors.unitCost && (
                  <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.unitCost.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Fournisseur (facultatif)
                </label>
                <select
                  {...register('supplierId')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                >
                  <option value="">Aucun fournisseur</option>
                  {activeSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Date de réception *
                </label>
                <input
                  type="date"
                  {...register('occurredAt')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                />
                {errors.occurredAt && (
                  <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.occurredAt.message}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Numéro de bon / facture (facultatif)
              </label>
              <input
                {...register('reference')}
                placeholder="Ex. BL-2026-041"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm font-mono text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
              />
              {errors.reference && (
                <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.reference.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Commentaire
              </label>
              <textarea
                rows={2}
                {...register('notes')}
                placeholder="Observations sur la livraison..."
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
              />
              {errors.notes && (
                <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.notes.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="sf-primary sf-focus w-full py-2.5 px-5 rounded-full text-sm font-medium transition-opacity disabled:opacity-60 min-h-[44px]"
            >
              {submitting ? 'Enregistrement...' : "Valider l'entrée en stock"}
            </button>
          </form>
        </MotionCard>

        {/* Dernières entrées */}
        <MotionCard className="lg:col-span-7 !p-0 overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-[var(--sf-border)]">
            <h3 className="font-display text-base font-bold text-[var(--sf-fg)]">
              Dernières réceptions enregistrées
            </h3>
          </div>
          {recentEntries.length === 0 ? (
            <p className="p-6 text-sm text-[var(--sf-fg-muted)]">
              Aucune entrée enregistrée pour le moment.
            </p>
          ) : (
            <div className="divide-y divide-[var(--sf-border-soft)]">
              {recentEntries.map((m) => (
                <div key={m.id} className="p-4 sm:px-5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--sf-fg)] truncate">
                      {m.productName}
                    </p>
                    <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5">
                      {m.supplierName ? `${m.supplierName} · ` : ''}
                      {m.reference ? `Réf. ${m.reference} · ` : ''}
                      {formatDateTimeLocal(m.createdAt)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <p className="text-sm font-semibold text-[var(--sf-ok)]">
                      +{formatQuantity(m.quantity)}
                    </p>
                    <p className="text-xs text-[var(--sf-fg-muted)]">
                      {m.unitCost !== undefined
                        ? `${formatMoney(m.unitCost, business.currency)} / u.`
                        : `Stock ${formatQuantity(m.newQuantity)}`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </MotionCard>
      </div>
    </div>
  );
};

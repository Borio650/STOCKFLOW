import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowUpRight, CheckCircle2, Package } from 'lucide-react';
import { z } from 'zod';
import {
  formatDateTimeLocal,
  formatQuantity,
  getTodayInputDate,
} from '../lib/format.ts';
import { stockExitSchema } from '../lib/validation.ts';
import { recordStockExit } from '../services/firestoreService.ts';
import { EmptyState } from '../components/ui/DesignPrimitives.tsx';
import { MotionCard, RiseTitle } from '../components/ui/MotionPrimitives.tsx';
import {
  OUT_REASONS,
  type AppPage,
  type Business,
  type BusinessMember,
  type OutReason,
  type Product,
  type StockMovement,
} from '../types/stockflow.ts';

type ExitFormValues = z.infer<typeof stockExitSchema>;

interface ExitsProps {
  business: Business;
  member: BusinessMember;
  products: Product[];
  movements: StockMovement[];
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export const ExitsPage: React.FC<ExitsProps> = ({
  business,
  member,
  products,
  movements,
  onRefresh,
  onNavigate,
}) => {
  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);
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
  } = useForm<ExitFormValues>({
    resolver: zodResolver(stockExitSchema) as never,
    defaultValues: {
      productId: activeProducts[0]?.id ?? '',
      quantity: 1,
      reason: 'Vente',
      occurredAt: getTodayInputDate(),
      notes: '',
    },
  });

  const selectedProductId = watch('productId');
  const requestedQty = Number(watch('quantity') || 0);
  const selectedProduct = activeProducts.find((p) => p.id === selectedProductId);
  const exceedsStock = selectedProduct ? requestedQty > selectedProduct.quantityOnHand : false;

  useEffect(() => {
    if (activeProducts.length === 0) return;
    if (!selectedProductId || !activeProducts.some((p) => p.id === selectedProductId)) {
      setValue('productId', activeProducts[0].id);
    }
  }, [activeProducts, selectedProductId, setValue]);

  const onSubmit = async (values: ExitFormValues) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (selectedProduct && Number(values.quantity) > selectedProduct.quantityOnHand) {
      setErrorMsg(
        `Sortie refusée : vous demandez ${values.quantity} ${selectedProduct.unit}, mais il ne reste que ${selectedProduct.quantityOnHand} ${selectedProduct.unit} en stock.`
      );
      return;
    }

    setSubmitting(true);
    try {
      await recordStockExit(
        business.id,
        { uid: member.uid, fullName: member.fullName },
        {
          productId: values.productId,
          quantity: Number(values.quantity),
          reason: values.reason as OutReason,
          occurredAt: values.occurredAt,
          notes: values.notes,
        }
      );
      setSuccessMsg(
        `Sortie enregistrée (${values.reason}) : -${values.quantity} ${
          selectedProduct?.unit ?? ''
        } sur « ${selectedProduct?.name ?? ''} ».`
      );
      reset({
        productId: values.productId,
        quantity: 1,
        reason: values.reason,
        occurredAt: getTodayInputDate(),
        notes: '',
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setSubmitting(false);
    }
  };

  const recentExits = useMemo(
    () => movements.filter((m) => m.movementType === 'OUT').slice(0, 10),
    [movements]
  );

  if (activeProducts.length === 0) {
    return (
      <EmptyState
        icon={<Package className="w-5 h-5" />}
        title="Aucun produit actif"
        description="Ajoutez d'abord des produits avant d'enregistrer des sorties de stock."
        actionLabel="Aller aux produits"
        onAction={() => onNavigate('products')}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <RiseTitle text="Sorties de stock" />
        <p className="mt-1 text-sm text-[var(--sf-fg-muted)]">
          Ventes, retraits ou pertes avec contrôle anti-stock négatif
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <MotionCard className="lg:col-span-5 space-y-5 h-fit">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#D94A4A]/15 text-[var(--sf-out)] flex items-center justify-center">
              <ArrowUpRight className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[var(--sf-fg)]">
                Nouvelle sortie
              </h2>
              <p className="text-xs text-[var(--sf-fg-muted)]">
                Vérification stricte du stock disponible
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
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#D94A4A]/10 border border-[#D94A4A]/25 text-xs text-[var(--sf-out)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Produit *
              </label>
              <select
                {...register('productId')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
              >
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — Dispo : {formatQuantity(p.quantityOnHand)} {p.unit}
                  </option>
                ))}
              </select>
              {selectedProduct && (
                <p
                  className={`mt-1 text-xs tabular-nums ${
                    selectedProduct.quantityOnHand <= 0
                      ? 'text-[var(--sf-out)] font-medium'
                      : 'text-[var(--sf-fg-muted)]'
                  }`}
                >
                  Stock disponible :{' '}
                  <strong className="text-[var(--sf-fg)]">
                    {formatQuantity(selectedProduct.quantityOnHand)} {selectedProduct.unit}
                  </strong>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Quantité *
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
                {exceedsStock && (
                  <p className="mt-1 text-xs text-[var(--sf-out)]">
                    Supérieure au stock disponible (
                    {formatQuantity(selectedProduct?.quantityOnHand ?? 0)}).
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Motif *
                </label>
                <select
                  {...register('reason')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                >
                  {OUT_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">Date *</label>
              <input
                type="date"
                {...register('occurredAt')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
              />
              {errors.occurredAt && (
                <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.occurredAt.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                Commentaire (facultatif)
              </label>
              <textarea
                rows={2}
                {...register('notes')}
                placeholder="Client, numéro de ticket ou précision..."
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
              />
              {errors.notes && (
                <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.notes.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || exceedsStock || (selectedProduct?.quantityOnHand ?? 0) <= 0}
              className="sf-primary sf-focus w-full py-2.5 px-5 rounded-full text-sm font-medium transition-opacity disabled:opacity-50 min-h-[44px]"
            >
              {submitting ? 'Validation...' : 'Valider la sortie de stock'}
            </button>
          </form>
        </MotionCard>

        <MotionCard className="lg:col-span-7 !p-0 overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-[var(--sf-border)]">
            <h3 className="font-display text-base font-bold text-[var(--sf-fg)]">
              Dernières sorties enregistrées
            </h3>
          </div>
          {recentExits.length === 0 ? (
            <p className="p-6 text-sm text-[var(--sf-fg-muted)]">
              Aucune sortie enregistrée pour le moment.
            </p>
          ) : (
            <div className="divide-y divide-[var(--sf-border-soft)]">
              {recentExits.map((m) => (
                <div key={m.id} className="p-4 sm:px-5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--sf-fg)] truncate">
                      {m.productName}
                    </p>
                    <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5">
                      {m.reason ?? 'Sortie'} · {m.userName} · {formatDateTimeLocal(m.createdAt)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <p className="text-sm font-semibold text-[var(--sf-out)]">
                      -{formatQuantity(m.quantity)}
                    </p>
                    <p className="text-xs text-[var(--sf-fg-muted)]">
                      Reste : {formatQuantity(m.newQuantity)}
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

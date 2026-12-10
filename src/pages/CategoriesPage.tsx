import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, Edit3, FolderTree, Plus, Trash2, X } from 'lucide-react';
import { z } from 'zod';
import { canMemberPerform, isCategoryUsedByProducts } from '../lib/stockMath.ts';
import { categorySchema } from '../lib/validation.ts';
import { createCategory, deleteCategory, updateCategory } from '../services/firestoreService.ts';
import { ConfirmModal, EmptyState } from '../components/ui/DesignPrimitives.tsx';
import { MagneticButton, MotionCard, RiseTitle } from '../components/ui/MotionPrimitives.tsx';
import type { Business, BusinessMember, Category, Product } from '../types/stockflow.ts';

type CategoryForm = z.infer<typeof categorySchema>;

interface CategoriesProps {
  business: Business;
  member: BusinessMember;
  categories: Category[];
  products: Product[];
  searchQuery?: string;
  onRefresh: () => Promise<void>;
}

export const CategoriesPage: React.FC<CategoriesProps> = ({
  business,
  member,
  categories,
  products,
  searchQuery = '',
  onRefresh,
}) => {
  const canManage = canMemberPerform(member, 'PRODUCTS');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [viewingCategoryId, setViewingCategoryId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const viewingProductsFor = useMemo(
    () => (viewingCategoryId ? categories.find((c) => c.id === viewingCategoryId) ?? null : null),
    [viewingCategoryId, categories]
  );

  const visibleCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.description && c.description.toLowerCase().includes(q))
    );
  }, [categories, searchQuery]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CategoryForm>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', description: '' },
  });

  const openCreate = () => {
    setEditing(null);
    setModalError(null);
    setErrorMsg(null);
    reset({ name: '', description: '' });
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setModalError(null);
    setErrorMsg(null);
    reset({ name: cat.name, description: cat.description ?? '' });
    setModalOpen(true);
  };

  const onSubmit = async (values: CategoryForm) => {
    setSaving(true);
    setModalError(null);
    try {
      if (editing) {
        await updateCategory(business.id, editing.id, {
          name: values.name,
          description: values.description,
          isArchived: editing.isArchived,
        });
        setFeedback(`Catégorie « ${values.name} » mise à jour.`);
      } else {
        await createCategory(
          business.id,
          { uid: member.uid, fullName: member.fullName },
          values
        );
        setFeedback(`Catégorie « ${values.name} » créée.`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (cat: Category) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateCategory(business.id, cat.id, {
        name: cat.name,
        description: cat.description,
        isArchived: !cat.isArchived,
      });
      setFeedback(
        cat.isArchived ? `Catégorie « ${cat.name} » restaurée.` : `Catégorie « ${cat.name} » archivée.`
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la modification.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (isCategoryUsedByProducts(deleteTarget.id, products)) {
      setErrorMsg(
        `Suppression impossible : la catégorie « ${deleteTarget.name} » est utilisée par des produits. Archivez-la plutôt.`
      );
      setDeleteTarget(null);
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await deleteCategory(
        business.id,
        deleteTarget.id,
        { uid: member.uid, fullName: member.fullName },
        deleteTarget.name
      );
      setFeedback(`Catégorie « ${deleteTarget.name} » supprimée.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      setDeleteTarget(null);
      setErrorMsg(err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <RiseTitle text="Catégories" />
          <p className="mt-1 text-sm text-[var(--sf-fg-muted)] tabular-nums">
            {visibleCategories.length} catégorie{visibleCategories.length > 1 ? 's' : ''}
          </p>
        </div>
        {canManage && (
          <MagneticButton className="sf-primary" onClick={openCreate}>
            <Plus className="w-4 h-4" />
            Ajouter une catégorie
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

      {visibleCategories.length === 0 ? (
        <EmptyState
          icon={<FolderTree className="w-5 h-5" />}
          title="Aucune catégorie trouvée"
          description="Organisez vos marchandises par rayons ou familles (Boissons, Alimentation, Quincaillerie...)."
          actionLabel={canManage ? 'Créer une catégorie' : undefined}
          onAction={canManage ? openCreate : undefined}
        />
      ) : (
        <MotionCard className="!p-0 overflow-hidden divide-y divide-[var(--sf-border-soft)]">
          {visibleCategories.map((cat) => {
            const linkedProducts = products.filter((p) => p.categoryId === cat.id);
            const used = linkedProducts.length > 0;
            return (
              <div
                key={cat.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <h3
                      className={`font-medium text-sm ${
                        cat.isArchived
                          ? 'text-[var(--sf-fg-muted)] line-through'
                          : 'text-[var(--sf-fg)]'
                      }`}
                    >
                      {cat.name}
                    </h3>
                    {cat.isArchived && (
                      <span className="text-[11px] text-[var(--sf-fg-muted)]">· Archivée</span>
                    )}
                  </div>
                  {cat.description && (
                    <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5">{cat.description}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewingCategoryId(cat.id)}
                    className="mt-1.5 text-xs font-medium text-[var(--sf-mark)] hover:underline tabular-nums"
                  >
                    {linkedProducts.length} produit{linkedProducts.length > 1 ? 's' : ''} associé
                    {linkedProducts.length > 1 ? 's' : ''}
                  </button>
                </div>

                {canManage && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(cat)}
                      className="sf-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium min-h-[38px]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Modifier
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleToggleArchive(cat)}
                      className="sf-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-[var(--sf-fg-muted)] min-h-[38px]"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      {cat.isArchived ? 'Restaurer' : 'Archiver'}
                    </button>
                    {member.role === 'OWNER' && !used && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(cat)}
                        className="p-2 rounded-full border border-[var(--sf-border)] text-[var(--sf-out)] hover:bg-[#D94A4A]/10 min-h-[38px] min-w-[38px] flex items-center justify-center"
                        title="Supprimer définitivement"
                        aria-label={`Supprimer ${cat.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </MotionCard>
      )}

      {/* Modale produits associés */}
      {viewingProductsFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E1A]/55 p-4">
          <div className="w-full max-w-md bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[22px] p-6 space-y-4 shadow-[var(--sf-pop)]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[var(--sf-fg)]">
                Produits — {viewingProductsFor.name}
              </h3>
              <button
                type="button"
                onClick={() => setViewingCategoryId(null)}
                className="p-1.5 rounded-full text-[var(--sf-fg-muted)] hover:bg-[var(--sf-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--sf-border-soft)]">
              {products.filter((p) => p.categoryId === viewingProductsFor.id).length === 0 ? (
                <p className="text-sm text-[var(--sf-fg-muted)] py-4">
                  Aucun produit n&apos;est rattaché à cette catégorie.
                </p>
              ) : (
                products
                  .filter((p) => p.categoryId === viewingProductsFor.id)
                  .map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-medium text-[var(--sf-fg)]">{p.name}</p>
                        <p className="text-xs font-mono text-[var(--sf-fg-muted)]">{p.sku}</p>
                      </div>
                      <span className="font-mono text-xs tabular-nums text-[var(--sf-fg)]">
                        {p.quantityOnHand} {p.unit}
                      </span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modale création/édition */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E1A]/55 p-4">
          <div className="w-full max-w-md bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[22px] p-6 space-y-4 shadow-[var(--sf-pop)]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[var(--sf-fg)]">
                {editing ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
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
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">Nom *</label>
                <input
                  {...register('name')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                  placeholder="Ex. Boissons"
                />
                {errors.name && (
                  <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.name.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  {...register('description')}
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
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

      <ConfirmModal
        open={!!deleteTarget}
        title={`Supprimer « ${deleteTarget?.name} » ?`}
        description="Cette catégorie ne contient aucun produit et sera définitivement supprimée."
        confirmLabel="Supprimer"
        danger
        loading={saving}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

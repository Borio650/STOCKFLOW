import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Package,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { z } from 'zod';
import {
  formatDateTimeLocal,
  formatMoney,
  formatQuantity,
} from '../lib/format.ts';
import { canMemberPerform, getStockStatus } from '../lib/stockMath.ts';
import { productSchema } from '../lib/validation.ts';
import {
  createProductWithOpeningStock,
  updateProductDetails,
} from '../services/firestoreService.ts';
import {
  ConfirmModal,
  EmptyState,
  MovementTypeLabel,
  ProductThumbnail,
  StockStatusText,
} from '../components/ui/DesignPrimitives.tsx';
import {
  MagneticButton,
  MotionCard,
  RiseTitle,
} from '../components/ui/MotionPrimitives.tsx';
import {
  PRODUCT_UNITS,
  type Business,
  type BusinessMember,
  type Category,
  type Product,
  type ProductUnit,
  type StockMovement,
} from '../types/stockflow.ts';

type ProductFormValues = z.infer<typeof productSchema>;

interface ProductsProps {
  business: Business;
  member: BusinessMember;
  products: Product[];
  categories: Category[];
  movements: StockMovement[];
  searchQuery?: string;
  initialCreateOpen?: boolean;
  onConsumeInitialCreate?: () => void;
  onRefresh: () => Promise<void>;
  onGoToCategories: () => void;
}

const PAGE_SIZE = 12;

export const ProductsPage: React.FC<ProductsProps> = ({
  business,
  member,
  products,
  categories,
  movements,
  searchQuery = '',
  initialCreateOpen = false,
  onConsumeInitialCreate,
  onRefresh,
  onGoToCategories,
}) => {
  const canManage = canMemberPerform(member, 'PRODUCTS');
  const activeCategories = categories.filter((c) => !c.isArchived);
  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'ARCHIVED'
  >('ALL');
  const [sortBy, setSortBy] = useState<'name_asc' | 'qty_asc' | 'qty_desc' | 'price_desc'>(
    'name_asc'
  );
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(initialCreateOpen);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedProduct = useMemo(
    () => (selectedProductId ? products.find((p) => p.id === selectedProductId) ?? null : null),
    [selectedProductId, products]
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema) as never,
    defaultValues: {
      name: '',
      sku: '',
      barcode: '',
      categoryId: activeCategories[0]?.id ?? '',
      imageUrl: '',
      description: '',
      unit: 'Pièce',
      purchasePrice: 0,
      sellingPrice: '',
      minimumStock: 5,
      initialQuantity: 0,
    },
  });

  const selectedCategoryId = watch('categoryId');

  useEffect(() => {
    if (initialCreateOpen) {
      onConsumeInitialCreate?.();
    }
  }, [initialCreateOpen, onConsumeInitialCreate]);

  useEffect(() => {
    if (
      !editingProduct &&
      activeCategories.length > 0 &&
      (!selectedCategoryId || !activeCategories.some((c) => c.id === selectedCategoryId))
    ) {
      setValue('categoryId', activeCategories[0].id);
    }
  }, [editingProduct, activeCategories, selectedCategoryId, setValue]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormError(null);
    setPageError(null);
    reset({
      name: '',
      sku: '',
      barcode: '',
      categoryId: activeCategories[0]?.id ?? '',
      imageUrl: '',
      description: '',
      unit: 'Pièce',
      purchasePrice: 0,
      sellingPrice: '',
      minimumStock: 5,
      initialQuantity: 0,
    });
    setModalOpen(true);
    onConsumeInitialCreate?.();
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setFormError(null);
    setPageError(null);
    reset({
      name: product.name,
      sku: product.sku,
      barcode: product.barcode ?? '',
      categoryId: product.categoryId,
      imageUrl: product.imageUrl ?? '',
      description: product.description ?? '',
      unit: product.unit,
      purchasePrice: product.purchasePrice,
      sellingPrice: product.sellingPrice !== undefined ? product.sellingPrice : '',
      minimumStock: product.minimumStock,
      initialQuantity: product.quantityOnHand,
    });
    setModalOpen(true);
  };

  const filtered = useMemo(() => {
    const localQ = search.trim().toLowerCase();
    const globalQ = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        if (statusFilter === 'ARCHIVED') {
          if (p.isActive) return false;
        } else {
          if (!p.isActive) return false;
          if (statusFilter !== 'ALL') {
            if (getStockStatus(p.quantityOnHand, p.minimumStock) !== statusFilter) return false;
          }
        }
        if (categoryFilter !== 'ALL' && p.categoryId !== categoryFilter) return false;

        const matchesTerm = (term: string) =>
          p.name.toLowerCase().includes(term) ||
          p.sku.toLowerCase().includes(term) ||
          (p.barcode ? p.barcode.toLowerCase().includes(term) : false);

        if (localQ && !matchesTerm(localQ)) return false;
        if (globalQ && !matchesTerm(globalQ)) return false;
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'qty_asc':
            return a.quantityOnHand - b.quantityOnHand;
          case 'qty_desc':
            return b.quantityOnHand - a.quantityOnHand;
          case 'price_desc':
            return b.purchasePrice - a.purchasePrice;
          default:
            return a.name.localeCompare(b.name, 'fr');
        }
      });
  }, [products, search, searchQuery, categoryFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const onSubmit = async (values: ProductFormValues) => {
    setSaving(true);
    setFormError(null);
    try {
      const normalizedSku = values.sku.trim().toUpperCase();
      const duplicateSku = products.some(
        (p) => p.sku.toUpperCase() === normalizedSku && p.id !== editingProduct?.id
      );
      if (duplicateSku) {
        setFormError(`La référence « ${normalizedSku} » est déjà utilisée par un autre produit.`);
        setSaving(false);
        return;
      }

      const sellingNum =
        values.sellingPrice === '' || values.sellingPrice === undefined
          ? undefined
          : Number(values.sellingPrice);

      if (editingProduct) {
        await updateProductDetails(
          business.id,
          editingProduct.id,
          { uid: member.uid, fullName: member.fullName },
          {
            name: values.name,
            sku: normalizedSku,
            barcode: values.barcode,
            categoryId: values.categoryId,
            imageUrl: values.imageUrl,
            description: values.description,
            unit: values.unit as ProductUnit,
            purchasePrice: Number(values.purchasePrice),
            sellingPrice: sellingNum,
            minimumStock: Number(values.minimumStock),
            isActive: editingProduct.isActive,
          }
        );
        setFeedback(`Produit « ${values.name} » mis à jour.`);
      } else {
        await createProductWithOpeningStock(
          business.id,
          { uid: member.uid, fullName: member.fullName },
          {
            name: values.name,
            sku: normalizedSku,
            barcode: values.barcode,
            categoryId: values.categoryId,
            imageUrl: values.imageUrl,
            description: values.description,
            unit: values.unit as ProductUnit,
            purchasePrice: Number(values.purchasePrice),
            sellingPrice: sellingNum,
            minimumStock: Number(values.minimumStock),
            initialQuantity: Number(values.initialQuantity),
          }
        );
        setFeedback(
          Number(values.initialQuantity) > 0
            ? `Produit « ${values.name} » créé avec mouvement d'ouverture de ${values.initialQuantity} ${values.unit}.`
            : `Produit « ${values.name} » créé.`
        );
      }

      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Impossible de sauvegarder le produit.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setSaving(true);
    setPageError(null);
    try {
      await updateProductDetails(
        business.id,
        archiveTarget.id,
        { uid: member.uid, fullName: member.fullName },
        {
          name: archiveTarget.name,
          sku: archiveTarget.sku,
          barcode: archiveTarget.barcode,
          categoryId: archiveTarget.categoryId,
          imageUrl: archiveTarget.imageUrl,
          description: archiveTarget.description,
          unit: archiveTarget.unit,
          purchasePrice: archiveTarget.purchasePrice,
          sellingPrice: archiveTarget.sellingPrice,
          minimumStock: archiveTarget.minimumStock,
          isActive: !archiveTarget.isActive,
        }
      );
      setFeedback(
        archiveTarget.isActive
          ? `Produit « ${archiveTarget.name} » archivé.`
          : `Produit « ${archiveTarget.name} » réactivé.`
      );
      setArchiveTarget(null);
      await onRefresh();
    } catch (err) {
      setArchiveTarget(null);
      setPageError(err instanceof Error ? err.message : 'Erreur lors du changement de statut.');
    } finally {
      setSaving(false);
    }
  };

  const productMovements = useMemo(() => {
    if (!selectedProduct) return [];
    return movements.filter((m) => m.productId === selectedProduct.id).slice(0, 15);
  }, [selectedProduct, movements]);

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <RiseTitle text="Produits" />
          <p className="mt-1 text-sm text-[var(--sf-fg-muted)] tabular-nums">
            {filtered.length} produit{filtered.length > 1 ? 's' : ''} affiché
            {filtered.length > 1 ? 's' : ''}
          </p>
        </div>
        {canManage && (
          <MagneticButton
            className="sf-primary"
            onClick={() => {
              if (activeCategories.length === 0) {
                onGoToCategories();
                return;
              }
              openCreateModal();
            }}
          >
            <Plus className="w-4 h-4" />
            {activeCategories.length === 0 ? "Créer d'abord une catégorie" : 'Ajouter un produit'}
          </MagneticButton>
        )}
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-[#15966B]/10 border border-[#15966B]/25 text-xs text-[var(--sf-ok)] flex items-center justify-between gap-3">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[var(--sf-ok)] hover:opacity-75"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {pageError && (
        <div className="p-3.5 rounded-2xl bg-[#D94A4A]/10 border border-[#D94A4A]/25 text-xs text-[var(--sf-out)] flex items-center justify-between gap-3">
          <span>{pageError}</span>
          <button
            type="button"
            onClick={() => setPageError(null)}
            className="text-[var(--sf-out)] hover:opacity-75"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Recherche & filtres */}
      <MotionCard className="grid grid-cols-1 md:grid-cols-12 gap-3 !p-4">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-[var(--sf-fg-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filtrer par nom, SKU ou code-barres..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-full border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] placeholder:text-[var(--sf-faint)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30 focus:border-[#3267D6]"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrer par catégorie"
            className="w-full px-3.5 py-2.5 rounded-full border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
          >
            <option value="ALL">Toutes les catégories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter);
              setPage(1);
            }}
            aria-label="Filtrer par état du stock"
            className="w-full px-3.5 py-2.5 rounded-full border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
          >
            <option value="ALL">Tous les états</option>
            <option value="IN_STOCK">Disponible</option>
            <option value="LOW_STOCK">Stock faible</option>
            <option value="OUT_OF_STOCK">Rupture</option>
            <option value="ARCHIVED">Archivés</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Trier les produits"
            className="w-full px-3.5 py-2.5 rounded-full border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
          >
            <option value="name_asc">Nom (A → Z)</option>
            <option value="qty_asc">Stock croissant</option>
            <option value="qty_desc">Stock décroissant</option>
            <option value="price_desc">Prix d&apos;achat</option>
          </select>
        </div>
      </MotionCard>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="w-5 h-5" />}
          title="Aucun produit trouvé"
          description={
            products.length === 0
              ? 'Commencez par créer une catégorie puis ajoutez votre premier article.'
              : 'Aucun produit ne correspond à vos critères de recherche actuels.'
          }
          actionLabel={
            products.length === 0 && canManage
              ? activeCategories.length === 0
                ? 'Créer une catégorie'
                : 'Ajouter un produit'
              : undefined
          }
          onAction={
            products.length === 0 && canManage
              ? () => (activeCategories.length === 0 ? onGoToCategories() : openCreateModal())
              : undefined
          }
        />
      ) : (
        <MotionCard className="!p-0 overflow-hidden">
          {/* Tableau Desktop */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--sf-border)] bg-[var(--sf-muted)] text-[11px] font-medium text-[var(--sf-fg-muted)]">
                  <th className="py-3.5 px-5">Produit</th>
                  <th className="py-3.5 px-3">Référence</th>
                  <th className="py-3.5 px-3">Catégorie</th>
                  <th className="py-3.5 px-3 text-right">Disponible</th>
                  <th className="py-3.5 px-3 text-right">Prix d&apos;achat</th>
                  <th className="py-3.5 px-3 text-right">Prix de vente</th>
                  <th className="py-3.5 px-3">État du stock</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-soft)] text-sm">
                {paginated.map((p) => {
                  const status = getStockStatus(p.quantityOnHand, p.minimumStock);
                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-[var(--sf-soft)]/35 transition-colors ${
                        business.compactTables ? 'h-11' : 'h-14'
                      }`}
                    >
                      <td className="py-2.5 px-5">
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductThumbnail src={p.imageUrl} name={p.name} />
                          <span className="font-medium text-[var(--sf-fg)] truncate max-w-[210px]">
                            {p.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-[var(--sf-fg-muted)]">
                        {p.sku}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[var(--sf-fg-muted)]">
                        {categoryNameMap.get(p.categoryId) ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[var(--sf-fg)]">
                        {formatQuantity(p.quantityOnHand)}{' '}
                        <span className="text-xs font-sans text-[var(--sf-fg-muted)]">{p.unit}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--sf-fg)]">
                        {formatMoney(p.purchasePrice, business.currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--sf-fg-muted)]">
                        {p.sellingPrice !== undefined
                          ? formatMoney(p.sellingPrice, business.currency)
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <StockStatusText status={status} />
                      </td>
                      <td className="py-2.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedProductId(p.id)}
                            className="p-2 rounded-full text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)] hover:bg-[var(--sf-muted)]"
                            title="Consulter la fiche"
                            aria-label={`Consulter ${p.name}`}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="p-2 rounded-full text-[var(--sf-fg-muted)] hover:text-[var(--sf-mark)] hover:bg-[var(--sf-muted)]"
                                title="Modifier"
                                aria-label={`Modifier ${p.name}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setArchiveTarget(p)}
                                className="p-2 rounded-full text-[var(--sf-fg-muted)] hover:text-[var(--sf-out)] hover:bg-[var(--sf-muted)]"
                                title={p.isActive ? 'Archiver' : 'Réactiver'}
                                aria-label={p.isActive ? `Archiver ${p.name}` : `Réactiver ${p.name}`}
                              >
                                <Archive className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Liste cartes Mobile & Tablette */}
          <div className="lg:hidden divide-y divide-[var(--sf-border-soft)]">
            {paginated.map((p) => {
              const status = getStockStatus(p.quantityOnHand, p.minimumStock);
              return (
                <div key={p.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductThumbnail src={p.imageUrl} name={p.name} size="md" />
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--sf-fg)] truncate">{p.name}</p>
                        <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5">
                          <span className="font-mono">{p.sku}</span> ·{' '}
                          {categoryNameMap.get(p.categoryId) ?? 'Sans catégorie'}
                        </p>
                      </div>
                    </div>
                    <StockStatusText status={status} />
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <div className="space-y-0.5">
                      <span className="text-[var(--sf-fg-muted)]">Stock : </span>
                      <strong className="font-mono tabular-nums text-[var(--sf-fg)]">
                        {formatQuantity(p.quantityOnHand)} {p.unit}
                      </strong>
                      <span className="text-[var(--sf-fg-muted)]"> · Achat : </span>
                      <span className="font-mono tabular-nums text-[var(--sf-fg)]">
                        {formatMoney(p.purchasePrice, business.currency)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedProductId(p.id)}
                        className="sf-ghost px-3 py-1.5 rounded-full text-xs font-medium min-h-[36px]"
                      >
                        Fiche
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="sf-ghost px-3 py-1.5 rounded-full text-xs font-medium text-[var(--sf-mark)] min-h-[36px]"
                        >
                          Modifier
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-5 py-3.5 border-t border-[var(--sf-border)] flex items-center justify-between text-xs text-[var(--sf-fg-muted)]">
              <span>
                Page {safePage} sur {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-2 rounded-full border border-[var(--sf-border)] disabled:opacity-40 hover:bg-[var(--sf-muted)]"
                  aria-label="Page précédente"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-2 rounded-full border border-[var(--sf-border)] disabled:opacity-40 hover:bg-[var(--sf-muted)]"
                  aria-label="Page suivante"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </MotionCard>
      )}

      {/* Tiroir fiche produit */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#080E1A]/50 backdrop-blur-[2px]">
          <div className="w-full max-w-lg bg-[var(--sf-card)] h-full overflow-y-auto p-6 space-y-6 border-l border-[var(--sf-border)] shadow-[var(--sf-pop)]">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <ProductThumbnail
                  src={selectedProduct.imageUrl}
                  name={selectedProduct.name}
                  size="lg"
                />
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-[var(--sf-fg)] truncate">
                    {selectedProduct.name}
                  </h3>
                  <p className="text-xs font-mono text-[var(--sf-fg-muted)] mt-0.5">
                    SKU : {selectedProduct.sku}
                    {selectedProduct.barcode ? ` · Code-barres : ${selectedProduct.barcode}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProductId(null)}
                className="p-2 rounded-full text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)] hover:bg-[var(--sf-muted)]"
                aria-label="Fermer la fiche"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-[var(--sf-muted)] border border-[var(--sf-border)] rounded-2xl p-4 text-sm">
              <div>
                <p className="text-xs text-[var(--sf-fg-muted)]">Quantité disponible</p>
                <p className="font-display text-xl font-bold text-[var(--sf-fg)] tabular-nums mt-0.5">
                  {formatQuantity(selectedProduct.quantityOnHand)} {selectedProduct.unit}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--sf-fg-muted)]">État</p>
                <div className="mt-1.5">
                  <StockStatusText
                    status={getStockStatus(
                      selectedProduct.quantityOnHand,
                      selectedProduct.minimumStock
                    )}
                  />
                </div>
              </div>
              <div>
                <p className="text-xs text-[var(--sf-fg-muted)]">Prix d&apos;achat</p>
                <p className="font-mono font-medium text-[var(--sf-fg)] tabular-nums mt-0.5">
                  {formatMoney(selectedProduct.purchasePrice, business.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--sf-fg-muted)]">Prix de vente</p>
                <p className="font-mono font-medium text-[var(--sf-fg)] tabular-nums mt-0.5">
                  {selectedProduct.sellingPrice !== undefined
                    ? formatMoney(selectedProduct.sellingPrice, business.currency)
                    : 'Non défini'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--sf-fg-muted)]">Catégorie</p>
                <p className="text-[var(--sf-fg)] font-medium mt-0.5">
                  {categoryNameMap.get(selectedProduct.categoryId) ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--sf-fg-muted)]">Seuil minimum</p>
                <p className="font-mono text-[var(--sf-fg)] tabular-nums mt-0.5">
                  {formatQuantity(selectedProduct.minimumStock)} {selectedProduct.unit}
                </p>
              </div>
            </div>

            {selectedProduct.description && (
              <div>
                <h4 className="text-xs font-medium text-[var(--sf-fg-muted)] mb-1">Description</h4>
                <p className="text-sm text-[var(--sf-fg)] leading-relaxed">
                  {selectedProduct.description}
                </p>
              </div>
            )}

            <div>
              <h4 className="text-xs font-medium text-[var(--sf-fg-muted)] mb-2">
                Derniers mouvements sur ce produit
              </h4>
              {productMovements.length === 0 ? (
                <p className="text-xs text-[var(--sf-fg-muted)]">Aucun mouvement enregistré.</p>
              ) : (
                <div className="divide-y divide-[var(--sf-border-soft)] border border-[var(--sf-border)] rounded-2xl">
                  {productMovements.map((m) => (
                    <div key={m.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <MovementTypeLabel type={m.movementType} />
                        <p className="text-[var(--sf-fg-muted)] mt-0.5">
                          {m.userName} · {formatDateTimeLocal(m.createdAt)}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p
                          className={
                            m.quantityDelta > 0
                              ? 'text-[var(--sf-ok)] font-semibold'
                              : m.quantityDelta < 0
                              ? 'text-[var(--sf-out)] font-semibold'
                              : 'text-[var(--sf-fg)]'
                          }
                        >
                          {m.quantityDelta > 0
                            ? `+${formatQuantity(m.quantityDelta)}`
                            : formatQuantity(m.quantityDelta)}
                        </p>
                        <p className="text-[var(--sf-fg-muted)]">
                          Stock : {formatQuantity(m.newQuantity)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modale Création / Édition */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E1A]/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[24px] max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-[var(--sf-pop)]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[var(--sf-fg)]">
                {editingProduct ? `Modifier : ${editingProduct.name}` : 'Nouveau produit'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-full text-[var(--sf-fg-muted)] hover:bg-[var(--sf-muted)]"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-[#D94A4A]/10 text-xs text-[var(--sf-out)]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Nom du produit *
                  </label>
                  <input
                    {...register('name')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                    placeholder="Ex. Riz parfumé 25 kg"
                  />
                  {errors.name && (
                    <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.name.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Référence unique (SKU) *
                  </label>
                  <input
                    {...register('sku')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm font-mono uppercase text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                    placeholder="Ex. RIZ-25KG"
                  />
                  {errors.sku && (
                    <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.sku.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Catégorie *
                  </label>
                  <select
                    {...register('categoryId')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                  >
                    {activeCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {errors.categoryId && (
                    <p className="mt-1 text-xs text-[var(--sf-out)]">
                      {errors.categoryId.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Unité de mesure *
                  </label>
                  <select
                    {...register('unit')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] text-sm bg-[var(--sf-input)] text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                  >
                    {PRODUCT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Prix d&apos;achat ({business.currency}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    {...register('purchasePrice')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm font-mono text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                  />
                  {errors.purchasePrice && (
                    <p className="mt-1 text-xs text-[var(--sf-out)]">
                      {errors.purchasePrice.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Prix de vente ({business.currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    {...register('sellingPrice')}
                    placeholder="Facultatif"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm font-mono text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Seuil minimum d&apos;alerte *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    {...register('minimumStock')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm font-mono text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                  />
                </div>

                {!editingProduct && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                      Quantité initiale (mouvement d&apos;ouverture) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      {...register('initialQuantity')}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm font-mono text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                    />
                    {errors.initialQuantity && (
                      <p className="mt-1 text-xs text-[var(--sf-out)]">
                        {errors.initialQuantity.message}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    Code-barres (facultatif)
                  </label>
                  <input
                    {...register('barcode')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm font-mono text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                    URL de l&apos;image (facultatif)
                  </label>
                  <input
                    {...register('imageUrl')}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                  />
                  {errors.imageUrl && (
                    <p className="mt-1 text-xs text-[var(--sf-out)]">{errors.imageUrl.message}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--sf-fg)] mb-1">
                  Description (facultative)
                </label>
                <textarea
                  rows={2}
                  {...register('description')}
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-input)] text-sm text-[var(--sf-fg)] focus:outline-none focus:ring-2 focus:ring-[#3267D6]/30"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--sf-border)]">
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
                  {saving
                    ? 'Enregistrement...'
                    : editingProduct
                    ? 'Enregistrer les modifications'
                    : 'Créer le produit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={!!archiveTarget}
        title={
          archiveTarget?.isActive
            ? `Archiver « ${archiveTarget.name} » ?`
            : `Réactiver « ${archiveTarget?.name} » ?`
        }
        description={
          archiveTarget?.isActive
            ? "Le produit ne s'affichera plus dans les opérations courantes, tout en conservant son historique."
            : 'Le produit redeviendra disponible dans le catalogue actif.'
        }
        confirmLabel={archiveTarget?.isActive ? 'Archiver' : 'Réactiver'}
        danger={archiveTarget?.isActive}
        loading={saving}
        onConfirm={handleConfirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
};

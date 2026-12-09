import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardCheck,
  Package,
  Plus,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  formatDateTimeLocal,
  formatMoney,
  formatQuantity,
} from '../lib/format.ts';
import {
  canMemberPerform,
  computeCategoryDistribution,
  computeDashboardMetrics,
  computeWeeklyMovementActivity,
  getStockStatus,
} from '../lib/stockMath.ts';
import {
  EmptyState,
  MovementTypeLabel,
  StockStatusText,
} from '../components/ui/DesignPrimitives.tsx';
import {
  fileV,
  MagneticButton,
  MotionCard,
  RiseTitle,
  SegmentedTabs,
  StatCard,
  StockHealthGauge,
  WeeklyActivityBars,
} from '../components/ui/MotionPrimitives.tsx';
import type {
  AppPage,
  Business,
  BusinessMember,
  Category,
  Product,
  StockMovement,
} from '../types/stockflow.ts';

interface DashboardProps {
  business: Business;
  member: BusinessMember;
  products: Product[];
  categories: Category[];
  movements: StockMovement[];
  loading: boolean;
  searchQuery?: string;
  onNavigate: (page: AppPage) => void;
  onQuickAddProduct: () => void;
}

export const DashboardPage: React.FC<DashboardProps> = ({
  business,
  member,
  products,
  categories,
  movements,
  loading,
  searchQuery = '',
  onNavigate,
  onQuickAddProduct,
}) => {
  const [rightTab, setRightTab] = useState<'alerts' | 'categories'>('alerts');

  const metrics = useMemo(() => computeDashboardMetrics(products), [products]);
  const distribution = useMemo(
    () => computeCategoryDistribution(products, categories),
    [products, categories]
  );
  const weeklyActivity = useMemo(
    () => computeWeeklyMovementActivity(movements),
    [movements]
  );

  const q = searchQuery.trim().toLowerCase();

  const alertProducts = useMemo(
    () =>
      products
        .filter((p) => {
          if (!p.isActive) return false;
          const s = getStockStatus(p.quantityOnHand, p.minimumStock);
          if (s !== 'OUT_OF_STOCK' && s !== 'LOW_STOCK') return false;
          if (!q) return true;
          return (
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => a.quantityOnHand - b.quantityOnHand)
        .slice(0, 6),
    [products, q]
  );

  const recentMovements = useMemo(
    () =>
      movements
        .filter((m) => {
          if (!q) return true;
          return (
            m.productName.toLowerCase().includes(q) ||
            m.productSku.toLowerCase().includes(q) ||
            m.userName.toLowerCase().includes(q)
          );
        })
        .slice(0, 6),
    [movements, q]
  );

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-12 w-64 rounded-2xl bg-[var(--sf-card)] border border-[var(--sf-border)]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-40 bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[20px]"
            />
          ))}
        </div>
        <div className="h-64 bg-[var(--sf-card)] border border-[var(--sf-border)] rounded-[20px]" />
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <RiseTitle text="Tableau de bord" />
            <motion.p variants={fileV} className="mt-1.5 text-sm text-[var(--sf-fg-muted)]">
              Bienvenue sur {business.name}. Ajoutez votre premier article pour démarrer le suivi.
            </motion.p>
          </div>
          {canMemberPerform(member, 'PRODUCTS') && (
            <MagneticButton className="sf-primary" onClick={onQuickAddProduct}>
              <Plus className="h-4 w-4" />
              Ajouter un produit
            </MagneticButton>
          )}
        </div>

        <EmptyState
          icon={<Package className="w-5 h-5" />}
          title="Aucun produit enregistré"
          description="Aucune marchandise n'est encore enregistrée dans votre base. Créez une catégorie puis ajoutez votre premier article avec son stock initial."
          actionLabel={
            canMemberPerform(member, 'PRODUCTS') ? 'Ajouter le premier produit' : undefined
          }
          onAction={canMemberPerform(member, 'PRODUCTS') ? onQuickAddProduct : undefined}
        />
      </div>
    );
  }

  const maxCategoryValue = Math.max(...distribution.map((d) => d.stockValue), 1);
  const totalAlerts = metrics.outOfStockCount + metrics.lowStockCount;

  return (
    <div className="space-y-5">
      {/* En-tête avec titre animé & boutons magnétiques */}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <RiseTitle text="Tableau de bord" />
          <motion.p variants={fileV} className="mt-1 text-sm text-[var(--sf-fg-muted)]">
            Synthèse temps réel · {business.name}
          </motion.p>
        </div>
        <motion.div
          variants={fileV}
          className="flex w-full flex-wrap gap-2.5 sm:w-auto"
        >
          {canMemberPerform(member, 'PRODUCTS') && (
            <MagneticButton className="sf-primary flex-1 sm:flex-none" onClick={onQuickAddProduct}>
              <Plus className="h-4 w-4" />
              Ajouter un produit
            </MagneticButton>
          )}
          {canMemberPerform(member, 'IN') && (
            <MagneticButton
              className="sf-ghost flex-1 sm:flex-none"
              onClick={() => onNavigate('entries')}
            >
              <ArrowDownLeft className="h-4 w-4 text-[var(--sf-ok)]" />
              Entrée
            </MagneticButton>
          )}
          {canMemberPerform(member, 'OUT') && (
            <MagneticButton
              className="sf-ghost flex-1 sm:flex-none"
              onClick={() => onNavigate('exits')}
            >
              <ArrowUpRight className="h-4 w-4 text-[var(--sf-out)]" />
              Sortie
            </MagneticButton>
          )}
        </motion.div>
      </div>

      {/* Grille principale 12 colonnes inspirée du layout structuré */}
      <div className="sf-grid">
        <StatCard
          area="s1"
          hero
          title="Total produits"
          value={metrics.totalActiveProducts}
          badgeText={`${metrics.healthyStockCount} ok`}
          note="Articles actifs en catalogue"
          onOpen={() => onNavigate('products')}
        />

        <StatCard
          area="s2"
          title="Quantité disponible"
          value={metrics.totalQuantityAvailable}
          note="Unités cumulées en stock"
          onOpen={() => onNavigate('products')}
        />

        <StatCard
          area="s3"
          title="Valeur stock (achat)"
          value={metrics.totalStockCostValue}
          formatter={(v) => formatMoney(v, business.currency)}
          note="Valorisation au coût d'achat"
          onOpen={() =>
            onNavigate(canMemberPerform(member, 'REPORTS') ? 'reports' : 'products')
          }
        />

        <StatCard
          area="s4"
          title="Alertes & Ruptures"
          value={totalAlerts}
          alertTone={
            metrics.outOfStockCount > 0
              ? 'danger'
              : metrics.lowStockCount > 0
              ? 'warn'
              : 'ok'
          }
          note={`${metrics.outOfStockCount} rupture · ${metrics.lowStockCount} seuil bas`}
          onOpen={() => onNavigate('products')}
        />

        {/* Graphique 7 derniers jours interactif */}
        <WeeklyActivityBars
          area="an"
          buckets={weeklyActivity}
          onOpenHistory={() => onNavigate('history')}
        />

        {/* Carte Actions opérationnelles rapides (Swirl Bleu Nuit/Cobalt) */}
        <MotionCard
          area="re"
          label="Opérations rapides"
          className="sf-swirl border-transparent flex flex-col justify-between min-h-[210px]"
        >
          <div>
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-white">
              Opérations rapides
            </h2>
            <p className="mt-1.5 text-xs text-[#C7DAFA] leading-relaxed">
              {movements.length} mouvement{movements.length > 1 ? 's' : ''} historisé
              {movements.length > 1 ? 's' : ''} · {categories.filter((c) => !c.isArchived).length}{' '}
              catégorie(s)
            </p>
          </div>

          <div className="mt-5 space-y-2.5">
            {canMemberPerform(member, 'INVENTORY') && (
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="sf-focus inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-[#172B4D] text-xs font-semibold hover:bg-[#EBF1FC] transition-colors whitespace-nowrap"
              >
                <ClipboardCheck className="h-4 w-4 text-[#3267D6]" />
                Effectuer un inventaire
              </button>
            )}
            {canMemberPerform(member, 'IN') && (
              <button
                type="button"
                onClick={() => onNavigate('entries')}
                className="sf-focus inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#3267D6] text-white text-xs font-semibold hover:bg-[#4A7CE0] transition-colors whitespace-nowrap"
              >
                <ArrowDownLeft className="h-4 w-4" />
                Enregistrer une réception
              </button>
            )}
          </div>
        </MotionCard>

        {/* Jauge semi-circulaire d'état global du stock */}
        <MotionCard area="pg" label="État global du stock" className="flex flex-col">
          <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--sf-fg)]">
            État du stock
          </h2>
          <StockHealthGauge
            healthyCount={metrics.healthyStockCount}
            lowCount={metrics.lowStockCount}
            outCount={metrics.outOfStockCount}
          />
          <ul className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-[var(--sf-fg-muted)]">
            <li className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-3 w-3 rounded-full bg-[var(--sf-700)]" />
              Disponible ({metrics.healthyStockCount})
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-3 w-3 rounded-full bg-[#E89A35]" />
              Faible ({metrics.lowStockCount})
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="sf-sw-hatch h-3 w-3 rounded-full" />
              Rupture ({metrics.outOfStockCount})
            </li>
          </ul>
        </MotionCard>

        {/* Alertes de stock & Répartition par catégorie */}
        <MotionCard area="al" label="Alertes et catégories" className="flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--sf-fg)]">
              {rightTab === 'alerts' ? 'Alertes de stock' : 'Par catégorie'}
            </h2>
            <SegmentedTabs
              id="dash-al-cat"
              label="Afficher alertes ou catégories"
              value={rightTab}
              onChange={setRightTab}
              options={[
                { id: 'alerts', label: `Alertes (${alertProducts.length})` },
                { id: 'categories', label: `Catégories (${distribution.length})` },
              ]}
            />
          </div>

          {rightTab === 'alerts' ? (
            alertProducts.length === 0 ? (
              <div className="my-auto py-6 text-center">
                <p className="text-sm font-medium text-[var(--sf-ok)]">
                  Tous les stocks sont au-dessus du seuil minimum
                </p>
                <p className="text-xs text-[var(--sf-fg-muted)] mt-1">
                  Aucune rupture ni alerte critique détectée.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--sf-border-soft)]">
                {alertProducts.map((p) => {
                  const status = getStockStatus(p.quantityOnHand, p.minimumStock);
                  return (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--sf-fg)] truncate">{p.name}</p>
                        <p className="text-xs text-[var(--sf-fg-muted)] font-mono mt-0.5">
                          {p.sku} · Seuil {formatQuantity(p.minimumStock)} {p.unit}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold font-mono text-[var(--sf-fg)] tabular-nums">
                          {formatQuantity(p.quantityOnHand)} {p.unit}
                        </p>
                        <div className="mt-0.5">
                          {status === 'OUT_OF_STOCK' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--sf-out)]">
                              <AlertCircle className="w-3 h-3" />
                              Rupture
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--sf-warn)]">
                              <AlertTriangle className="w-3 h-3" />
                              Stock faible
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : distribution.length === 0 ? (
            <p className="text-sm text-[var(--sf-fg-muted)] py-6">Aucune répartition disponible.</p>
          ) : (
            <div className="space-y-3.5">
              {distribution.slice(0, 5).map((item) => {
                const widthPct = Math.max(
                  8,
                  Math.round((item.stockValue / maxCategoryValue) * 100)
                );
                return (
                  <div key={item.categoryId} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <span className="font-medium text-[var(--sf-fg)] truncate">
                        {item.categoryName}
                      </span>
                      <span className="text-[var(--sf-fg-muted)] tabular-nums whitespace-nowrap">
                        {item.productCount} réf. ·{' '}
                        <strong className="text-[var(--sf-fg)]">
                          {formatMoney(item.stockValue, business.currency)}
                        </strong>
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[var(--sf-muted)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#3267D6] rounded-full transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </MotionCard>

        {/* Derniers mouvements */}
        <MotionCard area="mv" label="Derniers mouvements" className="overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--sf-fg)]">
                Derniers mouvements
              </h2>
              <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5">
                {member.role === 'OWNER'
                  ? 'Opérations récentes du magasin'
                  : 'Vos opérations récentes enregistrées'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="sf-chip sf-focus inline-flex h-8 flex-none items-center rounded-full px-3 text-xs font-medium text-[var(--sf-fg)] transition-colors whitespace-nowrap"
            >
              Tout voir
            </button>
          </div>

          {recentMovements.length === 0 ? (
            <p className="py-6 text-sm text-[var(--sf-fg-muted)]">
              Aucun mouvement enregistré pour le moment.
            </p>
          ) : (
            <div className="divide-y divide-[var(--sf-border-soft)]">
              {recentMovements.map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--sf-fg)] truncate">
                      {m.productName}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-[var(--sf-fg-muted)]">
                      <MovementTypeLabel type={m.movementType} />
                      <span>·</span>
                      <span className="truncate">{m.userName}</span>
                      <span className="hidden sm:inline">·</span>
                      <span className="hidden sm:inline tabular-nums">
                        {formatDateTimeLocal(m.createdAt)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <p
                      className={`text-sm font-semibold ${
                        m.quantityDelta > 0
                          ? 'text-[var(--sf-ok)]'
                          : m.quantityDelta < 0
                          ? 'text-[var(--sf-out)]'
                          : 'text-[var(--sf-fg)]'
                      }`}
                    >
                      {m.quantityDelta > 0
                        ? `+${formatQuantity(m.quantityDelta)}`
                        : formatQuantity(m.quantityDelta)}
                    </p>
                    <p className="text-[11px] text-[var(--sf-fg-muted)]">
                      Stock : {formatQuantity(m.newQuantity)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </MotionCard>
      </div>

      {/* Résumé rapide d'état */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--sf-fg-muted)] px-1">
        <StockStatusText status="IN_STOCK" />
        <span className="tabular-nums font-medium">{metrics.healthyStockCount}</span>
        <span>·</span>
        <StockStatusText status="LOW_STOCK" />
        <span className="tabular-nums font-medium">{metrics.lowStockCount}</span>
        <span>·</span>
        <StockStatusText status="OUT_OF_STOCK" />
        <span className="tabular-nums font-medium">{metrics.outOfStockCount}</span>
      </div>
    </div>
  );
};

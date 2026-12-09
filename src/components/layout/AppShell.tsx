import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useAnimate, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  ClipboardCheck,
  Ellipsis,
  FolderTree,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Truck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.tsx';
import { canMemberPerform, computeDashboardMetrics, getStockStatus } from '../../lib/stockMath.ts';
import { formatQuantity } from '../../lib/format.ts';
import type { AppPage, Product } from '../../types/stockflow.ts';
import { OfflineBanner, PWAInstallButton } from '../ui/DesignPrimitives.tsx';
import { E_INOUT, E_OUT, viewV } from '../ui/MotionPrimitives.tsx';

interface NavItem {
  id: AppPage;
  label: string;
  mobileLabel?: string;
  icon: LucideIcon;
  group: 'menu' | 'general';
  visible: boolean;
}

function getInitials(name?: string | null): string {
  if (!name) return 'SF';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export const AppShell: React.FC<{
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  products: Product[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  children: React.ReactNode;
}> = ({
  activePage,
  onNavigate,
  searchQuery,
  onSearchChange,
  products,
  theme,
  onToggleTheme,
  children,
}) => {
  const { business, member, signOut } = useAuth();
  const reduce = useReducedMotion();
  const [trayOpen, setTrayOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const boardRef = useRef<HTMLElement | null>(null);
  const bellRef = useRef<HTMLButtonElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLButtonElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const sheetId = useId();

  const [railScope, runRail] = useAnimate<HTMLSpanElement>();
  const navBtnRefs = useRef<Partial<Record<AppPage, HTMLButtonElement | null>>>({});
  const lastRailY = useRef<number | null>(null);

  const navItems: NavItem[] = useMemo(
    () => [
      {
        id: 'dashboard',
        label: 'Tableau de bord',
        mobileLabel: 'Accueil',
        icon: LayoutDashboard,
        group: 'menu',
        visible: true,
      },
      {
        id: 'products',
        label: 'Produits',
        icon: Package,
        group: 'menu',
        visible: true,
      },
      {
        id: 'entries',
        label: 'Entrées',
        icon: ArrowDownLeft,
        group: 'menu',
        visible: canMemberPerform(member, 'IN'),
      },
      {
        id: 'exits',
        label: 'Sorties',
        icon: ArrowUpRight,
        group: 'menu',
        visible: canMemberPerform(member, 'OUT'),
      },
      {
        id: 'inventory',
        label: 'Inventaire',
        icon: ClipboardCheck,
        group: 'menu',
        visible: canMemberPerform(member, 'INVENTORY'),
      },
      {
        id: 'categories',
        label: 'Catégories',
        icon: FolderTree,
        group: 'menu',
        visible: true,
      },
      {
        id: 'suppliers',
        label: 'Fournisseurs',
        icon: Truck,
        group: 'menu',
        visible: true,
      },
      {
        id: 'history',
        label: 'Historique',
        icon: History,
        group: 'general',
        visible: true,
      },
      {
        id: 'reports',
        label: 'Rapports',
        icon: BarChart3,
        group: 'general',
        visible: canMemberPerform(member, 'REPORTS'),
      },
      {
        id: 'users',
        label: 'Utilisateurs',
        icon: Users,
        group: 'general',
        visible: canMemberPerform(member, 'USERS'),
      },
      {
        id: 'settings',
        label: 'Paramètres',
        icon: Settings,
        group: 'general',
        visible: true,
      },
    ],
    [member]
  );

  const visibleNav = useMemo(() => navItems.filter((i) => i.visible), [navItems]);
  const menuGroup = useMemo(() => visibleNav.filter((i) => i.group === 'menu'), [visibleNav]);
  const generalGroup = useMemo(() => visibleNav.filter((i) => i.group === 'general'), [visibleNav]);

  const metrics = useMemo(() => computeDashboardMetrics(products), [products]);
  const alertProducts = useMemo(
    () =>
      products
        .filter((p) => {
          if (!p.isActive) return false;
          const s = getStockStatus(p.quantityOnHand, p.minimumStock);
          return s === 'OUT_OF_STOCK' || s === 'LOW_STOCK';
        })
        .sort((a, b) => a.quantityOnHand - b.quantityOnHand),
    [products]
  );

  const alertCount = alertProducts.length;
  const healthyPct =
    metrics.totalActiveProducts > 0
      ? Math.round((metrics.healthyStockCount / metrics.totalActiveProducts) * 100)
      : 100;

  // Animated left indicator rail in sidebar
  useLayoutEffect(() => {
    const el = navBtnRefs.current[activePage];
    const rail = railScope.current;
    if (!el || !rail) return;
    const y = el.offsetTop + (el.offsetHeight - 36) / 2;
    if (lastRailY.current === null || reduce) {
      runRail(rail, { y, opacity: 1 }, { duration: 0 });
      if (lastRailY.current === null && !reduce) {
        runRail(rail, { scaleY: [0, 1] }, { duration: 0.45, delay: 0.25, ease: E_OUT });
      }
    } else {
      runRail(rail, { y }, { duration: 0.45, ease: E_INOUT });
    }
    lastRailY.current = y;
  }, [activePage, reduce, runRail, railScope, visibleNav.length]);

  // Close tray on outside pointer/Escape
  useEffect(() => {
    if (!trayOpen) return;
    const onAway = (e: PointerEvent) => {
      if (
        !trayRef.current?.contains(e.target as Node) &&
        !bellRef.current?.contains(e.target as Node)
      ) {
        setTrayOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTrayOpen(false);
        bellRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onAway);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onAway);
      document.removeEventListener('keydown', onKey);
    };
  }, [trayOpen]);

  // Close mobile "More" sheet on Escape or resize to desktop
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        moreRef.current?.focus();
      }
    };
    const mq = window.matchMedia('(min-width: 1024px)');
    const onWide = () => {
      if (mq.matches) setMoreOpen(false);
    };
    document.addEventListener('keydown', onKey);
    mq.addEventListener('change', onWide);
    return () => {
      document.removeEventListener('keydown', onKey);
      mq.removeEventListener('change', onWide);
    };
  }, [moreOpen]);

  const handleNav = (page: AppPage) => {
    setTrayOpen(false);
    setMoreOpen(false);
    onNavigate(page);
    boardRef.current?.scrollTo({ top: 0 });
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      window.scrollTo({ top: 0 });
    }
  };

  // Mobile floating bar items (3 primary + "Plus")
  const thirdMobileTab = useMemo(() => {
    if (canMemberPerform(member, 'IN')) return visibleNav.find((n) => n.id === 'entries');
    if (canMemberPerform(member, 'OUT')) return visibleNav.find((n) => n.id === 'exits');
    return visibleNav.find((n) => n.id === 'history');
  }, [member, visibleNav]);

  const phonePrimaryIds = useMemo(
    () =>
      ['dashboard', 'products', thirdMobileTab?.id].filter(Boolean) as AppPage[],
    [thirdMobileTab]
  );

  const phoneMainItems = useMemo(
    () => visibleNav.filter((n) => phonePrimaryIds.includes(n.id)),
    [visibleNav, phonePrimaryIds]
  );

  const phoneMoreItems = useMemo(
    () => visibleNav.filter((n) => !phonePrimaryIds.includes(n.id)),
    [visibleNav, phonePrimaryIds]
  );

  const moreIsActive = !phonePrimaryIds.includes(activePage);
  const searchPlaceholder =
    activePage === 'products'
      ? 'Rechercher un produit, SKU ou code-barres...'
      : activePage === 'history'
      ? 'Filtrer l’historique par produit ou responsable...'
      : activePage === 'suppliers'
      ? 'Rechercher un fournisseur...'
      : 'Rechercher dans le stock...';

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-[100dvh] w-full bg-[var(--sf-bg)] text-[var(--sf-fg)] transition-colors duration-200">
        <div className="mx-auto flex min-h-[100dvh] w-full max-w-[100rem] gap-[14px] p-2.5 sm:p-[14px] lg:h-[100dvh] lg:min-h-0 lg:overflow-hidden">
          {/* Sidebar Desktop arrondie */}
          <motion.aside
            aria-label="Navigation principale"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, ease: E_OUT }}
            className="sf-scroll hidden h-full w-[236px] flex-none flex-col overflow-y-auto overscroll-contain rounded-[26px] border border-[var(--sf-border)] bg-[var(--sf-muted)] pb-[18px] pt-[20px] lg:flex xl:w-[258px]"
          >
            <div className="flex items-center gap-3 px-6">
              <img
                src="/icon.svg"
                alt="Logo STOCKFLOW"
                className="h-9 w-9 rounded-xl border border-[var(--sf-border)] shrink-0"
              />
              <div className="min-w-0">
                <span className="block truncate font-display text-[20px] font-bold tracking-[-0.03em] text-[var(--sf-fg)]">
                  STOCKFLOW
                </span>
                <span className="block truncate text-[11px] text-[var(--sf-fg-muted)]">
                  {business?.name}
                </span>
              </div>
            </div>

            <div className="relative mt-6">
              <span
                ref={railScope}
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-0 z-[1] h-9 w-[5px] origin-center rounded-r-md bg-[var(--sf-700)] opacity-0"
              />

              <nav aria-label="Menu opérationnel">
                <p className="px-6 pb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--sf-faint)]">
                  Menu
                </p>
                <ul className="space-y-0.5">
                  {menuGroup.map((item) => {
                    const active = item.id === activePage;
                    const Icon = item.icon;
                    return (
                      <li key={item.id}>
                        <button
                          ref={(el) => {
                            navBtnRefs.current[item.id] = el;
                          }}
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => handleNav(item.id)}
                          className={`sf-focus-in relative flex w-full items-center gap-3 px-6 py-2.5 text-left text-[14.5px] transition-colors duration-200 whitespace-nowrap ${
                            active
                              ? 'font-semibold text-[var(--sf-fg)]'
                              : 'text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)]'
                          }`}
                        >
                          <Icon
                            className={`h-[19px] w-[19px] flex-none transition-colors ${
                              active ? 'text-[var(--sf-mark)]' : ''
                            }`}
                            strokeWidth={1.85}
                          />
                          <span className="truncate">{item.label}</span>
                          {item.id === 'products' && alertCount > 0 ? (
                            <motion.span
                              key={alertCount}
                              initial={{ scale: 0.7 }}
                              animate={{ scale: 1 }}
                              transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
                              className="ml-auto rounded-md bg-[var(--sf-out)] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-white tabular-nums"
                              title="Produits en alerte ou rupture"
                            >
                              {alertCount}
                            </motion.span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>

              <nav aria-label="Gestion générale" className="mt-5">
                <p className="px-6 pb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--sf-faint)]">
                  Général
                </p>
                <ul className="space-y-0.5">
                  {generalGroup.map((item) => {
                    const active = item.id === activePage;
                    const Icon = item.icon;
                    return (
                      <li key={item.id}>
                        <button
                          ref={(el) => {
                            navBtnRefs.current[item.id] = el;
                          }}
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => handleNav(item.id)}
                          className={`sf-focus-in relative flex w-full items-center gap-3 px-6 py-2.5 text-left text-[14.5px] transition-colors duration-200 whitespace-nowrap ${
                            active
                              ? 'font-semibold text-[var(--sf-fg)]'
                              : 'text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)]'
                          }`}
                        >
                          <Icon
                            className={`h-[19px] w-[19px] flex-none transition-colors ${
                              active ? 'text-[var(--sf-mark)]' : ''
                            }`}
                            strokeWidth={1.85}
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </div>

            {/* Carte d'état Swirl Bleu nuit/Cobalt (données réelles uniquement) */}
            <div className="sf-swirl mx-4 mt-6 rounded-[20px] px-4 pb-4 pt-4">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white text-[#172B4D]">
                <ShieldCheck className="h-4 w-4" strokeWidth={2} />
              </span>
              <p className="mt-3 font-display text-[17px] font-semibold leading-[1.2] tracking-[-0.02em]">
                Santé du stock
              </p>
              <p className="mt-1 text-xs text-[#C7DAFA] tabular-nums">
                {healthyPct}% disponibles · {alertCount} alerte{alertCount > 1 ? 's' : ''}
              </p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/20">
                <motion.div
                  className="h-full origin-left rounded-full bg-white"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: healthyPct / 100 }}
                  transition={{ duration: 0.9, ease: E_OUT, delay: 0.3 }}
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  handleNav(
                    canMemberPerform(member, 'INVENTORY') && alertCount === 0
                      ? 'inventory'
                      : 'products'
                  )
                }
                className="mt-4 block w-full rounded-full bg-[#3267D6] p-2 text-center text-xs font-semibold text-white transition-colors hover:bg-[#4A7CE0] focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_#FFFFFF]"
              >
                {alertCount > 0 ? 'Voir les alertes' : 'Ouvrir le catalogue'}
              </button>
            </div>

            <div className="mt-4 px-4 pt-2 border-t border-[var(--sf-border)]">
              <button
                type="button"
                onClick={signOut}
                className="sf-focus w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-xs font-medium text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)] hover:bg-[var(--sf-card)] transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Déconnexion
              </button>
            </div>
          </motion.aside>

          {/* Colonne principale */}
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:gap-[14px] lg:min-h-0">
            <OfflineBanner />

            {/* Barre supérieure arrondie avec recherche, thème, alertes et profil */}
            <motion.header
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: E_OUT, delay: 0.05 }}
              className="relative z-30 flex items-center gap-2 rounded-[22px] border border-[var(--sf-border)] bg-[var(--sf-muted)] p-2.5 sm:gap-3 sm:rounded-[26px] sm:px-4 sm:py-3"
            >
              <button
                type="button"
                onClick={() => handleNav('dashboard')}
                className="grid h-10 w-10 flex-none place-items-center rounded-xl lg:hidden"
                aria-label="Accueil STOCKFLOW"
              >
                <img src="/icon.svg" alt="STOCKFLOW" className="h-8 w-8 rounded-lg" />
              </button>

              <form
                role="search"
                className="relative min-w-0 flex-1 sm:max-w-[380px]"
                onSubmit={(e) => e.preventDefault()}
              >
                <label htmlFor="sf-global-search" className="sr-only">
                  Rechercher un produit, une référence ou un mouvement
                </label>
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sf-fg-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="sf-global-search"
                  type="search"
                  autoComplete="off"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') onSearchChange('');
                  }}
                  placeholder={searchPlaceholder}
                  className="h-10 sm:h-11 w-full rounded-full border border-[var(--sf-border)] bg-[var(--sf-card)] pl-10 pr-8 text-sm text-[var(--sf-fg)] outline-none placeholder:text-[var(--sf-faint)] focus-visible:ring-2 focus-visible:ring-[#3267D6]/40 [&::-webkit-search-cancel-button]:hidden"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
                <div className="hidden md:block">
                  <PWAInstallButton compact />
                </div>

                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  onClick={onToggleTheme}
                  aria-label={
                    theme === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre'
                  }
                  className="sf-focus relative grid h-10 w-10 sm:h-11 sm:w-11 place-items-center overflow-hidden rounded-full border border-[var(--sf-border)] bg-[var(--sf-card)] text-[var(--sf-fg)]"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={theme}
                      initial={{ y: 8, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -8, opacity: 0 }}
                      transition={{ duration: 0.25, ease: E_OUT }}
                    >
                      {theme === 'dark' ? (
                        <Sun className="h-[18px] w-[18px]" strokeWidth={1.85} />
                      ) : (
                        <Moon className="h-[18px] w-[18px]" strokeWidth={1.85} />
                      )}
                    </motion.span>
                  </AnimatePresence>
                </motion.button>

                {/* Centre de notifications réelles (Alertes rupture & seuil bas) */}
                <div className="sm:relative">
                  <motion.button
                    ref={bellRef}
                    type="button"
                    whileHover={{ y: -2 }}
                    onClick={() => setTrayOpen((o) => !o)}
                    aria-expanded={trayOpen}
                    aria-label={
                      alertCount > 0
                        ? `Alertes de stock, ${alertCount} articles à surveiller`
                        : 'Alertes de stock'
                    }
                    className="sf-focus relative grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full border border-[var(--sf-border)] bg-[var(--sf-card)] text-[var(--sf-fg)]"
                  >
                    <Bell className="h-[18px] w-[18px]" strokeWidth={1.85} />
                    <AnimatePresence>
                      {alertCount > 0 ? (
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          exit={{ scale: 0 }}
                          aria-hidden="true"
                          className="absolute right-[9px] top-[9px] h-2.5 w-2.5 rounded-full bg-[#D94A4A] shadow-[0_0_0_2px_var(--sf-card)]"
                        />
                      ) : null}
                    </AnimatePresence>
                  </motion.button>

                  <AnimatePresence>
                    {trayOpen ? (
                      <motion.div
                        ref={trayRef}
                        role="dialog"
                        aria-label="Alertes de stock"
                        initial={{ opacity: 0, scale: 0.92, y: -8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.15 } }}
                        transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
                        className="fixed inset-x-3 top-[72px] z-50 origin-top-right rounded-[20px] bg-[var(--sf-card)] p-4 shadow-[var(--sf-pop)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+12px)] sm:w-[360px]"
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <p className="font-display text-sm font-bold text-[var(--sf-fg)]">
                            Alertes de stock ({alertCount})
                          </p>
                          <button
                            type="button"
                            onClick={() => handleNav('products')}
                            className="sf-focus rounded-md text-xs font-semibold text-[var(--sf-mark)] hover:underline"
                          >
                            Voir le catalogue
                          </button>
                        </div>

                        {alertProducts.length === 0 ? (
                          <p className="py-4 text-center text-xs text-[var(--sf-fg-muted)]">
                            Tous vos articles sont au-dessus du seuil minimum.
                          </p>
                        ) : (
                          <ul className="max-h-72 overflow-y-auto sf-scroll space-y-1.5">
                            {alertProducts.slice(0, 8).map((p) => {
                              const status = getStockStatus(p.quantityOnHand, p.minimumStock);
                              const isOut = status === 'OUT_OF_STOCK';
                              return (
                                <li key={p.id}>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleNav(
                                        canMemberPerform(member, 'IN') ? 'entries' : 'products'
                                      )
                                    }
                                    className="sf-focus flex w-full items-start gap-3 rounded-[14px] p-2.5 text-left text-xs transition-colors hover:bg-[var(--sf-muted)] bg-[var(--sf-soft)]/50"
                                  >
                                    <span
                                      className={`mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-full ${
                                        isOut
                                          ? 'bg-[#D94A4A]/15 text-[var(--sf-out)]'
                                          : 'bg-[#E89A35]/15 text-[var(--sf-warn)]'
                                      }`}
                                    >
                                      {isOut ? (
                                        <AlertCircle className="h-4 w-4" />
                                      ) : (
                                        <AlertTriangle className="h-4 w-4" />
                                      )}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate font-semibold text-[var(--sf-fg)]">
                                        {p.name}
                                      </span>
                                      <span className="mt-0.5 block text-[var(--sf-fg-muted)] tabular-nums">
                                        {isOut ? 'Rupture de stock' : 'Seuil bas'} ·{' '}
                                        {formatQuantity(p.quantityOnHand)} / {formatQuantity(p.minimumStock)}{' '}
                                        {p.unit}
                                      </span>
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>

                {/* Profil utilisateur */}
                <button
                  type="button"
                  onClick={() => handleNav('settings')}
                  aria-label={`Paramètres de ${member?.fullName}`}
                  className="sf-focus hidden items-center gap-2.5 rounded-full py-0.5 pl-0.5 pr-2 text-left sm:flex hover:bg-[var(--sf-card)] transition-colors"
                >
                  <span
                    aria-hidden="true"
                    className="grid h-10 w-10 flex-none place-items-center rounded-full bg-[#3267D6] text-xs font-bold text-white"
                  >
                    {getInitials(member?.fullName)}
                  </span>
                  <span className="hidden xl:grid min-w-0">
                    <span className="max-w-[155px] truncate text-[13.5px] font-semibold leading-tight text-[var(--sf-fg)]">
                      {member?.fullName}
                    </span>
                    <span className="max-w-[155px] truncate text-[11.5px] text-[var(--sf-fg-muted)]">
                      {member?.role === 'OWNER' ? 'Propriétaire' : 'Employé'} · {business?.name}
                    </span>
                  </span>
                </button>
              </div>
            </motion.header>

            {/* Contenu principal dans le panneau arrondi */}
            <main
              ref={(el: HTMLElement | null) => {
                boardRef.current = el;
              }}
              className="sf-scroll min-w-0 flex-1 rounded-[22px] border border-[var(--sf-border)] bg-[var(--sf-muted)] px-3 pb-28 pt-5 sm:rounded-[26px] sm:px-6 lg:min-h-0 lg:overflow-y-auto lg:pb-8"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activePage}
                  variants={viewV}
                  initial="hidden"
                  animate="show"
                  exit="exit"
                  className="mx-auto w-full max-w-[90rem]"
                >
                  {children}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>
        </div>

        {/* Barre mobile flottante en pilule avec transition layoutId */}
        <div className="lg:hidden">
          <AnimatePresence>
            {moreOpen ? (
              <motion.button
                key="scrim"
                type="button"
                tabIndex={-1}
                aria-label="Fermer le menu"
                onClick={() => {
                  setMoreOpen(false);
                  moreRef.current?.focus();
                }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[39] cursor-default bg-[#080E1A]/40 backdrop-blur-[2px]"
              />
            ) : null}
          </AnimatePresence>

          <AnimatePresence>
            {moreOpen ? (
              <motion.div
                key="sheet"
                ref={sheetRef}
                id={sheetId}
                role="dialog"
                aria-modal="true"
                aria-label="Toutes les rubriques"
                initial={{ opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.98, transition: { duration: 0.16 } }}
                transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
                className="fixed inset-x-4 bottom-[calc(88px+env(safe-area-inset-bottom))] z-[41] mx-auto max-w-[380px] origin-bottom-right rounded-[22px] bg-[var(--sf-card)] p-3 shadow-[var(--sf-pop)]"
              >
                <div className="flex items-center justify-between px-2 pb-2 pt-1 border-b border-[var(--sf-border)]">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--sf-fg)] truncate">
                      {business?.name}
                    </p>
                    <p className="text-[11px] text-[var(--sf-fg-muted)] truncate">
                      {member?.fullName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMoreOpen(false)}
                    aria-label="Fermer"
                    className="sf-focus grid h-9 w-9 place-items-center rounded-full text-[var(--sf-fg-muted)] hover:bg-[var(--sf-muted)]"
                  >
                    <X className="h-[18px] w-[18px]" />
                  </button>
                </div>

                <ul className="mt-2 grid max-h-[52vh] gap-0.5 overflow-y-auto sf-scroll">
                  {phoneMoreItems.map((item) => {
                    const active = item.id === activePage;
                    const Icon = item.icon;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => handleNav(item.id)}
                          className={`sf-focus-in flex h-11 w-full items-center gap-3 rounded-[14px] px-3 text-left text-sm transition-colors ${
                            active
                              ? 'bg-[var(--sf-soft)] font-semibold text-[var(--sf-fg)]'
                              : 'text-[var(--sf-fg-muted)] hover:bg-[var(--sf-muted)] hover:text-[var(--sf-fg)]'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 flex-none ${
                              active ? 'text-[var(--sf-mark)]' : ''
                            }`}
                          />
                          <span>{item.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-2 pt-2 border-t border-[var(--sf-border)] flex items-center justify-between gap-2">
                  <PWAInstallButton compact />
                  <button
                    type="button"
                    onClick={signOut}
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-[var(--sf-out)] hover:bg-[#D94A4A]/10"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Déconnexion
                  </button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <nav
            aria-label="Navigation rapide mobile"
            className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-4 pb-[env(safe-area-inset-bottom)]"
          >
            <ul className="grid w-full max-w-[380px] grid-cols-4 gap-1 rounded-full border border-[var(--sf-border)] bg-[var(--sf-card)] p-1.5 shadow-[var(--sf-pop)]">
              {phoneMainItems.map((item) => {
                const active = item.id === activePage;
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => handleNav(item.id)}
                      className={`sf-focus-in relative flex h-12 w-full flex-col items-center justify-center gap-1 rounded-full text-[11px] font-semibold leading-none transition-colors ${
                        active
                          ? 'text-white'
                          : 'text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)]'
                      }`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="sf-tab-pill"
                          className="sf-primary absolute inset-0 rounded-full"
                          transition={{ type: 'spring', bounce: 0, duration: 0.42 }}
                        />
                      ) : null}
                      <span className="relative">
                        <Icon className="h-[18px] w-[18px]" strokeWidth={1.85} />
                        {item.id === 'products' && alertCount > 0 ? (
                          <span className="absolute -right-3 -top-1 rounded-full bg-[#D94A4A] px-1 text-[9px] leading-[14px] text-white shadow-[0_0_0_2px_var(--sf-card)] tabular-nums">
                            {alertCount}
                          </span>
                        ) : null}
                      </span>
                      <span className="relative">{item.mobileLabel ?? item.label}</span>
                    </button>
                  </li>
                );
              })}
              <li>
                <button
                  ref={moreRef}
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={moreOpen}
                  aria-controls={moreOpen ? sheetId : undefined}
                  onClick={() => setMoreOpen((o) => !o)}
                  className={`sf-focus-in relative flex h-12 w-full flex-col items-center justify-center gap-1 rounded-full text-[11px] font-semibold leading-none transition-colors ${
                    moreIsActive
                      ? 'text-white'
                      : 'text-[var(--sf-fg-muted)] hover:text-[var(--sf-fg)]'
                  }`}
                >
                  {moreIsActive ? (
                    <motion.span
                      layoutId="sf-tab-pill"
                      className="sf-primary absolute inset-0 rounded-full"
                      transition={{ type: 'spring', bounce: 0, duration: 0.42 }}
                    />
                  ) : null}
                  <Ellipsis className="relative h-[18px] w-[18px]" strokeWidth={1.85} />
                  <span className="relative">Plus</span>
                </button>
              </li>
            </ul>
          </nav>
        </div>
      </div>
    </MotionConfig>
  );
};

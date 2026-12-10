import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './hooks/useAuth.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import {
  DisabledAccountPage,
  LoginPage,
  OnboardingPage,
} from './components/auth/AuthPages.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import {
  listCategories,
  listMembers,
  listProducts,
  listStockMovements,
  listSuppliers,
} from './services/firestoreService.ts';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ProductsPage } from './pages/ProductsPage.tsx';
import { CategoriesPage } from './pages/CategoriesPage.tsx';
import { EntriesPage } from './pages/EntriesPage.tsx';
import { ExitsPage } from './pages/ExitsPage.tsx';
import { InventoryPage } from './pages/InventoryPage.tsx';
import { SuppliersPage } from './pages/SuppliersPage.tsx';
import { HistoryPage } from './pages/HistoryPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { UsersPage } from './pages/UsersPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import type {
  AppPage,
  Business,
  BusinessMember,
  Category,
  Product,
  StockMovement,
  Supplier,
} from './types/stockflow.ts';

function readInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem('stockflow-theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

const WorkspaceApp: React.FC<{
  business: Business;
  member: BusinessMember;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}> = ({ business, member, theme, onToggleTheme }) => {
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [openProductCreateOnNav, setOpenProductCreateOnNav] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoadError(null);
    try {
      const [prods, cats, sups, movs, mems] = await Promise.all([
        listProducts(business.id),
        listCategories(business.id),
        listSuppliers(business.id),
        listStockMovements(business.id, {
          isOwner: member.role === 'OWNER',
          uid: member.uid,
        }),
        listMembers(business.id),
      ]);
      setProducts(prods);
      setCategories(cats);
      setSuppliers(sups);
      setMovements(movs);
      setMembers(mems);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les données du magasin.'
      );
    } finally {
      setDataLoading(false);
    }
  }, [business.id, member.role, member.uid]);

  useEffect(() => {
    setDataLoading(true);
    loadAll();
  }, [loadAll]);

  const handleQuickAddProduct = () => {
    if (categories.filter((c) => !c.isArchived).length === 0) {
      setActivePage('categories');
      return;
    }
    setOpenProductCreateOnNav(true);
    setActivePage('products');
  };

  return (
    <AppShell
      activePage={activePage}
      onNavigate={setActivePage}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      products={products}
      theme={theme}
      onToggleTheme={onToggleTheme}
    >
      {loadError && (
        <div className="mb-4 p-4 rounded-2xl bg-[#D94A4A]/10 border border-[#D94A4A]/25 text-xs text-[var(--sf-out)] flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadAll}
            className="px-3.5 py-1.5 rounded-full bg-[#D94A4A] text-white font-medium shrink-0"
          >
            Réessayer
          </button>
        </div>
      )}

      {activePage === 'dashboard' && (
        <DashboardPage
          business={business}
          member={member}
          products={products}
          categories={categories}
          movements={movements}
          loading={dataLoading}
          searchQuery={searchQuery}
          onNavigate={setActivePage}
          onQuickAddProduct={handleQuickAddProduct}
        />
      )}

      {activePage === 'products' && (
        <ProductsPage
          business={business}
          member={member}
          products={products}
          categories={categories}
          movements={movements}
          searchQuery={searchQuery}
          initialCreateOpen={openProductCreateOnNav}
          onConsumeInitialCreate={() => setOpenProductCreateOnNav(false)}
          onRefresh={loadAll}
          onGoToCategories={() => setActivePage('categories')}
        />
      )}

      {activePage === 'categories' && (
        <CategoriesPage
          business={business}
          member={member}
          categories={categories}
          products={products}
          searchQuery={searchQuery}
          onRefresh={loadAll}
        />
      )}

      {activePage === 'entries' && (
        <EntriesPage
          business={business}
          member={member}
          products={products}
          suppliers={suppliers}
          movements={movements}
          onRefresh={loadAll}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'exits' && (
        <ExitsPage
          business={business}
          member={member}
          products={products}
          movements={movements}
          onRefresh={loadAll}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'inventory' && (
        <InventoryPage
          business={business}
          member={member}
          products={products}
          onRefresh={loadAll}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'suppliers' && (
        <SuppliersPage
          business={business}
          member={member}
          suppliers={suppliers}
          movements={movements}
          searchQuery={searchQuery}
          onRefresh={loadAll}
        />
      )}

      {activePage === 'history' && (
        <HistoryPage
          member={member}
          members={members}
          products={products}
          movements={movements}
          searchQuery={searchQuery}
        />
      )}

      {activePage === 'reports' && (
        <ReportsPage
          business={business}
          products={products}
          categories={categories}
          movements={movements}
        />
      )}

      {activePage === 'users' && (
        <UsersPage
          business={business}
          member={member}
          members={members}
          onRefresh={loadAll}
        />
      )}

      {activePage === 'settings' && (
        <SettingsPage
          business={business}
          member={member}
          onRefresh={loadAll}
          theme={theme}
          onToggleTheme={onToggleTheme}
        />
      )}
    </AppShell>
  );
};

const RootRouter: React.FC = () => {
  const { firebaseUser, emailVerified, authReady, workspaceLoading, business, member } = useAuth();
  const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);

  useEffect(() => {
    const html = document.documentElement;
    if (theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('stockflow-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  if (!authReady || (workspaceLoading && (!firebaseUser || (emailVerified && !business && !member)))) {
    return (
      <div className="min-h-screen bg-[var(--sf-bg)] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <img src="/icon.svg" alt="STOCKFLOW" className="w-10 h-10 rounded-xl animate-pulse" />
          <p className="text-xs font-medium text-[var(--sf-fg-muted)]">
            Chargement de STOCKFLOW...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginPage />;
  }

  if (member && !member.isActive) {
    return <DisabledAccountPage />;
  }

  if (!business || !member) {
    return <OnboardingPage />;
  }

  return (
    <WorkspaceApp
      business={business}
      member={member}
      theme={theme}
      onToggleTheme={toggleTheme}
    />
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RootRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}

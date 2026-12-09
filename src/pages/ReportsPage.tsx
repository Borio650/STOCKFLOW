import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import {
  downloadCsv,
  downloadExcelHtml,
  downloadSimplePdf,
  formatDateTimeLocal,
  formatMoney,
  formatQuantity,
  getMovementLabel,
  getStatusLabel,
} from '../lib/format.ts';
import {
  computeDashboardMetrics,
  computeTopExitedProducts,
  getStockStatus,
} from '../lib/stockMath.ts';
import {
  MotionCard,
  RiseTitle,
  SegmentedTabs,
} from '../components/ui/MotionPrimitives.tsx';
import type {
  Business,
  Category,
  Product,
  StockMovement,
} from '../types/stockflow.ts';

type ReportTab =
  | 'general'
  | 'valuation'
  | 'out_of_stock'
  | 'low_stock'
  | 'movements'
  | 'top_exits';

interface ReportsProps {
  business: Business;
  products: Product[];
  categories: Category[];
  movements: StockMovement[];
}

export const ReportsPage: React.FC<ReportsProps> = ({
  business,
  products,
  categories,
  movements,
}) => {
  const [tab, setTab] = useState<ReportTab>('general');
  const categoryMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of categories) m.set(c.id, c.name);
    return m;
  }, [categories]);

  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);
  const metrics = useMemo(() => computeDashboardMetrics(products), [products]);
  const outProducts = useMemo(
    () =>
      activeProducts.filter(
        (p) => getStockStatus(p.quantityOnHand, p.minimumStock) === 'OUT_OF_STOCK'
      ),
    [activeProducts]
  );
  const lowProducts = useMemo(
    () =>
      activeProducts.filter(
        (p) => getStockStatus(p.quantityOnHand, p.minimumStock) === 'LOW_STOCK'
      ),
    [activeProducts]
  );
  const topExited = useMemo(() => computeTopExitedProducts(movements), [movements]);

  const reportData = useMemo(() => {
    switch (tab) {
      case 'general':
        return {
          title: 'État général du stock',
          headers: ['SKU', 'Produit', 'Catégorie', 'Quantité', 'Unité', 'État'],
          rows: activeProducts.map((p) => [
            p.sku,
            p.name,
            categoryMap.get(p.categoryId) ?? '—',
            p.quantityOnHand,
            p.unit,
            getStatusLabel(getStockStatus(p.quantityOnHand, p.minimumStock)),
          ]),
        };
      case 'valuation':
        return {
          title: 'Valeur du stock au coût d’achat',
          headers: ['SKU', 'Produit', 'Quantité', 'Prix achat', 'Valeur totale'],
          rows: activeProducts.map((p) => [
            p.sku,
            p.name,
            p.quantityOnHand,
            formatMoney(p.purchasePrice, business.currency),
            formatMoney(p.quantityOnHand * p.purchasePrice, business.currency),
          ]),
        };
      case 'out_of_stock':
        return {
          title: 'Produits en rupture de stock',
          headers: ['SKU', 'Produit', 'Catégorie', 'Seuil minimum', 'Prix achat'],
          rows: outProducts.map((p) => [
            p.sku,
            p.name,
            categoryMap.get(p.categoryId) ?? '—',
            `${p.minimumStock} ${p.unit}`,
            formatMoney(p.purchasePrice, business.currency),
          ]),
        };
      case 'low_stock':
        return {
          title: 'Produits sous le seuil minimum',
          headers: ['SKU', 'Produit', 'Disponible', 'Seuil minimum', 'Manquant'],
          rows: lowProducts.map((p) => [
            p.sku,
            p.name,
            `${p.quantityOnHand} ${p.unit}`,
            `${p.minimumStock} ${p.unit}`,
            `${Math.max(0, p.minimumStock - p.quantityOnHand)} ${p.unit}`,
          ]),
        };
      case 'movements':
        return {
          title: 'Historique des mouvements',
          headers: ['Date', 'Produit', 'Type', 'Variation', 'Nouveau stock', 'Responsable'],
          rows: movements.slice(0, 150).map((m) => [
            formatDateTimeLocal(m.createdAt),
            `${m.productName} (${m.productSku})`,
            getMovementLabel(m.movementType),
            m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta,
            m.newQuantity,
            m.userName,
          ]),
        };
      case 'top_exits':
        return {
          title: 'Produits les plus sortis',
          headers: ['SKU', 'Produit', 'Quantité totale sortie', 'Nombre d’opérations'],
          rows: topExited.map((t) => [t.productSku, t.productName, t.totalExited, t.operationsCount]),
        };
    }
  }, [tab, activeProducts, outProducts, lowProducts, movements, topExited, categoryMap, business.currency]);

  const handleCsv = () => {
    downloadCsv(`stockflow-${tab}.csv`, reportData.headers, reportData.rows);
  };

  const handleExcel = () => {
    downloadExcelHtml(
      `stockflow-${tab}.xls`,
      `${business.name} — ${reportData.title}`,
      reportData.headers,
      reportData.rows
    );
  };

  const handlePdf = () => {
    const lines = [
      reportData.headers.join(' | '),
      '-'.repeat(88),
      ...reportData.rows.map((r) => r.map((c) => String(c)).join(' | ')),
    ];
    downloadSimplePdf(
      `stockflow-${tab}.pdf`,
      `${business.name} — ${reportData.title}`,
      `Genere le ${formatDateTimeLocal(new Date())}`,
      lines
    );
  };

  const tabs: { id: ReportTab; label: string }[] = [
    { id: 'general', label: 'État général' },
    { id: 'valuation', label: 'Valeur du stock' },
    { id: 'out_of_stock', label: `Ruptures (${outProducts.length})` },
    { id: 'low_stock', label: `Seuil bas (${lowProducts.length})` },
    { id: 'movements', label: 'Mouvements' },
    { id: 'top_exits', label: 'Plus sortis' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <RiseTitle text="Rapports & Exports" />
        <p className="mt-1 text-sm text-[var(--sf-fg-muted)]">
          Consultez vos états détaillés et exportez en CSV, Excel ou PDF
        </p>
      </div>

      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <SegmentedTabs
          id="reports-tabs"
          label="Choisir un rapport"
          value={tab}
          onChange={setTab}
          options={tabs}
        />

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCsv}
            className="sf-ghost inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium min-h-[38px]"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--sf-ok)]" />
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={handleExcel}
            className="sf-ghost inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium min-h-[38px]"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--sf-mark)]" />
            Exporter Excel
          </button>
          <button
            type="button"
            onClick={handlePdf}
            className="sf-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium min-h-[38px]"
          >
            <FileText className="w-3.5 h-3.5" />
            Exporter PDF
          </button>
        </div>
      </div>

      {/* Synthèse du rapport */}
      <MotionCard className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--sf-fg)]">
            {reportData.title}
          </h2>
          <p className="text-xs text-[var(--sf-fg-muted)] mt-0.5 tabular-nums">
            {reportData.rows.length} ligne(s) · Valeur totale du stock :{' '}
            <strong className="text-[var(--sf-fg)]">
              {formatMoney(metrics.totalStockCostValue, business.currency)}
            </strong>
          </p>
        </div>
        <span className="text-xs text-[var(--sf-fg-muted)] tabular-nums">
          Total unités : {formatQuantity(metrics.totalQuantityAvailable)}
        </span>
      </MotionCard>

      {/* Tableau du rapport */}
      <MotionCard className="!p-0 overflow-hidden">
        {reportData.rows.length === 0 ? (
          <p className="p-6 text-sm text-[var(--sf-fg-muted)]">
            Aucune donnée disponible pour ce rapport.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--sf-border)] bg-[var(--sf-muted)] text-[11px] font-medium text-[var(--sf-fg-muted)]">
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-3.5 px-4 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-soft)] text-sm">
                {reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[var(--sf-soft)]/35 transition-colors">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`py-3 px-4 text-xs sm:text-sm ${
                          typeof cell === 'number'
                            ? 'font-mono tabular-nums text-[var(--sf-fg)]'
                            : 'text-[var(--sf-fg)]'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </MotionCard>
    </div>
  );
};

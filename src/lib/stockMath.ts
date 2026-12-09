import type {
  BusinessMember,
  Category,
  Product,
  StockMovement,
  StockStatus,
} from '../types/stockflow.ts';

export function getStockStatus(quantityOnHand: number, minimumStock: number): StockStatus {
  if (quantityOnHand <= 0) {
    return 'OUT_OF_STOCK';
  }
  if (quantityOnHand <= minimumStock) {
    return 'LOW_STOCK';
  }
  return 'IN_STOCK';
}

export function computeStockEntry(currentQuantity: number, addedQuantity: number): number {
  if (!Number.isFinite(addedQuantity) || addedQuantity <= 0) {
    throw new Error('La quantité reçue doit être strictement supérieure à zéro.');
  }
  return Number((currentQuantity + addedQuantity).toFixed(4));
}

export function computeStockExit(currentQuantity: number, exitQuantity: number): number {
  if (!Number.isFinite(exitQuantity) || exitQuantity <= 0) {
    throw new Error('La quantité sortie doit être strictement supérieure à zéro.');
  }
  if (exitQuantity > currentQuantity) {
    throw new Error(
      `Stock insuffisant : disponible ${currentQuantity}, sortie demandée ${exitQuantity}.`
    );
  }
  return Number((currentQuantity - exitQuantity).toFixed(4));
}

export function computeInventoryDifference(expectedQuantity: number, countedQuantity: number): number {
  if (!Number.isFinite(countedQuantity) || countedQuantity < 0) {
    throw new Error('La quantité comptée ne peut pas être négative.');
  }
  return Number((countedQuantity - expectedQuantity).toFixed(4));
}

export interface DashboardMetrics {
  totalActiveProducts: number;
  totalQuantityAvailable: number;
  totalStockCostValue: number;
  outOfStockCount: number;
  lowStockCount: number;
  healthyStockCount: number;
}

export function computeDashboardMetrics(products: Product[]): DashboardMetrics {
  const active = products.filter((p) => p.isActive);
  let totalQuantityAvailable = 0;
  let totalStockCostValue = 0;
  let outOfStockCount = 0;
  let lowStockCount = 0;
  let healthyStockCount = 0;

  for (const product of active) {
    totalQuantityAvailable += product.quantityOnHand;
    totalStockCostValue += product.quantityOnHand * product.purchasePrice;
    const status = getStockStatus(product.quantityOnHand, product.minimumStock);
    if (status === 'OUT_OF_STOCK') outOfStockCount += 1;
    else if (status === 'LOW_STOCK') lowStockCount += 1;
    else healthyStockCount += 1;
  }

  return {
    totalActiveProducts: active.length,
    totalQuantityAvailable: Number(totalQuantityAvailable.toFixed(2)),
    totalStockCostValue: Math.round(totalStockCostValue),
    outOfStockCount,
    lowStockCount,
    healthyStockCount,
  };
}

export interface CategoryDistributionItem {
  categoryId: string;
  categoryName: string;
  productCount: number;
  totalUnits: number;
  stockValue: number;
}

export function computeCategoryDistribution(
  products: Product[],
  categories: Category[]
): CategoryDistributionItem[] {
  const categoryMap = new Map<string, string>();
  for (const c of categories) {
    categoryMap.set(c.id, c.name);
  }

  const agg = new Map<string, CategoryDistributionItem>();
  for (const p of products) {
    if (!p.isActive) continue;
    const catName = categoryMap.get(p.categoryId) ?? 'Sans catégorie';
    const existing = agg.get(p.categoryId) ?? {
      categoryId: p.categoryId,
      categoryName: catName,
      productCount: 0,
      totalUnits: 0,
      stockValue: 0,
    };
    existing.productCount += 1;
    existing.totalUnits += p.quantityOnHand;
    existing.stockValue += Math.round(p.quantityOnHand * p.purchasePrice);
    agg.set(p.categoryId, existing);
  }

  return Array.from(agg.values()).sort((a, b) => b.stockValue - a.stockValue);
}

export interface TopExitedProduct {
  productId: string;
  productName: string;
  productSku: string;
  totalExited: number;
  operationsCount: number;
}

export function computeTopExitedProducts(movements: StockMovement[]): TopExitedProduct[] {
  const agg = new Map<string, TopExitedProduct>();
  for (const m of movements) {
    if (m.movementType !== 'OUT') continue;
    const current = agg.get(m.productId) ?? {
      productId: m.productId,
      productName: m.productName,
      productSku: m.productSku,
      totalExited: 0,
      operationsCount: 0,
    };
    current.totalExited += m.quantity;
    current.operationsCount += 1;
    agg.set(m.productId, current);
  }
  return Array.from(agg.values()).sort((a, b) => b.totalExited - a.totalExited);
}

export function canMemberPerform(
  member: BusinessMember | null | undefined,
  action: 'IN' | 'OUT' | 'PRODUCTS' | 'INVENTORY' | 'REPORTS' | 'USERS' | 'SETTINGS'
): boolean {
  if (!member || !member.isActive) return false;
  if (member.role === 'OWNER') return true;
  switch (action) {
    case 'IN':
      return member.canRecordIn;
    case 'OUT':
      return member.canRecordOut;
    case 'PRODUCTS':
      return member.canManageProducts;
    case 'INVENTORY':
      return member.canRunInventory;
    case 'REPORTS':
      return member.canViewReports;
    case 'USERS':
    case 'SETTINGS':
      return false;
  }
}

export function isCategoryUsedByProducts(categoryId: string, products: Product[]): boolean {
  return products.some((p) => p.categoryId === categoryId);
}

export interface WeeklyMovementBucket {
  dateKey: string;
  dayInitial: string;
  dayFull: string;
  inCount: number;
  outCount: number;
  adjustmentCount: number;
  totalOperations: number;
  totalUnitsMoved: number;
  heightPct: number;
  shade: 'empty' | 'light' | 'mid' | 'dark';
}

const DAY_INITIALS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'] as const;
const DAY_FULL_FR = [
  'Dimanche',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
] as const;

function toLocalDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function computeWeeklyMovementActivity(
  movements: StockMovement[],
  referenceDate: Date = new Date()
): WeeklyMovementBucket[] {
  const base = new Date(referenceDate);
  base.setHours(12, 0, 0, 0);

  const buckets: Omit<WeeklyMovementBucket, 'heightPct' | 'shade'>[] = [];
  const byKey = new Map<string, Omit<WeeklyMovementBucket, 'heightPct' | 'shade'>>();

  for (let offset = -6; offset <= 0; offset += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() + offset);
    const dateKey = toLocalDayKey(d);
    const dow = d.getDay();
    const item = {
      dateKey,
      dayInitial: DAY_INITIALS[dow],
      dayFull: DAY_FULL_FR[dow],
      inCount: 0,
      outCount: 0,
      adjustmentCount: 0,
      totalOperations: 0,
      totalUnitsMoved: 0,
    };
    buckets.push(item);
    byKey.set(dateKey, item);
  }

  for (const m of movements) {
    const d = m.occurredAt instanceof Date ? m.occurredAt : new Date(m.occurredAt);
    if (Number.isNaN(d.getTime())) continue;
    const target = byKey.get(toLocalDayKey(d));
    if (!target) continue;
    target.totalOperations += 1;
    target.totalUnitsMoved += Math.abs(m.quantity);
    if (m.movementType === 'IN' || m.movementType === 'OPENING') {
      target.inCount += 1;
    } else if (m.movementType === 'OUT') {
      target.outCount += 1;
    } else if (m.movementType === 'ADJUSTMENT') {
      target.adjustmentCount += 1;
    }
  }

  const maxOps = Math.max(...buckets.map((b) => b.totalOperations), 0);

  return buckets.map((b) => {
    if (b.totalOperations === 0 || maxOps === 0) {
      return {
        ...b,
        heightPct: 36,
        shade: 'empty' as const,
      };
    }
    const ratio = b.totalOperations / maxOps;
    const heightPct = Math.round(42 + ratio * 56);
    const shade: WeeklyMovementBucket['shade'] =
      ratio >= 0.85 ? 'dark' : ratio >= 0.45 ? 'mid' : 'light';
    return {
      ...b,
      heightPct,
      shade,
    };
  });
}


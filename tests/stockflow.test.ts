import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canMemberPerform,
  computeCategoryDistribution,
  computeDashboardMetrics,
  computeInventoryDifference,
  computeStockEntry,
  computeStockExit,
  computeTopExitedProducts,
  getStockStatus,
  isCategoryUsedByProducts,
} from '../src/lib/stockMath.ts';
import {
  productSchema,
  stockEntrySchema,
  stockExitSchema,
} from '../src/lib/validation.ts';
import { emailToKey, sanitizeImageUrl } from '../src/lib/format.ts';
import type { BusinessMember, Category, Product, StockMovement } from '../src/types/stockflow.ts';

const now = new Date();

const sampleCategories: Category[] = [
  { id: 'cat_1', name: 'Boissons', isArchived: false, createdAt: now, updatedAt: now },
  { id: 'cat_2', name: 'Alimentation', isArchived: false, createdAt: now, updatedAt: now },
];

const sampleProducts: Product[] = [
  {
    id: 'prd_1',
    name: 'Eau minérale 1.5L',
    sku: 'EAU-15',
    categoryId: 'cat_1',
    unit: 'Carton',
    purchasePrice: 2500,
    sellingPrice: 3200,
    quantityOnHand: 20,
    minimumStock: 5,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'prd_2',
    name: 'Riz parfumé 25kg',
    sku: 'RIZ-25',
    categoryId: 'cat_2',
    unit: 'Paquet',
    purchasePrice: 12000,
    quantityOnHand: 3,
    minimumStock: 5,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'prd_3',
    name: 'Huile végétale 5L',
    sku: 'HUI-05',
    categoryId: 'cat_2',
    unit: 'Litre',
    purchasePrice: 5500,
    quantityOnHand: 0,
    minimumStock: 4,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  },
];

test('1. Validation création produit avec schéma Zod', () => {
  const valid = productSchema.safeParse({
    name: 'Sucre blanc 1kg',
    sku: 'SUC-01',
    categoryId: 'cat_2',
    unit: 'Paquet',
    purchasePrice: 700,
    sellingPrice: 900,
    minimumStock: 10,
    initialQuantity: 50,
  });
  assert.equal(valid.success, true);

  const invalid = productSchema.safeParse({
    name: '',
    sku: 'SKU INVALID!',
    categoryId: 'cat_2',
    unit: 'Pièce',
    purchasePrice: -10,
    minimumStock: 0,
    initialQuantity: -1,
  });
  assert.equal(invalid.success, false);
});

test('2. Détection des états de stock (Disponible, Faible, Rupture)', () => {
  assert.equal(getStockStatus(20, 5), 'IN_STOCK');
  assert.equal(getStockStatus(3, 5), 'LOW_STOCK');
  assert.equal(getStockStatus(5, 5), 'LOW_STOCK');
  assert.equal(getStockStatus(0, 5), 'OUT_OF_STOCK');
});

test('3. Entrée de marchandises augmente le stock et rejette <= 0', () => {
  assert.equal(computeStockEntry(20, 15), 35);
  assert.throws(() => computeStockEntry(20, 0));
  assert.throws(() => computeStockEntry(20, -4));
  assert.equal(
    stockEntrySchema.safeParse({
      productId: 'prd_1',
      quantity: 10,
      unitCost: 2400,
      occurredAt: '2026-12-08',
    }).success,
    true
  );
});

test('4. Sortie de marchandises autorisée et refus si stock insuffisant', () => {
  assert.equal(computeStockExit(20, 8), 12);
  assert.equal(computeStockExit(20, 20), 0);
  assert.throws(() => computeStockExit(3, 4), /Stock insuffisant/);
  assert.throws(() => computeStockExit(0, 1), /Stock insuffisant/);
  assert.equal(
    stockExitSchema.safeParse({
      productId: 'prd_1',
      quantity: 5,
      reason: 'Vente',
      occurredAt: '2026-12-08',
    }).success,
    true
  );
});

test('5. Calcul automatique des écarts d’inventaire physique', () => {
  assert.equal(computeInventoryDifference(20, 18), -2);
  assert.equal(computeInventoryDifference(3, 5), 2);
  assert.equal(computeInventoryDifference(10, 10), 0);
  assert.throws(() => computeInventoryDifference(10, -1));
});

test('6. Calcul des indicateurs du tableau de bord et répartition par catégorie', () => {
  const metrics = computeDashboardMetrics(sampleProducts);
  assert.equal(metrics.totalActiveProducts, 3);
  assert.equal(metrics.totalQuantityAvailable, 23);
  assert.equal(metrics.totalStockCostValue, 20 * 2500 + 3 * 12000 + 0 * 5500);
  assert.equal(metrics.outOfStockCount, 1);
  assert.equal(metrics.lowStockCount, 1);
  assert.equal(metrics.healthyStockCount, 1);

  const dist = computeCategoryDistribution(sampleProducts, sampleCategories);
  assert.equal(dist.length, 2);
  assert.equal(dist[0].categoryId, 'cat_1');
});

test('7. Calcul des produits les plus sortis', () => {
  const movements: StockMovement[] = [
    {
      id: 'm1',
      productId: 'prd_1',
      productName: 'Eau minérale 1.5L',
      productSku: 'EAU-15',
      userId: 'u1',
      userName: 'Moussa',
      movementType: 'OUT',
      quantity: 6,
      quantityDelta: -6,
      previousQuantity: 20,
      newQuantity: 14,
      occurredAt: now,
      createdAt: now,
    },
    {
      id: 'm2',
      productId: 'prd_2',
      productName: 'Riz parfumé 25kg',
      productSku: 'RIZ-25',
      userId: 'u1',
      userName: 'Moussa',
      movementType: 'OUT',
      quantity: 12,
      quantityDelta: -12,
      previousQuantity: 15,
      newQuantity: 3,
      occurredAt: now,
      createdAt: now,
    },
  ];
  const top = computeTopExitedProducts(movements);
  assert.equal(top[0].productId, 'prd_2');
  assert.equal(top[0].totalExited, 12);
});

test('8. Contrôle des permissions OWNER vs EMPLOYEE et protection catégories', () => {
  const owner: BusinessMember = {
    uid: 'u_owner',
    fullName: 'Patron',
    email: 'patron@shop.com',
    role: 'OWNER',
    isActive: true,
    canRecordIn: true,
    canRecordOut: true,
    canManageProducts: true,
    canRunInventory: true,
    canViewReports: true,
    createdAt: now,
    updatedAt: now,
  };
  const employee: BusinessMember = {
    uid: 'u_emp',
    fullName: 'Vendeur',
    email: 'vendeur@shop.com',
    role: 'EMPLOYEE',
    isActive: true,
    canRecordIn: true,
    canRecordOut: true,
    canManageProducts: false,
    canRunInventory: false,
    canViewReports: false,
    createdAt: now,
    updatedAt: now,
  };
  const disabledEmployee: BusinessMember = { ...employee, isActive: false };

  assert.equal(canMemberPerform(owner, 'USERS'), true);
  assert.equal(canMemberPerform(owner, 'SETTINGS'), true);
  assert.equal(canMemberPerform(employee, 'IN'), true);
  assert.equal(canMemberPerform(employee, 'OUT'), true);
  assert.equal(canMemberPerform(employee, 'USERS'), false);
  assert.equal(canMemberPerform(employee, 'PRODUCTS'), false);
  assert.equal(canMemberPerform(disabledEmployee, 'IN'), false);

  assert.equal(isCategoryUsedByProducts('cat_1', sampleProducts), true);
  assert.equal(isCategoryUsedByProducts('cat_unused', sampleProducts), false);
});

test('9. Sécurité URLs et empreinte déterministe e-mail', () => {
  assert.equal(sanitizeImageUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeImageUrl('https://cdn.example.com/box.jpg'), 'https://cdn.example.com/box.jpg');
  assert.equal(emailToKey('Test@Shop.COM'), emailToKey('test@shop.com'));
});

test('10. Agrégation hebdomadaire des mouvements sur 7 jours', async () => {
  const { computeWeeklyMovementActivity } = await import('../src/lib/stockMath.ts');
  const ref = new Date('2026-12-08T12:00:00');
  const twoDaysAgo = new Date('2026-12-06T10:00:00');
  const sampleMovs: StockMovement[] = [
    {
      id: 'm_a',
      productId: 'prd_1',
      productName: 'Eau minérale',
      productSku: 'EAU-15',
      userId: 'u1',
      userName: 'Moussa',
      movementType: 'IN',
      quantity: 10,
      quantityDelta: 10,
      previousQuantity: 10,
      newQuantity: 20,
      occurredAt: ref,
      createdAt: ref,
    },
    {
      id: 'm_b',
      productId: 'prd_1',
      productName: 'Eau minérale',
      productSku: 'EAU-15',
      userId: 'u1',
      userName: 'Moussa',
      movementType: 'OUT',
      quantity: 4,
      quantityDelta: -4,
      previousQuantity: 20,
      newQuantity: 16,
      occurredAt: ref,
      createdAt: ref,
    },
    {
      id: 'm_c',
      productId: 'prd_2',
      productName: 'Riz',
      productSku: 'RIZ-25',
      userId: 'u1',
      userName: 'Moussa',
      movementType: 'ADJUSTMENT',
      quantity: 2,
      quantityDelta: -2,
      previousQuantity: 5,
      newQuantity: 3,
      occurredAt: twoDaysAgo,
      createdAt: twoDaysAgo,
    },
  ];

  const weekly = computeWeeklyMovementActivity(sampleMovs, ref);
  assert.equal(weekly.length, 7);
  const todayBucket = weekly[6];
  assert.equal(todayBucket.totalOperations, 2);
  assert.equal(todayBucket.inCount, 1);
  assert.equal(todayBucket.outCount, 1);
  assert.equal(todayBucket.shade, 'dark');
  assert.equal(weekly[0].shade, 'empty');
});


export type UserRole = 'OWNER' | 'EMPLOYEE';

export type CurrencyCode = 'XOF' | 'XAF' | 'EUR' | 'USD' | 'MAD' | 'GNF';

export type ProductUnit =
  | 'Pièce'
  | 'Carton'
  | 'Paquet'
  | 'Kilogramme'
  | 'Gramme'
  | 'Litre'
  | 'Mètre'
  | 'Autre';

export const PRODUCT_UNITS: ProductUnit[] = [
  'Pièce',
  'Carton',
  'Paquet',
  'Kilogramme',
  'Gramme',
  'Litre',
  'Mètre',
  'Autre',
];

export type MovementType = 'OPENING' | 'IN' | 'OUT' | 'ADJUSTMENT';

export const OUT_REASONS = [
  'Vente',
  'Perte',
  'Produit endommagé',
  'Utilisation interne',
  'Don',
  'Autre',
] as const;

export type OutReason = (typeof OUT_REASONS)[number];

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export interface MemberPermissions {
  canRecordIn: boolean;
  canRecordOut: boolean;
  canManageProducts: boolean;
  canRunInventory: boolean;
  canViewReports: boolean;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  role: UserRole;
  businessId: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Business {
  id: string;
  name: string;
  logoUrl?: string;
  phone?: string;
  address?: string;
  currency: CurrencyCode;
  ownerId: string;
  compactTables?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface BusinessMember extends MemberPermissions {
  uid: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  inviteId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Invitation extends MemberPermissions {
  id: string;
  email: string;
  fullName: string;
  businessId: string;
  businessName: string;
  role: 'EMPLOYEE';
  invitedBy: string;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED';
  acceptedUid?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Supplier {
  id: string;
  name: string;
  companyName?: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode?: string;
  description?: string;
  imageUrl?: string;
  categoryId: string;
  unit: ProductUnit;
  purchasePrice: number;
  sellingPrice?: number;
  quantityOnHand: number;
  minimumStock: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  userId: string;
  userName: string;
  movementType: MovementType;
  quantity: number;
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  unitCost?: number;
  reason?: string;
  supplierId?: string;
  supplierName?: string;
  reference?: string;
  notes?: string;
  sessionId?: string;
  occurredAt: Date;
  createdAt: Date;
}

export interface InventorySession {
  id: string;
  userId: string;
  userName: string;
  status: 'DRAFT' | 'COMPLETED';
  notes?: string;
  totalItems: number;
  discrepancyCount: number;
  startedAt: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface InventoryItem {
  id: string;
  sessionId: string;
  productId: string;
  productName: string;
  productSku: string;
  unit: string;
  expectedQuantity: number;
  countedQuantity: number;
  difference: number;
  notes?: string;
  updatedAt: Date;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: Date;
}

export type AppPage =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'entries'
  | 'exits'
  | 'inventory'
  | 'suppliers'
  | 'history'
  | 'reports'
  | 'users'
  | 'settings';

import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { emailToKey, sanitizeImageUrl } from '../lib/format.ts';
import {
  computeInventoryDifference,
  computeStockEntry,
  computeStockExit,
} from '../lib/stockMath.ts';
import type {
  AuditLog,
  Business,
  BusinessMember,
  Category,
  CurrencyCode,
  InventoryItem,
  InventorySession,
  Invitation,
  MemberPermissions,
  OutReason,
  Product,
  ProductUnit,
  StockMovement,
  Supplier,
  UserProfile,
} from '../types/stockflow.ts';

function toDate(val: unknown): Date {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return new Date();
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

function parseDateInput(dateStr: string): Timestamp {
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return Timestamp.now();
  }
  return Timestamp.fromDate(parsed);
}

// --- Profil, Entreprise & Invitations ---

export async function fetchUserWorkspace(uid: string): Promise<{
  profile: UserProfile | null;
  business: Business | null;
  member: BusinessMember | null;
}> {
  const userPath = `users/${uid}`;
  let userSnap;
  try {
    userSnap = await getDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (!userSnap.exists()) {
    return { profile: null, business: null, member: null };
  }

  const u = userSnap.data();
  const profile: UserProfile = {
    uid: u.uid,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    businessId: u.businessId,
    isActive: u.isActive,
    createdAt: toDate(u.createdAt),
    updatedAt: toDate(u.updatedAt),
  };

  const memberPath = `businesses/${profile.businessId}/members/${uid}`;
  const bizPath = `businesses/${profile.businessId}`;

  let memberSnap;
  try {
    memberSnap = await getDoc(doc(db, 'businesses', profile.businessId, 'members', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, memberPath);
  }

  if (!memberSnap.exists()) {
    return { profile, business: null, member: null };
  }

  const m = memberSnap.data();
  const member: BusinessMember = {
    uid: m.uid,
    fullName: m.fullName,
    email: m.email,
    role: m.role,
    isActive: m.isActive,
    canRecordIn: Boolean(m.canRecordIn),
    canRecordOut: Boolean(m.canRecordOut),
    canManageProducts: Boolean(m.canManageProducts),
    canRunInventory: Boolean(m.canRunInventory),
    canViewReports: Boolean(m.canViewReports),
    inviteId: m.inviteId,
    createdAt: toDate(m.createdAt),
    updatedAt: toDate(m.updatedAt),
  };

  if (!member.isActive) {
    return { profile, business: null, member };
  }

  let bizSnap;
  try {
    bizSnap = await getDoc(doc(db, 'businesses', profile.businessId));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, bizPath);
  }

  if (!bizSnap.exists()) {
    return { profile, business: null, member };
  }

  const b = bizSnap.data();
  const business: Business = {
    id: b.id,
    name: b.name,
    logoUrl: b.logoUrl,
    phone: b.phone,
    address: b.address,
    currency: b.currency,
    ownerId: b.ownerId,
    compactTables: Boolean(b.compactTables),
    createdAt: toDate(b.createdAt),
    updatedAt: toDate(b.updatedAt),
  };

  return { profile, business, member };
}

export async function fetchPendingInvitationForEmail(email: string): Promise<Invitation | null> {
  const key = emailToKey(email);
  const path = `invitations/${key}`;
  try {
    const snap = await getDoc(doc(db, 'invitations', key));
    if (!snap.exists()) return null;
    const d = snap.data();
    if (d.status !== 'PENDING') return null;
    return {
      id: snap.id,
      email: d.email,
      fullName: d.fullName,
      businessId: d.businessId,
      businessName: d.businessName,
      role: 'EMPLOYEE',
      invitedBy: d.invitedBy,
      status: d.status,
      canRecordIn: Boolean(d.canRecordIn),
      canRecordOut: Boolean(d.canRecordOut),
      canManageProducts: Boolean(d.canManageProducts),
      canRunInventory: Boolean(d.canRunInventory),
      canViewReports: Boolean(d.canViewReports),
      acceptedUid: d.acceptedUid,
      createdAt: toDate(d.createdAt),
      updatedAt: toDate(d.updatedAt),
    };
  } catch {
    // Aucune invitation ou accès refusé (non invité) : comportement normal
    return null;
  }
}

export async function bootstrapOwnerWorkspace(params: {
  uid: string;
  email: string;
  fullName: string;
  businessName: string;
  phone?: string;
  address?: string;
  currency: CurrencyCode;
}): Promise<void> {
  const businessId = makeId('biz');
  const now = serverTimestamp();

  let existingUserSnap;
  try {
    existingUserSnap = await getDoc(doc(db, 'users', params.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${params.uid}`);
  }

  const businessPayload: Record<string, unknown> = {
    id: businessId,
    name: params.businessName.trim(),
    currency: params.currency,
    ownerId: params.uid,
    compactTables: false,
    createdAt: now,
    updatedAt: now,
  };
  if (params.phone?.trim()) businessPayload.phone = params.phone.trim();
  if (params.address?.trim()) businessPayload.address = params.address.trim();

  const batch = writeBatch(db);
  batch.set(doc(db, 'businesses', businessId), businessPayload);

  batch.set(doc(db, 'businesses', businessId, 'members', params.uid), {
    uid: params.uid,
    fullName: params.fullName.trim(),
    email: params.email.trim().toLowerCase(),
    role: 'OWNER',
    isActive: true,
    canRecordIn: true,
    canRecordOut: true,
    canManageProducts: true,
    canRunInventory: true,
    canViewReports: true,
    createdAt: now,
    updatedAt: now,
  });

  if (existingUserSnap.exists()) {
    batch.update(doc(db, 'users', params.uid), {
      fullName: params.fullName.trim(),
      role: 'OWNER',
      businessId,
      isActive: true,
      updatedAt: now,
    });
  } else {
    batch.set(doc(db, 'users', params.uid), {
      uid: params.uid,
      fullName: params.fullName.trim(),
      email: params.email.trim().toLowerCase(),
      role: 'OWNER',
      businessId,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}`);
  }
}

export async function acceptEmployeeInvitation(params: {
  uid: string;
  email: string;
  fullName: string;
  invitation: Invitation;
}): Promise<void> {
  const { invitation } = params;
  let existingUserSnap;
  try {
    existingUserSnap = await getDoc(doc(db, 'users', params.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${params.uid}`);
  }
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'businesses', invitation.businessId, 'invitations', invitation.id), {
    status: 'ACCEPTED',
    acceptedUid: params.uid,
    updatedAt: now,
  });

  batch.update(doc(db, 'invitations', invitation.id), {
    status: 'ACCEPTED',
    acceptedUid: params.uid,
    updatedAt: now,
  });

  batch.set(doc(db, 'businesses', invitation.businessId, 'members', params.uid), {
    uid: params.uid,
    fullName: params.fullName.trim() || invitation.fullName,
    email: params.email.trim().toLowerCase(),
    role: 'EMPLOYEE',
    isActive: true,
    canRecordIn: invitation.canRecordIn,
    canRecordOut: invitation.canRecordOut,
    canManageProducts: invitation.canManageProducts,
    canRunInventory: invitation.canRunInventory,
    canViewReports: invitation.canViewReports,
    inviteId: invitation.id,
    createdAt: now,
    updatedAt: now,
  });

  if (existingUserSnap.exists()) {
    batch.update(doc(db, 'users', params.uid), {
      fullName: params.fullName.trim() || invitation.fullName,
      role: 'EMPLOYEE',
      businessId: invitation.businessId,
      isActive: true,
      updatedAt: now,
    });
  } else {
    batch.set(doc(db, 'users', params.uid), {
      uid: params.uid,
      fullName: params.fullName.trim() || invitation.fullName,
      email: params.email.trim().toLowerCase(),
      role: 'EMPLOYEE',
      businessId: invitation.businessId,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `invitations/${invitation.id}`);
  }
}

// --- Chargement des données d'entreprise ---

export async function listCategories(businessId: string): Promise<Category[]> {
  const path = `businesses/${businessId}/categories`;
  try {
    const q = query(collection(db, path), orderBy('name', 'asc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name,
        description: data.description,
        isArchived: Boolean(data.isArchived),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listSuppliers(businessId: string): Promise<Supplier[]> {
  const path = `businesses/${businessId}/suppliers`;
  try {
    const q = query(collection(db, path), orderBy('name', 'asc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name,
        companyName: data.companyName,
        phone: data.phone,
        email: data.email,
        address: data.address,
        notes: data.notes,
        isArchived: Boolean(data.isArchived),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listProducts(businessId: string): Promise<Product[]> {
  const path = `businesses/${businessId}/products`;
  try {
    const q = query(collection(db, path), orderBy('name', 'asc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name,
        sku: data.sku,
        barcode: data.barcode,
        description: data.description,
        imageUrl: data.imageUrl,
        categoryId: data.categoryId,
        unit: data.unit as ProductUnit,
        purchasePrice: Number(data.purchasePrice ?? 0),
        sellingPrice: data.sellingPrice !== undefined ? Number(data.sellingPrice) : undefined,
        quantityOnHand: Number(data.quantityOnHand ?? 0),
        minimumStock: Number(data.minimumStock ?? 0),
        isActive: Boolean(data.isActive),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listStockMovements(
  businessId: string,
  options: { isOwner: boolean; uid: string; max?: number }
): Promise<StockMovement[]> {
  const path = `businesses/${businessId}/stock_movements`;
  const max = options.max ?? 300;
  try {
    const colRef = collection(db, path);
    const q = options.isOwner
      ? query(colRef, orderBy('createdAt', 'desc'), limit(max))
      : query(colRef, where('userId', '==', options.uid), limit(max));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        productId: data.productId,
        productName: data.productName,
        productSku: data.productSku,
        userId: data.userId,
        userName: data.userName,
        movementType: data.movementType,
        quantity: Number(data.quantity ?? 0),
        quantityDelta: Number(data.quantityDelta ?? 0),
        previousQuantity: Number(data.previousQuantity ?? 0),
        newQuantity: Number(data.newQuantity ?? 0),
        unitCost: data.unitCost !== undefined ? Number(data.unitCost) : undefined,
        reason: data.reason,
        supplierId: data.supplierId,
        supplierName: data.supplierName,
        reference: data.reference,
        notes: data.notes,
        sessionId: data.sessionId,
        occurredAt: toDate(data.occurredAt),
        createdAt: toDate(data.createdAt),
      };
    });
    if (!options.isOwner) {
      list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    }
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listInventorySessions(businessId: string): Promise<InventorySession[]> {
  const path = `businesses/${businessId}/inventory_sessions`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        userName: data.userName,
        status: data.status,
        notes: data.notes,
        totalItems: Number(data.totalItems ?? 0),
        discrepancyCount: Number(data.discrepancyCount ?? 0),
        startedAt: toDate(data.startedAt),
        completedAt: data.completedAt ? toDate(data.completedAt) : undefined,
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listInventoryItems(
  businessId: string,
  sessionId: string
): Promise<InventoryItem[]> {
  const path = `businesses/${businessId}/inventory_sessions/${sessionId}/items`;
  try {
    const q = query(collection(db, path), orderBy('productName', 'asc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        sessionId: data.sessionId,
        productId: data.productId,
        productName: data.productName,
        productSku: data.productSku,
        unit: data.unit,
        expectedQuantity: Number(data.expectedQuantity ?? 0),
        countedQuantity: Number(data.countedQuantity ?? 0),
        difference: Number(data.difference ?? 0),
        notes: data.notes,
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listMembers(businessId: string): Promise<BusinessMember[]> {
  const path = `businesses/${businessId}/members`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: data.uid,
        fullName: data.fullName,
        email: data.email,
        role: data.role,
        isActive: Boolean(data.isActive),
        canRecordIn: Boolean(data.canRecordIn),
        canRecordOut: Boolean(data.canRecordOut),
        canManageProducts: Boolean(data.canManageProducts),
        canRunInventory: Boolean(data.canRunInventory),
        canViewReports: Boolean(data.canViewReports),
        inviteId: data.inviteId,
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listBusinessInvitations(businessId: string): Promise<Invitation[]> {
  const path = `businesses/${businessId}/invitations`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        email: data.email,
        fullName: data.fullName,
        businessId: data.businessId,
        businessName: data.businessName,
        role: 'EMPLOYEE',
        invitedBy: data.invitedBy,
        status: data.status,
        canRecordIn: Boolean(data.canRecordIn),
        canRecordOut: Boolean(data.canRecordOut),
        canManageProducts: Boolean(data.canManageProducts),
        canRunInventory: Boolean(data.canRunInventory),
        canViewReports: Boolean(data.canViewReports),
        acceptedUid: data.acceptedUid,
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listAuditLogs(businessId: string): Promise<AuditLog[]> {
  const path = `businesses/${businessId}/audit_logs`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        userName: data.userName,
        action: data.action,
        entityType: data.entityType,
        entityId: data.entityId,
        details: data.details,
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// --- Catégories ---

export async function createCategory(
  businessId: string,
  actor: { uid: string; fullName: string },
  input: { name: string; description?: string }
): Promise<string> {
  const id = makeId('cat');
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const payload: Record<string, unknown> = {
    name: input.name.trim(),
    isArchived: false,
    createdAt: now,
    updatedAt: now,
  };
  if (input.description?.trim()) payload.description = input.description.trim();

  batch.set(doc(db, 'businesses', businessId, 'categories', id), payload);
  batch.set(doc(db, 'businesses', businessId, 'audit_logs', makeId('aud')), {
    userId: actor.uid,
    userName: actor.fullName,
    action: 'CATEGORY_CREATED',
    entityType: 'category',
    entityId: id,
    details: `Catégorie créée : ${input.name.trim()}`,
    createdAt: now,
  });

  try {
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `businesses/${businessId}/categories/${id}`);
  }
}

export async function updateCategory(
  businessId: string,
  categoryId: string,
  input: { name: string; description?: string; isArchived: boolean }
): Promise<void> {
  const path = `businesses/${businessId}/categories/${categoryId}`;
  const payload: Record<string, unknown> = {
    name: input.name.trim(),
    description: input.description?.trim() ? input.description.trim() : deleteField(),
    isArchived: input.isArchived,
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, path), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCategory(
  businessId: string,
  categoryId: string,
  actor: { uid: string; fullName: string },
  categoryName: string
): Promise<void> {
  const path = `businesses/${businessId}/categories/${categoryId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, path));
  batch.set(doc(db, 'businesses', businessId, 'audit_logs', makeId('aud')), {
    userId: actor.uid,
    userName: actor.fullName,
    action: 'CATEGORY_DELETED',
    entityType: 'category',
    entityId: categoryId,
    details: `Catégorie supprimée : ${categoryName}`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Produits & Stock initial (OPENING) ---

export async function createProductWithOpeningStock(
  businessId: string,
  actor: { uid: string; fullName: string },
  input: {
    name: string;
    sku: string;
    barcode?: string;
    categoryId: string;
    imageUrl?: string;
    description?: string;
    unit: ProductUnit;
    purchasePrice: number;
    sellingPrice?: number;
    minimumStock: number;
    initialQuantity: number;
  }
): Promise<string> {
  const productId = makeId('prd');
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const cleanSku = input.sku.trim().toUpperCase();
  const safeImg = sanitizeImageUrl(input.imageUrl);

  const productPayload: Record<string, unknown> = {
    name: input.name.trim(),
    sku: cleanSku,
    categoryId: input.categoryId,
    unit: input.unit,
    purchasePrice: input.purchasePrice,
    quantityOnHand: input.initialQuantity,
    minimumStock: input.minimumStock,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  if (input.barcode?.trim()) productPayload.barcode = input.barcode.trim();
  if (input.description?.trim()) productPayload.description = input.description.trim();
  if (safeImg) productPayload.imageUrl = safeImg;
  if (input.sellingPrice !== undefined && Number.isFinite(input.sellingPrice)) {
    productPayload.sellingPrice = input.sellingPrice;
  }

  batch.set(doc(db, 'businesses', businessId, 'products', productId), productPayload);

  if (input.initialQuantity > 0) {
    const movId = makeId('mov');
    batch.set(doc(db, 'businesses', businessId, 'stock_movements', movId), {
      productId,
      productName: input.name.trim(),
      productSku: cleanSku,
      userId: actor.uid,
      userName: actor.fullName,
      movementType: 'OPENING',
      quantity: input.initialQuantity,
      quantityDelta: input.initialQuantity,
      previousQuantity: 0,
      newQuantity: input.initialQuantity,
      unitCost: input.purchasePrice,
      reference: `OUV-${cleanSku}`,
      notes: 'Stock initial à la création du produit',
      occurredAt: now,
      createdAt: now,
    });
  }

  batch.set(doc(db, 'businesses', businessId, 'audit_logs', makeId('aud')), {
    userId: actor.uid,
    userName: actor.fullName,
    action: 'PRODUCT_CREATED',
    entityType: 'product',
    entityId: productId,
    details: `Produit créé : ${input.name.trim()} (${cleanSku}) — Stock initial : ${input.initialQuantity}`,
    createdAt: now,
  });

  try {
    await batch.commit();
    return productId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `businesses/${businessId}/products/${productId}`);
  }
}

export async function updateProductDetails(
  businessId: string,
  productId: string,
  actor: { uid: string; fullName: string },
  input: {
    name: string;
    sku: string;
    barcode?: string;
    categoryId: string;
    imageUrl?: string;
    description?: string;
    unit: ProductUnit;
    purchasePrice: number;
    sellingPrice?: number;
    minimumStock: number;
    isActive: boolean;
  }
): Promise<void> {
  const path = `businesses/${businessId}/products/${productId}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const safeImg = sanitizeImageUrl(input.imageUrl);
  const cleanSku = input.sku.trim().toUpperCase();

  const updatePayload: Record<string, unknown> = {
    name: input.name.trim(),
    sku: cleanSku,
    barcode: input.barcode?.trim() ? input.barcode.trim() : deleteField(),
    description: input.description?.trim() ? input.description.trim() : deleteField(),
    imageUrl: safeImg ? safeImg : deleteField(),
    categoryId: input.categoryId,
    unit: input.unit,
    purchasePrice: input.purchasePrice,
    sellingPrice:
      input.sellingPrice !== undefined && Number.isFinite(input.sellingPrice)
        ? input.sellingPrice
        : deleteField(),
    minimumStock: input.minimumStock,
    isActive: input.isActive,
    updatedAt: now,
  };

  batch.update(doc(db, path), updatePayload);
  batch.set(doc(db, 'businesses', businessId, 'audit_logs', makeId('aud')), {
    userId: actor.uid,
    userName: actor.fullName,
    action: 'PRODUCT_UPDATED',
    entityType: 'product',
    entityId: productId,
    details: `Produit modifié : ${input.name.trim()} (${cleanSku})`,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Opérations atomiques d'Entrée (IN) et de Sortie (OUT) ---

export async function recordStockEntry(
  businessId: string,
  actor: { uid: string; fullName: string },
  input: {
    productId: string;
    quantity: number;
    unitCost: number;
    supplierId?: string;
    supplierName?: string;
    occurredAt: string;
    reference?: string;
    notes?: string;
  }
): Promise<string> {
  const prodRef = doc(db, 'businesses', businessId, 'products', input.productId);
  const movId = makeId('mov');
  const movRef = doc(db, 'businesses', businessId, 'stock_movements', movId);
  const audRef = doc(db, 'businesses', businessId, 'audit_logs', makeId('aud'));

  try {
    await runTransaction(db, async (tx) => {
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) {
        throw new Error('Produit introuvable.');
      }
      const p = prodSnap.data();
      const prevQty = Number(p.quantityOnHand ?? 0);
      const nextQty = computeStockEntry(prevQty, input.quantity);
      const now = serverTimestamp();

      tx.update(prodRef, {
        quantityOnHand: nextQty,
        purchasePrice: input.unitCost,
        updatedAt: now,
      });

      const movPayload: Record<string, unknown> = {
        productId: input.productId,
        productName: p.name,
        productSku: p.sku,
        userId: actor.uid,
        userName: actor.fullName,
        movementType: 'IN',
        quantity: input.quantity,
        quantityDelta: input.quantity,
        previousQuantity: prevQty,
        newQuantity: nextQty,
        unitCost: input.unitCost,
        occurredAt: parseDateInput(input.occurredAt),
        createdAt: now,
      };
      if (input.supplierId?.trim()) movPayload.supplierId = input.supplierId.trim();
      if (input.supplierName?.trim()) movPayload.supplierName = input.supplierName.trim();
      if (input.reference?.trim()) movPayload.reference = input.reference.trim();
      if (input.notes?.trim()) movPayload.notes = input.notes.trim();

      tx.set(movRef, movPayload);
      tx.set(audRef, {
        userId: actor.uid,
        userName: actor.fullName,
        action: 'STOCK_ENTRY',
        entityType: 'product',
        entityId: input.productId,
        details: `Entrée de +${input.quantity} ${p.unit} pour ${p.name} (${prevQty} → ${nextQty})`,
        createdAt: now,
      });
    });
    return movId;
  } catch (err) {
    if (err instanceof Error && err.message.includes('Produit introuvable')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/stock_movements/${movId}`);
  }
}

export async function recordStockExit(
  businessId: string,
  actor: { uid: string; fullName: string },
  input: {
    productId: string;
    quantity: number;
    reason: OutReason;
    occurredAt: string;
    notes?: string;
  }
): Promise<string> {
  const prodRef = doc(db, 'businesses', businessId, 'products', input.productId);
  const movId = makeId('mov');
  const movRef = doc(db, 'businesses', businessId, 'stock_movements', movId);
  const audRef = doc(db, 'businesses', businessId, 'audit_logs', makeId('aud'));

  try {
    await runTransaction(db, async (tx) => {
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) {
        throw new Error('Produit introuvable.');
      }
      const p = prodSnap.data();
      const prevQty = Number(p.quantityOnHand ?? 0);
      const nextQty = computeStockExit(prevQty, input.quantity);
      const now = serverTimestamp();

      tx.update(prodRef, {
        quantityOnHand: nextQty,
        updatedAt: now,
      });

      const movPayload: Record<string, unknown> = {
        productId: input.productId,
        productName: p.name,
        productSku: p.sku,
        userId: actor.uid,
        userName: actor.fullName,
        movementType: 'OUT',
        quantity: input.quantity,
        quantityDelta: -input.quantity,
        previousQuantity: prevQty,
        newQuantity: nextQty,
        reason: input.reason,
        occurredAt: parseDateInput(input.occurredAt),
        createdAt: now,
      };
      if (input.notes?.trim()) movPayload.notes = input.notes.trim();

      tx.set(movRef, movPayload);
      tx.set(audRef, {
        userId: actor.uid,
        userName: actor.fullName,
        action: 'STOCK_EXIT',
        entityType: 'product',
        entityId: input.productId,
        details: `Sortie (${input.reason}) de -${input.quantity} ${p.unit} pour ${p.name} (${prevQty} → ${nextQty})`,
        createdAt: now,
      });
    });
    return movId;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Stock insuffisant') ||
        err.message.includes('Produit introuvable') ||
        err.message.includes('strictement supérieure'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/stock_movements/${movId}`);
  }
}

// --- Inventaire physique & régularisation ---

export async function createInventorySession(
  businessId: string,
  actor: { uid: string; fullName: string },
  products: Product[],
  notes?: string
): Promise<string> {
  const activeProducts = products.filter((p) => p.isActive);
  const sessionId = makeId('inv');
  const now = serverTimestamp();

  const sessionPayload: Record<string, unknown> = {
    userId: actor.uid,
    userName: actor.fullName,
    status: 'DRAFT',
    totalItems: activeProducts.length,
    discrepancyCount: 0,
    startedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  if (notes?.trim()) sessionPayload.notes = notes.trim().slice(0, 600);

  const firstChunkSize = 449;
  const firstBatch = writeBatch(db);
  firstBatch.set(doc(db, 'businesses', businessId, 'inventory_sessions', sessionId), sessionPayload);

  for (const p of activeProducts.slice(0, firstChunkSize)) {
    firstBatch.set(doc(db, 'businesses', businessId, 'inventory_sessions', sessionId, 'items', p.id), {
      sessionId,
      productId: p.id,
      productName: p.name,
      productSku: p.sku,
      unit: p.unit,
      expectedQuantity: p.quantityOnHand,
      countedQuantity: p.quantityOnHand,
      difference: 0,
      updatedAt: now,
    });
  }

  try {
    await firstBatch.commit();
    for (let i = firstChunkSize; i < activeProducts.length; i += 450) {
      const chunk = activeProducts.slice(i, i + 450);
      const batch = writeBatch(db);
      for (const p of chunk) {
        batch.set(doc(db, 'businesses', businessId, 'inventory_sessions', sessionId, 'items', p.id), {
          sessionId,
          productId: p.id,
          productName: p.name,
          productSku: p.sku,
          unit: p.unit,
          expectedQuantity: p.quantityOnHand,
          countedQuantity: p.quantityOnHand,
          difference: 0,
          updatedAt: now,
        });
      }
      await batch.commit();
    }
    return sessionId;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `businesses/${businessId}/inventory_sessions/${sessionId}`
    );
  }
}

export async function saveInventoryCountDraft(
  businessId: string,
  sessionId: string,
  items: { productId: string; expectedQuantity: number; countedQuantity: number; notes?: string }[],
  sessionNotes?: string
): Promise<void> {
  const now = serverTimestamp();
  let discrepancyCount = 0;

  for (const item of items) {
    const diff = computeInventoryDifference(item.expectedQuantity, item.countedQuantity);
    if (diff !== 0) discrepancyCount += 1;
  }

  const sessPayload: Record<string, unknown> = {
    totalItems: items.length,
    discrepancyCount,
    notes: sessionNotes?.trim() ? sessionNotes.trim().slice(0, 600) : deleteField(),
    updatedAt: now,
  };

  try {
    const firstChunkSize = 449;
    const firstBatch = writeBatch(db);
    firstBatch.update(doc(db, 'businesses', businessId, 'inventory_sessions', sessionId), sessPayload);
    for (const item of items.slice(0, firstChunkSize)) {
      const diff = computeInventoryDifference(item.expectedQuantity, item.countedQuantity);
      firstBatch.update(
        doc(db, 'businesses', businessId, 'inventory_sessions', sessionId, 'items', item.productId),
        {
          countedQuantity: item.countedQuantity,
          difference: diff,
          notes: item.notes?.trim() ? item.notes.trim().slice(0, 400) : deleteField(),
          updatedAt: now,
        }
      );
    }
    await firstBatch.commit();

    for (let i = firstChunkSize; i < items.length; i += 450) {
      const batch = writeBatch(db);
      for (const item of items.slice(i, i + 450)) {
        const diff = computeInventoryDifference(item.expectedQuantity, item.countedQuantity);
        batch.update(
          doc(db, 'businesses', businessId, 'inventory_sessions', sessionId, 'items', item.productId),
          {
            countedQuantity: item.countedQuantity,
            difference: diff,
            notes: item.notes?.trim() ? item.notes.trim().slice(0, 400) : deleteField(),
            updatedAt: now,
          }
        );
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `businesses/${businessId}/inventory_sessions/${sessionId}`
    );
  }
}

export async function validateInventorySession(
  businessId: string,
  sessionId: string,
  actor: { uid: string; fullName: string },
  items: InventoryItem[],
  sessionNotes?: string
): Promise<void> {
  // Vérifier qu'un écart possède une justification
  for (const item of items) {
    const diff = computeInventoryDifference(item.expectedQuantity, item.countedQuantity);
    if (diff !== 0 && !item.notes?.trim()) {
      throw new Error(
        `Justification obligatoire pour l'écart constaté sur « ${item.productName} ».`
      );
    }
  }

  const sessionRef = doc(db, 'businesses', businessId, 'inventory_sessions', sessionId);

  try {
    await runTransaction(db, async (tx) => {
      const sessSnap = await tx.get(sessionRef);
      if (!sessSnap.exists()) throw new Error("Session d'inventaire introuvable.");
      if (sessSnap.data().status === 'COMPLETED') {
        throw new Error("Cette session d'inventaire est déjà clôturée.");
      }

      const productSnapshots = await Promise.all(
        items.map((item) =>
          tx.get(doc(db, 'businesses', businessId, 'products', item.productId))
        )
      );

      const now = serverTimestamp();
      let discrepancyCount = 0;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const prodSnap = productSnapshots[i];
        if (!prodSnap.exists()) continue;

        const currentQty = Number(prodSnap.data().quantityOnHand ?? 0);
        const diffFromCurrent = computeInventoryDifference(currentQty, item.countedQuantity);
        const diffFromExpected = computeInventoryDifference(
          item.expectedQuantity,
          item.countedQuantity
        );
        if (diffFromExpected !== 0) discrepancyCount += 1;

        const itemRef = doc(
          db,
          'businesses',
          businessId,
          'inventory_sessions',
          sessionId,
          'items',
          item.productId
        );
        const itemUpdate: Record<string, unknown> = {
          countedQuantity: item.countedQuantity,
          difference: diffFromExpected,
          notes: item.notes?.trim() ? item.notes.trim().slice(0, 400) : deleteField(),
          updatedAt: now,
        };
        tx.update(itemRef, itemUpdate);

        if (diffFromCurrent !== 0) {
          tx.update(doc(db, 'businesses', businessId, 'products', item.productId), {
            quantityOnHand: item.countedQuantity,
            updatedAt: now,
          });

          const movRef = doc(
            db,
            'businesses',
            businessId,
            'stock_movements',
            makeId('mov')
          );
          tx.set(movRef, {
            productId: item.productId,
            productName: item.productName,
            productSku: item.productSku,
            userId: actor.uid,
            userName: actor.fullName,
            movementType: 'ADJUSTMENT',
            quantity: Math.abs(diffFromCurrent),
            quantityDelta: diffFromCurrent,
            previousQuantity: currentQty,
            newQuantity: item.countedQuantity,
            reason: 'Régularisation inventaire',
            reference: sessionId.toUpperCase(),
            notes: item.notes?.trim() ? item.notes.trim().slice(0, 600) : 'Ajustement suite à inventaire physique',
            sessionId,
            occurredAt: now,
            createdAt: now,
          });
        }
      }

      const sessUpdate: Record<string, unknown> = {
        status: 'COMPLETED',
        totalItems: items.length,
        discrepancyCount,
        notes: sessionNotes?.trim() ? sessionNotes.trim().slice(0, 600) : deleteField(),
        completedAt: now,
        updatedAt: now,
      };
      tx.update(sessionRef, sessUpdate);

      tx.set(doc(db, 'businesses', businessId, 'audit_logs', makeId('aud')), {
        userId: actor.uid,
        userName: actor.fullName,
        action: 'INVENTORY_COMPLETED',
        entityType: 'inventory_session',
        entityId: sessionId,
        details: `Inventaire clôturé (${items.length} articles, ${discrepancyCount} écart(s) régularisé(s))`,
        createdAt: now,
      });
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Justification obligatoire') ||
        err.message.includes('déjà clôturée') ||
        err.message.includes('introuvable'))
    ) {
      throw err;
    }
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `businesses/${businessId}/inventory_sessions/${sessionId}`
    );
  }
}

// --- Fournisseurs ---

export async function createSupplier(
  businessId: string,
  actor: { uid: string; fullName: string },
  input: {
    name: string;
    companyName?: string;
    phone: string;
    email?: string;
    address?: string;
    notes?: string;
  }
): Promise<string> {
  const id = makeId('sup');
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const payload: Record<string, unknown> = {
    name: input.name.trim(),
    phone: input.phone.trim(),
    isArchived: false,
    createdAt: now,
    updatedAt: now,
  };
  if (input.companyName?.trim()) payload.companyName = input.companyName.trim();
  if (input.email?.trim()) payload.email = input.email.trim();
  if (input.address?.trim()) payload.address = input.address.trim();
  if (input.notes?.trim()) payload.notes = input.notes.trim();

  batch.set(doc(db, 'businesses', businessId, 'suppliers', id), payload);
  batch.set(doc(db, 'businesses', businessId, 'audit_logs', makeId('aud')), {
    userId: actor.uid,
    userName: actor.fullName,
    action: 'SUPPLIER_CREATED',
    entityType: 'supplier',
    entityId: id,
    details: `Fournisseur ajouté : ${input.name.trim()}`,
    createdAt: now,
  });

  try {
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `businesses/${businessId}/suppliers/${id}`);
  }
}

export async function updateSupplier(
  businessId: string,
  supplierId: string,
  input: {
    name: string;
    companyName?: string;
    phone: string;
    email?: string;
    address?: string;
    notes?: string;
    isArchived: boolean;
  }
): Promise<void> {
  const path = `businesses/${businessId}/suppliers/${supplierId}`;
  const payload: Record<string, unknown> = {
    name: input.name.trim(),
    companyName: input.companyName?.trim() ? input.companyName.trim() : deleteField(),
    phone: input.phone.trim(),
    email: input.email?.trim() ? input.email.trim() : deleteField(),
    address: input.address?.trim() ? input.address.trim() : deleteField(),
    notes: input.notes?.trim() ? input.notes.trim() : deleteField(),
    isArchived: input.isArchived,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, path), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Utilisateurs & Invitations (OWNER uniquement) ---

export async function inviteEmployee(
  business: Business,
  ownerUid: string,
  ownerName: string,
  input: {
    fullName: string;
    email: string;
  } & MemberPermissions
): Promise<string> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const inviteId = emailToKey(normalizedEmail);
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const payload = {
    email: normalizedEmail,
    fullName: input.fullName.trim(),
    businessId: business.id,
    businessName: business.name,
    role: 'EMPLOYEE' as const,
    invitedBy: ownerUid,
    status: 'PENDING' as const,
    canRecordIn: input.canRecordIn,
    canRecordOut: input.canRecordOut,
    canManageProducts: input.canManageProducts,
    canRunInventory: input.canRunInventory,
    canViewReports: input.canViewReports,
    createdAt: now,
    updatedAt: now,
  };

  batch.set(doc(db, 'invitations', inviteId), payload);
  batch.set(doc(db, 'businesses', business.id, 'invitations', inviteId), payload);
  batch.set(doc(db, 'businesses', business.id, 'audit_logs', makeId('aud')), {
    userId: ownerUid,
    userName: ownerName,
    action: 'EMPLOYEE_INVITED',
    entityType: 'invitation',
    entityId: inviteId,
    details: `Invitation envoyée à ${input.fullName.trim()} (${normalizedEmail})`,
    createdAt: now,
  });

  try {
    await batch.commit();
    return inviteId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `invitations/${inviteId}`);
  }
}

export async function revokeInvitation(businessId: string, inviteId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'businesses', businessId, 'invitations', inviteId));
  batch.delete(doc(db, 'invitations', inviteId));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `businesses/${businessId}/invitations/${inviteId}`);
  }
}

export async function updateMemberAccess(
  businessId: string,
  memberUid: string,
  actor: { uid: string; fullName: string },
  patch: {
    isActive: boolean;
  } & MemberPermissions
): Promise<void> {
  const path = `businesses/${businessId}/members/${memberUid}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, path), {
    isActive: patch.isActive,
    canRecordIn: patch.canRecordIn,
    canRecordOut: patch.canRecordOut,
    canManageProducts: patch.canManageProducts,
    canRunInventory: patch.canRunInventory,
    canViewReports: patch.canViewReports,
    updatedAt: now,
  });

  batch.set(doc(db, 'businesses', businessId, 'audit_logs', makeId('aud')), {
    userId: actor.uid,
    userName: actor.fullName,
    action: 'MEMBER_ACCESS_UPDATED',
    entityType: 'member',
    entityId: memberUid,
    details: `Accès mis à jour (statut: ${patch.isActive ? 'Actif' : 'Désactivé'})`,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Paramètres ---

export async function updateBusinessSettings(
  businessId: string,
  actor: { uid: string; fullName: string },
  input: {
    name: string;
    logoUrl?: string;
    phone?: string;
    address?: string;
    currency: CurrencyCode;
    compactTables: boolean;
  }
): Promise<void> {
  const path = `businesses/${businessId}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const safeLogo = sanitizeImageUrl(input.logoUrl);

  const payload: Record<string, unknown> = {
    name: input.name.trim(),
    logoUrl: safeLogo ? safeLogo : deleteField(),
    phone: input.phone?.trim() ? input.phone.trim() : deleteField(),
    address: input.address?.trim() ? input.address.trim() : deleteField(),
    currency: input.currency,
    compactTables: input.compactTables,
    updatedAt: now,
  };

  batch.update(doc(db, path), payload);
  batch.set(doc(db, 'businesses', businessId, 'audit_logs', makeId('aud')), {
    userId: actor.uid,
    userName: actor.fullName,
    action: 'BUSINESS_UPDATED',
    entityType: 'business',
    entityId: businessId,
    details: `Paramètres de l'entreprise mis à jour (${input.name.trim()}, ${input.currency})`,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateOwnProfileName(
  businessId: string,
  uid: string,
  fullName: string
): Promise<void> {
  const cleanName = fullName.trim();
  const batch = writeBatch(db);
  const now = serverTimestamp();
  batch.update(doc(db, 'users', uid), { fullName: cleanName, updatedAt: now });
  batch.update(doc(db, 'businesses', businessId, 'members', uid), {
    fullName: cleanName,
    updatedAt: now,
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

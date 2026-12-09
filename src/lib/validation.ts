import { z } from 'zod';
import { OUT_REASONS, PRODUCT_UNITS } from '../types/stockflow.ts';

export const onboardingSchema = z.object({
  fullName: z.string().trim().min(2, 'Nom complet requis (2 caractères min.)').max(120),
  businessName: z.string().trim().min(2, 'Nom du commerce requis').max(140),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  address: z.string().trim().max(240).optional().or(z.literal('')),
  currency: z.enum(['XOF', 'XAF', 'EUR', 'USD', 'MAD', 'GNF']),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Le nom de la catégorie est requis').max(100),
  description: z.string().trim().max(400).optional().or(z.literal('')),
});

export const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Le nom du fournisseur est requis').max(120),
  companyName: z.string().trim().max(140).optional().or(z.literal('')),
  phone: z.string().trim().min(3, 'Numéro de téléphone requis').max(40),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Adresse e-mail invalide')
    .optional()
    .or(z.literal('')),
  address: z.string().trim().max(240).optional().or(z.literal('')),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const productSchema = z.object({
  name: z.string().trim().min(1, 'Le nom du produit est requis').max(140),
  sku: z
    .string()
    .trim()
    .min(1, 'La référence (SKU) est requise')
    .max(64)
    .regex(/^[a-zA-Z0-9._\-/]+$/, 'Utilisez uniquement lettres, chiffres, tirets ou points'),
  barcode: z.string().trim().max(64).optional().or(z.literal('')),
  categoryId: z.string().trim().min(1, 'Sélectionnez une catégorie').max(128),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => !v || /^https?:\/\//i.test(v) || v.startsWith('/src/assets/'),
      'URL image invalide (http:// ou https://)'
    )
    .optional()
    .or(z.literal('')),
  description: z.string().trim().max(1000).optional().or(z.literal('')),
  unit: z.enum(PRODUCT_UNITS as [string, ...string[]]),
  purchasePrice: z.coerce.number().min(0, "Le prix d'achat doit être positif"),
  sellingPrice: z.union([z.coerce.number().min(0), z.literal('')]).optional(),
  minimumStock: z.coerce.number().min(0, 'Le seuil minimum doit être positif ou nul'),
  initialQuantity: z.coerce.number().min(0, 'La quantité initiale ne peut pas être négative'),
});

export const stockEntrySchema = z.object({
  productId: z.string().trim().min(1, 'Sélectionnez un produit'),
  quantity: z.coerce.number().positive('La quantité reçue doit être supérieure à 0'),
  unitCost: z.coerce.number().min(0, 'Le prix unitaire doit être positif ou nul'),
  supplierId: z.string().trim().optional().or(z.literal('')),
  occurredAt: z.string().min(1, 'Date de réception requise'),
  reference: z.string().trim().max(100).optional().or(z.literal('')),
  notes: z.string().trim().max(600).optional().or(z.literal('')),
});

export const stockExitSchema = z.object({
  productId: z.string().trim().min(1, 'Sélectionnez un produit'),
  quantity: z.coerce.number().positive('La quantité doit être supérieure à 0'),
  reason: z.enum(OUT_REASONS),
  occurredAt: z.string().min(1, 'Date requise'),
  notes: z.string().trim().max(600).optional().or(z.literal('')),
});

export const inviteEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, 'Nom complet requis').max(120),
  email: z.string().trim().email('Adresse e-mail invalide').max(200),
  canRecordIn: z.boolean(),
  canRecordOut: z.boolean(),
  canManageProducts: z.boolean(),
  canRunInventory: z.boolean(),
  canViewReports: z.boolean(),
});

export const businessSettingsSchema = z.object({
  name: z.string().trim().min(2, 'Nom du commerce requis').max(140),
  logoUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => !v || /^https?:\/\//i.test(v),
      'URL logo invalide (http:// ou https://)'
    )
    .optional()
    .or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  address: z.string().trim().max(240).optional().or(z.literal('')),
  currency: z.enum(['XOF', 'XAF', 'EUR', 'USD', 'MAD', 'GNF']),
  compactTables: z.boolean(),
});

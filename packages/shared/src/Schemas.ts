import { z } from 'zod';
import {
  COMMISSION_ROLES,
  MOBILE_ROLES,
  CONSULTATION_TYPES,
  RATE_TYPES,
  SEASONS,
} from './Constants';
import { isValidEmail, isValidPhone, normalizePhone } from './Utils';

const requiredString = (label: string, min = 1, max = 200) =>
  z
    .string()
    .trim()
    .min(min, min === 1 ? `${label} is required` : `${label} must be at least ${min} characters`)
    .max(max, `${label} is too long`);

const phoneField = z
  .string()
  .trim()
  .refine((v) => isValidPhone(v), 'Enter a valid 10-digit Indian mobile number');

const optionalEmailField = z
  .string()
  .trim()
  .refine((v) => v === '' || isValidEmail(v), 'Enter a valid email address');

export const emailLoginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').refine(isValidEmail, 'Enter a valid email address'),
  password: requiredString('Password', 6, 72),
});
export type EmailLoginValues = z.infer<typeof emailLoginSchema>;

export const phoneSchema = z.object({ phone: phoneField });
export type PhoneValues = z.infer<typeof phoneSchema>;

export const otpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
});
export type OtpValues = z.infer<typeof otpSchema>;

export const registrationSchema = z.object({
  full_name: requiredString('Full name', 3, 80),
  phone: phoneField,
  email: optionalEmailField,
  village_id: requiredString('Village'),
  address: requiredString('Address', 5, 240),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
  photo_url: z.string().optional().nullable(),
});
export type RegistrationValues = z.infer<typeof registrationSchema>;

export const mobileRegistrationSchema = z
  .object({
    role: z.enum(MOBILE_ROLES),
    full_name: requiredString('Full name', 3, 80),
    phone: phoneField,
    email: z.string().trim().min(1, 'Email is required').refine(isValidEmail, 'Enter a valid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters').max(72, 'Password must be at most 72 characters'),
    village_id: z.string().trim().optional().default(''),
    address: z.string().trim().optional().default(''),
    pincode: z.string().trim().optional().default(''),
    photo_url: z.string().optional().nullable(),
    crop_ids: z.array(z.string()).optional().default([]),
  })
  .superRefine((value, ctx) => {
    if (value.role !== 'farmer') return;
    if (!value.village_id) {
      ctx.addIssue({ code: 'custom', path: ['village_id'], message: 'Village is required' });
    }
    if (value.address.length < 5) {
      ctx.addIssue({ code: 'custom', path: ['address'], message: 'Address must be at least 5 characters' });
    }
    if (!/^\d{6}$/.test(value.pincode)) {
      ctx.addIssue({ code: 'custom', path: ['pincode'], message: 'Enter a valid 6-digit pincode' });
    }
  });
export type MobileRegistrationValues = z.infer<typeof mobileRegistrationSchema>;

export const profileBasicsSchema = z.object({
  full_name: requiredString('Full name', 3, 80),
  language: requiredString('Language', 2, 20),
});
export type ProfileBasicsValues = z.infer<typeof profileBasicsSchema>;

export const checkoutSchema = z.object({
  delivery_address: requiredString('Delivery address', 5, 240),
  village_id: requiredString('Village'),
});
export type CheckoutValues = z.infer<typeof checkoutSchema>;

export const querySchema = z.object({
  subject: requiredString('Subject', 4, 120),
  description: requiredString('Description', 10, 1000),
});
export type QueryValues = z.infer<typeof querySchema>;

export const resolveQuerySchema = z.object({
  note: requiredString('Resolution note', 5, 1000),
});
export type ResolveQueryValues = z.infer<typeof resolveQuerySchema>;

export const consultationSchema = z.object({
  type: z.enum(CONSULTATION_TYPES),
  preferred_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a valid date'),
  notes: z.string().trim().max(500).optional().default(''),
});
export type ConsultationValues = z.infer<typeof consultationSchema>;

export const visitReportSchema = z.object({
  village_id: requiredString('Village'),
  visit_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a valid date'),
  farmers_contacted: z.number({ error: 'Enter a number' }).int().min(0, 'Cannot be negative').max(5000),
  new_registrations: z.number({ error: 'Enter a number' }).int().min(0).max(5000),
  orders_generated: z.number({ error: 'Enter a number' }).int().min(0).max(5000),
  product_discussions: requiredString('Product discussions', 3, 1000),
  feedback: z.string().trim().max(1000).optional().default(''),
  issues: z.string().trim().max(1000).optional().default(''),
  photo_urls: z.array(z.string()).max(4).optional().default([]),
});
export type VisitReportValues = z.infer<typeof visitReportSchema>;

export const cancelOrderSchema = z.object({
  reason: requiredString('Reason', 5, 240),
});
export type CancelOrderValues = z.infer<typeof cancelOrderSchema>;

/* ───────────────────────── Admin schemas ───────────────────────── */

export const villageSchema = z.object({
  name: requiredString('Village name', 2, 80),
  taluka: requiredString('Taluka', 2, 80),
  district: requiredString('District', 2, 80),
  state: requiredString('State', 2, 80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
  assigned_channel_partner_id: z.string().optional().nullable(),
  is_active: z.boolean().optional().default(true),
});
export type VillageValues = z.infer<typeof villageSchema>;

export const adminUserSchema = z.object({
  full_name: requiredString('Full name', 3, 80),
  email: z.string().trim().min(1, 'Email is required').refine(isValidEmail, 'Enter a valid email address'),
  phone: phoneField,
  role: z.enum(COMMISSION_ROLES),
  password: z.string().min(6, 'Password must be at least 6 characters').max(72),
});
export type AdminUserValues = z.infer<typeof adminUserSchema>;

export const productSchema = z.object({
  name: requiredString('Product name', 3, 120),
  brand_id: z.string().optional().nullable(),
  category_id: requiredString('Category'),
  description: requiredString('Description', 10, 2000),
  composition: z.string().trim().max(500).optional().default(''),
  specifications: z.string().trim().max(1000).optional().default(''),
  usage_instructions: z.string().trim().max(2000).optional().default(''),
  recommended_dosage: z.string().trim().max(500).optional().default(''),
  images: z.array(z.string().trim().min(1)).max(6, 'Up to 6 images').optional().default([]),
  is_active: z.boolean().optional().default(true),
  crops: z.array(z.string().trim().min(1)).optional().default([]),
  pests: z.array(z.string().trim().min(1)).optional().default([]),
  diseases: z.array(z.string().trim().min(1)).optional().default([]),
});
export type ProductValues = z.infer<typeof productSchema>;

export const variantSchema = z.object({
  pack_size: requiredString('Pack size', 1, 40),
  price: z.number({ error: 'Enter price' }).positive('Price must be greater than 0').max(1000000),
  is_active: z.boolean().optional().default(true),
  opening_stock: z.number({ error: 'Enter stock' }).int().min(0).max(1000000).optional().default(0),
  low_stock_threshold: z.number({ error: 'Enter threshold' }).int().min(0).max(100000).optional().default(20),
});
export type VariantValues = z.infer<typeof variantSchema>;

export const commissionRuleSchema = z
  .object({
    role: z.enum(COMMISSION_ROLES),
    scope: z.enum(['global', 'category', 'product']),
    product_id: z.string().optional().nullable(),
    category_id: z.string().optional().nullable(),
    rate_type: z.enum(RATE_TYPES),
    rate_value: z.number({ error: 'Enter a rate' }).positive('Rate must be greater than 0').max(100000),
    is_active: z.boolean().optional().default(true),
  })
  .refine((v) => v.scope !== 'product' || !!v.product_id, { message: 'Select a product', path: ['product_id'] })
  .refine((v) => v.scope !== 'category' || !!v.category_id, { message: 'Select a category', path: ['category_id'] })
  .refine((v) => !(v.rate_type === 'percentage' && v.rate_value > 100), {
    message: 'Percentage cannot exceed 100',
    path: ['rate_value'],
  });
export type CommissionRuleValues = z.infer<typeof commissionRuleSchema>;

export const stockAdjustSchema = z.object({
  type: z.enum(['received', 'damaged', 'adjustment']),
  qty: z.number({ error: 'Enter quantity' }).int().min(1, 'Quantity must be at least 1').max(1000000),
  note: requiredString('Note', 3, 200),
});
export type StockAdjustValues = z.infer<typeof stockAdjustSchema>;

export const cropSchema = z.object({
  name: requiredString('Crop name', 2, 80),
  image_url: z.string().trim().url('Enter a valid image URL').or(z.literal('')).optional().default(''),
});
export type CropValues = z.infer<typeof cropSchema>;

export const cropStageSchema = z.object({
  crop_id: requiredString('Crop'),
  name: requiredString('Stage name', 2, 80),
  order_index: z.number({ error: 'Enter order' }).int().min(1).max(99).optional().default(1),
});
export type CropStageValues = z.infer<typeof cropStageSchema>;

export const cropProblemSchema = z.object({
  stage_id: requiredString('Stage'),
  name: requiredString('Problem name', 2, 120),
  description: z.string().trim().max(1000).optional().default(''),
});
export type CropProblemValues = z.infer<typeof cropProblemSchema>;

export const cropSolutionSchema = z.object({
  problem_id: requiredString('Problem'),
  product_id: z.string().optional().nullable(),
  per_acre_dose: requiredString('Per-acre dose', 1, 80),
  note: z.string().trim().max(500).optional().default(''),
});
export type CropSolutionValues = z.infer<typeof cropSolutionSchema>;

export const farmerCropSchema = z.object({
  crop_id: requiredString('Crop'),
  season: z.enum(SEASONS),
  year: z.number({ error: 'Enter year' }).int().min(2000).max(2100),
});
export type FarmerCropValues = z.infer<typeof farmerCropSchema>;

export const farmerRegistrationByStaffSchema = registrationSchema.extend({
  crop_id: z.string().optional().nullable(),
  season: z.enum(SEASONS).optional(),
  year: z.number().int().optional(),
});
export type StaffFarmerRegistrationValues = z.infer<typeof farmerRegistrationByStaffSchema>;

export const consultationUpdateSchema = z.object({
  status: z.enum(['requested', 'scheduled', 'completed', 'cancelled']),
  assigned_agronomist_id: z.string().optional().nullable(),
  preferred_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export function normalizePhoneValue(phone: string): string {
  return normalizePhone(phone);
}

import { z } from 'zod';

const phoneRegex = /^\+?[0-9\s-]{7,20}$/;
const postalCodeRegex = /^[A-Za-z0-9\s-]{4,12}$/;

const phoneFieldSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z
    .string()
    .trim()
    .regex(phoneRegex, 'Invalid phone number format')
    .max(20, 'Phone number must not exceed 20 characters')
    .nullable()
);

export const updateUserProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(150, 'Name must not exceed 150 characters')
      .optional(),
    phone: phoneFieldSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.phone !== undefined, {
    message: 'At least one profile field (name or phone) must be provided',
  });

export const upsertFarmerProfileSchema = z.object({
  farmName: z
    .string({ error: 'Farm name is required' })
    .trim()
    .min(2, 'Farm name must be at least 2 characters')
    .max(150, 'Farm name must not exceed 150 characters'),
  farmLocation: z
    .string({ error: 'Farm location is required' })
    .trim()
    .min(2, 'Farm location must be at least 2 characters')
    .max(150, 'Farm location must not exceed 150 characters'),
  mandiRegion: z
    .string({ error: 'Mandi region is required' })
    .trim()
    .min(2, 'Mandi region must be at least 2 characters')
    .max(120, 'Mandi region must not exceed 120 characters'),
});

export const updateFarmerProfileSchema = upsertFarmerProfileSchema
  .partial()
  .refine(
    (data) =>
      data.farmName !== undefined ||
      data.farmLocation !== undefined ||
      data.mandiRegion !== undefined,
    {
      message: 'At least one farmer profile field must be provided',
    }
  );

const buyerTypeSchema = z
  .string({ error: 'Buyer type is required' })
  .trim()
  .transform((val) => val.toUpperCase())
  .pipe(
    z.enum(['HOUSEHOLD', 'RETAIL_STORE', 'BULK_COOPERATIVE'], {
      error: 'Buyer type must be HOUSEHOLD, RETAIL_STORE, or BULK_COOPERATIVE',
    })
  );

const businessNameSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z
    .string()
    .trim()
    .min(2, 'Business name must be at least 2 characters')
    .max(150, 'Business name must not exceed 150 characters')
    .nullable()
);

export const upsertBuyerProfileSchema = z.object({
  buyerType: buyerTypeSchema,
  businessName: businessNameSchema.optional(),
  preferredLocation: z
    .string({ error: 'Preferred location is required' })
    .trim()
    .min(2, 'Preferred location must be at least 2 characters')
    .max(150, 'Preferred location must not exceed 150 characters'),
});

export const updateBuyerProfileSchema = z
  .object({
    buyerType: buyerTypeSchema.optional(),
    businessName: businessNameSchema.optional(),
    preferredLocation: z
      .string()
      .trim()
      .min(2, 'Preferred location must be at least 2 characters')
      .max(150, 'Preferred location must not exceed 150 characters')
      .optional(),
  })
  .refine(
    (data) =>
      data.buyerType !== undefined ||
      data.businessName !== undefined ||
      data.preferredLocation !== undefined,
    {
      message: 'At least one buyer profile field must be provided',
    }
  );

export const addressIdParamSchema = z.object({
  addressId: z.coerce.number().int().positive('Invalid address ID'),
});

const addressLine2Schema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z
    .string()
    .trim()
    .max(255, 'Address line 2 must not exceed 255 characters')
    .nullable()
);

export const createAddressSchema = z.object({
  label: z
    .string({ error: 'Address label is required' })
    .trim()
    .min(1, 'Address label is required')
    .max(60, 'Address label must not exceed 60 characters'),
  recipientName: z
    .string({ error: 'Recipient name is required' })
    .trim()
    .min(2, 'Recipient name must be at least 2 characters')
    .max(150, 'Recipient name must not exceed 150 characters'),
  recipientPhone: z
    .string({ error: 'Recipient phone is required' })
    .trim()
    .regex(phoneRegex, 'Invalid recipient phone format')
    .max(20, 'Recipient phone must not exceed 20 characters'),
  addressLine1: z
    .string({ error: 'Address line 1 is required' })
    .trim()
    .min(3, 'Address line 1 must be at least 3 characters')
    .max(255, 'Address line 1 must not exceed 255 characters'),
  addressLine2: addressLine2Schema.optional(),
  city: z
    .string({ error: 'City is required' })
    .trim()
    .min(2, 'City must be at least 2 characters')
    .max(100, 'City must not exceed 100 characters'),
  state: z
    .string({ error: 'State is required' })
    .trim()
    .min(2, 'State must be at least 2 characters')
    .max(100, 'State must not exceed 100 characters'),
  postalCode: z
    .string({ error: 'Postal code is required' })
    .trim()
    .regex(postalCodeRegex, 'Invalid postal code format')
    .max(12, 'Postal code must not exceed 12 characters'),
  isDefault: z.boolean().optional(),
});

export const updateAddressSchema = createAddressSchema
  .partial()
  .refine((data) => Object.values(data).some((val) => val !== undefined), {
    message: 'At least one address field must be provided for update',
  });

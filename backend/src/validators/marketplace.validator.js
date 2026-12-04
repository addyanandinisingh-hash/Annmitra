import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isSafeHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const emptyStringToNull = (val) =>
  typeof val === 'string' && val.trim() === '' ? null : val;

const optionalBooleanQuery = z.preprocess((val) => {
  if (val === undefined || val === '') return undefined;
  if (val === true || val === 'true') return true;
  if (val === false || val === 'false') return false;
  return val;
}, z.boolean({ error: 'Value must be true or false' }).optional());

export const safeImageUrlSchema = z
  .string({ error: 'Image URL is required' })
  .trim()
  .min(1, 'Image URL is required')
  .max(500, 'Image URL must not exceed 500 characters')
  .refine(isSafeHttpUrl, {
    message: 'Image URL must be a valid http or https URL',
  });

export const categoryIdParamSchema = z.object({
  categoryId: z.coerce.number().int().positive('Invalid category ID'),
});

export const categoryIdentifierParamSchema = z.object({
  identifier: z
    .string({ error: 'Category identifier is required' })
    .trim()
    .min(1, 'Category identifier is required')
    .max(60, 'Category identifier is too long'),
});

export const createCategorySchema = z.object({
  slug: z
    .string({ error: 'Category slug is required' })
    .trim()
    .toLowerCase()
    .min(2, 'Slug must be at least 2 characters')
    .max(60, 'Slug must not exceed 60 characters')
    .regex(slugRegex, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  name: z
    .string({ error: 'Category name is required' })
    .trim()
    .min(2, 'Category name must be at least 2 characters')
    .max(100, 'Category name must not exceed 100 characters'),
  icon: z
    .string({ error: 'Category icon is required' })
    .trim()
    .min(1, 'Category icon is required')
    .max(16, 'Category icon must not exceed 16 characters'),
});

export const updateCategorySchema = createCategorySchema
  .partial()
  .refine((data) => Object.values(data).some((val) => val !== undefined), {
    message: 'At least one category field must be provided for update',
  });

export const cropUnitSchema = z
  .string({ error: 'Unit is required' })
  .trim()
  .transform((val) => val.toUpperCase())
  .pipe(
    z.enum(['KG', 'QUINTAL', 'CRATE', 'DOZEN', 'PIECE'], {
      error: 'Unit must be one of kg, quintal, crate, dozen, or piece',
    })
  );

export const listingIdParamSchema = z.object({
  listingId: z.coerce.number().int().positive('Invalid listing ID'),
});

export const listingImageParamsSchema = z.object({
  listingId: z.coerce.number().int().positive('Invalid listing ID'),
  imageId: z.coerce.number().int().positive('Invalid image ID'),
});

export const createListingImageSchema = z.object({
  imageUrl: safeImageUrlSchema,
  isPrimary: z.boolean().optional(),
  displayOrder: z.coerce
    .number()
    .int('Display order must be an integer')
    .min(0, 'Display order cannot be negative')
    .max(32767, 'Display order exceeds limit')
    .optional(),
});

export const updateListingImageSchema = createListingImageSchema
  .partial()
  .refine((data) => Object.values(data).some((val) => val !== undefined), {
    message: 'At least one image field must be provided for update',
  });

const createCropImagesArraySchema = z
  .array(createListingImageSchema)
  .max(10, 'A listing can have at most 10 images')
  .superRefine((images, ctx) => {
    const primaryCount = images.filter((img) => img.isPrimary === true).length;
    if (primaryCount > 1) {
      ctx.addIssue({
        code: 'custom',
        message: 'At most one image can be marked as primary',
      });
    }

    const seenOrders = new Set();
    for (const img of images) {
      if (img.displayOrder !== undefined) {
        if (seenOrders.has(img.displayOrder)) {
          ctx.addIssue({
            code: 'custom',
            message: `Duplicate displayOrder value: ${img.displayOrder}`,
          });
          break;
        }
        seenOrders.add(img.displayOrder);
      }
    }
  });

export const createCropSchema = z.object({
  categoryId: z.coerce.number().int().positive('Valid category ID is required'),
  cropName: z
    .string({ error: 'Crop name is required' })
    .trim()
    .min(2, 'Crop name must be at least 2 characters')
    .max(150, 'Crop name must not exceed 150 characters'),
  hindiName: z
    .preprocess(
      emptyStringToNull,
      z
        .string()
        .trim()
        .min(1, 'Hindi name must not be empty')
        .max(150, 'Hindi name must not exceed 150 characters')
        .nullable()
    )
    .optional(),
  description: z
    .string({ error: 'Description is required' })
    .trim()
    .min(5, 'Description must be at least 5 characters')
    .max(5000, 'Description must not exceed 5000 characters'),
  pricePerUnit: z.coerce
    .number({ error: 'Price per unit must be a number' })
    .positive('Price per unit must be greater than 0')
    .max(10000000, 'Price per unit exceeds maximum limit'),
  unit: cropUnitSchema,
  minOrderQty: z.coerce
    .number({ error: 'Minimum order quantity must be a number' })
    .int('Minimum order quantity must be an integer')
    .positive('Minimum order quantity must be at least 1'),
  availableQty: z.coerce
    .number({ error: 'Available quantity must be a number' })
    .int('Available quantity must be an integer')
    .min(0, 'Available quantity cannot be negative'),
  harvestDate: z.coerce.date({ error: 'Valid harvest date is required' }),
  badge: z
    .preprocess(
      emptyStringToNull,
      z
        .string()
        .trim()
        .max(60, 'Badge must not exceed 60 characters')
        .nullable()
    )
    .optional(),
  isActive: z.boolean().optional(),
  images: createCropImagesArraySchema.optional(),
});

export const updateCropSchema = createCropSchema
  .omit({ images: true })
  .partial()
  .refine((data) => Object.values(data).some((val) => val !== undefined), {
    message: 'At least one crop listing field must be provided for update',
  });

export const marketplaceQuerySchema = z
  .object({
    search: z.string().trim().max(150).optional(),
    q: z.string().trim().max(150).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    minPrice: z.coerce.number().nonnegative('minPrice cannot be negative').optional(),
    maxPrice: z.coerce.number().nonnegative('maxPrice cannot be negative').optional(),
    location: z.string().trim().max(120).optional(),
    unit: cropUnitSchema.optional(),
    availableOnly: optionalBooleanQuery,
    sort: z
      .enum(['newest', 'oldest', 'price_asc', 'price_desc'], {
        error: 'Sort must be newest, oldest, price_asc, or price_desc',
      })
      .default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    {
      message: 'minPrice cannot be greater than maxPrice',
    }
  );

export const myListingsQuerySchema = z.object({
  isActive: optionalBooleanQuery,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const checkoutAddressSchema = z.object({
  recipientName: z
    .string({ error: 'Recipient name is required for delivery' })
    .trim()
    .min(2, 'Recipient name must be at least 2 characters')
    .max(150, 'Recipient name must not exceed 150 characters'),
  recipientPhone: z
    .string({ error: 'Recipient phone is required for delivery' })
    .trim()
    .regex(/^\+?[0-9\s-]{7,20}$/, 'Invalid recipient phone format')
    .max(20, 'Recipient phone must not exceed 20 characters'),
  addressLine1: z
    .string({ error: 'Address line 1 is required for delivery' })
    .trim()
    .min(3, 'Address line 1 must be at least 3 characters')
    .max(255, 'Address line 1 must not exceed 255 characters'),
  addressLine2: z
    .preprocess(emptyStringToNull, z.string().trim().max(255).nullable())
    .optional(),
  city: z
    .string({ error: 'City is required for delivery' })
    .trim()
    .min(2, 'City must be at least 2 characters')
    .max(100, 'City must not exceed 100 characters'),
  state: z
    .string({ error: 'State is required for delivery' })
    .trim()
    .min(2, 'State must be at least 2 characters')
    .max(100, 'State must not exceed 100 characters'),
  postalCode: z
    .string({ error: 'Postal code is required for delivery' })
    .trim()
    .regex(/^[A-Za-z0-9\s-]{4,12}$/, 'Invalid postal code format')
    .max(12, 'Postal code must not exceed 12 characters'),
});

const checkoutItemSchema = z.object({
  listingId: z.coerce.number().int().positive('Valid listing ID is required'),
  quantity: z.coerce
    .number()
    .int('Quantity must be an integer')
    .positive('Quantity must be greater than 0'),
});

export const checkoutSchema = z
  .object({
    items: z
      .array(checkoutItemSchema)
      .min(1, 'At least one cart item is required')
      .max(100, 'A checkout can contain at most 100 items')
      .superRefine((items, ctx) => {
        const seen = new Set();
        items.forEach((item, index) => {
          if (seen.has(item.listingId)) {
            ctx.addIssue({
              code: 'custom',
              path: [index, 'listingId'],
              message: 'Each listing may appear only once in the cart',
            });
          }
          seen.add(item.listingId);
        });
      }),
    fulfillmentMethod: z
      .string({ error: 'Fulfillment method is required' })
      .trim()
      .transform((value) => value.toUpperCase())
      .pipe(z.enum(['DELIVERY', 'PICKUP'], { error: 'Fulfillment method must be DELIVERY or PICKUP' })),
    deliveryAddress: checkoutAddressSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillmentMethod === 'DELIVERY' && !data.deliveryAddress) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryAddress'],
        message: 'Delivery address is required for delivery orders',
      });
    }

    if (data.fulfillmentMethod === 'PICKUP' && data.deliveryAddress) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryAddress'],
        message: 'Delivery address must not be provided for pickup orders',
      });
    }
  });

const paginationQuerySchema = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

export const orderIdParamSchema = z.object({
  orderId: z.coerce.number().int().positive('Invalid order ID'),
});

export const farmerOrderIdParamSchema = z.object({
  farmerOrderId: z.coerce.number().int().positive('Invalid farmer order ID'),
});

export const buyerOrdersQuerySchema = z.object(paginationQuerySchema);

export const farmerOrdersQuerySchema = z.object({
  ...paginationQuerySchema,
  status: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(
      z.enum(
        ['PENDING', 'ACCEPTED', 'DISPATCHED', 'DELIVERED', 'REJECTED', 'CANCELLED'],
        { error: 'Invalid order status' }
      )
    )
    .optional(),
});

export const updateFarmerOrderStatusSchema = z.object({
  status: z
    .string({ error: 'Order status is required' })
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(
      z.enum(
        ['PENDING', 'ACCEPTED', 'DISPATCHED', 'DELIVERED', 'REJECTED', 'CANCELLED'],
        { error: 'Invalid order status' }
      )
    ),
  note: z
    .preprocess(emptyStringToNull, z.string().trim().max(255).nullable())
    .optional(),
});

export const cancelOrderSchema = z.object({
  note: z
    .preprocess(emptyStringToNull, z.string().trim().max(255).nullable())
    .optional(),
});

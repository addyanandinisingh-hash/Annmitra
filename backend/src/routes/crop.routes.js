import { Router } from 'express';
import {
  browseCrops,
  createCrop,
  createCropImage,
  deleteCrop,
  deleteCropImage,
  getCropDetails,
  getMyCrops,
  updateCrop,
  updateCropImage,
} from '../controllers/crop.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createCropSchema,
  createListingImageSchema,
  listingIdParamSchema,
  listingImageParamsSchema,
  marketplaceQuerySchema,
  myListingsQuerySchema,
  updateCropSchema,
  updateListingImageSchema,
} from '../validators/marketplace.validator.js';

const cropRouter = Router();

cropRouter.get('/', validate({ query: marketplaceQuerySchema }), browseCrops);
cropRouter.get(
  '/mine',
  authenticate,
  authorize('FARMER'),
  validate({ query: myListingsQuerySchema }),
  getMyCrops
);
cropRouter.get(
  '/:listingId',
  validate({ params: listingIdParamSchema }),
  getCropDetails
);

cropRouter.post(
  '/',
  authenticate,
  authorize('FARMER'),
  validate({ body: createCropSchema }),
  createCrop
);
cropRouter.patch(
  '/:listingId',
  authenticate,
  authorize('FARMER'),
  validate({ params: listingIdParamSchema, body: updateCropSchema }),
  updateCrop
);
cropRouter.delete(
  '/:listingId',
  authenticate,
  authorize('FARMER'),
  validate({ params: listingIdParamSchema }),
  deleteCrop
);

cropRouter.post(
  '/:listingId/images',
  authenticate,
  authorize('FARMER'),
  validate({ params: listingIdParamSchema, body: createListingImageSchema }),
  createCropImage
);
cropRouter.patch(
  '/:listingId/images/:imageId',
  authenticate,
  authorize('FARMER'),
  validate({ params: listingImageParamsSchema, body: updateListingImageSchema }),
  updateCropImage
);
cropRouter.delete(
  '/:listingId/images/:imageId',
  authenticate,
  authorize('FARMER'),
  validate({ params: listingImageParamsSchema }),
  deleteCropImage
);

export default cropRouter;

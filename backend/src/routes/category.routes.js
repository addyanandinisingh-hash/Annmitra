import { Router } from 'express';
import {
  createCategoryHandler,
  deleteCategoryHandler,
  getCategories,
  getCategory,
  updateCategoryHandler,
} from '../controllers/category.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  categoryIdParamSchema,
  categoryIdentifierParamSchema,
  createCategorySchema,
  updateCategorySchema,
} from '../validators/marketplace.validator.js';

const categoryRouter = Router();

categoryRouter.get('/', getCategories);
categoryRouter.get(
  '/:identifier',
  validate({ params: categoryIdentifierParamSchema }),
  getCategory
);

categoryRouter.post(
  '/',
  authenticate,
  authorize('ADMIN'),
  validate({ body: createCategorySchema }),
  createCategoryHandler
);
categoryRouter.patch(
  '/:categoryId',
  authenticate,
  authorize('ADMIN'),
  validate({ params: categoryIdParamSchema, body: updateCategorySchema }),
  updateCategoryHandler
);
categoryRouter.delete(
  '/:categoryId',
  authenticate,
  authorize('ADMIN'),
  validate({ params: categoryIdParamSchema }),
  deleteCategoryHandler
);

export default categoryRouter;

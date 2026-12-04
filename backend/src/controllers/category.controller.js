import {
  createCategory,
  deleteCategory,
  getCategoryByIdentifier,
  listCategories,
  updateCategory,
} from '../services/category.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function getCategories(_req, res) {
  const categories = await listCategories();
  return sendSuccess(res, { categories });
}

export async function getCategory(req, res) {
  const category = await getCategoryByIdentifier(req.validated.params.identifier);
  return sendSuccess(res, { category });
}

export async function createCategoryHandler(req, res) {
  const category = await createCategory(req.validated.body);
  return sendSuccess(
    res,
    { category },
    {
      statusCode: 201,
      message: 'Category created successfully',
    }
  );
}

export async function updateCategoryHandler(req, res) {
  const category = await updateCategory(
    req.validated.params.categoryId,
    req.validated.body
  );
  return sendSuccess(
    res,
    { category },
    { message: 'Category updated successfully' }
  );
}

export async function deleteCategoryHandler(req, res) {
  await deleteCategory(req.validated.params.categoryId);
  return sendSuccess(res, null, { message: 'Category deleted successfully' });
}

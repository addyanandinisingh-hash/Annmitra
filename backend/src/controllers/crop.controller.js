import {
  addListingImage,
  createCropListing,
  deleteCropListing,
  deleteListingImage,
  getPublicCropById,
  listFarmerCrops,
  listMarketplaceCrops,
  updateCropListing,
  updateListingImage,
} from '../services/crop.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function browseCrops(req, res) {
  const { crops, pagination } = await listMarketplaceCrops(req.validated.query);
  return sendSuccess(res, { crops }, { meta: { pagination } });
}

export async function getCropDetails(req, res) {
  const crop = await getPublicCropById(req.validated.params.listingId);
  return sendSuccess(res, { crop });
}

export async function getMyCrops(req, res) {
  const { crops, pagination } = await listFarmerCrops(
    req.user.userId,
    req.validated.query
  );
  return sendSuccess(res, { crops }, { meta: { pagination } });
}

export async function createCrop(req, res) {
  const crop = await createCropListing(req.user.userId, req.validated.body);
  return sendSuccess(
    res,
    { crop },
    {
      statusCode: 201,
      message: 'Crop listing created successfully',
    }
  );
}

export async function updateCrop(req, res) {
  const crop = await updateCropListing(
    req.user.userId,
    req.validated.params.listingId,
    req.validated.body
  );
  return sendSuccess(
    res,
    { crop },
    { message: 'Crop listing updated successfully' }
  );
}

export async function deleteCrop(req, res) {
  await deleteCropListing(req.user.userId, req.validated.params.listingId);
  return sendSuccess(res, null, { message: 'Crop listing deleted successfully' });
}

export async function createCropImage(req, res) {
  const image = await addListingImage(
    req.user.userId,
    req.validated.params.listingId,
    req.validated.body
  );
  return sendSuccess(
    res,
    { image },
    {
      statusCode: 201,
      message: 'Listing image added successfully',
    }
  );
}

export async function updateCropImage(req, res) {
  const image = await updateListingImage(
    req.user.userId,
    req.validated.params.listingId,
    req.validated.params.imageId,
    req.validated.body
  );
  return sendSuccess(
    res,
    { image },
    { message: 'Listing image updated successfully' }
  );
}

export async function deleteCropImage(req, res) {
  await deleteListingImage(
    req.user.userId,
    req.validated.params.listingId,
    req.validated.params.imageId
  );
  return sendSuccess(res, null, { message: 'Listing image deleted successfully' });
}

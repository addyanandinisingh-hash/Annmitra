import {
  getBuyerProfile,
  getFarmerProfile,
  getUserProfile,
  updateBuyerProfile,
  updateFarmerProfile,
  updateUserProfile,
  upsertBuyerProfile,
  upsertFarmerProfile,
} from '../services/profile.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function getMyProfile(req, res) {
  const profile = await getUserProfile(req.user.userId);
  return sendSuccess(res, { profile });
}

export async function patchMyProfile(req, res) {
  const profile = await updateUserProfile(req.user.userId, req.validated.body);
  return sendSuccess(res, { profile }, { message: 'Profile updated successfully' });
}

export async function getMyFarmerProfile(req, res) {
  const farmerProfile = await getFarmerProfile(req.user.userId);
  return sendSuccess(res, { farmerProfile });
}

export async function putMyFarmerProfile(req, res) {
  const farmerProfile = await upsertFarmerProfile(
    req.user.userId,
    req.validated.body
  );
  return sendSuccess(
    res,
    { farmerProfile },
    { message: 'Farmer profile saved successfully' }
  );
}

export async function patchMyFarmerProfile(req, res) {
  const farmerProfile = await updateFarmerProfile(
    req.user.userId,
    req.validated.body
  );
  return sendSuccess(
    res,
    { farmerProfile },
    { message: 'Farmer profile updated successfully' }
  );
}

export async function getMyBuyerProfile(req, res) {
  const buyerProfile = await getBuyerProfile(req.user.userId);
  return sendSuccess(res, { buyerProfile });
}

export async function putMyBuyerProfile(req, res) {
  const buyerProfile = await upsertBuyerProfile(
    req.user.userId,
    req.validated.body
  );
  return sendSuccess(
    res,
    { buyerProfile },
    { message: 'Buyer profile saved successfully' }
  );
}

export async function patchMyBuyerProfile(req, res) {
  const buyerProfile = await updateBuyerProfile(
    req.user.userId,
    req.validated.body
  );
  return sendSuccess(
    res,
    { buyerProfile },
    { message: 'Buyer profile updated successfully' }
  );
}

import { Router } from 'express';
import {
  getMyBuyerProfile,
  getMyFarmerProfile,
  getMyProfile,
  patchMyBuyerProfile,
  patchMyFarmerProfile,
  patchMyProfile,
  putMyBuyerProfile,
  putMyFarmerProfile,
} from '../controllers/profile.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  updateBuyerProfileSchema,
  updateFarmerProfileSchema,
  updateUserProfileSchema,
  upsertBuyerProfileSchema,
  upsertFarmerProfileSchema,
} from '../validators/profile.validator.js';

const userRouter = Router();

userRouter.use(authenticate);

userRouter.get('/profile', getMyProfile);
userRouter.patch('/profile', validate({ body: updateUserProfileSchema }), patchMyProfile);

userRouter.get('/farmer-profile', authorize('FARMER'), getMyFarmerProfile);
userRouter.put(
  '/farmer-profile',
  authorize('FARMER'),
  validate({ body: upsertFarmerProfileSchema }),
  putMyFarmerProfile
);
userRouter.patch(
  '/farmer-profile',
  authorize('FARMER'),
  validate({ body: updateFarmerProfileSchema }),
  patchMyFarmerProfile
);

userRouter.get('/buyer-profile', authorize('BUYER'), getMyBuyerProfile);
userRouter.put(
  '/buyer-profile',
  authorize('BUYER'),
  validate({ body: upsertBuyerProfileSchema }),
  putMyBuyerProfile
);
userRouter.patch(
  '/buyer-profile',
  authorize('BUYER'),
  validate({ body: updateBuyerProfileSchema }),
  patchMyBuyerProfile
);

export default userRouter;

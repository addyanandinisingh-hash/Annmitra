import { Router } from 'express';
import {
  createMyAddress,
  deleteMyAddress,
  getMyAddress,
  listMyAddresses,
  setMyDefaultAddress,
  updateMyAddress,
} from '../controllers/address.controller.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  addressIdParamSchema,
  createAddressSchema,
  updateAddressSchema,
} from '../validators/profile.validator.js';

const addressRouter = Router();

addressRouter.use(authenticate);

addressRouter.get('/', listMyAddresses);
addressRouter.post('/', validate({ body: createAddressSchema }), createMyAddress);
addressRouter.get('/:addressId', validate({ params: addressIdParamSchema }), getMyAddress);
addressRouter.patch(
  '/:addressId',
  validate({ params: addressIdParamSchema, body: updateAddressSchema }),
  updateMyAddress
);
addressRouter.patch(
  '/:addressId/default',
  validate({ params: addressIdParamSchema }),
  setMyDefaultAddress
);
addressRouter.delete(
  '/:addressId',
  validate({ params: addressIdParamSchema }),
  deleteMyAddress
);

export default addressRouter;

import {
  createAddress,
  deleteAddress,
  getUserAddressById,
  listUserAddresses,
  setDefaultAddress,
  updateAddress,
} from '../services/address.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function listMyAddresses(req, res) {
  const addresses = await listUserAddresses(req.user.userId);
  return sendSuccess(res, { addresses });
}

export async function getMyAddress(req, res) {
  const address = await getUserAddressById(
    req.user.userId,
    req.validated.params.addressId
  );
  return sendSuccess(res, { address });
}

export async function createMyAddress(req, res) {
  const address = await createAddress(req.user.userId, req.validated.body);
  return sendSuccess(
    res,
    { address },
    {
      statusCode: 201,
      message: 'Address created successfully',
    }
  );
}

export async function updateMyAddress(req, res) {
  const address = await updateAddress(
    req.user.userId,
    req.validated.params.addressId,
    req.validated.body
  );
  return sendSuccess(res, { address }, { message: 'Address updated successfully' });
}

export async function setMyDefaultAddress(req, res) {
  const address = await setDefaultAddress(
    req.user.userId,
    req.validated.params.addressId
  );
  return sendSuccess(
    res,
    { address },
    { message: 'Default address updated successfully' }
  );
}

export async function deleteMyAddress(req, res) {
  await deleteAddress(req.user.userId, req.validated.params.addressId);
  return sendSuccess(res, null, { message: 'Address deleted successfully' });
}

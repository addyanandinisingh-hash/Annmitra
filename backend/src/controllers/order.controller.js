import {
  cancelBuyerOrder,
  cancelBuyerSuborder,
  getBuyerOrder,
  getFarmerOrder,
  listBuyerOrders,
  listFarmerOrders,
  placeOrder,
  updateFarmerOrderStatus,
} from '../services/order.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function createOrder(req, res) {
  const order = await placeOrder(req.user.userId, req.validated.body);
  return sendSuccess(
    res,
    { order },
    { statusCode: 201, message: 'Order placed successfully' }
  );
}

export async function listMyOrders(req, res) {
  const result = await listBuyerOrders(req.user.userId, req.validated.query);
  return sendSuccess(res, { orders: result.orders }, { meta: { pagination: result.pagination } });
}

export async function getMyOrder(req, res) {
  const order = await getBuyerOrder(
    req.user.userId,
    req.validated.params.orderId
  );
  return sendSuccess(res, { order });
}

export async function listMyFarmerOrders(req, res) {
  const result = await listFarmerOrders(req.user.userId, req.validated.query);
  return sendSuccess(
    res,
    { farmerOrders: result.farmerOrders },
    { meta: { pagination: result.pagination } }
  );
}

export async function getMyFarmerOrder(req, res) {
  const farmerOrder = await getFarmerOrder(
    req.user.userId,
    req.validated.params.farmerOrderId
  );
  return sendSuccess(res, { farmerOrder });
}

export async function patchMyFarmerOrderStatus(req, res) {
  const farmerOrder = await updateFarmerOrderStatus(
    req.user.userId,
    req.validated.params.farmerOrderId,
    req.validated.body
  );
  return sendSuccess(
    res,
    { farmerOrder },
    { message: 'Order status updated successfully' }
  );
}

export async function cancelMyOrder(req, res) {
  const order = await cancelBuyerOrder(
    req.user.userId,
    req.validated.params.orderId,
    req.validated.body.note
  );
  return sendSuccess(res, { order }, { message: 'Order cancelled successfully' });
}

export async function cancelMySuborder(req, res) {
  const order = await cancelBuyerSuborder(
    req.user.userId,
    req.validated.params.orderId,
    req.validated.params.farmerOrderId,
    req.validated.body.note
  );
  return sendSuccess(res, { order }, { message: 'Farmer order cancelled successfully' });
}

import { Router } from 'express';
import {
  createOrder,
  getMyFarmerOrder,
  getMyOrder,
  listMyFarmerOrders,
  listMyOrders,
  patchMyFarmerOrderStatus,
  cancelMyOrder,
  cancelMySuborder,
} from '../controllers/order.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  buyerOrdersQuerySchema,
  cancelOrderSchema,
  checkoutSchema,
  farmerOrderIdParamSchema,
  farmerOrdersQuerySchema,
  orderIdParamSchema,
  updateFarmerOrderStatusSchema,
} from '../validators/marketplace.validator.js';

const orderRouter = Router();

orderRouter.get(
  '/',
  authenticate,
  authorize('BUYER'),
  validate({ query: buyerOrdersQuerySchema }),
  listMyOrders
);

orderRouter.get(
  '/farmer',
  authenticate,
  authorize('FARMER'),
  validate({ query: farmerOrdersQuerySchema }),
  listMyFarmerOrders
);

orderRouter.get(
  '/farmer/:farmerOrderId',
  authenticate,
  authorize('FARMER'),
  validate({ params: farmerOrderIdParamSchema }),
  getMyFarmerOrder
);

orderRouter.patch(
  '/farmer/:farmerOrderId/status',
  authenticate,
  authorize('FARMER'),
  validate({ params: farmerOrderIdParamSchema, body: updateFarmerOrderStatusSchema }),
  patchMyFarmerOrderStatus
);

orderRouter.post(
  '/',
  authenticate,
  authorize('BUYER'),
  validate({ body: checkoutSchema }),
  createOrder
);

orderRouter.post(
  '/:orderId/cancel',
  authenticate,
  authorize('BUYER'),
  validate({ params: orderIdParamSchema, body: cancelOrderSchema }),
  cancelMyOrder
);

orderRouter.post(
  '/:orderId/suborders/:farmerOrderId/cancel',
  authenticate,
  authorize('BUYER'),
  validate({
    params: farmerOrderIdParamSchema.merge(orderIdParamSchema),
    body: cancelOrderSchema,
  }),
  cancelMySuborder
);

orderRouter.get(
  '/:orderId',
  authenticate,
  authorize('BUYER'),
  validate({ params: orderIdParamSchema }),
  getMyOrder
);

export default orderRouter;

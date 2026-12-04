import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ParentOrderStatus,
  deriveParentOrderStatus,
} from '../src/services/order.service.js';

function suborders(...statuses) {
  return statuses.map((currentStatus) => ({ currentStatus }));
}

test('derived parent status covers pending, active, completed, and terminal combinations', () => {
  assert.equal(deriveParentOrderStatus(), ParentOrderStatus.PENDING);
  assert.equal(
    deriveParentOrderStatus(suborders('PENDING', 'PENDING')),
    ParentOrderStatus.PENDING
  );
  assert.equal(
    deriveParentOrderStatus(suborders('PENDING', 'ACCEPTED')),
    ParentOrderStatus.PARTIALLY_PROCESSED
  );
  assert.equal(
    deriveParentOrderStatus(suborders('ACCEPTED', 'DISPATCHED')),
    ParentOrderStatus.PARTIALLY_PROCESSED
  );
  assert.equal(
    deriveParentOrderStatus(suborders('DELIVERED', 'DELIVERED')),
    ParentOrderStatus.COMPLETED
  );
  assert.equal(
    deriveParentOrderStatus(suborders('CANCELLED', 'CANCELLED')),
    ParentOrderStatus.CANCELLED
  );
  assert.equal(
    deriveParentOrderStatus(suborders('REJECTED', 'REJECTED')),
    ParentOrderStatus.REJECTED
  );
  assert.equal(
    deriveParentOrderStatus(suborders('CANCELLED', 'REJECTED')),
    ParentOrderStatus.CANCELLED_OR_REJECTED
  );
  assert.equal(
    deriveParentOrderStatus(suborders('REJECTED', 'PENDING')),
    ParentOrderStatus.PARTIALLY_PROCESSED
  );
});

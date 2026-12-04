import React from 'react';

const STATUS_LABELS = {
  PENDING: 'Pending', ACCEPTED: 'Accepted', DISPATCHED: 'Dispatched', DELIVERED: 'Delivered',
  REJECTED: 'Rejected', CANCELLED: 'Cancelled', PARTIALLY_PROCESSED: 'Partially processed',
  CANCELLED_OR_REJECTED: 'Cancelled or rejected', COMPLETED: 'Completed',
};

function statusLabel(status) { return STATUS_LABELS[status] || status || 'Unknown'; }
function statusClass(status) {
  if (status === 'DELIVERED' || status === 'COMPLETED') return 'badge-green';
  if (status === 'REJECTED' || status === 'CANCELLED' || status === 'CANCELLED_OR_REJECTED') return 'badge-blue';
  return 'badge-amber';
}
function itemTotal(item) { return Number(item.quantity) * Number(item.unitPriceSnapshot); }
function formatDate(value) { return value ? new Date(value).toLocaleString() : '—'; }

export default function OrderDetailModal({ order, onClose, onCancelOrder, onCancelSuborder, cancelling }) {
  const pendingSuborders = order.farmerOrders?.filter((suborder) => suborder.currentStatus === 'PENDING') || [];
  const orderTotal = order.farmerOrders?.reduce((total, suborder) => total + suborder.orderItems.reduce((subtotal, item) => subtotal + itemTotal(item), 0), 0) || 0;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(event) => event.stopPropagation()} style={{ maxWidth: '820px' }}>
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--surface-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
          <div><span className={`badge ${statusClass(order.derivedStatus)}`} style={{ marginBottom: '0.4rem' }}>{statusLabel(order.derivedStatus)}</span><h2 style={{ fontSize: '1.35rem', color: 'var(--primary-900)' }}>{order.orderNumber || `Order #${order.orderId}`}</h2><p style={{ fontSize: '0.84rem', marginTop: '0.25rem' }}>Placed {formatDate(order.placedAt)}</p></div>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: '1.4rem', cursor: 'pointer' }}>✕</button>
        </div>
        <div style={{ padding: '1.5rem' }}>
          <div className="flex justify-between items-center" style={{ gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
            <div><strong>Order total</strong><div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--primary-800)' }}>₹{orderTotal.toLocaleString()}</div></div>
            {pendingSuborders.length > 0 && <button type="button" className="btn btn-outline" disabled={cancelling} onClick={() => onCancelOrder(order.orderId)}>{cancelling ? 'Cancelling…' : 'Cancel pending suborders'}</button>}
          </div>
          {(order.deliveryRecipientName || order.deliveryLine1) && <div style={{ background: 'var(--surface-alt)', borderRadius: 'var(--radius-md)', padding: '0.9rem', marginBottom: '1.25rem', fontSize: '0.88rem' }}><strong>Delivery details</strong><div style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>{order.deliveryRecipientName} · {order.deliveryPhone}<br />{order.deliveryLine1}{order.deliveryLine2 ? `, ${order.deliveryLine2}` : ''}<br />{order.deliveryCity}, {order.deliveryState} {order.deliveryPostalCode}</div></div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {order.farmerOrders?.map((suborder) => (
              <section key={suborder.farmerOrderId} style={{ border: '1px solid var(--surface-border)', borderRadius: 'var(--radius-lg)', padding: '1rem' }}>
                <div className="flex justify-between items-center" style={{ gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                  <div><strong>{suborder.subOrderCode}</strong><div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{suborder.fulfillmentMethod === 'PICKUP' ? 'Pickup' : 'Delivery'}</div></div>
                  <div className="flex items-center gap-2"><span className={`badge ${statusClass(suborder.currentStatus)}`}>{statusLabel(suborder.currentStatus)}</span>{suborder.currentStatus === 'PENDING' && <button type="button" className="btn btn-outline btn-sm" disabled={cancelling} onClick={() => onCancelSuborder(order.orderId, suborder.farmerOrderId)}>Cancel suborder</button>}</div>
                </div>
                {suborder.fulfillmentMethod === 'PICKUP' && suborder.pickupLocationNameSnapshot && <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>Pickup: {suborder.pickupLocationNameSnapshot}, {suborder.pickupCitySnapshot}, {suborder.pickupStateSnapshot} {suborder.pickupPostalCodeSnapshot}</div>}
                <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}><thead><tr style={{ borderBottom: '1px solid var(--surface-border)' }}><th style={{ textAlign: 'left', padding: '0.5rem 0' }}>Crop</th><th style={{ textAlign: 'right', padding: '0.5rem 0' }}>Qty</th><th style={{ textAlign: 'right', padding: '0.5rem 0' }}>Unit price</th><th style={{ textAlign: 'right', padding: '0.5rem 0' }}>Subtotal</th></tr></thead><tbody>{suborder.orderItems?.map((item) => <tr key={item.orderItemId || `${suborder.farmerOrderId}-${item.listingId}`} style={{ borderBottom: '1px solid var(--surface-border)' }}><td style={{ padding: '0.6rem 0', fontWeight: 600 }}>{item.cropNameSnapshot}</td><td style={{ padding: '0.6rem 0', textAlign: 'right' }}>{item.quantity} {String(item.unitSnapshot || '').toLowerCase()}</td><td style={{ padding: '0.6rem 0', textAlign: 'right' }}>₹{Number(item.unitPriceSnapshot).toLocaleString()}</td><td style={{ padding: '0.6rem 0', textAlign: 'right', fontWeight: 700 }}>₹{itemTotal(item).toLocaleString()}</td></tr>)}</tbody></table></div>
                <div style={{ marginTop: '0.9rem' }}><strong style={{ fontSize: '0.88rem' }}>Status history</strong>{suborder.statusHistory?.length ? suborder.statusHistory.map((history) => <div key={history.statusHistoryId} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}><span>{statusLabel(history.status)}{history.note ? ` — ${history.note}` : ''}</span><span>{formatDate(history.changedAt)}</span></div>) : <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>No status history available.</p>}</div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

import React from 'react';

const LABELS = { PENDING: 'Pending', ACCEPTED: 'Accepted', DISPATCHED: 'Dispatched', DELIVERED: 'Delivered', REJECTED: 'Rejected', CANCELLED: 'Cancelled' };
function label(status) { return LABELS[status] || status || 'Unknown'; }
function classFor(status) { return status === 'DELIVERED' ? 'badge-green' : status === 'REJECTED' || status === 'CANCELLED' ? 'badge-blue' : 'badge-amber'; }
function formatDate(value) { return value ? new Date(value).toLocaleString() : '—'; }

export default function FarmerOrderDetailModal({ order, onClose, onUpdateStatus, updating }) {
  const nextStatuses = order.currentStatus === 'PENDING' ? ['ACCEPTED', 'REJECTED'] : order.currentStatus === 'ACCEPTED' ? ['DISPATCHED', 'REJECTED'] : order.currentStatus === 'DISPATCHED' ? ['DELIVERED'] : [];
  const total = (order.orderItems || []).reduce((sum, item) => sum + Number(item.quantity) * Number(item.unitPriceSnapshot), 0);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(event) => event.stopPropagation()} style={{ maxWidth: '780px' }}>
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--surface-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div><span className={`badge ${classFor(order.currentStatus)}`} style={{ marginBottom: '0.4rem' }}>{label(order.currentStatus)}</span><h2 style={{ fontSize: '1.35rem', color: 'var(--primary-900)' }}>{order.subOrderCode}</h2><p style={{ fontSize: '0.84rem', marginTop: '0.2rem' }}>Order placed {formatDate(order.order?.placedAt)}</p></div>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: '1.4rem', cursor: 'pointer' }}>✕</button>
        </div>
        <div style={{ padding: '1.5rem' }}>
          <div style={{ background: 'var(--surface-alt)', borderRadius: 'var(--radius-md)', padding: '0.9rem', marginBottom: '1.25rem', fontSize: '0.88rem' }}>
            <strong>Buyer fulfillment information</strong>
            {order.fulfillmentMethod === 'PICKUP' ? <div style={{ color: 'var(--text-muted)', marginTop: '0.3rem' }}>Pickup: {order.pickupLocationNameSnapshot}, {order.pickupCitySnapshot}, {order.pickupStateSnapshot} {order.pickupPostalCodeSnapshot}</div> : <div style={{ color: 'var(--text-muted)', marginTop: '0.3rem' }}>{order.order?.deliveryRecipientName} · {order.order?.deliveryPhone}<br />{order.order?.deliveryLine1}{order.order?.deliveryLine2 ? `, ${order.order.deliveryLine2}` : ''}<br />{order.order?.deliveryCity}, {order.order?.deliveryState} {order.order?.deliveryPostalCode}</div>}
          </div>
          <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}><thead><tr style={{ borderBottom: '1px solid var(--surface-border)' }}><th style={{ textAlign: 'left', padding: '0.5rem 0' }}>Crop</th><th style={{ textAlign: 'right', padding: '0.5rem 0' }}>Quantity</th><th style={{ textAlign: 'right', padding: '0.5rem 0' }}>Unit price</th><th style={{ textAlign: 'right', padding: '0.5rem 0' }}>Subtotal</th></tr></thead><tbody>{order.orderItems?.map((item) => <tr key={item.orderItemId || item.listingId} style={{ borderBottom: '1px solid var(--surface-border)' }}><td style={{ padding: '0.6rem 0', fontWeight: 600 }}>{item.cropNameSnapshot}</td><td style={{ padding: '0.6rem 0', textAlign: 'right' }}>{item.quantity} {String(item.unitSnapshot || '').toLowerCase()}</td><td style={{ padding: '0.6rem 0', textAlign: 'right' }}>₹{Number(item.unitPriceSnapshot).toLocaleString()}</td><td style={{ padding: '0.6rem 0', textAlign: 'right', fontWeight: 700 }}>₹{(Number(item.quantity) * Number(item.unitPriceSnapshot)).toLocaleString()}</td></tr>)}</tbody></table></div>
          <div style={{ textAlign: 'right', fontWeight: 800, color: 'var(--primary-800)', marginTop: '0.75rem' }}>Suborder total: ₹{total.toLocaleString()}</div>
          {nextStatuses.length > 0 && <div style={{ marginTop: '1.5rem' }}><strong style={{ fontSize: '0.9rem' }}>Update status</strong><div className="flex gap-2" style={{ marginTop: '0.65rem', flexWrap: 'wrap' }}>{nextStatuses.map((status) => <button type="button" key={status} className={status === 'REJECTED' ? 'btn btn-outline btn-sm' : 'btn btn-primary btn-sm'} disabled={updating} onClick={() => onUpdateStatus(order.farmerOrderId, status)}>{updating ? 'Saving…' : label(status)}</button>)}</div></div>}
          <div style={{ marginTop: '1.5rem' }}><strong style={{ fontSize: '0.9rem' }}>Status history</strong>{order.statusHistory?.length ? order.statusHistory.map((history) => <div key={history.statusHistoryId} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}><span>{label(history.status)}{history.note ? ` — ${history.note}` : ''}</span><span>{formatDate(history.changedAt)}</span></div>) : <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>No status history available.</p>}</div>
        </div>
      </div>
    </div>
  );
}

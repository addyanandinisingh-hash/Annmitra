import React from 'react';

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function isValidCartItem(item) {
  const quantity = finiteNumber(item.quantity);
  const price = finiteNumber(item.price);
  const minimum = finiteNumber(item.minOrder);
  const available = finiteNumber(item.availableQuantity);
  return Number.isInteger(quantity) && quantity > 0
    && Number.isFinite(price) && price > 0
    && Number.isInteger(minimum) && minimum > 0
    && Number.isInteger(available) && available >= minimum
    && quantity >= minimum && quantity <= available
    && Number.isInteger(Number(item.listingId)) && Number(item.listingId) > 0;
}

export default function CartPanel({
  isOpen,
  items,
  onClose,
  onCheckout,
  onRemove,
  onUpdateQuantity,
}) {
  if (!isOpen) return null;

  const validItems = items.filter(isValidCartItem);
  const hasInvalidItems = validItems.length !== items.length;
  const totalItems = validItems.reduce((total, item) => total + Number(item.quantity), 0);
  const totalAmount = validItems.reduce((total, item) => total + Number(item.quantity) * Number(item.price), 0);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(event) => event.stopPropagation()} style={{ maxWidth: '620px' }}>
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid var(--surface-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <h2 style={{ fontSize: '1.3rem', color: 'var(--primary-900)' }}>🛒 Your Cart</h2>
            <p style={{ fontSize: '0.85rem', marginTop: '0.2rem' }}>{totalItems} item{totalItems === 1 ? '' : 's'}</p>
          </div>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: '1.4rem', cursor: 'pointer' }}>
            ✕
          </button>
        </div>

        <div style={{ padding: '1.25rem 1.5rem' }}>
          {hasInvalidItems && (
            <div role="alert" style={{ color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem' }}>
              One or more cart items have invalid listing data. Remove them before checkout.
            </div>
          )}
          {items.length === 0 ? (
            <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🌾</div>
              <p>Your cart is empty.</p>
              <p style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>Add live marketplace listings to prepare your checkout.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {items.map((item) => (
                <div key={item.listingId} style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr auto',
                  gap: '1rem',
                  alignItems: 'center',
                  padding: '0.9rem',
                  border: '1px solid var(--surface-border)',
                  borderRadius: 'var(--radius-md)'
                }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.name}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      {finiteNumber(item.price) === null ? 'Price unavailable' : `₹${Number(item.price).toLocaleString()}`} / {item.unit || 'unit'} · Min {finiteNumber(item.minOrder) ?? '—'} {item.unit || 'unit'}
                    </div>
                    <div className="flex items-center gap-2" style={{ marginTop: '0.55rem' }}>
                      <label htmlFor={`cart-quantity-${item.listingId}`} style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Qty</label>
                      <input
                        id={`cart-quantity-${item.listingId}`}
                        className="input-field"
                        style={{ width: '90px', padding: '0.45rem 0.6rem' }}
                        type="number"
                        min={item.minOrder}
                        max={item.availableQuantity}
                        step="1"
                        value={finiteNumber(item.quantity) ?? ''}
                        onChange={(event) => onUpdateQuantity(item.listingId, Number(event.target.value))}
                      />
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>of {item.availableQuantity} available</span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 800, color: 'var(--primary-800)' }}>
                      {isValidCartItem(item) ? `₹${(Number(item.quantity) * Number(item.price)).toLocaleString()}` : 'Unavailable'}
                    </div>
                    <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: '0.5rem' }} onClick={() => onRemove(item.listingId)}>
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {items.length > 0 && (
            <div className="flex justify-between items-center" style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--surface-border)' }}>
              <div>
                <span style={{ display: 'block', fontWeight: 700 }}>Cart total</span>
                <span style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--primary-800)' }}>₹{totalAmount.toLocaleString()}</span>
              </div>
              <button type="button" className="btn btn-primary" onClick={onCheckout} disabled={hasInvalidItems}>Proceed to checkout</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

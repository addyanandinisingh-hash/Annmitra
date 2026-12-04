import React, { useEffect, useMemo, useState } from 'react';
import { getApiErrorMessage } from '../api/client';
import { listAddresses } from '../api/buyer';
import { placeOrder } from '../api/orders';

function itemTotal(item) {
  const quantity = Number(item.quantity);
  const price = Number(item.price);
  if (!Number.isInteger(quantity) || quantity <= 0 || !Number.isFinite(price) || price <= 0) return null;
  return quantity * price;
}

function isValidCheckoutItem(item) {
  const quantity = Number(item.quantity);
  const price = Number(item.price);
  const minimum = Number(item.minOrder);
  const available = Number(item.availableQuantity);
  return Number.isInteger(quantity) && quantity >= minimum && quantity <= available
    && Number.isFinite(price) && price > 0
    && Number.isInteger(minimum) && minimum > 0
    && Number.isInteger(available) && available >= minimum
    && Number.isInteger(Number(item.listingId)) && Number(item.listingId) > 0;
}

export default function CheckoutPanel({ isOpen, items, onClose, onOrderPlaced, onViewOrders }) {
  const [fulfillmentMethod, setFulfillmentMethod] = useState('DELIVERY');
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    let isMounted = true;
    setConfirmation(null);
    setErrorMessage('');
    setLoadingAddresses(true);

    listAddresses()
      .then((nextAddresses) => {
        if (!isMounted) return;
        setAddresses(nextAddresses);
        const defaultAddress = nextAddresses.find((address) => address.isDefault) || nextAddresses[0];
        setSelectedAddressId(defaultAddress ? String(defaultAddress.addressId) : '');
      })
      .catch((error) => {
        if (isMounted) setErrorMessage(getApiErrorMessage(error, 'Unable to load saved delivery addresses.'));
      })
      .finally(() => {
        if (isMounted) setLoadingAddresses(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  const selectedAddress = useMemo(
    () => addresses.find((address) => String(address.addressId) === selectedAddressId),
    [addresses, selectedAddressId]
  );
  const hasInvalidItems = items.some((item) => !isValidCheckoutItem(item));
  const grandTotal = hasInvalidItems ? null : items.reduce((total, item) => total + itemTotal(item), 0);

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (items.length === 0) {
      setErrorMessage('Your cart is empty.');
      return;
    }
    if (hasInvalidItems) {
      setErrorMessage('One or more cart items have invalid quantity, stock, price, or listing information.');
      return;
    }
    if (fulfillmentMethod === 'DELIVERY' && !selectedAddress) {
      setErrorMessage('Select a saved delivery address before placing the order.');
      return;
    }

    setSubmitting(true);
    setErrorMessage('');
    try {
      const order = await placeOrder({
        items: items.map((item) => ({ listingId: item.listingId, quantity: item.quantity })),
        fulfillmentMethod,
        ...(fulfillmentMethod === 'DELIVERY'
          ? {
              deliveryAddress: {
                recipientName: selectedAddress.recipientName,
                recipientPhone: selectedAddress.recipientPhone,
                addressLine1: selectedAddress.addressLine1,
                addressLine2: selectedAddress.addressLine2 || undefined,
                city: selectedAddress.city,
                state: selectedAddress.state,
                postalCode: selectedAddress.postalCode,
              },
            }
          : {}),
      });
      onOrderPlaced(order);
      setConfirmation(order);
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, 'Unable to place the order. Your cart was not cleared.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(event) => event.stopPropagation()} style={{ maxWidth: '720px' }}>
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--surface-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="badge badge-amber" style={{ marginBottom: '0.35rem' }}>Checkout</span>
            <h2 style={{ fontSize: '1.35rem', color: 'var(--primary-900)' }}>Review your order</h2>
          </div>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: '1.4rem', cursor: 'pointer' }}>✕</button>
        </div>

        <div style={{ padding: '1.5rem' }}>
          {confirmation ? (
            <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
              <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>✅</div>
              <h3 style={{ color: 'var(--primary-900)', marginBottom: '0.5rem' }}>Order placed successfully</h3>
              <p style={{ marginBottom: '0.35rem' }}>Order number: <strong>{confirmation.orderNumber}</strong></p>
              <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem' }}>{confirmation.farmerOrders?.length || 0} farmer suborder(s) created.</p>
              <div className="flex justify-center gap-2">
                <button type="button" className="btn btn-primary" onClick={onViewOrders}>View orders</button>
                <button type="button" className="btn btn-outline" onClick={onClose}>Close</button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              {errorMessage && <div role="alert" style={{ color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem' }}>{errorMessage}</div>}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
                {items.map((item) => (
                  <div key={item.listingId} className="flex justify-between items-center" style={{ gap: '1rem', padding: '0.8rem 0', borderBottom: '1px solid var(--surface-border)' }}>
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</strong>
                      <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>{Number.isFinite(Number(item.quantity)) ? item.quantity : '—'} {item.unit || 'unit'} × {Number.isFinite(Number(item.price)) ? `₹${Number(item.price).toLocaleString()}` : 'Price unavailable'}</span>
                    </div>
                    <strong style={{ color: 'var(--primary-800)', whiteSpace: 'nowrap' }}>{itemTotal(item) === null ? 'Unavailable' : `₹${itemTotal(item).toLocaleString()}`}</strong>
                  </div>
                ))}
              </div>

              <div className="input-group">
                <label className="input-label">Fulfillment method</label>
                <div className="flex gap-2" style={{ flexWrap: 'wrap' }}>
                  <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
                    <input type="radio" name="fulfillment-method" value="DELIVERY" checked={fulfillmentMethod === 'DELIVERY'} onChange={() => setFulfillmentMethod('DELIVERY')} />
                    Delivery
                  </label>
                  <label className="btn btn-outline" style={{ cursor: 'not-allowed', opacity: 0.6 }} title="Pickup requires farmer pickup metadata, which is not exposed by the current public listing API.">
                    <input type="radio" name="fulfillment-method" value="PICKUP" disabled />
                    Pickup unavailable
                  </label>
                </div>
              </div>

              {fulfillmentMethod === 'DELIVERY' && (
                <div className="input-group">
                  <label className="input-label" htmlFor="checkout-address">Saved delivery address</label>
                  {loadingAddresses ? <p>Loading saved addresses…</p> : addresses.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)' }}>No saved addresses are available. Add one from your Buyer Dashboard before checkout.</p>
                  ) : (
                    <select id="checkout-address" className="select-field" value={selectedAddressId} onChange={(event) => setSelectedAddressId(event.target.value)} required>
                      {addresses.map((address) => (
                        <option key={address.addressId} value={address.addressId}>
                          {address.label} — {address.addressLine1}, {address.city}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="flex justify-between items-center" style={{ paddingTop: '1rem', borderTop: '1px solid var(--surface-border)', marginTop: '1.25rem' }}>
                <span style={{ fontWeight: 700 }}>Grand total</span>
                <span style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--primary-800)' }}>{grandTotal === null ? 'Unavailable' : `₹${grandTotal.toLocaleString()}`}</span>
              </div>
              <div className="flex justify-between items-center" style={{ marginTop: '1.25rem' }}>
                <button type="button" className="btn btn-outline" onClick={onClose}>Back</button>
                <button type="submit" className="btn btn-primary" disabled={submitting || loadingAddresses || items.length === 0 || hasInvalidItems || (fulfillmentMethod === 'DELIVERY' && !selectedAddress)}>
                  {submitting ? 'Placing order…' : 'Place order'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

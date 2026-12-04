import React, { useEffect, useState } from 'react';
import { getApiErrorMessage } from '../api/client';
import { getCropListing } from '../api/marketplace';

export default function CropDetailModal({ crop: initialCrop, onClose, onAddToCart }) {
  const [detailCrop, setDetailCrop] = useState(initialCrop);
  const [detailLoading, setDetailLoading] = useState(Boolean(initialCrop?.listingId));
  const [detailError, setDetailError] = useState('');
  const [orderQuantity, setOrderQuantity] = useState(initialCrop?.minOrder || 10);
  const [submitting, setSubmitting] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const crop = detailCrop || initialCrop;

  useEffect(() => {
    let isMounted = true;
    setDetailCrop(initialCrop);
    setDetailError('');
    setImageFailed(false);
    const initialMinimum = Number(initialCrop?.minOrder);
    setOrderQuantity(Number.isInteger(initialMinimum) && initialMinimum > 0 ? initialMinimum : 1);

    if (!initialCrop?.listingId) {
      setDetailLoading(false);
      return () => {
        isMounted = false;
      };
    }

    setDetailLoading(true);
    getCropListing(initialCrop.listingId)
      .then((nextCrop) => {
        if (isMounted) {
          setDetailCrop(nextCrop);
          const minimum = Number(nextCrop?.minOrder);
          setOrderQuantity(Number.isInteger(minimum) && minimum > 0 ? minimum : 1);
        }
      })
      .catch((error) => {
        if (isMounted) setDetailError(getApiErrorMessage(error, 'Unable to load crop details.'));
      })
      .finally(() => {
        if (isMounted) setDetailLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [initialCrop]);

  if (!crop) return null;

  if (detailLoading || detailError) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-content" onClick={(event) => event.stopPropagation()} style={{ maxWidth: '520px', padding: '2rem', textAlign: 'center' }}>
          {detailLoading ? (
            <p role="status">Loading live crop details…</p>
          ) : (
            <>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>⚠️</div>
              <h3 style={{ marginBottom: '0.5rem' }}>Crop details unavailable</h3>
              <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem' }}>{detailError}</p>
              <button className="btn btn-outline" onClick={onClose}>Close</button>
            </>
          )}
        </div>
      </div>
    );
  }

  const price = Number(crop.price);
  const minimum = Number(crop.minOrder);
  const availableQuantity = Number(crop.availableQuantity);
  const validListing = Number.isFinite(price) && price > 0
    && Number.isInteger(minimum) && minimum > 0
    && Number.isInteger(availableQuantity) && availableQuantity >= minimum;
  const totalAmount = validListing && Number.isInteger(orderQuantity)
    ? orderQuantity * price
    : null;

  const handleAddToCart = (e) => {
    e.preventDefault();
    setSubmitting(true);
    onAddToCart({ crop, quantity: orderQuantity });
    setSubmitting(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '680px' }}>
        {/* Modal Header */}
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid var(--surface-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div>
            <span className="badge badge-green" style={{ marginBottom: '0.25rem' }}>{crop.category}</span>
            <h2 style={{ fontSize: '1.35rem', color: 'var(--primary-900)' }}>{crop.cropName || crop.name || 'Unnamed crop'}{crop.hindiName ? ` (${crop.hindiName})` : ''}</h2>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: '1.5rem',
              cursor: 'pointer',
              color: 'var(--text-muted)'
            }}
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '1.5rem' }}>
          {/* Crop Banner Image & Specs */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1.5rem',
            marginBottom: '1.5rem'
          }}>
            <div style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden', height: '220px' }}>
              {crop.image && !imageFailed ? (
                <img
                  src={crop.image}
                  alt={crop.name || crop.cropName || 'Crop'}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <div
                  aria-label={`No image available for ${crop.name || crop.cropName || 'crop'}`}
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'var(--primary-50)',
                    color: 'var(--primary-800)',
                    fontWeight: 600,
                    textAlign: 'center',
                    padding: '1rem'
                  }}
                >
                  Image coming soon
                </div>
              )}
            </div>

            <div>
              <div style={{
                background: 'var(--primary-50)',
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--primary-200)',
                marginBottom: '1rem'
              }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--primary-800)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Direct Farm-Gate Price
                </div>
                <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--primary-900)', fontFamily: 'var(--font-heading)' }}>
                  ₹{crop.price} <span style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text-muted)' }}>/{crop.unit}</span>
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  📦 Available stock: <strong>{crop.availableQuantity} {crop.unit}</strong> • Min Order: <strong>{crop.minOrder} {crop.unit}</strong>
                </div>
              </div>

              <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {crop.description}
              </div>
            </div>
          </div>

          {/* Farmer Card */}
          <div style={{
            background: 'var(--surface-alt)',
            padding: '1rem 1.25rem',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--surface-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1.5rem'
          }}>
            <div className="flex items-center gap-3">
              <div style={{
                width: '2.8rem',
                height: '2.8rem',
                borderRadius: 'var(--radius-full)',
                background: 'var(--primary-700)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.3rem',
                color: 'white'
              }}>
                👨‍🌾
              </div>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{crop.farmer.name}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{crop.farmer.farmName} • 📍 {crop.farmer.location}</div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 700, color: '#f59e0b' }}>★ {crop.farmer.rating}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--primary-700)', fontWeight: 600 }}>Verified Kisan</div>
            </div>
          </div>

          {/* Cart Form */}
          <form onSubmit={handleAddToCart}>
            <h4 style={{ fontSize: '1rem', marginBottom: '0.75rem', color: 'var(--text-main)' }}>
              Add to Cart
            </h4>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Quantity to Order ({crop.unit})</label>
                <input
                  type="number"
                  min={minimum > 0 ? minimum : 1}
                  max={availableQuantity > 0 ? availableQuantity : undefined}
                  value={orderQuantity}
                  onChange={(e) => setOrderQuantity(Number(e.target.value))}
                  className="input-field"
                  required
                />
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Calculated Subtotal</label>
                <div style={{
                  padding: '0.75rem 1rem',
                  background: 'var(--surface-alt)',
                  borderRadius: 'var(--radius-md)',
                  fontWeight: 800,
                  fontSize: '1.2rem',
                  color: 'var(--primary-800)'
                }}>
                  {totalAmount === null ? 'Unavailable' : `₹${totalAmount.toLocaleString()}`}
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center" style={{ paddingTop: '1rem', borderTop: '1px solid var(--surface-border)' }}>
              <button type="button" className="btn btn-outline" onClick={onClose}>
                Cancel
              </button>

              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting || !validListing}>
                {submitting ? 'Adding…' : totalAmount === null ? 'Listing unavailable' : `Add to Cart (₹${totalAmount.toLocaleString()})`}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

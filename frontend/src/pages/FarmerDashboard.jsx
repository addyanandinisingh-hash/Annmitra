import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PRICE_SUGGESTIONS } from '../data/mockData';
import { getApiErrorMessage } from '../api/client';
import { getUserProfile, updateUserProfile } from '../api/buyer';
import { getFarmerProfile, updateFarmerProfile, listMyCrops, createCropListing, updateCropListing, deleteCropListing, listFarmerOrders, getFarmerOrder, updateFarmerOrderStatus } from '../api/farmer';
import { listCategories } from '../api/marketplace';
import FarmerOrderDetailModal from '../components/FarmerOrderDetailModal';

const EMPTY_LISTING = { categoryId: '', cropName: '', hindiName: '', description: '', pricePerUnit: '', unit: 'KG', minOrderQty: '', availableQty: '', harvestDate: '', badge: '', imageUrl: '' };
const STATUS_LABELS = { PENDING: 'Pending', ACCEPTED: 'Accepted', DISPATCHED: 'Dispatched', DELIVERED: 'Delivered', REJECTED: 'Rejected', CANCELLED: 'Cancelled' };
function statusLabel(status) { return STATUS_LABELS[status] || status || 'Unknown'; }
function statusClass(status) { return status === 'DELIVERED' ? 'badge-green' : status === 'REJECTED' || status === 'CANCELLED' ? 'badge-blue' : 'badge-amber'; }
function formatDate(value) { return value ? new Date(value).toLocaleString() : '—'; }

export default function FarmerDashboard({ currentUser, showToast }) {
  const [activeTab, setActiveTab] = useState('orders');
  const [profile, setProfile] = useState({ name: '', phone: '' });
  const [farmerProfile, setFarmerProfile] = useState({ farmName: '', farmLocation: '', mandiRegion: '' });
  const [categories, setCategories] = useState([]);
  const [listings, setListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [orderPagination, setOrderPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [orderPage, setOrderPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [listingSaving, setListingSaving] = useState(false);
  const [showListingForm, setShowListingForm] = useState(false);
  const [editingListingId, setEditingListingId] = useState(null);
  const [listingForm, setListingForm] = useState(EMPTY_LISTING);
  const [listingError, setListingError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const [user, farmer, categoryResult, listingResult, orderResult] = await Promise.all([
        getUserProfile(),
        getFarmerProfile().catch((error) => {
          if (error?.status === 404) return null;
          throw error;
        }),
        listCategories(),
        listMyCrops(),
        listFarmerOrders(orderPage, 20),
      ]);
      setProfile({ name: user?.name || '', phone: user?.phone || '' });
      setFarmerProfile({ farmName: farmer?.farmName || '', farmLocation: farmer?.farmLocation || '', mandiRegion: farmer?.mandiRegion || '' });
      setCategories(categoryResult.filter((category) => category.id !== 'all'));
      setListings(listingResult.crops);
      setOrders(orderResult.farmerOrders);
      setOrderPagination(orderResult.pagination);
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, 'Unable to load farmer dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [orderPage]);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const refreshListings = async () => {
    const result = await listMyCrops();
    setListings(result.crops);
  };

  const refreshOrders = async () => {
    const result = await listFarmerOrders(orderPage, 20);
    setOrders(result.farmerOrders);
    setOrderPagination(result.pagination);
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setProfileSaving(true);
    setErrorMessage('');
    try {
      await Promise.all([
        updateUserProfile({ name: profile.name, phone: profile.phone || null }),
        updateFarmerProfile(farmerProfile),
      ]);
      showToast('Farmer profile saved successfully.');
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, 'Unable to save farmer profile.'));
    } finally {
      setProfileSaving(false);
    }
  };

  const validateListing = () => {
    const price = Number(listingForm.pricePerUnit);
    const minOrder = Number(listingForm.minOrderQty);
    const available = Number(listingForm.availableQty);
    if (!listingForm.categoryId || !listingForm.cropName.trim() || listingForm.description.trim().length < 5 || !listingForm.harvestDate) return 'Category, crop name, description, and harvest date are required.';
    if (!Number.isFinite(price) || price <= 0) return 'Price must be greater than zero.';
    if (!Number.isInteger(minOrder) || minOrder <= 0) return 'Minimum order quantity must be a positive integer.';
    if (!Number.isInteger(available) || available < 0) return 'Available quantity must be a non-negative integer.';
    if (listingForm.imageUrl.trim()) {
      try { const url = new URL(listingForm.imageUrl.trim()); if (!['http:', 'https:'].includes(url.protocol)) return 'Image URL must use http or https.'; } catch { return 'Image URL must be a valid http or https URL.'; }
    }
    return '';
  };

  const handleListingSubmit = async (event) => {
    event.preventDefault();
    const validationError = validateListing();
    if (validationError) { setListingError(validationError); return; }
    setListingSaving(true);
    setListingError('');
    try {
      if (editingListingId) await updateCropListing(editingListingId, listingForm);
      else await createCropListing(listingForm);
      await refreshListings();
      setListingForm(EMPTY_LISTING);
      setEditingListingId(null);
      setShowListingForm(false);
      showToast(editingListingId ? 'Crop listing updated successfully.' : 'Crop listing created successfully.');
    } catch (error) {
      setListingError(getApiErrorMessage(error, 'Unable to save crop listing.'));
    } finally {
      setListingSaving(false);
    }
  };

  const beginEdit = (listing) => {
    setEditingListingId(listing.listingId);
    setListingForm({ categoryId: listing.categoryId || '', cropName: listing.name || '', hindiName: listing.hindiName || '', description: listing.description || '', pricePerUnit: listing.price || '', unit: String(listing.unit || 'KG').toUpperCase(), minOrderQty: listing.minOrder || '', availableQty: listing.availableQuantity ?? '', harvestDate: listing.harvestDate || '', badge: listing.badge || '', imageUrl: listing.images?.[0]?.imageUrl || '' });
    setListingError('');
    setShowListingForm(true);
  };

  const handleDelete = async (listingId) => {
    if (!window.confirm('Delete this crop listing?')) return;
    try { await deleteCropListing(listingId); await refreshListings(); showToast('Crop listing deleted successfully.'); } catch (error) { showToast(getApiErrorMessage(error, 'Unable to delete crop listing.')); }
  };

  const openOrder = async (farmerOrderId) => {
    setOrderLoading(true); setOrderError('');
    try { setSelectedOrder(await getFarmerOrder(farmerOrderId)); } catch (error) { setOrderError(getApiErrorMessage(error, 'Unable to load order details.')); } finally { setOrderLoading(false); }
  };

  const handleStatusUpdate = async (farmerOrderId, status) => {
    setStatusSaving(true);
    try {
      const updated = await updateFarmerOrderStatus(farmerOrderId, status);
      setSelectedOrder(updated);
      await refreshOrders();
      showToast(`Order status updated to ${statusLabel(status)}.`);
    } catch (error) { showToast(getApiErrorMessage(error, 'Unable to update order status.')); } finally { setStatusSaving(false); }
  };

  const pendingCount = orders.filter((order) => order.currentStatus === 'PENDING').length;
  const activeCount = orders.filter((order) => ['ACCEPTED', 'DISPATCHED'].includes(order.currentStatus)).length;
  const deliveredCount = orders.filter((order) => order.currentStatus === 'DELIVERED').length;

  const tabButton = (tab, label) => <button type="button" onClick={() => setActiveTab(tab)} style={{ padding: '0.85rem 1.25rem', background: 'transparent', border: 'none', borderBottom: activeTab === tab ? '3px solid var(--primary-600)' : '3px solid transparent', fontWeight: 700, fontSize: '1rem', color: activeTab === tab ? 'var(--primary-800)' : 'var(--text-muted)', cursor: 'pointer' }}>{label}</button>;

  return (
    <div style={{ padding: '2.5rem 0 4rem' }}>
      <div className="container">
        <div style={{ background: 'linear-gradient(135deg, var(--primary-900), var(--primary-800))', borderRadius: 'var(--radius-xl)', padding: '2rem 2.25rem', color: 'white', marginBottom: '2rem', boxShadow: 'var(--shadow-lg)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1.5rem' }}>
          <div className="flex items-center gap-4"><div style={{ width: '4rem', height: '4rem', borderRadius: 'var(--radius-full)', background: 'var(--primary-700)', border: '2px solid var(--primary-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem' }}>👨‍🌾</div><div><h1 style={{ fontSize: '1.85rem', color: '#ffffff' }}>{profile.name || currentUser?.name || 'Farmer Dashboard'}</h1><p style={{ color: 'var(--primary-200)', marginTop: '0.2rem' }}>{farmerProfile.farmName || 'Farmer account'} · {farmerProfile.farmLocation || 'Farm location not set'}</p></div></div><button className="btn btn-accent btn-lg" onClick={() => { setEditingListingId(null); setListingForm(EMPTY_LISTING); setListingError(''); setShowListingForm(true); }}>➕ List New Crop</button>
        </div>

        {errorMessage && <div role="alert" style={{ color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem' }}>{errorMessage}</div>}
        {loading ? <div role="status" className="card" style={{ padding: '2rem', textAlign: 'center', marginBottom: '2rem' }}>Loading farmer dashboard…</div> : <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1.25rem', marginBottom: '2.5rem' }}><div className="stat-card"><div className="stat-icon" style={{ background: 'var(--primary-100)', color: 'var(--primary-800)' }}>🌾</div><div><div className="stat-val">{listings.length}</div><div className="stat-label">My Listings</div></div></div><div className="stat-card"><div className="stat-icon" style={{ background: '#fef3c7', color: '#b45309' }}>⏳</div><div><div className="stat-val" style={{ color: '#b45309' }}>{pendingCount}</div><div className="stat-label">Pending Orders</div></div></div><div className="stat-card"><div className="stat-icon" style={{ background: '#dbeafe', color: '#1d4ed8' }}>🚚</div><div><div className="stat-val" style={{ color: '#1d4ed8' }}>{activeCount}</div><div className="stat-label">Accepted / Dispatched</div></div></div><div className="stat-card"><div className="stat-icon" style={{ background: '#dcfce7', color: '#15803d' }}>✅</div><div><div className="stat-val" style={{ color: '#15803d' }}>{deliveredCount}</div><div className="stat-label">Delivered</div></div></div></div>

          <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--surface-border)', marginBottom: '2rem', overflowX: 'auto' }}>{tabButton('orders', `📦 Orders (${orderPagination.total})`)}{tabButton('listings', `🌱 My Listings (${listings.length})`)}{tabButton('profile', '👨‍🌾 Profile')}{tabButton('suggestions', '🤖 Price Suggestions')}</div>

          {activeTab === 'orders' && <div><div className="flex justify-between items-center" style={{ marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}><div><h2 style={{ fontSize: '1.25rem' }}>Incoming farmer orders</h2><p style={{ fontSize: '0.84rem', marginTop: '0.2rem' }}>Buyer information shown here is limited to fulfillment details returned by the backend.</p></div><button type="button" className="btn btn-outline btn-sm" onClick={refreshOrders}>↻ Refresh</button></div>{orders.length === 0 ? <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}><div style={{ fontSize: '2.5rem' }}>📦</div><h3>No assigned orders for this farmer</h3><p style={{ marginTop: '0.4rem' }}>Orders appear here only when a buyer places an order containing one of your listings and the backend assigns the farmer suborder to this logged-in farmer account.</p><button type="button" className="btn btn-outline btn-sm" style={{ marginTop: '1rem' }} onClick={refreshOrders}>Refresh assigned orders</button></div> : <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>{orders.map((order) => <div key={order.farmerOrderId} className="card" style={{ padding: '1.25rem' }}><div className="flex justify-between items-center" style={{ gap: '1rem', flexWrap: 'wrap' }}><div><strong style={{ color: 'var(--primary-900)' }}>{order.subOrderCode}</strong><div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{formatDate(order.order?.placedAt)} · {order.orderItems?.map((item) => `${item.cropNameSnapshot} (${item.quantity} ${String(item.unitSnapshot || '').toLowerCase()})`).join(', ')}</div></div><span className={`badge ${statusClass(order.currentStatus)}`}>{statusLabel(order.currentStatus)}</span></div><div className="flex justify-between items-center" style={{ gap: '1rem', flexWrap: 'wrap', marginTop: '0.9rem' }}><span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>{order.fulfillmentMethod === 'PICKUP' ? 'Pickup' : `Delivery to ${order.order?.deliveryCity || 'buyer address'}`}</span><div className="flex gap-2"><button type="button" className="btn btn-outline btn-sm" onClick={() => openOrder(order.farmerOrderId)}>View details</button>{order.currentStatus === 'PENDING' && <><button type="button" className="btn btn-primary btn-sm" onClick={() => handleStatusUpdate(order.farmerOrderId, 'ACCEPTED')}>Accept</button><button type="button" className="btn btn-outline btn-sm" onClick={() => handleStatusUpdate(order.farmerOrderId, 'REJECTED')}>Reject</button></>}{order.currentStatus === 'ACCEPTED' && <><button type="button" className="btn btn-secondary btn-sm" onClick={() => handleStatusUpdate(order.farmerOrderId, 'DISPATCHED')}>Dispatch</button><button type="button" className="btn btn-outline btn-sm" onClick={() => handleStatusUpdate(order.farmerOrderId, 'REJECTED')}>Reject</button></>}{order.currentStatus === 'DISPATCHED' && <button type="button" className="btn btn-primary btn-sm" onClick={() => handleStatusUpdate(order.farmerOrderId, 'DELIVERED')}>Mark delivered</button>}</div></div></div>)}</div>}{!loading && orderPagination.totalPages > 1 && <div className="flex justify-between items-center" style={{ marginTop: '1.5rem' }}><button type="button" className="btn btn-outline btn-sm" disabled={orderPage <= 1} onClick={() => setOrderPage((currentPage) => currentPage - 1)}>← Previous</button><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Page {orderPagination.page} of {orderPagination.totalPages}</span><button type="button" className="btn btn-outline btn-sm" disabled={orderPage >= orderPagination.totalPages} onClick={() => setOrderPage((currentPage) => currentPage + 1)}>Next →</button></div>}</div>}

          {activeTab === 'listings' && <div><div className="flex justify-between items-center" style={{ marginBottom: '1.25rem' }}><h2 style={{ fontSize: '1.25rem' }}>Your crop listings</h2><button type="button" className="btn btn-primary btn-sm" onClick={() => { setEditingListingId(null); setListingForm(EMPTY_LISTING); setShowListingForm(true); }}>＋ Add crop</button></div>{listings.length === 0 ? <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}><h3>No listings yet</h3><button type="button" className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={() => setShowListingForm(true)}>Create your first listing</button></div> : <div className="card" style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}><thead style={{ background: 'var(--surface-alt)' }}><tr><th style={{ padding: '0.85rem' }}>Crop</th><th style={{ padding: '0.85rem' }}>Category</th><th style={{ padding: '0.85rem' }}>Price</th><th style={{ padding: '0.85rem' }}>Stock</th><th style={{ padding: '0.85rem' }}>Status</th><th style={{ padding: '0.85rem' }}>Actions</th></tr></thead><tbody>{listings.map((listing) => <tr key={listing.listingId} style={{ borderBottom: '1px solid var(--surface-border)' }}><td style={{ padding: '0.85rem', fontWeight: 700 }}>{listing.name}<div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{listing.hindiName}</div></td><td style={{ padding: '0.85rem' }}>{listing.categoryName || listing.category}</td><td style={{ padding: '0.85rem', fontWeight: 700, color: 'var(--primary-800)' }}>₹{listing.price}/{listing.unit}</td><td style={{ padding: '0.85rem' }}>{listing.availableQuantity} {listing.unit}<div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Min {listing.minOrder}</div></td><td style={{ padding: '0.85rem' }}><span className={`badge ${listing.isAvailable ? 'badge-green' : 'badge-blue'}`}>{listing.isActive ? (listing.isAvailable ? 'Available' : 'Out of stock') : 'Inactive'}</span></td><td style={{ padding: '0.85rem' }}><div className="flex gap-2"><button type="button" className="btn btn-outline btn-sm" onClick={() => beginEdit(listing)}>Edit</button><button type="button" className="btn btn-outline btn-sm" onClick={() => handleDelete(listing.listingId)}>Delete</button></div></td></tr>)}</tbody></table></div>}</div>}

          {activeTab === 'profile' && <form onSubmit={handleProfileSave} className="card" style={{ padding: '1.5rem' }}><div className="flex justify-between items-center" style={{ flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}><div><h2 style={{ fontSize: '1.25rem' }}>Farmer profile</h2><p style={{ fontSize: '0.84rem', marginTop: '0.25rem' }}>Only supported profile fields are editable here.</p></div><span className="badge badge-amber">Pickup configuration unavailable</span></div><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}><div className="input-group"><label className="input-label">Full name</label><input className="input-field" value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} required minLength={2} /></div><div className="input-group"><label className="input-label">Phone</label><input className="input-field" value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} placeholder="Optional" /></div><div className="input-group"><label className="input-label">Farm name</label><input className="input-field" value={farmerProfile.farmName} onChange={(event) => setFarmerProfile({ ...farmerProfile, farmName: event.target.value })} required minLength={2} /></div><div className="input-group"><label className="input-label">Farm location</label><input className="input-field" value={farmerProfile.farmLocation} onChange={(event) => setFarmerProfile({ ...farmerProfile, farmLocation: event.target.value })} required minLength={2} /></div><div className="input-group"><label className="input-label">Mandi region</label><input className="input-field" value={farmerProfile.mandiRegion} onChange={(event) => setFarmerProfile({ ...farmerProfile, mandiRegion: event.target.value })} required minLength={2} /></div></div><button type="submit" className="btn btn-primary" disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save farmer profile'}</button><p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.85rem' }}>Pickup details are not exposed by the current farmer-profile API, so no pickup controls are shown.</p></form>}

          {activeTab === 'suggestions' && <div><div style={{ background: 'linear-gradient(135deg, #fef3c7, #fffbeb)', padding: '1.5rem', borderRadius: 'var(--radius-lg)', border: '1px solid #fde68a', marginBottom: '1.5rem' }}><h2 style={{ fontSize: '1.25rem', color: '#92400e' }}>🤖 Crop-price suggestions</h2><p style={{ color: '#78350f', fontSize: '0.9rem', marginTop: '0.4rem' }}>Advisory mock suggestions remain unchanged; no backend price-suggestion endpoint exists yet.</p></div><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>{PRICE_SUGGESTIONS.map((suggestion, index) => <div key={index} className="card" style={{ padding: '1.25rem' }}><div className="flex justify-between items-center"><strong>{suggestion.crop}</strong><span className="badge badge-amber">{suggestion.trend}</span></div><p style={{ marginTop: '0.75rem' }}>Market average: {suggestion.marketAverage}</p><p>Suggested: <strong>{suggestion.recommended}</strong></p></div>)}</div></div>}
        </>}
      </div>

      {showListingForm && <div className="modal-overlay" onClick={() => setShowListingForm(false)}><div className="modal-content" onClick={(event) => event.stopPropagation()} style={{ maxWidth: '720px' }}><div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--surface-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h2 style={{ fontSize: '1.3rem', color: 'var(--primary-900)' }}>{editingListingId ? 'Edit crop listing' : 'Create crop listing'}</h2><button type="button" onClick={() => setShowListingForm(false)} style={{ background: 'transparent', border: 'none', fontSize: '1.4rem', cursor: 'pointer' }}>✕</button></div><form onSubmit={handleListingSubmit} style={{ padding: '1.5rem' }}>{listingError && <div role="alert" style={{ color: '#b91c1c', background: '#fef2f2', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem' }}>{listingError}</div>}<div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}><div className="input-group"><label className="input-label">Crop name</label><input className="input-field" value={listingForm.cropName} onChange={(event) => setListingForm({ ...listingForm, cropName: event.target.value })} required /></div><div className="input-group"><label className="input-label">Hindi name</label><input className="input-field" value={listingForm.hindiName} onChange={(event) => setListingForm({ ...listingForm, hindiName: event.target.value })} /></div><div className="input-group"><label className="input-label">Category</label><select className="select-field" value={listingForm.categoryId} onChange={(event) => setListingForm({ ...listingForm, categoryId: event.target.value })} required><option value="">Select category</option>{categories.map((category) => <option key={category.categoryId} value={category.categoryId}>{category.name}</option>)}</select></div><div className="input-group"><label className="input-label">Unit</label><select className="select-field" value={listingForm.unit} onChange={(event) => setListingForm({ ...listingForm, unit: event.target.value })}><option value="KG">Kilogram</option><option value="QUINTAL">Quintal</option><option value="CRATE">Crate</option><option value="DOZEN">Dozen</option><option value="PIECE">Piece</option></select></div><div className="input-group"><label className="input-label">Price per unit</label><input className="input-field" type="number" min="0.01" step="0.01" value={listingForm.pricePerUnit} onChange={(event) => setListingForm({ ...listingForm, pricePerUnit: event.target.value })} required /></div><div className="input-group"><label className="input-label">Minimum order quantity</label><input className="input-field" type="number" min="1" step="1" value={listingForm.minOrderQty} onChange={(event) => setListingForm({ ...listingForm, minOrderQty: event.target.value })} required /></div><div className="input-group"><label className="input-label">Available quantity</label><input className="input-field" type="number" min="0" step="1" value={listingForm.availableQty} onChange={(event) => setListingForm({ ...listingForm, availableQty: event.target.value })} required /></div><div className="input-group"><label className="input-label">Harvest date</label><input className="input-field" type="date" value={listingForm.harvestDate} onChange={(event) => setListingForm({ ...listingForm, harvestDate: event.target.value })} required /></div><div className="input-group"><label className="input-label">Badge (optional)</label><input className="input-field" value={listingForm.badge} onChange={(event) => setListingForm({ ...listingForm, badge: event.target.value })} /></div><div className="input-group"><label className="input-label">Image URL (optional)</label><input className="input-field" type="url" placeholder="https://…" value={listingForm.imageUrl} onChange={(event) => setListingForm({ ...listingForm, imageUrl: event.target.value })} disabled={Boolean(editingListingId)} /><span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{editingListingId ? 'Image updates are not supported by the current listing update API.' : 'Must be an absolute http(s) URL.'}</span></div></div><div className="input-group"><label className="input-label">Description</label><textarea className="textarea-field" rows="4" value={listingForm.description} onChange={(event) => setListingForm({ ...listingForm, description: event.target.value })} required /></div><div className="flex justify-between items-center" style={{ marginTop: '1rem' }}><button type="button" className="btn btn-outline" onClick={() => setShowListingForm(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={listingSaving}>{listingSaving ? 'Saving…' : editingListingId ? 'Save listing' : 'Create listing'}</button></div></form></div></div>}
      {orderLoading && <div className="toast" role="status"><span>🌿</span><span>Loading order details…</span></div>}
      {orderError && <div className="toast" role="alert"><span>⚠️</span><span>{orderError}</span></div>}
      {selectedOrder && <FarmerOrderDetailModal order={selectedOrder} onClose={() => setSelectedOrder(null)} onUpdateStatus={handleStatusUpdate} updating={statusSaving} />}
    </div>
  );
}

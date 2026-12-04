import React, { useCallback, useEffect, useMemo, useState } from 'react';
import BuyerAccountPanel from '../components/BuyerAccountPanel';
import OrderDetailModal from '../components/OrderDetailModal';
import { getApiErrorMessage } from '../api/client';
import { cancelBuyerOrder, cancelBuyerSuborder, getBuyerOrder, listBuyerOrders } from '../api/orders';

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
function orderTotal(order) { return (order.farmerOrders || []).reduce((total, suborder) => total + (suborder.orderItems || []).reduce((subtotal, item) => subtotal + Number(item.quantity) * Number(item.unitPriceSnapshot), 0), 0); }
function formatDate(value) { return value ? new Date(value).toLocaleString() : '—'; }

export default function BuyerDashboard({ currentUser, setCurrentPage, showToast }) {
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const result = await listBuyerOrders(page, 20);
      setOrders(result.orders);
      setPagination(result.pagination);
    } catch (error) {
      setOrders([]);
      setErrorMessage(getApiErrorMessage(error, 'Unable to load your orders.'));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { loadOrders(); }, [loadOrders]);

  const openOrder = async (orderId) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      setSelectedOrder(await getBuyerOrder(orderId));
    } catch (error) {
      setDetailError(getApiErrorMessage(error, 'Unable to load order details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshAfterCancellation = async (updatedOrder) => {
    setSelectedOrder(updatedOrder);
    await loadOrders();
  };

  const handleCancelOrder = async (orderId) => {
    if (!window.confirm('Cancel all pending farmer suborders in this order?')) return;
    setCancelling(true);
    try {
      await refreshAfterCancellation(await cancelBuyerOrder(orderId));
      showToast('Pending suborders cancelled successfully.');
    } catch (error) {
      showToast(getApiErrorMessage(error, 'Unable to cancel this order.'));
    } finally {
      setCancelling(false);
    }
  };

  const handleCancelSuborder = async (orderId, farmerOrderId) => {
    if (!window.confirm('Cancel this pending farmer suborder?')) return;
    setCancelling(true);
    try {
      await refreshAfterCancellation(await cancelBuyerSuborder(orderId, farmerOrderId));
      showToast('Farmer suborder cancelled successfully.');
    } catch (error) {
      showToast(getApiErrorMessage(error, 'Unable to cancel this suborder.'));
    } finally {
      setCancelling(false);
    }
  };

  const activeOrderCount = useMemo(() => orders.filter((order) => !['COMPLETED', 'CANCELLED', 'REJECTED', 'CANCELLED_OR_REJECTED'].includes(order.derivedStatus)).length, [orders]);

  return (
    <div style={{ padding: '2.5rem 0 4rem' }}>
      <div className="container">
        <div style={{ background: 'linear-gradient(135deg, #78350f, #b45309)', borderRadius: 'var(--radius-xl)', padding: '2rem 2.25rem', color: 'white', marginBottom: '2rem', boxShadow: 'var(--shadow-lg)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1.5rem' }}>
          <div className="flex items-center gap-4"><div style={{ width: '4rem', height: '4rem', borderRadius: 'var(--radius-full)', background: 'rgba(255, 255, 255, 0.2)', border: '2px solid rgba(255, 255, 255, 0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem' }}>🛒</div><div><h1 style={{ fontSize: '1.85rem', color: '#ffffff' }}>{currentUser?.name || 'Buyer Dashboard'}</h1><p style={{ color: '#fed7aa', marginTop: '0.2rem' }}>Real buyer orders and account management</p></div></div>
          <button className="btn btn-primary btn-lg" onClick={() => setCurrentPage('marketplace')} style={{ background: '#ffffff', color: 'var(--primary-900)' }}>🥦 Browse Fresh Crops</button>
        </div>

        <BuyerAccountPanel showToast={showToast} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.25rem', marginBottom: '2.5rem' }}>
          <div className="stat-card"><div className="stat-icon" style={{ background: '#fef3c7', color: '#b45309' }}>📦</div><div><div className="stat-val">{pagination.total}</div><div className="stat-label">Total Orders</div></div></div>
          <div className="stat-card"><div className="stat-icon" style={{ background: '#dbeafe', color: '#1d4ed8' }}>🚚</div><div><div className="stat-val" style={{ color: '#1d4ed8' }}>{activeOrderCount}</div><div className="stat-label">Active Orders</div></div></div>
          <div className="stat-card"><div className="stat-icon" style={{ background: '#dcfce7', color: '#15803d' }}>✅</div><div><div className="stat-val" style={{ color: '#15803d' }}>{orders.filter((order) => order.derivedStatus === 'COMPLETED').length}</div><div className="stat-label">Completed Orders</div></div></div>
        </div>

        <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}><div><h2 style={{ fontSize: '1.35rem' }}>Your orders</h2><p style={{ fontSize: '0.85rem', marginTop: '0.2rem' }}>Totals and item prices use immutable order snapshots.</p></div><button type="button" className="btn btn-outline btn-sm" onClick={loadOrders} disabled={loading}>↻ Refresh</button></div>

        {errorMessage ? <div role="alert" className="card" style={{ padding: '2.5rem', textAlign: 'center', borderColor: '#fecaca' }}><p style={{ color: '#b91c1c', marginBottom: '1rem' }}>{errorMessage}</p><button type="button" className="btn btn-primary" onClick={loadOrders}>Retry</button></div> : loading ? <div role="status" className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>Loading your orders…</div> : orders.length === 0 ? <div className="card" style={{ padding: '3rem', textAlign: 'center' }}><div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>📦</div><h3>No orders yet</h3><p style={{ margin: '0.5rem 0 1.25rem' }}>Your confirmed orders will appear here.</p><button type="button" className="btn btn-primary" onClick={() => setCurrentPage('marketplace')}>Browse marketplace</button></div> : <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>{orders.map((order) => { const pendingSuborders = order.farmerOrders?.filter((suborder) => suborder.currentStatus === 'PENDING') || []; const itemCount = order.farmerOrders?.reduce((count, suborder) => count + (suborder.orderItems?.length || 0), 0) || 0; return <div key={order.orderId} className="card" style={{ padding: '1.25rem' }}><div className="flex justify-between items-center" style={{ gap: '1rem', flexWrap: 'wrap' }}><div><strong style={{ color: 'var(--primary-900)' }}>{order.orderNumber || `Order #${order.orderId}`}</strong><div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Placed {formatDate(order.placedAt)} · {itemCount} item line(s)</div></div><span className={`badge ${statusClass(order.derivedStatus)}`}>{statusLabel(order.derivedStatus)}</span></div><div className="flex justify-between items-center" style={{ gap: '1rem', flexWrap: 'wrap', marginTop: '1rem' }}><div><span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Order total</span><div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary-800)' }}>₹{orderTotal(order).toLocaleString()}</div></div><div className="flex gap-2"><button type="button" className="btn btn-outline btn-sm" onClick={() => openOrder(order.orderId)}>View details</button>{pendingSuborders.length > 0 && <button type="button" className="btn btn-outline btn-sm" onClick={() => handleCancelOrder(order.orderId)}>Cancel pending</button>}</div></div></div>; })}</div>}

        {!loading && !errorMessage && pagination.totalPages > 1 && <div className="flex justify-between items-center" style={{ marginTop: '1.5rem' }}><button type="button" className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage((currentPage) => currentPage - 1)}>← Previous</button><span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Page {pagination.page} of {pagination.totalPages}</span><button type="button" className="btn btn-outline btn-sm" disabled={page >= pagination.totalPages} onClick={() => setPage((currentPage) => currentPage + 1)}>Next →</button></div>}
      </div>
      {detailLoading && <div className="toast" role="status"><span>🌿</span><span>Loading order details…</span></div>}
      {detailError && <div className="toast" role="alert"><span>⚠️</span><span>{detailError}</span></div>}
      {selectedOrder && <OrderDetailModal order={selectedOrder} onClose={() => setSelectedOrder(null)} onCancelOrder={handleCancelOrder} onCancelSuborder={handleCancelSuborder} cancelling={cancelling} />}
    </div>
  );
}

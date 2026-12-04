import React, { useEffect, useMemo, useRef, useState } from 'react';
import CropCard from '../components/CropCard';
import { getApiErrorMessage } from '../api/client';
import { getCropListing, listCategories, listCrops } from '../api/marketplace';

function isTestListing(crop) {
  const name = String(crop.cropName || crop.name || '').toLowerCase();
  const category = String(crop.categoryName || crop.category || '').toLowerCase();
  return category.startsWith('checkout ')
    || category.startsWith('retrieve ')
    || category.startsWith('status ')
    || ['single crop', 'multi one crop', 'multi two crop', 'validation crop', 'pickup crop', 'rollback valid crop', 'rollback limited crop', 'concurrency crop', 'retrieval tomato', 'retrieval apples', 'status test crop'].includes(name);
}

export default function Marketplace({
  crops,
  onSelectCrop,
  onQuickOrder,
  selectedCategory,
  setSelectedCategory,
  searchQuery,
  setSearchQuery
}) {
  const [selectedLocation, setSelectedLocation] = useState('all');
  const [priceRange, setPriceRange] = useState('all');
  const [sortBy, setSortBy] = useState('recommended');
  const [categories, setCategories] = useState([]);
  const [remoteCrops, setRemoteCrops] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const requestNumber = useRef(0);
  const [retryToken, setRetryToken] = useState(0);
  const [liveTomato, setLiveTomato] = useState(null);
  const [liveTomatoError, setLiveTomatoError] = useState('');

  const sampleCrops = useMemo(() => {
    const preferred = /tomato|potato|onion|rice|mango|banana|wheat/i;
    return (crops || []).filter((crop) => preferred.test(crop.name || '')).slice(0, 8);
  }, [crops]);

  useEffect(() => {
    let isMounted = true;
    setLiveTomatoError('');
    getCropListing(15)
      .then((crop) => {
        if (!isMounted) return;
        if (crop && Number(crop.listingId) === 15) {
          setLiveTomato(crop);
        } else {
          setLiveTomatoError('The verified live listing could not be found.');
        }
      })
      .catch((error) => {
        if (isMounted) {
          setLiveTomato(null);
          setLiveTomatoError(getApiErrorMessage(error, 'Unable to load the live farmer listing.'));
        }
      })
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    listCategories()
      .then((nextCategories) => {
        if (isMounted) setCategories(nextCategories);
      })
      .catch((error) => {
        if (isMounted) setCategoryError(getApiErrorMessage(error, 'Unable to load categories.'));
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const currentRequest = ++requestNumber.current;
    let isMounted = true;
    setLoading(true);
    setErrorMessage('');

    const [minPrice, maxPrice] = {
      'under-30': [undefined, 29.99],
      '30-60': [30, 60],
      '60-150': [60, 150],
      'above-150': [150.01, undefined],
    }[priceRange] || [undefined, undefined];

    listCrops({
      search: searchQuery.trim() || undefined,
      category: selectedCategory !== 'all' ? selectedCategory : undefined,
      location: selectedLocation !== 'all' ? selectedLocation : undefined,
      minPrice,
      maxPrice,
      availableOnly: true,
      sort: sortBy === 'price-low' ? 'price_asc' : sortBy === 'price-high' ? 'price_desc' : 'newest',
      page,
      limit: 12,
    })
      .then(({ crops: nextCrops, pagination: nextPagination }) => {
        if (isMounted && currentRequest === requestNumber.current) {
          setRemoteCrops(nextCrops);
          setPagination(nextPagination);
        }
      })
      .catch((error) => {
        if (isMounted && currentRequest === requestNumber.current) {
          setRemoteCrops([]);
          setPagination({ page: 1, limit: 12, total: 0, totalPages: 0 });
          setErrorMessage(getApiErrorMessage(error, 'Unable to load marketplace listings.'));
        }
      })
      .finally(() => {
        if (isMounted && currentRequest === requestNumber.current) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedCategory, selectedLocation, priceRange, searchQuery, page, sortBy, retryToken]);

  useEffect(() => {
    setPage(1);
  }, [selectedCategory, selectedLocation, priceRange, searchQuery, sortBy]);

  // Distinct locations from crop data
  const locations = useMemo(() => {
    const locSet = new Set();
    remoteCrops.filter((crop) => !isTestListing(crop)).forEach(c => {
      const city = c.farmer.location.split(',')[0].trim();
      locSet.add(city);
    });
    return Array.from(locSet);
  }, [remoteCrops]);

  // Filtering & Sorting
  const filteredCrops = useMemo(() => {
    return remoteCrops.filter((crop) => !isTestListing(crop) && Number(crop.listingId) !== 15).sort((a, b) => {
      if (sortBy === 'rating') return b.farmer.rating - a.farmer.rating;
      if (sortBy === 'quantity') return b.availableQuantity - a.availableQuantity;
      return 0; // recommended
    });
  }, [remoteCrops, sortBy]);

  const displayCrops = useMemo(() => {
    const seen = new Set();
    return [liveTomato, ...sampleCrops, ...filteredCrops].filter((crop) => {
      if (!crop || seen.has(crop.listingId || crop.id)) return false;
      seen.add(crop.listingId || crop.id);
      return true;
    });
  }, [liveTomato, sampleCrops, filteredCrops]);

  const handleResetFilters = () => {
    setSelectedCategory('all');
    setSelectedLocation('all');
    setPriceRange('all');
    setSearchQuery('');
    setSortBy('recommended');
  };

  return (
    <div style={{ padding: '2.5rem 0 4rem' }}>
      <div className="container">
        {/* Page Title & Breadcrumb */}
        <div style={{ marginBottom: '2rem' }}>
          <div className="flex items-center gap-2" style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
            <span>Home</span>
            <span>/</span>
            <span style={{ color: 'var(--primary-700)', fontWeight: 600 }}>Agricultural Marketplace</span>
          </div>
          <h1 style={{ fontSize: '2.25rem', color: 'var(--primary-950)' }}>
            Direct Farmer Crop Marketplace
          </h1>
          <p style={{ marginTop: '0.35rem' }}>
            Discover fresh vegetables, fruits, and grains listed directly by verified regional farmers.
          </p>
          <p style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Cards marked <strong>Sample only</strong> use illustrative presentation data; only live API listings are connected to checkout.
          </p>
        </div>

        {/* Category Pill Tabs */}
        <div style={{
          display: 'flex',
          gap: '0.5rem',
          overflowX: 'auto',
          paddingBottom: '0.75rem',
          marginBottom: '1.75rem',
          scrollbarWidth: 'none'
        }}>
          {categoryError && (
            <div role="alert" style={{ color: '#b91c1c', marginBottom: '0.75rem', fontSize: '0.88rem' }}>
              {categoryError}
            </div>
          )}
          {categories.map((cat) => {
            const isActive = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.55rem 1.15rem',
                  borderRadius: 'var(--radius-full)',
                  border: `1px solid ${isActive ? 'var(--primary-600)' : 'var(--surface-border)'}`,
                  background: isActive ? 'var(--primary-700)' : 'var(--surface)',
                  color: isActive ? '#ffffff' : 'var(--text-main)',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  boxShadow: isActive ? '0 4px 10px rgba(21, 128, 61, 0.25)' : 'none',
                  transition: 'all var(--transition-fast)'
                }}
              >
                <span>{cat.icon}</span>
                <span>{cat.name}</span>
                <span style={{
                  background: isActive ? 'rgba(255, 255, 255, 0.2)' : 'var(--surface-alt)',
                  color: isActive ? '#ffffff' : 'var(--text-muted)',
                  fontSize: '0.75rem',
                  padding: '0.1rem 0.45rem',
                  borderRadius: 'var(--radius-full)',
                  marginLeft: '0.2rem'
                }}>
                  {cat.id === 'all' ? pagination.total : cat.count ?? '—'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filter & Search Bar */}
        <div style={{
          background: 'var(--surface)',
          padding: '1.25rem',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--surface-border)',
          boxShadow: 'var(--shadow-sm)',
          marginBottom: '2rem'
        }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '1rem',
            alignItems: 'flex-end'
          }}>
            {/* Search Input */}
            <div>
              <label className="input-label" style={{ fontSize: '0.8rem' }}>Search Produce / Farmer</label>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  placeholder="e.g. Tomato, Ramesh Patel..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-field"
                  style={{ paddingRight: searchQuery ? '2rem' : '1rem' }}
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    style={{
                      position: 'absolute',
                      right: '0.65rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-light)',
                      cursor: 'pointer',
                      fontSize: '0.9rem'
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Location Filter */}
            <div>
              <label className="input-label" style={{ fontSize: '0.8rem' }}>Mandi / Region</label>
              <select
                value={selectedLocation}
                onChange={(e) => setSelectedLocation(e.target.value)}
                className="select-field"
              >
                <option value="all">All Farm Locations</option>
                {locations.map((loc) => (
                  <option key={loc} value={loc}>📍 {loc}</option>
                ))}
              </select>
            </div>

            {/* Price Filter */}
            <div>
              <label className="input-label" style={{ fontSize: '0.8rem' }}>Price Range</label>
              <select
                value={priceRange}
                onChange={(e) => setPriceRange(e.target.value)}
                className="select-field"
              >
                <option value="all">All Prices</option>
                <option value="under-30">Budget: Under ₹30 / kg</option>
                <option value="30-60">Standard: ₹30 - ₹60 / kg</option>
                <option value="60-150">Premium: ₹60 - ₹150 / kg</option>
                <option value="above-150">Specialty / Dried: Above ₹150 / kg</option>
              </select>
            </div>

            {/* Sort Filter */}
            <div>
              <label className="input-label" style={{ fontSize: '0.8rem' }}>Sort By</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="select-field"
              >
                <option value="recommended">Featured & Recommended</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="rating">Farmer Rating (High to Low)</option>
                <option value="quantity">Available Quantity (High to Low)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Results Metadata & Reset */}
        <div className="flex justify-between items-center" style={{ marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)' }}>
            Showing <span style={{ color: 'var(--primary-700)' }}>{displayCrops.length}</span> fresh crops available
            {searchQuery && <span> matching "<strong>{searchQuery}</strong>"</span>}
            {selectedCategory !== 'all' && <span> in <strong>{categories.find(c => c.id === selectedCategory)?.name || selectedCategory}</strong></span>}
          </div>

          {(selectedCategory !== 'all' || selectedLocation !== 'all' || priceRange !== 'all' || searchQuery) && (
            <button
              onClick={handleResetFilters}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--accent-orange)',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              🔄 Clear All Filters
            </button>
          )}
        </div>

        {/* Crops Grid */}
        {loading && displayCrops.length === 0 ? (
          <div role="status" style={{ padding: '4rem 2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading live marketplace listings…
          </div>
        ) : displayCrops.length > 0 ? (
          <>
            {(errorMessage || liveTomatoError) && (
              <div role="alert" style={{ marginBottom: '1rem', padding: '0.85rem 1rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 'var(--radius-md)', fontSize: '0.86rem' }}>
                {errorMessage || liveTomatoError} Illustrative listings remain visible; retry to refresh live data.
                <button className="btn btn-outline btn-sm" style={{ marginLeft: '0.75rem' }} onClick={() => setRetryToken((token) => token + 1)}>Retry</button>
              </div>
            )}
            <div className="crops-grid">
              {displayCrops.map((crop) => (
                <CropCard
                  key={crop.listingId ? `live-${crop.listingId}` : `sample-${crop.id}`}
                  crop={crop}
                  sampleOnly={!crop.listingId}
                  onSelectCrop={onSelectCrop}
                  onQuickOrder={onQuickOrder}
                />
              ))}
            </div>
          </>
        ) : errorMessage ? (
          <div role="alert" style={{ padding: '4rem 2rem', textAlign: 'center', background: 'var(--surface)', borderRadius: 'var(--radius-xl)', border: '1px solid #fecaca' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>⚠️</div>
            <h3 style={{ color: 'var(--text-main)', marginBottom: '0.5rem' }}>Marketplace unavailable</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem' }}>{errorMessage}</p>
            <button className="btn btn-primary" onClick={() => setRetryToken((token) => token + 1)}>Retry</button>
          </div>
        ) : (
          <div style={{
            background: 'var(--surface)',
            borderRadius: 'var(--radius-xl)',
            padding: '4rem 2rem',
            textAlign: 'center',
            border: '1px dashed var(--surface-border)',
            margin: '2rem 0'
          }}>
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🌾</div>
            <h3 style={{ fontSize: '1.35rem', color: 'var(--text-main)', marginBottom: '0.5rem' }}>
              No crops found matching your filters
            </h3>
            <p style={{ maxWidth: '420px', margin: '0 auto 1.5rem', fontSize: '0.92rem' }}>
              Try searching for common vegetables like 'Tomato', 'Onion', 'Potato' or reset all active category and location filters.
            </p>
            <button className="btn btn-primary" onClick={handleResetFilters}>
              Reset All Filters
            </button>
          </div>
        )}

        {!loading && !errorMessage && pagination.totalPages > 1 && (
          <div className="flex justify-between items-center" style={{ marginTop: '1.5rem' }}>
            <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage((currentPage) => currentPage - 1)}>
              ← Previous
            </button>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button className="btn btn-outline btn-sm" disabled={page >= pagination.totalPages} onClick={() => setPage((currentPage) => currentPage + 1)}>
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

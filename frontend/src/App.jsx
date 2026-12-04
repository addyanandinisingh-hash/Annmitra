import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './pages/Home';
import Marketplace from './pages/Marketplace';
import About from './pages/About';
import FarmerDashboard from './pages/FarmerDashboard';
import BuyerDashboard from './pages/BuyerDashboard';
import CropDetailModal from './components/CropDetailModal';
import AuthModal from './components/AuthModal';
import CartPanel from './components/CartPanel';
import CheckoutPanel from './components/CheckoutPanel';
import { CROPS, DEMO_BUYER } from './data/mockData';
import { getApiErrorMessage } from './api/client';
import { logout, normalizeAuthUser, restoreSession } from './api/auth';

export default function App() {
  // Theme management
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('annmitra-theme') || 'light';
  });

  // Apply theme to the entire website
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('annmitra-theme', theme);
  }, [theme]);

  // Toggle theme
  const toggleTheme = () => {
    setTheme((previousTheme) =>
      previousTheme === 'light' ? 'dark' : 'light'
    );
  };

  const [currentPage, setCurrentPage] = useState('home');
  const [currentUser, setCurrentUser] = useState(null); // null, farmer object, buyer object
  const [authLoading, setAuthLoading] = useState(true);
  const [crops, setCrops] = useState(CROPS);
  const [buyerOrders, setBuyerOrders] = useState(DEMO_BUYER.orders);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCrop, setSelectedCrop] = useState(null);
  const [cartItems, setCartItems] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [authModalState, setAuthModalState] = useState({ isOpen: false, role: 'buyer' });
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let isMounted = true;

    restoreSession()
      .then((user) => {
        if (isMounted) setCurrentUser(user);
      })
      .catch(() => {
        if (isMounted) setCurrentUser(null);
      })
      .finally(() => {
        if (isMounted) setAuthLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  const openAuthModal = (role = 'buyer') => {
    setAuthModalState({ isOpen: true, role });
  };

  const closeAuthModal = () => {
    setAuthModalState({ isOpen: false, role: 'buyer' });
  };

  const handleLoginSuccess = (user) => {
    const normalizedUser = normalizeAuthUser(user) || user;
    setCurrentUser(normalizedUser);
    if (normalizedUser.role === 'farmer') {
      setCurrentPage('farmer-dashboard');
    } else {
      setCurrentPage('buyer-dashboard');
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      showToast('Logged out successfully');
    } catch (error) {
      showToast(getApiErrorMessage(error, 'Unable to log out from the server.'));
    } finally {
      setCurrentUser(null);
      setCurrentPage('home');
    }
  };

  const handleSearchFromHero = (query) => {
    setSearchQuery(query);
    setCurrentPage('marketplace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = ({ crop, quantity }) => {
    const listingId = Number(crop?.listingId);
    const price = Number(crop?.price);
    const minimum = Number(crop?.minOrder);
    const available = Number(crop?.availableQuantity);
    const requestedQuantity = Number(quantity);

    if (!Number.isInteger(listingId) || listingId <= 0) {
      showToast('Only live marketplace listings can be added to the cart.');
      return;
    }
    if (!crop?.name || !Number.isFinite(price) || price <= 0 || !Number.isInteger(minimum) || minimum <= 0 || !Number.isInteger(available) || available < minimum) {
      showToast('This listing has incomplete pricing or stock information and cannot be added to the cart.');
      return;
    }
    if (!Number.isInteger(requestedQuantity) || requestedQuantity < minimum || requestedQuantity > available) {
      showToast(`Quantity must be an integer between ${minimum} and ${available} ${crop.unit}.`);
      return;
    }

    const existing = cartItems.find((item) => item.listingId === listingId);
    const nextQuantity = (existing?.quantity || 0) + requestedQuantity;
    if (nextQuantity > available) {
      showToast(`Only ${available} ${crop.unit} are currently available for ${crop.cropName || crop.name}.`);
      return;
    }

    setCartItems((items) => existing
      ? items.map((item) => item.listingId === listingId ? { ...item, quantity: nextQuantity } : item)
      : [...items, {
        listingId,
        name: crop.cropName || crop.name,
        price,
        unit: crop.unit,
        minOrder: minimum,
        availableQuantity: available,
        quantity: requestedQuantity,
        farmerName: crop.farmer?.name || 'Annmitra Farmer',
      }]
    );
    setSelectedCrop(null);
    showToast(`${crop.cropName || crop.name} added to your cart.`);
  };

  const handleRemoveFromCart = (listingId) => {
    setCartItems((items) => items.filter((item) => item.listingId !== listingId));
  };

  const handleUpdateCartQuantity = (listingId, quantity) => {
    const item = cartItems.find((cartItem) => cartItem.listingId === listingId);
    if (!item) return;

    const minimum = Number(item.minOrder);
    const available = Number(item.availableQuantity);
    if (!Number.isInteger(minimum) || minimum <= 0 || !Number.isInteger(available) || available < minimum || !Number.isInteger(quantity) || quantity < minimum || quantity > available) {
      showToast(`Quantity must be an integer between ${item.minOrder} and ${item.availableQuantity} ${item.unit}.`);
      return;
    }

    setCartItems((items) => items.map((cartItem) => (
      cartItem.listingId === listingId ? { ...cartItem, quantity } : cartItem
    )));
  };

  const handleOrderPlaced = () => {
    setCartItems([]);
  };

  const handleViewOrders = () => {
    setCheckoutOpen(false);
    setCurrentPage('buyer-dashboard');
  };

  const handleOpenCheckout = () => {
    setCartOpen(false);
    if (currentUser?.role !== 'buyer') {
      showToast('Sign in as a buyer before checkout.');
      openAuthModal('buyer');
      return;
    }
    setCheckoutOpen(true);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      {/* Navigation Bar */}
      
      <Navbar
      currentPage={currentPage}
      setCurrentPage={setCurrentPage}
      currentUser={currentUser}
      setCurrentUser={setCurrentUser}
      onLogout={handleLogout}
      cartItemCount={cartItems.reduce((total, item) => total + (Number.isFinite(Number(item.quantity)) ? Number(item.quantity) : 0), 0)}
      onOpenCart={() => setCartOpen(true)}
      openAuthModal={openAuthModal}
      showToast={showToast}
      theme={theme}
      toggleTheme={toggleTheme}
    />


      {/* Main Content Area */}
      <main style={{ flexGrow: 1 }}>
        {currentPage === 'home' && (
          <Home
            onSearchSubmit={handleSearchFromHero}
            onSelectCrop={(crop) => setSelectedCrop(crop)}
            onQuickOrder={(crop) => setSelectedCrop(crop)}
            setCurrentPage={setCurrentPage}
            openAuthModal={openAuthModal}
            setSelectedCategory={setSelectedCategory}
          />
        )}

        {currentPage === 'marketplace' && (
          <Marketplace
            crops={crops}
            onSelectCrop={(crop) => setSelectedCrop(crop)}
            onQuickOrder={(crop) => setSelectedCrop(crop)}
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
          />
        )}

        {currentPage === 'about' && (
          <About
            setCurrentPage={setCurrentPage}
            openAuthModal={openAuthModal}
          />
        )}

        {currentPage === 'farmer-dashboard' && (
          <FarmerDashboard
            currentUser={currentUser}
            crops={crops}
            setCrops={setCrops}
            showToast={showToast}
          />
        )}

        {currentPage === 'buyer-dashboard' && (
          <BuyerDashboard
            currentUser={currentUser}
            buyerOrders={buyerOrders}
            setBuyerOrders={setBuyerOrders}
            setCurrentPage={setCurrentPage}
            showToast={showToast}
          />
        )}
      </main>

      {/* Footer */}
      <Footer setCurrentPage={setCurrentPage} />

      {/* Product Detail & Order Modal */}
      {selectedCrop && (
        <CropDetailModal
          crop={selectedCrop}
          onClose={() => setSelectedCrop(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      <CartPanel
        isOpen={cartOpen}
        items={cartItems}
        onClose={() => setCartOpen(false)}
        onCheckout={handleOpenCheckout}
        onRemove={handleRemoveFromCart}
        onUpdateQuantity={handleUpdateCartQuantity}
      />

      <CheckoutPanel
        isOpen={checkoutOpen}
        items={cartItems}
        onClose={() => setCheckoutOpen(false)}
        onOrderPlaced={handleOrderPlaced}
        onViewOrders={handleViewOrders}
      />

      {/* Authentication & Role Modal */}
      <AuthModal
        isOpen={authModalState.isOpen}
        defaultRole={authModalState.role}
        onClose={closeAuthModal}
        onLoginSuccess={handleLoginSuccess}
        showToast={showToast}
      />

      {authLoading && (
        <div className="toast" role="status">
          <span>🌿</span>
          <span>Restoring your Annmitra session…</span>
        </div>
      )}

      {/* Notification Toast */}
      {toast && (
        <div className="toast">
          <span>🌿</span>
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

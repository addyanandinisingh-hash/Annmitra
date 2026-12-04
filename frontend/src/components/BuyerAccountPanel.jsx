import React, { useEffect, useState } from 'react';
import { getApiErrorMessage } from '../api/client';
import {
  createAddress,
  deleteAddress,
  getBuyerProfile,
  getUserProfile,
  listAddresses,
  setDefaultAddress,
  updateAddress,
  updateBuyerProfile,
  updateUserProfile,
} from '../api/buyer';

const emptyAddress = {
  label: '',
  recipientName: '',
  recipientPhone: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  isDefault: false,
};

export default function BuyerAccountPanel({ showToast }) {
  const [profile, setProfile] = useState({ name: '', phone: '' });
  const [buyerProfile, setBuyerProfile] = useState({ buyerType: 'HOUSEHOLD', businessName: '', preferredLocation: '' });
  const [addresses, setAddresses] = useState([]);
  const [addressForm, setAddressForm] = useState(emptyAddress);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [addressError, setAddressError] = useState('');

  useEffect(() => {
    let isMounted = true;

    Promise.all([
      getUserProfile(),
      getBuyerProfile().catch((error) => {
        if (error?.status === 404) return null;
        throw error;
      }),
      listAddresses(),
    ])
      .then(([userProfile, roleProfile, nextAddresses]) => {
        if (!isMounted) return;
        setProfile({ name: userProfile?.name || '', phone: userProfile?.phone || '' });
        setBuyerProfile({
          buyerType: roleProfile?.buyerType || 'HOUSEHOLD',
          businessName: roleProfile?.businessName || '',
          preferredLocation: roleProfile?.preferredLocation || '',
        });
        setAddresses(nextAddresses);
      })
      .catch((error) => {
        if (isMounted) setErrorMessage(getApiErrorMessage(error, 'Unable to load buyer account details.'));
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    setErrorMessage('');

    try {
      const [updatedUser, updatedBuyer] = await Promise.all([
        updateUserProfile({ name: profile.name, phone: profile.phone || null }),
        updateBuyerProfile(buyerProfile),
      ]);
      setProfile({ name: updatedUser?.name || profile.name, phone: updatedUser?.phone || '' });
      setBuyerProfile({
        buyerType: updatedBuyer?.buyerType || buyerProfile.buyerType,
        businessName: updatedBuyer?.businessName || '',
        preferredLocation: updatedBuyer?.preferredLocation || '',
      });
      showToast('Buyer profile saved successfully.');
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, 'Unable to save buyer profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const refreshAddresses = async () => {
    const nextAddresses = await listAddresses();
    setAddresses(nextAddresses);
  };

  const handleAddressSubmit = async (event) => {
    event.preventDefault();
    setSavingAddress(true);
    setAddressError('');

    try {
      const payload = { ...addressForm, addressLine2: addressForm.addressLine2 || null };
      if (editingAddressId) {
        await updateAddress(editingAddressId, payload);
      } else {
        await createAddress(payload);
      }
      await refreshAddresses();
      setAddressForm(emptyAddress);
      setEditingAddressId(null);
      setAddressFormOpen(false);
      showToast(editingAddressId ? 'Address updated successfully.' : 'Address added successfully.');
    } catch (error) {
      setAddressError(getApiErrorMessage(error, 'Unable to save address.'));
    } finally {
      setSavingAddress(false);
    }
  };

  const handleDeleteAddress = async (addressId) => {
    setAddressError('');
    try {
      await deleteAddress(addressId);
      await refreshAddresses();
      showToast('Address deleted successfully.');
    } catch (error) {
      setAddressError(getApiErrorMessage(error, 'Unable to delete address.'));
    }
  };

  const handleDefaultAddress = async (addressId) => {
    setAddressError('');
    try {
      await setDefaultAddress(addressId);
      await refreshAddresses();
      showToast('Default address updated.');
    } catch (error) {
      setAddressError(getApiErrorMessage(error, 'Unable to update the default address.'));
    }
  };

  const beginEditAddress = (address) => {
    setEditingAddressId(address.addressId);
    setAddressFormOpen(true);
    setAddressForm({
      label: address.label || '',
      recipientName: address.recipientName || '',
      recipientPhone: address.recipientPhone || '',
      addressLine1: address.addressLine1 || '',
      addressLine2: address.addressLine2 || '',
      city: address.city || '',
      state: address.state || '',
      postalCode: address.postalCode || '',
      isDefault: Boolean(address.isDefault),
    });
  };

  if (loading) {
    return <div className="card" style={{ padding: '1.25rem', marginBottom: '2rem' }} role="status">Loading buyer profile and saved addresses…</div>;
  }

  return (
    <section className="card" style={{ padding: '1.5rem', marginBottom: '2.5rem' }}>
      <div className="flex justify-between items-center" style={{ gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        <div>
          <span className="badge badge-amber" style={{ marginBottom: '0.35rem' }}>Buyer Account</span>
          <h2 style={{ fontSize: '1.35rem', color: 'var(--text-main)' }}>Profile & saved addresses</h2>
        </div>
        <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Only your authenticated account data is shown.</span>
      </div>

      {errorMessage && <div role="alert" style={{ color: '#b91c1c', background: '#fef2f2', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem' }}>{errorMessage}</div>}

      <form onSubmit={handleProfileSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
          <div className="input-group">
            <label className="input-label" htmlFor="buyer-profile-name">Full name</label>
            <input id="buyer-profile-name" className="input-field" value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} required minLength={2} />
          </div>
          <div className="input-group">
            <label className="input-label" htmlFor="buyer-profile-phone">Phone</label>
            <input id="buyer-profile-phone" className="input-field" value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} placeholder="Optional" />
          </div>
          <div className="input-group">
            <label className="input-label" htmlFor="buyer-type">Buyer type</label>
            <select id="buyer-type" className="select-field" value={buyerProfile.buyerType} onChange={(event) => setBuyerProfile({ ...buyerProfile, buyerType: event.target.value })} required>
              <option value="HOUSEHOLD">Household</option>
              <option value="RETAIL_STORE">Retail store</option>
              <option value="BULK_COOPERATIVE">Bulk cooperative</option>
            </select>
          </div>
          <div className="input-group">
            <label className="input-label" htmlFor="buyer-business">Business name</label>
            <input id="buyer-business" className="input-field" value={buyerProfile.businessName} onChange={(event) => setBuyerProfile({ ...buyerProfile, businessName: event.target.value })} placeholder="Optional" />
          </div>
          <div className="input-group">
            <label className="input-label" htmlFor="buyer-location">Preferred location</label>
            <input id="buyer-location" className="input-field" value={buyerProfile.preferredLocation} onChange={(event) => setBuyerProfile({ ...buyerProfile, preferredLocation: event.target.value })} required minLength={2} />
          </div>
        </div>
        <button type="submit" className="btn btn-accent" disabled={savingProfile}>{savingProfile ? 'Saving profile…' : 'Save buyer profile'}</button>
      </form>

      <div style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid var(--surface-border)' }}>
        <div className="flex justify-between items-center" style={{ gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <h3 style={{ fontSize: '1.1rem' }}>Saved addresses ({addresses.length})</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { setEditingAddressId(null); setAddressForm(emptyAddress); setAddressFormOpen(true); }}>＋ Add address</button>
        </div>

        {addressError && <div role="alert" style={{ color: '#b91c1c', background: '#fef2f2', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem' }}>{addressError}</div>}

        {addresses.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
            {addresses.map((address) => (
              <div key={address.addressId} style={{ border: `1px solid ${address.isDefault ? 'var(--primary-400)' : 'var(--surface-border)'}`, borderRadius: 'var(--radius-md)', padding: '0.9rem' }}>
                <div className="flex justify-between items-center" style={{ gap: '0.5rem' }}>
                  <strong>{address.label}</strong>
                  {address.isDefault && <span className="badge badge-green">Default</span>}
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.45rem', lineHeight: 1.5 }}>
                  {address.recipientName} · {address.recipientPhone}<br />
                  {address.addressLine1}{address.addressLine2 ? `, ${address.addressLine2}` : ''}<br />
                  {address.city}, {address.state} {address.postalCode}
                </div>
                <div className="flex gap-2" style={{ marginTop: '0.75rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => beginEditAddress(address)}>Edit</button>
                  {!address.isDefault && <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleDefaultAddress(address.addressId)}>Make default</button>}
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => handleDeleteAddress(address.addressId)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>No saved addresses yet.</p>
        )}

        {addressFormOpen && (
          <form onSubmit={handleAddressSubmit} style={{ background: 'var(--surface-alt)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
            <h4 style={{ marginBottom: '0.85rem' }}>{editingAddressId ? 'Edit address' : 'Add address'}</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem' }}>
              {[
                ['label', 'Label', true], ['recipientName', 'Recipient name', true], ['recipientPhone', 'Recipient phone', true],
                ['addressLine1', 'Address line 1', true], ['addressLine2', 'Address line 2', false], ['city', 'City', true],
                ['state', 'State', true], ['postalCode', 'Postal code', true]
              ].map(([field, label, required]) => (
                <div className="input-group" key={field}>
                  <label className="input-label" htmlFor={`address-${field}`}>{label}</label>
                  <input id={`address-${field}`} className="input-field" value={addressForm[field]} onChange={(event) => setAddressForm({ ...addressForm, [field]: event.target.value })} required={required} />
                </div>
              ))}
            </div>
            <label className="flex items-center gap-2" style={{ fontSize: '0.85rem', marginBottom: '0.85rem' }}>
              <input type="checkbox" checked={addressForm.isDefault} onChange={(event) => setAddressForm({ ...addressForm, isDefault: event.target.checked })} />
              Make this the default address
            </label>
            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary" disabled={savingAddress}>{savingAddress ? 'Saving…' : 'Save address'}</button>
              <button type="button" className="btn btn-outline" onClick={() => { setEditingAddressId(null); setAddressForm(emptyAddress); setAddressFormOpen(false); }}>Cancel</button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

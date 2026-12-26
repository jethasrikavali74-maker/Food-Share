/* =========================================================
   FoodShare Interactive Script
   Connected to Firebase Project: food-share-c8caa
   - Firebase Authentication (Email/Password + Google)
   - Cloud Firestore (Public listings, Private contacts & requests)
   ========================================================= */

import { auth, db, googleProvider } from './firebase-config.js';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  addDoc,
  setDoc,
  writeBatch,
  onSnapshot,
  query,
  where,
  arrayUnion,
  arrayRemove,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

(() => {
  'use strict';

  // Verified Wikimedia Commons food images (with automatic inline SVG fallback if offline)
  const CATEGORY_IMAGES = {
    'Cooked Meals': [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/14/Veg_Thali_Meals.jpg/960px-Veg_Thali_Meals.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/46/Darjeeling%2C_India%2C_Indian_Thali_meal.jpg/960px-Darjeeling%2C_India%2C_Indian_Thali_meal.jpg'
    ],
    'Bakery & Bread': [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/26/Loaves_of_Bread_%28Unsplash%29.jpg/960px-Loaves_of_Bread_%28Unsplash%29.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Bread_displayed_in_the_bakery_section_of_a_Publix_store.jpg/960px-Bread_displayed_in_the_bakery_section_of_a_Publix_store.jpg'
    ],
    'Fruits & Vegetables': [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Hawaiian_fresh_fruit_bowl_%2845689699062%29.jpg/960px-Hawaiian_fresh_fruit_bowl_%2845689699062%29.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fd/Municipal_Market_of_S%C3%A3o_Paulo_city.jpg/960px-Municipal_Market_of_S%C3%A3o_Paulo_city.jpg'
    ],
    'Packaged & Dry': [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/60/Volunteers_packaging_food.jpg/960px-Volunteers_packaging_food.jpg'
    ],
    'Dairy & Beverages': [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Fuyu_persimmon_fruits%2C_one_cut_open.jpg/960px-Fuyu_persimmon_fruits%2C_one_cut_open.jpg'
    ],
    'Mixed / Other': [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/60/Volunteers_packaging_food.jpg/960px-Volunteers_packaging_food.jpg'
    ]
  };

  // App State
  let currentUser = null;
  let donations = [];
  let sentRequestsMap = new Map();
  let receivedRequestsMap = new Map();
  let requests = [];
  let activeCategory = 'all';
  let activeStatusTab = 'all';
  let authMode = 'signin';
  let confirmCallback = null;
  let lastCreatedDonationId = null;
  let unsubscribeSentReqs = null;
  let unsubscribeReceivedReqs = null;

  // DOM Elements
  const els = {
    header: document.getElementById('site-header'),
    navToggle: document.getElementById('nav-toggle'),
    navMenu: document.getElementById('nav-menu'),

    authOpenBtn: document.getElementById('auth-open-btn'),
    userMenu: document.getElementById('user-menu'),
    userAvatar: document.getElementById('user-avatar'),
    userDisplayName: document.getElementById('user-display-name'),
    signOutBtn: document.getElementById('sign-out-btn'),

    statDonations: document.getElementById('stat-donations'),
    statRequests: document.getElementById('stat-requests'),
    statCollected: document.getElementById('stat-collected'),
    statLocations: document.getElementById('stat-locations'),

    searchFood: document.getElementById('search-food'),
    filterLocation: document.getElementById('filter-location'),
    sortFood: document.getElementById('sort-food'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    emptyResetBtn: document.getElementById('empty-reset-btn'),
    categoryChips: document.getElementById('category-chips'),
    resultsCount: document.getElementById('results-count'),
    foodGrid: document.getElementById('food-grid'),
    emptyFoodState: document.getElementById('empty-food-state'),

    donateAuthNotice: document.getElementById('donate-auth-notice'),
    donateForm: document.getElementById('donate-form'),
    donateDeadline: document.getElementById('donate-deadline'),
    donateError: document.getElementById('donate-error'),

    requestAuthNotice: document.getElementById('request-auth-notice'),
    requestForm: document.getElementById('request-form'),
    requestDonationSelect: document.getElementById('request-donation-select'),
    selectedDonationBanner: document.getElementById('selected-donation-banner'),
    linkedDonationTitle: document.getElementById('linked-donation-title'),
    clearLinkedDonation: document.getElementById('clear-linked-donation'),
    requesterType: document.getElementById('requester-type'),
    orgNameGroup: document.getElementById('org-name-group'),
    requesterOrg: document.getElementById('requester-org'),
    requestFoodNeeded: document.getElementById('request-food-needed'),
    requestQuantity: document.getElementById('request-quantity'),
    requestLocation: document.getElementById('request-location'),
    requestError: document.getElementById('request-error'),

    statusAuthGate: document.getElementById('status-auth-gate'),
    statusContentWrap: document.getElementById('status-content-wrap'),
    summaryPending: document.getElementById('summary-pending'),
    summaryAccepted: document.getElementById('summary-accepted'),
    summaryCollected: document.getElementById('summary-collected'),
    countAll: document.getElementById('count-all'),
    countPending: document.getElementById('count-pending'),
    countAccepted: document.getElementById('count-accepted'),
    countCollected: document.getElementById('count-collected'),
    statusFilterTabs: document.getElementById('status-filter-tabs'),
    searchRequests: document.getElementById('search-requests'),
    requestsList: document.getElementById('requests-list'),
    emptyRequestsState: document.getElementById('empty-requests-state'),

    contactForm: document.getElementById('contact-form'),
    contactError: document.getElementById('contact-error'),
    savedMessagesNote: document.getElementById('saved-messages-note'),

    detailsModal: document.getElementById('details-modal'),
    detailsModalBody: document.getElementById('details-modal-body'),
    detailsModalClose: document.getElementById('details-modal-close'),

    confirmModal: document.getElementById('confirm-modal'),
    confirmTitle: document.getElementById('confirm-title'),
    confirmMessage: document.getElementById('confirm-message'),
    confirmCancelBtn: document.getElementById('confirm-cancel-btn'),
    confirmOkBtn: document.getElementById('confirm-ok-btn'),

    authModal: document.getElementById('auth-modal'),
    authModalClose: document.getElementById('auth-modal-close'),
    authModalTitle: document.getElementById('auth-modal-title'),
    authModalSubtitle: document.getElementById('auth-modal-subtitle'),
    authTabSignin: document.getElementById('auth-tab-signin'),
    authTabSignup: document.getElementById('auth-tab-signup'),
    googleSigninBtn: document.getElementById('google-signin-btn'),
    authForm: document.getElementById('auth-form'),
    authNameGroup: document.getElementById('auth-name-group'),
    authName: document.getElementById('auth-name'),
    authEmail: document.getElementById('auth-email'),
    authPassword: document.getElementById('auth-password'),
    authError: document.getElementById('auth-error'),
    authSubmitBtn: document.getElementById('auth-submit-btn'),

    toastContainer: document.getElementById('toast-container'),
    footerYear: document.getElementById('footer-year')
  };

  // Global image fallback handler
  document.addEventListener('error', (event) => {
    const target = event.target;
    if (target && target.tagName === 'IMG' && !target.dataset.fallbackApplied) {
      target.dataset.fallbackApplied = 'true';
      target.src = buildFallbackSvg(target.dataset.fallback || 'FoodShare');
    }
  }, true);

  // Helpers
  function futureLocalISO(hoursAhead) {
    const d = new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function toMillis(ts) {
    if (!ts) return 0;
    if (typeof ts === 'number') return ts;
    if (typeof ts.toMillis === 'function') return ts.toMillis();
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
  }

  function escapeSvgText(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function safeTelHref(phone) {
    return `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;
  }

  function pickImageForCategory(category) {
    const pool = CATEGORY_IMAGES[category] || CATEGORY_IMAGES['Mixed / Other'];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function buildFallbackSvg(category) {
    const label = category || 'FoodShare';
    const palettes = {
      'Cooked Meals': ['#eaf6ee', '#1b7a43', '#f26b1d', '🍲'],
      'Bakery & Bread': ['#fff4eb', '#d9560b', '#1b7a43', '🥖'],
      'Fruits & Vegetables': ['#eef9f1', '#15803d', '#f26b1d', '🥗'],
      'Packaged & Dry': ['#f4faf6', '#14532d', '#f26b1d', '📦'],
      'Dairy & Beverages': ['#fff6ee', '#ea580c', '#1b7a43', '🥛'],
      'Community': ['#eaf6ee', '#14532d', '#f26b1d', '🤝']
    };
    const [bg, primary, accent, emoji] = palettes[label] || ['#eaf6ee', '#1b7a43', '#f26b1d', '🌿'];
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400">
        <rect width="640" height="400" fill="${bg}" />
        <circle cx="540" cy="70" r="120" fill="${accent}" opacity="0.12" />
        <circle cx="95" cy="340" r="145" fill="${primary}" opacity="0.11" />
        <rect x="230" y="96" width="180" height="180" rx="44" fill="#ffffff" />
        <text x="320" y="212" font-size="92" text-anchor="middle" font-family="Segoe UI Emoji, Apple Color Emoji, sans-serif">${emoji}</text>
        <text x="320" y="325" font-size="26" font-weight="700" text-anchor="middle" fill="${primary}" font-family="Segoe UI, Arial, sans-serif">${escapeSvgText(label)}</text>
        <text x="320" y="355" font-size="15" font-weight="600" text-anchor="middle" fill="#526458" font-family="Segoe UI, Arial, sans-serif">FoodShare Community Listing</text>
      </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg.trim())}`;
  }

  function formatDeadline(isoStr) {
    if (!isoStr) return 'Flexible pickup';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function getUrgencyBadge(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return { text: 'Open', cls: 'badge-green' };
    const diffHours = (d.getTime() - Date.now()) / (1000 * 60 * 60);
    if (diffHours < 0) return { text: 'Deadline passed', cls: 'badge-expired' };
    if (diffHours <= 6) return { text: `Pickup in ${Math.max(1, Math.ceil(diffHours))}h`, cls: 'badge-orange' };
    if (diffHours <= 24) return { text: 'Pickup today', cls: 'badge-green' };
    return { text: `${Math.ceil(diffHours / 24)}d left`, cls: 'badge-green' };
  }

  function isValidPhone(phone) {
    const trimmed = String(phone || '').trim();
    const digits = trimmed.replace(/\D/g, '');
    return trimmed.length >= 7 && trimmed.length <= 25 && digits.length >= 7 && digits.length <= 15;
  }

  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icon = type === 'warning' ? '⚠️' : '✅';
    toast.innerHTML = `<span aria-hidden="true">${icon}</span><span>${escapeHtml(message)}</span>`;
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(18px)';
      toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3600);
  }

  function showFormError(el, msg) {
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function clearFormError(el) {
    el.textContent = '';
    el.classList.add('hidden');
  }

  function setButtonLoading(btn, isLoading, loadingText, defaultText) {
    if (!btn) return;
    btn.disabled = isLoading;
    btn.textContent = isLoading ? loadingText : defaultText;
  }

  function friendlyAuthError(err) {
    const code = err?.code || '';
    const map = {
      'auth/invalid-email': 'Please enter a valid email address.',
      'auth/invalid-credential': 'Incorrect email or password.',
      'auth/user-not-found': 'No account found with this email.',
      'auth/wrong-password': 'Incorrect password. Please try again.',
      'auth/email-already-in-use': 'This email is already registered. Try signing in instead.',
      'auth/weak-password': 'Password must be at least 6 characters.',
      'auth/popup-closed-by-user': 'Google sign-in popup was closed before completing.',
      'auth/popup-blocked': 'Your browser blocked the sign-in popup. Please allow popups for this site.',
      'auth/unauthorized-domain': 'This domain is not authorized in Firebase Auth. Open the site from http://localhost or add this domain in Firebase Console.',
      'auth/operation-not-allowed': 'This sign-in method is not enabled yet in Firebase Console → Authentication → Sign-in method.'
    };
    return map[code] || (err?.message || 'Authentication failed. Please try again.');
  }

  function friendlyFirestoreError(err, fallbackMsg) {
    if (err?.code === 'permission-denied') {
      return 'Permission denied by Firestore rules. Please check you are signed in with the right account and that firestore.rules are published.';
    }
    if (err?.code === 'failed-precondition' || err?.code === 'unavailable') {
      return 'Cloud Firestore is temporarily unavailable. Check your internet connection and verify Firestore is created in Firebase Console.';
    }
    return fallbackMsg || err?.message || 'Something went wrong with Cloud Firestore.';
  }

  // Auth Modal Controls
  function setAuthMode(mode) {
    authMode = mode === 'signup' ? 'signup' : 'signin';
    const isSignup = authMode === 'signup';
    els.authTabSignin.classList.toggle('active', !isSignup);
    els.authTabSignup.classList.toggle('active', isSignup);
    els.authNameGroup.classList.toggle('hidden', !isSignup);
    els.authModalTitle.textContent = isSignup ? 'Create Your Account' : 'Welcome to FoodShare';
    els.authModalSubtitle.textContent = isSignup
      ? 'Join FoodShare to donate surplus food or request meals.'
      : 'Sign in to donate food, request meals, and track pickup status securely.';
    els.authSubmitBtn.textContent = isSignup ? 'Create Account' : 'Sign In';
    els.authPassword.setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
    clearFormError(els.authError);
  }

  function openAuthModal(mode = 'signin') {
    setAuthMode(mode);
    els.authModal.classList.remove('hidden');
  }

  function closeAuthModal() {
    els.authModal.classList.add('hidden');
    els.authForm.reset();
    clearFormError(els.authError);
  }

  function requireSignedIn(actionLabel = 'continue') {
    if (currentUser) return true;
    showToast(`Please sign in to ${actionLabel}.`, 'warning');
    openAuthModal('signin');
    return false;
  }

  // Confirmation Modal
  function openConfirm(title, message, onConfirm) {
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;
    confirmCallback = onConfirm;
    els.confirmModal.classList.remove('hidden');
  }

  function closeConfirm() {
    els.confirmModal.classList.add('hidden');
    confirmCallback = null;
  }

  // Sync User Profile to Firestore
  async function syncUserProfile(user, extraName = '') {
    try {
      const displayName = extraName || user.displayName || (user.email ? user.email.split('@')[0] : 'FoodShare Member');
      await setDoc(
        doc(db, 'users', user.uid),
        {
          uid: user.uid,
          displayName,
          email: user.email || '',
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Could not sync user profile:', err);
    }
  }

  // Update Auth-dependent UI
  function renderAuthUI() {
    const signedIn = Boolean(currentUser);
    els.authOpenBtn.classList.toggle('hidden', signedIn);
    els.userMenu.classList.toggle('hidden', !signedIn);
    els.donateAuthNotice.classList.toggle('hidden', signedIn);
    els.requestAuthNotice.classList.toggle('hidden', signedIn);
    els.statusAuthGate.classList.toggle('hidden', signedIn);
    els.statusContentWrap.classList.toggle('hidden', !signedIn);

    if (signedIn) {
      const label = currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'Account');
      els.userDisplayName.textContent = label;
      els.userAvatar.textContent = label.charAt(0).toUpperCase();
      const donorInput = document.getElementById('donor-name');
      const reqNameInput = document.getElementById('requester-name');
      if (donorInput && !donorInput.value) donorInput.value = label;
      if (reqNameInput && !reqNameInput.value) reqNameInput.value = label;
    }
  }

  // Real-time Firestore Listeners
  function subscribePublicDonations() {
    const donationsRef = collection(db, 'donations');
    onSnapshot(
      donationsRef,
      (snapshot) => {
        donations = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data()
        }));
        renderStats();
        renderLocationFilter();
        renderRequestDonationOptions();
        renderDonations();
      },
      (err) => {
        console.error('Donations listener error:', err);
        showToast(friendlyFirestoreError(err, 'Could not load food donations.'), 'warning');
      }
    );
  }

  function mergeAndRenderRequests() {
    const merged = new Map();
    sentRequestsMap.forEach((val, key) => merged.set(key, val));
    receivedRequestsMap.forEach((val, key) => merged.set(key, val));
    requests = Array.from(merged.values()).sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    renderStats();
    renderRequests();
  }

  function stopRequestListeners() {
    if (unsubscribeSentReqs) {
      unsubscribeSentReqs();
      unsubscribeSentReqs = null;
    }
    if (unsubscribeReceivedReqs) {
      unsubscribeReceivedReqs();
      unsubscribeReceivedReqs = null;
    }
    sentRequestsMap.clear();
    receivedRequestsMap.clear();
    requests = [];
    renderStats();
    renderRequests();
  }

  function startRequestListeners(uid) {
    stopRequestListeners();

    const sentQuery = query(collection(db, 'requests'), where('requesterUid', '==', uid));
    unsubscribeSentReqs = onSnapshot(
      sentQuery,
      (snapshot) => {
        sentRequestsMap.clear();
        snapshot.docs.forEach((d) => sentRequestsMap.set(d.id, { id: d.id, ...d.data() }));
        mergeAndRenderRequests();
      },
      (err) => {
        console.error('Sent requests listener error:', err);
        showToast(friendlyFirestoreError(err, 'Could not load your sent requests.'), 'warning');
      }
    );

    const receivedQuery = query(collection(db, 'requests'), where('donorUid', '==', uid));
    unsubscribeReceivedReqs = onSnapshot(
      receivedQuery,
      (snapshot) => {
        receivedRequestsMap.clear();
        snapshot.docs.forEach((d) => receivedRequestsMap.set(d.id, { id: d.id, ...d.data() }));
        mergeAndRenderRequests();
      },
      (err) => {
        console.error('Received requests listener error:', err);
        showToast(friendlyFirestoreError(err, 'Could not load incoming donation requests.'), 'warning');
      }
    );
  }

  // Rendering
  function renderStats() {
    const uniqueAreas = new Set(donations.map((d) => (d.area || '').trim().toLowerCase()).filter(Boolean));
    els.statDonations.textContent = String(donations.length);
    els.statLocations.textContent = String(uniqueAreas.size);

    if (!currentUser) {
      // Requests are private; hide private counts when signed out
      els.statRequests.textContent = '—';
      els.statCollected.textContent = '—';
      return;
    }

    const collectedCount = requests.filter((r) => r.status === 'Collected').length;
    const activeReqCount = requests.filter((r) => r.status !== 'Collected').length;
    els.statRequests.textContent = String(activeReqCount);
    els.statCollected.textContent = String(collectedCount);
  }

  function renderLocationFilter() {
    const current = els.filterLocation.value || 'all';
    const areas = Array.from(
      new Set(donations.map((d) => (d.area || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    els.filterLocation.innerHTML = '<option value="all">All Locations</option>';
    areas.forEach((area) => {
      const opt = document.createElement('option');
      opt.value = area;
      opt.textContent = area;
      els.filterLocation.appendChild(opt);
    });

    els.filterLocation.value = areas.includes(current) ? current : 'all';
  }

  function renderRequestDonationOptions() {
    const currentVal = els.requestDonationSelect.value;
    els.requestDonationSelect.innerHTML = '<option value="">General Request (Visible only to you)</option>';

    donations.forEach((don) => {
      const opt = document.createElement('option');
      opt.value = don.id;
      opt.textContent = `${don.itemName} — ${don.area || 'Local'} (${don.quantity})`;
      els.requestDonationSelect.appendChild(opt);
    });

    if (donations.some((d) => d.id === currentVal)) {
      els.requestDonationSelect.value = currentVal;
    }
  }

  function hasAcceptedRequestForDonation(donationId) {
    if (!currentUser) return false;
    return requests.some(
      (r) =>
        r.donationId === donationId &&
        r.requesterUid === currentUser.uid &&
        (r.status === 'Accepted' || r.status === 'Collected')
    );
  }

  function renderDonations() {
    const queryText = els.searchFood.value.trim().toLowerCase();
    const selectedLoc = els.filterLocation.value;
    const sortBy = els.sortFood.value;

    const filtered = donations
      .filter((d) => {
        const areaText = (d.area || '').trim();
        if (activeCategory !== 'all' && d.foodType !== activeCategory) return false;
        if (selectedLoc !== 'all' && areaText.toLowerCase() !== selectedLoc.toLowerCase()) return false;
        if (!queryText) return true;
        const haystack = [d.itemName, d.donorName, d.foodType, areaText, d.dietary, d.notes].join(' ').toLowerCase();
        return haystack.includes(queryText);
      })
      .sort((a, b) => {
        if (sortBy === 'deadline') {
          return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
        }
        return toMillis(b.createdAt) - toMillis(a.createdAt);
      });

    els.resultsCount.textContent = `Showing ${filtered.length} ${filtered.length === 1 ? 'donation' : 'donations'}`;

    if (filtered.length === 0) {
      els.foodGrid.innerHTML = '';
      els.emptyFoodState.classList.remove('hidden');
      return;
    }

    els.emptyFoodState.classList.add('hidden');
    els.foodGrid.innerHTML = filtered.map((d) => {
      const urgency = getUrgencyBadge(d.deadline);
      const isOwner = Boolean(currentUser && currentUser.uid === d.donorUid);
      const isAccepted = hasAcceptedRequestForDonation(d.id);
      const flashClass = d.id === lastCreatedDonationId ? 'highlight-flash' : '';
      const contactHint = isOwner
        ? 'Your listing (view contact in Details)'
        : isAccepted
          ? 'Accepted — view contact in Details'
          : 'Contact & address shared after acceptance';

      return `
        <article class="food-card ${flashClass}" data-id="${escapeHtml(d.id)}">
          <div class="food-card-media">
            <img
              src="${escapeHtml(d.image || pickImageForCategory(d.foodType))}"
              alt="${escapeHtml(d.itemName)} donated by ${escapeHtml(d.donorName)}"
              data-fallback="${escapeHtml(d.foodType)}"
              referrerpolicy="no-referrer"
              loading="lazy"
            />
            <div class="card-badges-top">
              <span class="badge badge-white">${escapeHtml(d.foodType)}</span>
              <span class="badge ${urgency.cls}">${escapeHtml(urgency.text)}</span>
            </div>
          </div>

          <div class="food-card-body">
            <div class="food-card-title-row">
              <h3>${escapeHtml(d.itemName)}</h3>
            </div>
            <p class="food-donor">Donated by <strong>${escapeHtml(d.donorName)}</strong> &bull; ${escapeHtml(d.dietary || 'Vegetarian')}</p>

            <ul class="food-meta">
              <li>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                </svg>
                <span><strong>Quantity:</strong> ${escapeHtml(d.quantity)}</span>
              </li>
              <li>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>${escapeHtml(d.area || 'Neighborhood listed')}</span>
              </li>
              <li>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span><strong>Pickup by:</strong> ${escapeHtml(formatDeadline(d.deadline))}</span>
              </li>
              <li>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <span class="private-locked">${escapeHtml(contactHint)}</span>
              </li>
            </ul>

            <div class="food-card-footer">
              <button type="button" class="btn btn-green btn-sm" data-action="request-food" data-id="${escapeHtml(d.id)}">
                ${isOwner ? 'Your Listing' : 'Request Food'}
              </button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="view-details" data-id="${escapeHtml(d.id)}">
                Details
              </button>
              ${isOwner ? `<button type="button" class="btn btn-danger-ghost" data-action="delete-donation" data-id="${escapeHtml(d.id)}" title="Remove donation" aria-label="Remove ${escapeHtml(d.itemName)}">Remove</button>` : ''}
            </div>
          </div>
        </article>
      `;
    }).join('');

    if (lastCreatedDonationId) {
      setTimeout(() => { lastCreatedDonationId = null; }, 2000);
    }
  }

  function renderRequests() {
    if (!currentUser) {
      els.requestsList.innerHTML = '';
      els.emptyRequestsState.classList.add('hidden');
      return;
    }

    const counts = {
      all: requests.length,
      Pending: requests.filter((r) => r.status === 'Pending').length,
      Accepted: requests.filter((r) => r.status === 'Accepted').length,
      Collected: requests.filter((r) => r.status === 'Collected').length
    };

    els.summaryPending.textContent = String(counts.Pending);
    els.summaryAccepted.textContent = String(counts.Accepted);
    els.summaryCollected.textContent = String(counts.Collected);
    els.countAll.textContent = String(counts.all);
    els.countPending.textContent = String(counts.Pending);
    els.countAccepted.textContent = String(counts.Accepted);
    els.countCollected.textContent = String(counts.Collected);

    const queryText = els.searchRequests.value.trim().toLowerCase();
    const filtered = requests.filter((r) => {
      if (activeStatusTab !== 'all' && r.status !== activeStatusTab) return false;
      if (!queryText) return true;
      const haystack = [r.id, r.requesterName, r.orgName, r.requesterType, r.foodNeeded, r.location, r.status].join(' ').toLowerCase();
      return haystack.includes(queryText);
    });

    if (filtered.length === 0) {
      els.requestsList.innerHTML = '';
      els.emptyRequestsState.classList.remove('hidden');
      return;
    }

    els.emptyRequestsState.classList.add('hidden');
    els.requestsList.innerHTML = filtered.map((r) => {
      const isDonor = Boolean(r.donorUid && r.donorUid === currentUser.uid);
      const isAccepted = r.status === 'Accepted' || r.status === 'Collected';
      const orgLabel = r.orgName ? ` (${escapeHtml(r.orgName)})` : '';
      const shortId = `REQ-${String(r.id).slice(0, 6).toUpperCase()}`;
      const roleBadge = isDonor
        ? '<span class="badge badge-role">For Your Donation</span>'
        : '<span class="badge badge-role-requester">Sent by You</span>';
      const stepAcceptedClass = isAccepted ? 'done-accepted' : '';
      const stepCollectedClass = r.status === 'Collected' ? 'done-collected' : '';
      const notesHtml = r.notes ? `<p class="request-notes">"${escapeHtml(r.notes)}"</p>` : '';

      const donorActionsHtml = isDonor
        ? `
          <div class="status-btn-row">
            ${r.status !== 'Pending' ? `<button type="button" class="btn btn-ghost btn-sm" data-action="set-status" data-status="Pending" data-id="${escapeHtml(r.id)}">Set Pending</button>` : ''}
            ${r.status !== 'Accepted' ? `<button type="button" class="btn btn-orange btn-sm" data-action="set-status" data-status="Accepted" data-id="${escapeHtml(r.id)}">Accept</button>` : ''}
            ${r.status !== 'Collected' ? `<button type="button" class="btn btn-green btn-sm" data-action="set-status" data-status="Collected" data-id="${escapeHtml(r.id)}">Mark Collected</button>` : ''}
          </div>
        `
        : `
          ${r.donationId && isAccepted ? `<button type="button" class="btn btn-green btn-sm" data-action="view-pickup-contact" data-donation-id="${escapeHtml(r.donationId)}">View Pickup Contact</button>` : ''}
          <span class="private-locked">Only the donor can change status</span>
        `;

      return `
        <article class="request-card" data-id="${escapeHtml(r.id)}">
          <div>
            <div class="request-top-line">
              <span class="request-id">${escapeHtml(shortId)}</span>
              <span class="badge badge-status-${escapeHtml(r.status)}">${escapeHtml(r.status)}</span>
              ${roleBadge}
              <span class="badge badge-green">${escapeHtml(r.requesterType)}</span>
            </div>
            <h3 class="request-title">${escapeHtml(r.foodNeeded)} &mdash; ${escapeHtml(r.quantityNeeded)}</h3>
            <p class="request-requester">Requested by <strong>${escapeHtml(r.requesterName)}</strong>${orgLabel}</p>
            ${notesHtml}
          </div>

          <div class="request-meta-col">
            <span><strong>Address (Private):</strong> ${escapeHtml(r.location)}</span>
            <span><strong>Phone (Private):</strong> <a href="${escapeHtml(safeTelHref(r.contact))}">${escapeHtml(r.contact)}</a></span>
            <span class="status-progress" aria-label="Request progress">
              <span class="dot-step done-pending" title="Pending"></span> Pending
              &rarr; <span class="dot-step ${stepAcceptedClass}" title="Accepted"></span> Accepted
              &rarr; <span class="dot-step ${stepCollectedClass}" title="Collected"></span> Collected
            </span>
          </div>

          <div class="request-actions-col">
            ${donorActionsHtml}
            <button type="button" class="btn btn-danger-ghost" data-action="delete-request" data-id="${escapeHtml(r.id)}">${isDonor ? 'Remove' : 'Cancel'}</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function linkDonationToRequestForm(donationId) {
    const don = donations.find((d) => d.id === donationId);
    if (!don) {
      els.selectedDonationBanner.classList.add('hidden');
      return;
    }
    els.requestDonationSelect.value = don.id;
    els.linkedDonationTitle.textContent = `${don.itemName} (${don.area || 'Local'})`;
    els.selectedDonationBanner.classList.remove('hidden');
    els.requestFoodNeeded.value = don.itemName;
    els.requestQuantity.value = don.quantity;
    if (!els.requestLocation.value) els.requestLocation.value = don.area || '';
  }

  // Details Modal (fetches private contact doc ONLY if authorized)
  async function openDetailsModal(donationId) {
    const don = donations.find((d) => d.id === donationId);
    if (!don) return;
    const urgency = getUrgencyBadge(don.deadline);
    const isOwner = Boolean(currentUser && currentUser.uid === don.donorUid);
    const isAccepted = hasAcceptedRequestForDonation(don.id);

    let privateContactHtml = `
      <div><span>Exact Pickup Address</span><strong class="private-locked">🔒 Shared after acceptance</strong></div>
      <div><span>Contact Number</span><strong class="private-locked">🔒 Shared after acceptance</strong></div>
    `;

    if (isOwner || isAccepted) {
      privateContactHtml = `
        <div><span>Exact Pickup Address</span><strong>Loading private details…</strong></div>
        <div><span>Contact Number</span><strong>Loading private details…</strong></div>
      `;
    }

    const renderModalContent = (contactBlock) => {
      els.detailsModalBody.innerHTML = `
        <img
          class="modal-hero-img"
          src="${escapeHtml(don.image || pickImageForCategory(don.foodType))}"
          alt="${escapeHtml(don.itemName)}"
          data-fallback="${escapeHtml(don.foodType)}"
          referrerpolicy="no-referrer"
        />
        <div class="request-top-line">
          <span class="badge badge-green">${escapeHtml(don.foodType)}</span>
          <span class="badge badge-green">${escapeHtml(don.dietary || 'Vegetarian')}</span>
          <span class="badge ${urgency.cls}">${escapeHtml(urgency.text)}</span>
        </div>
        <h3 id="modal-title">${escapeHtml(don.itemName)}</h3>
        <p>Donated by <strong>${escapeHtml(don.donorName)}</strong></p>

        <div class="modal-detail-list">
          <div><span>Quantity</span><strong>${escapeHtml(don.quantity)}</strong></div>
          <div><span>Pickup Deadline</span><strong>${escapeHtml(formatDeadline(don.deadline))}</strong></div>
          <div><span>Neighborhood (Public)</span><strong>${escapeHtml(don.area || 'Local')}</strong></div>
          ${contactBlock}
        </div>

        ${don.notes ? `<p><strong>Notes:</strong> ${escapeHtml(don.notes)}</p>` : ''}

        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" id="modal-close-secondary">Close</button>
          ${!isOwner ? `<button type="button" class="btn btn-orange" id="modal-request-btn">Request This Food</button>` : ''}
        </div>
      `;

      document.getElementById('modal-close-secondary')?.addEventListener('click', closeDetailsModal);
      document.getElementById('modal-request-btn')?.addEventListener('click', () => {
        closeDetailsModal();
        if (!requireSignedIn('request this food')) return;
        linkDonationToRequestForm(don.id);
        document.getElementById('request').scrollIntoView({ behavior: 'smooth' });
        showToast(`Selected "${don.itemName}" in the Request Food form.`, 'warning');
      });
    };

    renderModalContent(privateContactHtml);
    els.detailsModal.classList.remove('hidden');

    if (isOwner || isAccepted) {
      try {
        const contactSnap = await getDoc(doc(db, 'donationContacts', don.id));
        if (contactSnap.exists()) {
          const c = contactSnap.data();
          renderModalContent(`
            <div><span>Exact Pickup Address (Private)</span><strong>${escapeHtml(c.address || '—')}</strong></div>
            <div><span>Contact Number (Private)</span><strong><a href="${escapeHtml(safeTelHref(c.contact))}">${escapeHtml(c.contact || '—')}</a></strong></div>
          `);
        } else {
          renderModalContent(`
            <div><span>Exact Pickup Address</span><strong>Not provided</strong></div>
            <div><span>Contact Number</span><strong>Not provided</strong></div>
          `);
        }
      } catch (err) {
        renderModalContent(`
          <div><span>Exact Pickup Address</span><strong class="private-locked">Locked by privacy rules</strong></div>
          <div><span>Contact Number</span><strong class="private-locked">Locked by privacy rules</strong></div>
        `);
      }
    }
  }

  function closeDetailsModal() {
    els.detailsModal.classList.add('hidden');
  }

  function resetFoodFilters() {
    els.searchFood.value = '';
    els.filterLocation.value = 'all';
    els.sortFood.value = 'newest';
    activeCategory = 'all';
    els.categoryChips.querySelectorAll('.chip').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.category === 'all');
    });
    renderDonations();
  }

  // Event Binding
  function bindEvents() {
    window.addEventListener('scroll', () => {
      els.header.classList.toggle('scrolled', window.scrollY > 12);
    }, { passive: true });

    els.navToggle.addEventListener('click', () => {
      const expanded = els.navToggle.getAttribute('aria-expanded') === 'true';
      els.navToggle.setAttribute('aria-expanded', String(!expanded));
      els.navMenu.classList.toggle('open', !expanded);
    });

    els.navMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        els.navToggle.setAttribute('aria-expanded', 'false');
        els.navMenu.classList.remove('open');
        els.navMenu.querySelectorAll('.nav-link').forEach((l) => l.classList.remove('active'));
        if (link.classList.contains('nav-link')) link.classList.add('active');
      });
    });

    // Open Auth Modal buttons
    els.authOpenBtn.addEventListener('click', () => openAuthModal('signin'));
    document.querySelectorAll('[data-open-auth]').forEach((btn) => {
      btn.addEventListener('click', () => openAuthModal(btn.dataset.openAuth || 'signin'));
    });

    els.authTabSignin.addEventListener('click', () => setAuthMode('signin'));
    els.authTabSignup.addEventListener('click', () => setAuthMode('signup'));
    els.authModalClose.addEventListener('click', closeAuthModal);
    els.authModal.addEventListener('click', (e) => {
      if (e.target === els.authModal) closeAuthModal();
    });

    // Google Sign-In
    els.googleSigninBtn.addEventListener('click', async () => {
      clearFormError(els.authError);
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        await syncUserProfile(cred.user);
        closeAuthModal();
        showToast(`Signed in as ${cred.user.displayName || cred.user.email}.`);
      } catch (err) {
        showFormError(els.authError, friendlyAuthError(err));
      }
    });

    // Email Sign-In / Sign-Up
    els.authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFormError(els.authError);

      const email = els.authEmail.value.trim();
      const password = els.authPassword.value;
      const name = els.authName.value.trim();

      if (!email || !password) {
        showFormError(els.authError, 'Please enter both email and password.');
        return;
      }

      if (authMode === 'signup' && !name) {
        showFormError(els.authError, 'Please enter your name or organization name.');
        return;
      }

      if (password.length < 6) {
        showFormError(els.authError, 'Password must be at least 6 characters.');
        return;
      }

      setButtonLoading(els.authSubmitBtn, true, 'Please wait…', authMode === 'signup' ? 'Create Account' : 'Sign In');
      try {
        if (authMode === 'signup') {
          const cred = await createUserWithEmailAndPassword(auth, email, password);
          await updateProfile(cred.user, { displayName: name });
          await syncUserProfile(cred.user, name);
          renderAuthUI();
          closeAuthModal();
          showToast(`Welcome to FoodShare, ${name}!`);
        } else {
          const cred = await signInWithEmailAndPassword(auth, email, password);
          await syncUserProfile(cred.user);
          closeAuthModal();
          showToast(`Welcome back, ${cred.user.displayName || cred.user.email}!`);
        }
      } catch (err) {
        showFormError(els.authError, friendlyAuthError(err));
      } finally {
        setButtonLoading(els.authSubmitBtn, false, '', authMode === 'signup' ? 'Create Account' : 'Sign In');
      }
    });

    // Sign Out
    els.signOutBtn.addEventListener('click', async () => {
      try {
        await signOut(auth);
        showToast('You have been signed out.');
      } catch (err) {
        showToast('Could not sign out. Please try again.', 'warning');
      }
    });

    // Food Search / Filter / Sort
    els.searchFood.addEventListener('input', renderDonations);
    els.filterLocation.addEventListener('change', renderDonations);
    els.sortFood.addEventListener('change', renderDonations);
    els.resetFiltersBtn.addEventListener('click', resetFoodFilters);
    els.emptyResetBtn.addEventListener('click', resetFoodFilters);

    els.categoryChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      activeCategory = chip.dataset.category || 'all';
      els.categoryChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      renderDonations();
    });

    // Food Card actions
    els.foodGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const { action, id } = btn.dataset;

      if (action === 'request-food') {
        const don = donations.find((d) => d.id === id);
        if (currentUser && don && currentUser.uid === don.donorUid) {
          openDetailsModal(id);
          return;
        }
        if (!requireSignedIn('request food')) return;
        linkDonationToRequestForm(id);
        document.getElementById('request').scrollIntoView({ behavior: 'smooth' });
        showToast('Donation linked! Complete the form to send your request.', 'warning');
      } else if (action === 'view-details') {
        openDetailsModal(id);
      } else if (action === 'delete-donation') {
        if (!requireSignedIn('remove a donation')) return;
        const don = donations.find((d) => d.id === id);
        openConfirm(
          'Remove Donation Listing',
          `Are you sure you want to remove "${don ? don.itemName : 'this listing'}"?`,
          async () => {
            try {
              const batch = writeBatch(db);
              batch.delete(doc(db, 'donations', id));
              batch.delete(doc(db, 'donationContacts', id));
              await batch.commit();
              showToast('Donation listing removed.');
            } catch (err) {
              showToast(friendlyFirestoreError(err, 'Could not remove donation.'), 'warning');
            }
          }
        );
      }
    });

    // Donate Food Form Submit (atomic write: public listing + private contact)
    els.donateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFormError(els.donateError);

      if (!requireSignedIn('donate food')) return;

      const donorName = document.getElementById('donor-name').value.trim();
      const foodType = document.getElementById('donate-food-type').value;
      const itemName = document.getElementById('donate-item-name').value.trim();
      const dietary = document.getElementById('donate-dietary').value;
      const quantity = document.getElementById('donate-quantity').value.trim();
      const area = document.getElementById('donate-location').value.trim();
      const address = document.getElementById('donate-address').value.trim();
      const contact = document.getElementById('donate-contact').value.trim();
      const deadline = els.donateDeadline.value;
      const notes = document.getElementById('donate-notes').value.trim();

      if (!donorName || !foodType || !itemName || !quantity || !area || !address || !contact || !deadline) {
        showFormError(els.donateError, 'Please fill in all required fields marked with *.');
        return;
      }

      if (address.length < 3 || address.length > 300) {
        showFormError(els.donateError, 'Please enter a pickup address (3–300 characters).');
        return;
      }

      if (!isValidPhone(contact)) {
        showFormError(els.donateError, 'Please enter a valid contact phone number (7–15 digits).');
        return;
      }

      const deadlineDate = new Date(deadline);
      if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() < Date.now() - 60 * 1000) {
        showFormError(els.donateError, 'Please choose a pickup deadline in the future.');
        return;
      }

      const submitBtn = els.donateForm.querySelector('button[type="submit"]');
      setButtonLoading(submitBtn, true, 'Posting…', 'Post Food Donation');

      try {
        const donRef = doc(collection(db, 'donations'));
        const contactRef = doc(db, 'donationContacts', donRef.id);
        const batch = writeBatch(db);

        // Public listing document (NO phone number or exact street address)
        batch.set(donRef, {
          donorUid: currentUser.uid,
          donorName,
          foodType,
          itemName,
          dietary,
          quantity,
          area,
          deadline,
          notes,
          image: pickImageForCategory(foodType),
          createdAt: serverTimestamp()
        });

        // Private contact document (readable ONLY by donor or accepted requesters)
        batch.set(contactRef, {
          donationId: donRef.id,
          donorUid: currentUser.uid,
          contact,
          address,
          acceptedRequesterUids: [],
          createdAt: serverTimestamp()
        });

        await batch.commit();
        lastCreatedDonationId = donRef.id;
        els.donateForm.reset();
        els.donateDeadline.value = futureLocalISO(6);
        resetFoodFilters();
        showToast(`Thank you, ${donorName}! "${itemName}" is live (phone & address kept private).`);
        document.getElementById('available').scrollIntoView({ behavior: 'smooth' });
      } catch (err) {
        showFormError(els.donateError, friendlyFirestoreError(err, 'Could not post food donation.'));
      } finally {
        setButtonLoading(submitBtn, false, '', 'Post Food Donation');
      }
    });

    // Request Form dynamic controls
    els.requesterType.addEventListener('change', () => {
      const needsOrg = els.requesterType.value !== 'Individual / Family';
      els.orgNameGroup.classList.toggle('hidden', !needsOrg);
      if (!needsOrg) els.requesterOrg.value = '';
    });

    els.requestDonationSelect.addEventListener('change', () => {
      const val = els.requestDonationSelect.value;
      if (!val) {
        els.selectedDonationBanner.classList.add('hidden');
        return;
      }
      linkDonationToRequestForm(val);
    });

    els.clearLinkedDonation.addEventListener('click', () => {
      els.requestDonationSelect.value = '';
      els.selectedDonationBanner.classList.add('hidden');
    });

    // Request Food Form Submit
    els.requestForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFormError(els.requestError);

      if (!requireSignedIn('submit a food request')) return;

      const donationId = els.requestDonationSelect.value || null;
      const linkedDon = donationId ? donations.find((d) => d.id === donationId) : null;
      const requesterName = document.getElementById('requester-name').value.trim();
      const requesterType = els.requesterType.value;
      const orgName = els.requesterOrg.value.trim();
      const foodNeeded = els.requestFoodNeeded.value.trim();
      const quantityNeeded = els.requestQuantity.value.trim();
      const location = els.requestLocation.value.trim();
      const contact = document.getElementById('request-contact').value.trim();
      const notes = document.getElementById('request-notes').value.trim();

      if (!requesterName || !foodNeeded || !quantityNeeded || !location || !contact) {
        showFormError(els.requestError, 'Please fill in all required fields marked with *.');
        return;
      }

      if (requesterType !== 'Individual / Family' && !orgName) {
        showFormError(els.requestError, 'Please enter your NGO or organization name.');
        return;
      }

      if (!isValidPhone(contact)) {
        showFormError(els.requestError, 'Please enter a valid contact phone number (7–15 digits).');
        return;
      }

      const submitBtn = els.requestForm.querySelector('button[type="submit"]');
      setButtonLoading(submitBtn, true, 'Submitting…', 'Submit Food Request');

      try {
        await addDoc(collection(db, 'requests'), {
          donationId: linkedDon ? linkedDon.id : null,
          donorUid: linkedDon ? linkedDon.donorUid : null,
          requesterUid: currentUser.uid,
          requesterName,
          requesterType,
          orgName: requesterType !== 'Individual / Family' ? orgName : '',
          foodNeeded,
          quantityNeeded,
          location,
          contact,
          notes,
          status: 'Pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        els.requestForm.reset();
        els.orgNameGroup.classList.add('hidden');
        els.selectedDonationBanner.classList.add('hidden');
        activeStatusTab = 'all';
        els.statusFilterTabs.querySelectorAll('.status-tab').forEach((t) => {
          t.classList.toggle('active', t.dataset.status === 'all');
        });
        showToast('Food request submitted privately with status: Pending.');
        document.getElementById('status').scrollIntoView({ behavior: 'smooth' });
      } catch (err) {
        showFormError(els.requestError, friendlyFirestoreError(err, 'Could not submit food request.'));
      } finally {
        setButtonLoading(submitBtn, false, '', 'Submit Food Request');
      }
    });

    // Request Status Filters & Search
    els.statusFilterTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.status-tab');
      if (!tab) return;
      activeStatusTab = tab.dataset.status || 'all';
      els.statusFilterTabs.querySelectorAll('.status-tab').forEach((t) => t.classList.toggle('active', t === tab));
      renderRequests();
    });

    els.searchRequests.addEventListener('input', renderRequests);

    // Delegated actions on Requests List
    els.requestsList.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn || !currentUser) return;
      const { action, id, status, donationId } = btn.dataset;

      if (action === 'view-pickup-contact' && donationId) {
        openDetailsModal(donationId);
        return;
      }

      if (action === 'set-status' && status) {
        const req = requests.find((r) => r.id === id);
        if (!req || req.donorUid !== currentUser.uid) {
          showToast('Only the donor can change request status.', 'warning');
          return;
        }

        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'requests', id), {
            status,
            updatedAt: serverTimestamp()
          });

          // Unlock or revoke private donor contact access in donationContacts
          if (req.donationId && donations.some((d) => d.id === req.donationId)) {
            const contactRef = doc(db, 'donationContacts', req.donationId);
            if (status === 'Accepted' || status === 'Collected') {
              batch.update(contactRef, {
                acceptedRequesterUids: arrayUnion(req.requesterUid)
              });
            } else if (status === 'Pending') {
              const otherAccepted = requests.some(
                (other) =>
                  other.id !== req.id &&
                  other.donationId === req.donationId &&
                  other.requesterUid === req.requesterUid &&
                  (other.status === 'Accepted' || other.status === 'Collected')
              );
              if (!otherAccepted) {
                batch.update(contactRef, {
                  acceptedRequesterUids: arrayRemove(req.requesterUid)
                });
              }
            }
          }

          await batch.commit();
          showToast(`Request updated to "${status}".`);
        } catch (err) {
          showToast(friendlyFirestoreError(err, 'Could not update request status.'), 'warning');
        }
      } else if (action === 'delete-request') {
        const req = requests.find((r) => r.id === id);
        openConfirm(
          'Remove Food Request',
          `Are you sure you want to remove the request for "${req ? req.foodNeeded : 'this item'}"?`,
          async () => {
            try {
              const batch = writeBatch(db);
              batch.delete(doc(db, 'requests', id));
              if (req && req.donorUid === currentUser.uid && req.donationId && donations.some((d) => d.id === req.donationId)) {
                const otherAccepted = requests.some(
                  (other) =>
                    other.id !== req.id &&
                    other.donationId === req.donationId &&
                    other.requesterUid === req.requesterUid &&
                    (other.status === 'Accepted' || other.status === 'Collected')
                );
                if (!otherAccepted) {
                  batch.update(doc(db, 'donationContacts', req.donationId), {
                    acceptedRequesterUids: arrayRemove(req.requesterUid)
                  });
                }
              }
              await batch.commit();
              showToast('Food request removed.');
            } catch (err) {
              showToast(friendlyFirestoreError(err, 'Could not remove request.'), 'warning');
            }
          }
        );
      }
    });

    // Contact Form Submit (write-only to Firestore messages collection)
    els.contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFormError(els.contactError);

      const name = document.getElementById('contact-name').value.trim();
      const email = document.getElementById('contact-email').value.trim();
      const subject = document.getElementById('contact-subject').value.trim();
      const message = document.getElementById('contact-message').value.trim();

      if (!name || !email || !subject || !message) {
        showFormError(els.contactError, 'Please complete all fields before sending your message.');
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showFormError(els.contactError, 'Please enter a valid email address.');
        return;
      }

      const submitBtn = els.contactForm.querySelector('button[type="submit"]');
      setButtonLoading(submitBtn, true, 'Sending…', 'Send Message');

      try {
        await addDoc(collection(db, 'messages'), {
          name,
          email,
          subject,
          message,
          senderUid: currentUser ? currentUser.uid : null,
          createdAt: serverTimestamp()
        });
        els.contactForm.reset();
        els.savedMessagesNote.textContent = 'Last message sent securely to Cloud Firestore.';
        showToast(`Thanks, ${name}! Your message has been sent.`);
      } catch (err) {
        showFormError(els.contactError, friendlyFirestoreError(err, 'Could not send message.'));
      } finally {
        setButtonLoading(submitBtn, false, '', 'Send Message');
      }
    });

    // Modal Closers
    els.detailsModalClose.addEventListener('click', closeDetailsModal);
    els.detailsModal.addEventListener('click', (e) => {
      if (e.target === els.detailsModal) closeDetailsModal();
    });

    els.confirmCancelBtn.addEventListener('click', closeConfirm);
    els.confirmOkBtn.addEventListener('click', () => {
      if (typeof confirmCallback === 'function') confirmCallback();
      closeConfirm();
    });
    els.confirmModal.addEventListener('click', (e) => {
      if (e.target === els.confirmModal) closeConfirm();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDetailsModal();
        closeConfirm();
        closeAuthModal();
      }
    });
  }

  // Boot
  els.donateDeadline.value = futureLocalISO(6);
  els.footerYear.textContent = String(new Date().getFullYear());
  bindEvents();
  subscribePublicDonations();

  onAuthStateChanged(auth, (user) => {
    currentUser = user;
    renderAuthUI();
    renderDonations();
    if (user) {
      startRequestListeners(user.uid);
    } else {
      stopRequestListeners();
    }
  });
})();

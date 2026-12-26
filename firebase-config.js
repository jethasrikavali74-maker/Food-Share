// =========================================================
// Firebase Configuration — FoodShare (food-share-c8caa)
// Uses Firebase Modular JS SDK v11.0.2 via official CDN
// =========================================================

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAnalytics, isSupported } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-analytics.js';
import { getAuth, GoogleAuthProvider } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyA8nSHWz_3BkykmGByzJ9AJ-mSIbX14gLU',
  authDomain: 'food-share-c8caa.firebaseapp.com',
  projectId: 'food-share-c8caa',
  storageBucket: 'food-share-c8caa.firebasestorage.app',
  messagingSenderId: '464677927865',
  appId: '1:464677927865:web:6c4b0aadb375d644541468',
  measurementId: 'G-BLWXH2MKM1'
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Safely initialize Analytics only when supported in the current browser context
isSupported()
  .then((supported) => {
    if (supported) getAnalytics(app);
  })
  .catch(() => {
    // Ignore analytics errors (e.g., ad blockers or non-supported environments)
  });

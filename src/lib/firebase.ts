import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Config for Firebase project "sportify-65c85" (same project the Flutter app used).
// The apiKey must be provided via .env — grab it from
// Firebase Console → Project settings → General → Your apps → Web app.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
  authDomain:
    (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string) ||
    "sportify-65c85.firebaseapp.com",
  projectId:
    (import.meta.env.VITE_FIREBASE_PROJECT_ID as string) || "sportify-65c85",
  storageBucket:
    (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string) ||
    "sportify-65c85.firebasestorage.app",
  messagingSenderId:
    (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string) ||
    "184273810737",
  appId:
    (import.meta.env.VITE_FIREBASE_APP_ID as string) ||
    "1:184273810737:web:40a510f8c1324ccef8ec10",
};

/** False when the .env file / VITE_FIREBASE_API_KEY is missing. */
export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey);

export const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null!;
export const auth = isFirebaseConfigured ? getAuth(app) : null!;
export const db = isFirebaseConfigured ? getFirestore(app) : null!;
export const storage = isFirebaseConfigured ? getStorage(app) : null!;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

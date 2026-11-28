import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyDQgbc_NtxcSM-xDSxUlDezAIUuilZpL2Q",
  authDomain: "biblioteca-app-8c0a8.firebaseapp.com",
  projectId: "biblioteca-app-8c0a8",
  storageBucket: "biblioteca-app-8c0a8.firebasestorage.app",
  messagingSenderId: "702914544524",
  appId: "1:702914544524:web:173a11de9292ecc2404ca9",
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);

export async function loginWithGoogle() {
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

export async function logoutFromGoogle() {
  return signOut(auth);
}

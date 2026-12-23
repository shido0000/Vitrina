import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { getSessionToken } from './session.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export async function getIdTokenOrNull(): Promise<string | null> {
  const custom = getSessionToken();
  if (custom) return custom;
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken();
}

export async function authFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const custom = getSessionToken();
  let token = custom;
  if (!token) {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Debes iniciar sesión para realizar esta acción.');
    }
    token = await user.getIdToken();
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

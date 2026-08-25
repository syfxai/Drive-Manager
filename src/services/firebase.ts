import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { DriveAccount } from '../types';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);

declare global {
  interface Window {
    google?: any;
  }
}

const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  'openid',
].join(' ');

/**
 * Ensure Google Identity Services (GIS) client script is fully loaded
 */
const ensureGISLoaded = async (): Promise<void> => {
  if (window.google?.accounts?.oauth2) return;
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      if (window.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Gagal memuatkan skrip Google GIS')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Gagal memuatkan skrip Google GIS'));
    document.head.appendChild(script);
  });
};

/**
 * Sign in using Google Identity Services (GIS) token client.
 * This guarantees that the returned access token has full Google Drive scopes granted.
 */
const signInWithGIS = async (): Promise<DriveAccount> => {
  await ensureGISLoaded();

  return new Promise((resolve, reject) => {
    if (!window.google?.accounts?.oauth2) {
      reject(new Error('Google Identity Services belum sedia. Sila muat semula halaman.'));
      return;
    }

    const clientId = firebaseConfig.oAuthClientId || '';
    if (!clientId) {
      reject(new Error('OAuth Client ID tidak dijumpai dalam konfigurasi.'));
      return;
    }

    try {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPES,
        prompt: 'consent',
        callback: async (response: any) => {
          if (response.error) {
            reject(new Error(response.error_description || response.error));
            return;
          }

          const accessToken = response.access_token;
          if (!accessToken) {
            reject(new Error('Tiada access token diterima dari Google.'));
            return;
          }

          try {
            // Fetch user profile
            const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            const userInfo = await userInfoRes.json();

            resolve({
              id: (userInfo.id || Date.now().toString()) + '_' + (userInfo.email || 'user'),
              email: userInfo.email || 'Google User',
              displayName: userInfo.name || userInfo.email?.split('@')[0] || 'Google User',
              photoURL: userInfo.picture || undefined,
              accessToken,
              tokenExpiresAt: Date.now() + 55 * 60 * 1000, // 55 min (tokens valid 60 min)
              isDemo: false,
            });
          } catch (err: any) {
            console.error('Error fetching userinfo:', err);
            resolve({
              id: 'user_' + Date.now(),
              email: 'Google Drive Account',
              displayName: 'Google User',
              accessToken,
              isDemo: false,
            });
          }
        },
      });

      tokenClient.requestAccessToken({ prompt: 'consent' });
    } catch (err) {
      reject(err);
    }
  });
};

/**
 * Sign in with Firebase Auth popup (fallback)
 */
const signInWithFirebase = async (): Promise<DriveAccount> => {
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/drive');
  provider.addScope('https://www.googleapis.com/auth/userinfo.email');
  provider.addScope('https://www.googleapis.com/auth/userinfo.profile');
  provider.setCustomParameters({
    prompt: 'consent select_account',
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken;

  if (!accessToken) {
    throw new Error('Google Drive access token tidak ditemui. Sila berikan kebenaran Drive.');
  }

  const user: User = result.user;
  return {
    id: user.uid + '_' + (user.email || Date.now().toString()),
    email: user.email || 'Google User',
    displayName: user.displayName || user.email?.split('@')[0] || 'Google User',
    photoURL: user.photoURL || undefined,
    accessToken,
    isDemo: false,
  };
};

/**
 * Primary Google Sign-In function:
 * Uses Google Identity Services token client for guaranteed Drive scopes,
 * and seamlessly falls back to Firebase popup if GIS is unavailable.
 */
export const signInWithGoogleAccount = async (): Promise<DriveAccount> => {
  try {
    return await signInWithGIS();
  } catch (gisError: any) {
    console.warn('GIS sign in warning, falling back to Firebase Auth:', gisError);
    return await signInWithFirebase();
  }
};

/**
 * Silently refresh access token for an existing account without user interaction.
 * Uses GIS prompt: '' (no consent screen) so it's invisible to the user.
 * Returns the new access token string, or throws if refresh is not possible.
 */
export const silentRefreshAccessToken = (hint?: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!window.google?.accounts?.oauth2) {
      reject(new Error('GIS tidak tersedia untuk refresh token.'));
      return;
    }

    const clientId = firebaseConfig.oAuthClientId || '';
    if (!clientId) {
      reject(new Error('OAuth Client ID tidak dijumpai.'));
      return;
    }

    try {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPES,
        hint: hint || '',        // hint silently targets the correct account
        prompt: '',              // '' = no prompt shown to user (silent refresh)
        callback: (response: any) => {
          if (response.error) {
            reject(new Error(response.error_description || response.error));
            return;
          }
          if (response.access_token) {
            resolve(response.access_token);
          } else {
            reject(new Error('Tiada access token baru diterima.'));
          }
        },
      });

      tokenClient.requestAccessToken({ prompt: '' });
    } catch (err) {
      reject(err);
    }
  });
};

/**
 * Connect account directly using an OAuth Access Token (e.g. from Google OAuth Playground)
 */
export const createAccountFromToken = async (accessToken: string): Promise<DriveAccount> => {
  const token = accessToken.trim();
  if (!token) throw new Error('Sila masukkan Access Token.');

  try {
    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!userInfoRes.ok) {
      throw new Error('Access Token tidak sah atau telah tamat tempoh.');
    }
    const userInfo = await userInfoRes.json();
    return {
      id: (userInfo.id || Date.now().toString()) + '_' + (userInfo.email || 'manual'),
      email: userInfo.email || 'Manual Token User',
      displayName: userInfo.name || userInfo.email?.split('@')[0] || 'Manual User',
      photoURL: userInfo.picture || undefined,
      accessToken: token,
      isDemo: false,
    };
  } catch (err: any) {
    console.error('Error with direct token:', err);
    throw new Error(err.message || 'Gagal menyambungkan akaun menggunakan token ini.');
  }
};


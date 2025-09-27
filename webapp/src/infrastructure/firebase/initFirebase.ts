import type { FirebaseApp } from 'firebase/app'
import { initializeApp } from 'firebase/app'
import type { Analytics } from 'firebase/analytics'
import { getAnalytics, isSupported } from 'firebase/analytics'

const firebaseConfig = {
  apiKey: 'AIzaSyDaMQqljxjyClVUx4a8IaW1ONfjtYjvwdQ',
  authDomain: 'games-library-assistant.firebaseapp.com',
  projectId: 'games-library-assistant',
  storageBucket: 'games-library-assistant.firebasestorage.app',
  messagingSenderId: '695941129057',
  appId: '1:695941129057:web:6dd3a0fc4fdfc609919b20',
  measurementId: 'G-81E5N0NYRK',
}

let firebaseApp: FirebaseApp | null = null
let firebaseAnalytics: Analytics | null = null

type InitResult = { app: FirebaseApp | null; analytics: Analytics | null }

export async function initFirebase(): Promise<InitResult> {
  if (typeof window === 'undefined') return { app: null, analytics: null }
  if (!firebaseApp) {
    firebaseApp = initializeApp(firebaseConfig)
  }

  try {
    if (await isSupported()) {
      firebaseAnalytics = getAnalytics(firebaseApp)
    }
  } catch (err) {
    if (import.meta.env.MODE !== 'production') {
      console.debug('Firebase analytics initialization skipped', err)
    }
  }

  return { app: firebaseApp, analytics: firebaseAnalytics }
}

export function ensureFirebaseApp(): FirebaseApp {
  if (typeof window === 'undefined') {
    throw new Error('Firebase app is not available in this environment')
  }
  if (!firebaseApp) {
    firebaseApp = initializeApp(firebaseConfig)
  }
  return firebaseApp
}

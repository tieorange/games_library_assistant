import type { Result, UserProfile } from '../../domain/types'
import { ensureFirebaseApp } from '../../infrastructure/firebase/initFirebase'
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth'

function mapUser(user: User): UserProfile {
  return {
    uid: user.uid,
    displayName: user.displayName ?? undefined,
    email: user.email ?? undefined,
    photoURL: user.photoURL ?? undefined,
  }
}

export default class AuthService {
  private readonly provider = new GoogleAuthProvider()

  private get auth() {
    const app = ensureFirebaseApp()
    return getAuth(app)
  }

  async signInWithGoogle(): Promise<Result<UserProfile>> {
    if (typeof window === 'undefined') {
      return { ok: false, code: 'UNSUPPORTED', message: 'Google sign-in is not supported here' }
    }
    try {
      const credential = await signInWithPopup(this.auth, this.provider)
      const user = credential.user
      if (!user) {
        return { ok: false, code: 'NO_USER', message: 'Google sign-in failed' }
      }
      return { ok: true, value: mapUser(user) }
    } catch (err: any) {
      const message = err?.message || 'Google sign-in failed'
      return { ok: false, code: err?.code || 'AUTH_ERROR', message }
    }
  }

  async signOut(): Promise<Result<void>> {
    try {
      await signOut(this.auth)
      return { ok: true, value: undefined }
    } catch (err: any) {
      return { ok: false, code: err?.code || 'AUTH_ERROR', message: err?.message || 'Sign-out failed' }
    }
  }

  onAuthStateChanged(cb: (user: UserProfile | null) => void): () => void {
    const unsubscribe = onAuthStateChanged(this.auth, user => cb(user ? mapUser(user) : null))
    return unsubscribe
  }

  getCurrentUser(): UserProfile | null {
    const user = this.auth.currentUser
    return user ? mapUser(user) : null
  }
}

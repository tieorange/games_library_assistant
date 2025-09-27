import { makeAutoObservable, runInAction } from 'mobx'
import type RootStore from './RootStore'
import AuthService from '../../../application/services/AuthService'
import CloudSyncService from '../../../application/services/CloudSyncService'
import type { Result, UserProfile } from '../../../domain/types'

export default class AuthStore {
  user: UserProfile | null = null
  loading = true
  syncing = false
  lastError: string | null = null

  private unsubscribe: (() => void) | null = null

  constructor(
    private readonly root: RootStore,
    private readonly authService: AuthService,
    private readonly syncService: CloudSyncService
  ) {
    makeAutoObservable(this, {}, { autoBind: true })
    this.unsubscribe = this.authService.onAuthStateChanged(async user => {
      runInAction(() => {
        this.user = user
        this.loading = false
      })
      if (user) {
        await this.handleSignedIn(user)
      }
    })
  }

  dispose() {
    this.unsubscribe?.()
    this.unsubscribe = null
  }

  async signInWithGoogle(): Promise<Result<UserProfile>> {
    const res = await this.authService.signInWithGoogle()
    if (!res.ok) {
      runInAction(() => {
        this.lastError = res.message
      })
    }
    return res
  }

  async signOut(): Promise<Result<void>> {
    const res = await this.authService.signOut()
    if (!res.ok) {
      runInAction(() => {
        this.lastError = res.message
      })
    }
    return res
  }

  private async handleSignedIn(user: UserProfile) {
    runInAction(() => {
      this.syncing = true
      this.lastError = null
    })
    const res = await this.syncService.mergeLocalAndRemote(user.uid)
    if (!res.ok) {
      console.warn('Cloud sync merge failed', res.message)
      runInAction(() => {
        this.lastError = res.message
      })
    } else {
      await Promise.all([
        this.root.libraryStore.loadList(),
        this.root.libraryStore.refreshCounts(),
        this.root.libraryStore.recalcPending(),
      ])
    }
    runInAction(() => {
      this.syncing = false
    })
  }
}

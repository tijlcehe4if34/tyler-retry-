import {
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut as firebaseSignOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { AppState } from '../types';

export const DEFAULT_USER_EMAIL = 'vanherpentijl@gmail.com';
export const DEFAULT_USER_PASSWORD = 'tijlroze01';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface CloudSyncCallbacks {
  onRemoteStateReceived: (remoteState: AppState) => void;
  onSyncStatusChange: (status: SyncStatus, lastSyncTime?: Date) => void;
  onAuthUserChanged?: (user: User | null) => void;
}

class CloudSyncEngine {
  private currentUser: User | null = null;
  private unsubscribeSnapshot: Unsubscribe | null = null;
  private saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private callbacks: CloudSyncCallbacks | null = null;
  private pendingStateToSave: AppState | null = null;
  private isSaving = false;
  private lastSavedJson = '';

  constructor() {
    onAuthStateChanged(auth, (user) => {
      this.currentUser = user;
      if (user) {
        this.initUserSync(user.uid);
        this.callbacks?.onSyncStatusChange('synced', new Date());
      } else {
        this.stopSync();
        this.callbacks?.onSyncStatusChange('idle');
      }
      this.callbacks?.onAuthUserChanged?.(user);
    });
  }

  public registerCallbacks(callbacks: CloudSyncCallbacks) {
    this.callbacks = callbacks;
    if (this.currentUser) {
      callbacks.onSyncStatusChange('synced', new Date());
      callbacks.onAuthUserChanged?.(this.currentUser);
    } else {
      callbacks.onSyncStatusChange('idle');
      callbacks.onAuthUserChanged?.(null);
    }
  }

  public getCurrentUser(): User | null {
    return this.currentUser;
  }

  /**
   * Sign in with Email and Password.
   * Defaults to Tyler's requested credentials:
   * email: vanherpentijl@gmail.com
   * password: tijlroze01
   * If the user doesn't exist yet in Firebase Auth, automatically creates the account.
   */
  public async signInWithEmailPassword(
    email: string = DEFAULT_USER_EMAIL,
    password: string = DEFAULT_USER_PASSWORD
  ): Promise<User> {
    const trimmedEmail = email.trim();
    try {
      const result = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      this.currentUser = result.user;
      this.initUserSync(result.user.uid);
      this.callbacks?.onSyncStatusChange('synced', new Date());
      return result.user;
    } catch (error: unknown) {
      const err = error as { code?: string; message?: string };
      console.warn('Sign-in attempt notice:', err.code, err.message);

      // Auto-register if user account does not exist yet
      if (
        err.code === 'auth/user-not-found' ||
        err.code === 'auth/invalid-credential' ||
        err.code === 'auth/invalid-login-credentials'
      ) {
        try {
          const createResult = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
          if (createResult.user) {
            try {
              await updateProfile(createResult.user, {
                displayName: 'Tyler van Herpen',
              });
            } catch {}
          }
          this.currentUser = createResult.user;
          this.initUserSync(createResult.user.uid);
          this.callbacks?.onSyncStatusChange('synced', new Date());
          return createResult.user;
        } catch (createErr: unknown) {
          const cErr = createErr as { code?: string; message?: string };
          console.error('Account creation error:', cErr.code, cErr.message);
          if (cErr.code === 'auth/operation-not-allowed') {
            const opErr = new Error(
              'Email/Password sign-in provider is not enabled in Firebase Authentication console yet. Please enable Email/Password under Authentication > Sign-in method in Firebase console.'
            );
            (opErr as any).code = 'auth/operation-not-allowed';
            throw opErr;
          }
          if (cErr.code === 'auth/email-already-in-use') {
            const pwdErr = new Error('Invalid password for ' + trimmedEmail + '.');
            (pwdErr as any).code = 'auth/wrong-password';
            throw pwdErr;
          }
          throw createErr;
        }
      }

      if (err.code === 'auth/operation-not-allowed') {
        const opErr = new Error(
          'Email/Password sign-in provider is not enabled in Firebase Authentication console yet. Please enable Email/Password under Authentication > Sign-in method in Firebase console.'
        );
        (opErr as any).code = 'auth/operation-not-allowed';
        throw opErr;
      }
      if (err.code === 'auth/wrong-password') {
        const pwdErr = new Error('Incorrect password entered.');
        (pwdErr as any).code = 'auth/wrong-password';
        throw pwdErr;
      }
      throw error;
    }
  }

  public async signUpWithEmailPassword(
    email: string,
    password: string,
    displayName?: string
  ): Promise<User> {
    const trimmedEmail = email.trim();
    try {
      const createResult = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      if (createResult.user && displayName) {
        try {
          await updateProfile(createResult.user, { displayName });
        } catch {}
      }
      this.currentUser = createResult.user;
      this.initUserSync(createResult.user.uid);
      this.callbacks?.onSyncStatusChange('synced', new Date());
      return createResult.user;
    } catch (createErr: unknown) {
      const cErr = createErr as { code?: string; message?: string };
      if (cErr.code === 'auth/operation-not-allowed') {
        const opErr = new Error(
          'Email/Password sign-in provider is not enabled in Firebase Authentication console yet. Please enable Email/Password under Authentication > Sign-in method in Firebase console.'
        );
        (opErr as any).code = 'auth/operation-not-allowed';
        throw opErr;
      }
      throw createErr;
    }
  }

  public async signOut(): Promise<void> {
    this.stopSync();
    await firebaseSignOut(auth);
    this.currentUser = null;
    this.callbacks?.onSyncStatusChange('idle');
  }

  private initUserSync(userId: string) {
    if (this.unsubscribeSnapshot) {
      this.unsubscribeSnapshot();
      this.unsubscribeSnapshot = null;
    }

    // Save/update profile metadata in background
    if (this.currentUser) {
      const userProfileRef = doc(db, 'users', userId);
      setDoc(
        userProfileRef,
        {
          uid: userId,
          email: this.currentUser.email || '',
          displayName: this.currentUser.displayName || 'Tyler',
          photoURL: (this.currentUser.photoURL || '').slice(0, 2500),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      ).catch((err) => {
        console.warn('Profile sync notice:', err);
      });
    }

    const docRef = doc(db, 'users', userId, 'workspace', 'current');

    this.callbacks?.onSyncStatusChange('syncing');

    // Subscribe to remote updates (cross-device sync)
    this.unsubscribeSnapshot = onSnapshot(
      docRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          if (data && data.stateJson) {
            // Check if this remote data differs from what we just sent
            if (data.stateJson !== this.lastSavedJson) {
              try {
                const parsed = JSON.parse(data.stateJson) as AppState;
                this.lastSavedJson = data.stateJson;
                this.callbacks?.onRemoteStateReceived(parsed);
                this.callbacks?.onSyncStatusChange('synced', new Date());
              } catch (e) {
                console.error('Failed to parse remote cloud workspace state:', e);
              }
            }
          }
        } else {
          // Cloud doc doesn't exist yet, we will create it on first save
          this.callbacks?.onSyncStatusChange('synced', new Date());
        }
      },
      (error) => {
        console.warn('Firestore snapshot notice:', error);
        this.callbacks?.onSyncStatusChange('error');
      }
    );
  }

  private stopSync() {
    if (this.unsubscribeSnapshot) {
      this.unsubscribeSnapshot();
      this.unsubscribeSnapshot = null;
    }
    this.callbacks?.onSyncStatusChange('idle');
  }

  /**
   * Debounced save to Firestore. Never blocks UI or keystrokes!
   */
  public scheduleSave(state: AppState) {
    if (!this.currentUser && !auth.currentUser) return;

    this.pendingStateToSave = state;
    this.callbacks?.onSyncStatusChange('syncing');

    if (this.saveDebounceTimer) {
      clearTimeout(this.saveDebounceTimer);
    }

    this.saveDebounceTimer = setTimeout(() => {
      this.flushPendingSave();
    }, 600); // 600ms debounce ensures smooth typing
  }

  /**
   * Immediate synchronous/forced write to Firestore for high-priority actions like adding events.
   */
  public async saveImmediate(state: AppState): Promise<void> {
    if (!this.currentUser && !auth.currentUser) return;

    if (this.saveDebounceTimer) {
      clearTimeout(this.saveDebounceTimer);
      this.saveDebounceTimer = null;
    }
    this.pendingStateToSave = state;
    this.callbacks?.onSyncStatusChange('syncing');
    return this.flushPendingSave();
  }

  public async flushPendingSave(): Promise<void> {
    const user = auth.currentUser || this.currentUser;
    if (!user || !this.pendingStateToSave || this.isSaving) return;

    const stateToSave = this.pendingStateToSave;
    const userId = user.uid;
    const json = JSON.stringify(stateToSave);

    if (json === this.lastSavedJson) {
      this.callbacks?.onSyncStatusChange('synced', new Date());
      return;
    }

    this.isSaving = true;

    try {
      // Save workspace state
      const workspaceRef = doc(db, 'users', userId, 'workspace', 'current');
      await setDoc(workspaceRef, {
        userId,
        stateJson: json,
        version: 1,
        updatedAt: new Date().toISOString(),
      });

      this.lastSavedJson = json;
      this.pendingStateToSave = null;
      this.callbacks?.onSyncStatusChange('synced', new Date());
    } catch (error) {
      console.error('Failed to save workspace to Firestore:', error);
      this.callbacks?.onSyncStatusChange('error');
      // Do not throw here so user workflow is uninterrupted, local storage remains intact!
    } finally {
      this.isSaving = false;
    }
  }
}

export const cloudSync = new CloudSyncEngine();

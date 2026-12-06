import { Injectable, signal } from '@angular/core';

export type AuthRole = 'ADMIN' | 'BARISTA' | 'CLIENTE';

interface StoredSession {
  token: string;
  name: string;
  email?: string;
  role: AuthRole;
  expiresAt: number | null;
}

export interface AuthSession {
  token: string;
  name: string;
  email?: string;
  role: AuthRole;
  expiresInSeconds: number;
}

@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  private readonly storageKey = 'coffee-station-session';
  private readonly browserStorage = typeof localStorage === 'undefined' ? null : localStorage;
  private readonly stored = this.readSession();

  readonly token = signal(this.stored?.token ?? '');
  readonly name = signal(this.stored?.name ?? '');
  readonly email = signal(this.stored?.email ?? '');
  readonly role = signal<AuthRole | null>(this.stored?.role ?? null);
  private readonly expiresAt = signal(this.stored?.expiresAt ?? null);

  get authenticated() {
    return Boolean(this.authorizationToken);
  }

  get authorizationToken() {
    const expiresAt = this.expiresAt();
    if (expiresAt !== null && Date.now() >= expiresAt) {
      this.clear();
      return '';
    }
    return this.token();
  }

  start(session: AuthSession) {
    const stored: StoredSession = {
      token: session.token,
      name: session.name,
      email: session.email?.trim().toLowerCase() ?? '',
      role: session.role,
      expiresAt: Date.now() + session.expiresInSeconds * 1000,
    };
    this.browserStorage?.setItem(this.storageKey, JSON.stringify(stored));
    this.token.set(session.token);
    this.name.set(session.name);
    this.email.set(stored.email ?? '');
    this.role.set(session.role);
    this.expiresAt.set(stored.expiresAt);
  }

  clear() {
    this.browserStorage?.removeItem(this.storageKey);
    this.token.set('');
    this.name.set('');
    this.email.set('');
    this.role.set(null);
    this.expiresAt.set(null);
  }

  private readSession(): StoredSession | null {
    const raw = this.browserStorage?.getItem(this.storageKey);
    if (!raw) return null;

    try {
      const session: unknown = JSON.parse(raw);
      if (
        typeof session === 'object'
        && session !== null
        && 'token' in session
        && typeof session.token === 'string'
        && session.token.length > 0
        && 'name' in session
        && typeof session.name === 'string'
        && (!('email' in session) || typeof session.email === 'string')
        && 'role' in session
        && (session.role === 'ADMIN' || session.role === 'BARISTA' || session.role === 'CLIENTE')
        && 'expiresAt' in session
        && (session.expiresAt === null
          || (typeof session.expiresAt === 'number' && Date.now() < session.expiresAt))
      ) {
        return {
          token: session.token,
          name: session.name,
          email: 'email' in session && typeof session.email === 'string' ? session.email : '',
          role: session.role,
          expiresAt: session.expiresAt,
        };
      }
    } catch {
      this.browserStorage?.removeItem(this.storageKey);
      return null;
    }

    this.browserStorage?.removeItem(this.storageKey);
    return null;
  }
}

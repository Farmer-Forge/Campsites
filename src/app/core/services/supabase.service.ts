import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly client: SupabaseClient = this.isBrowser
    ? createClient(environment.supabaseUrl, environment.supabaseAnonKey)
    : createClient(environment.supabaseUrl, environment.supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
  private readonly _session = signal<Session | null>(null);
  readonly session = this._session.asReadonly();
  readonly ready: Promise<void>;
  private readonly resets: (() => void)[] = [];

  constructor() {
    if (!this.isBrowser) {
      this.ready = Promise.resolve();
      return;
    }
    this.ready = this.client.auth.getSession().then(({ data }) => {
      this._session.set(data.session);
    });

    this.client.auth.onAuthStateChange((event, session) => {
      this._session.set(session);
      if (event === 'SIGNED_OUT') {
        this.runResets();
      }
    });
  }

  get isAuthenticated(): boolean {
    return this._session() !== null;
  }

  onSignOut(reset: () => void): void {
    this.resets.push(reset);
  }

  async signOut(): Promise<void> {
    await this.client.auth.signOut();
    this.runResets();
  }

  private runResets(): void {
    this.resets.forEach((reset) => reset());
  }
}

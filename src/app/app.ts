import { Component, DOCUMENT, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SupabaseService } from './core/services/supabase.service';
import { FavoritesService } from './core/services/favorites.service';
import { UserService } from './core/services/user.service';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly supabase = inject(SupabaseService);
  protected readonly userService = inject(UserService);
  private readonly favorites = inject(FavoritesService);
  private readonly document = inject(DOCUMENT);
  /** The address of the page on screen, without its query or #section. */
  private pagePath: string | null = null;

  constructor() {
    effect(() => {
      if (this.supabase.session()) {
        void this.userService.loadProfile();
        void this.favorites.loadFavoriteIds().catch(() => undefined);
      }
    });
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((e) => {
        if (e instanceof NavigationEnd) this.openAtTop(e.urlAfterRedirects);
      });
  }

  /**
   * Pages scroll inside .app-main, which outlives them, so the next page would open as far down as the
   * last one was. The router's own scroll reset moves only the window. An address with a #section is left
   * alone: the page goes to it itself (Help).
   */
  private openAtTop(url: string): void {
    const path = url.split(/[?#]/)[0];
    const moved = this.pagePath !== null && path !== this.pagePath;
    this.pagePath = path;
    const main = this.document.querySelector('.app-main');
    if (moved && main && !url.includes('#')) main.scrollTop = 0;
  }
}

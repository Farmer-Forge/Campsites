import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { US_STATES } from '../../core/us-states';

/**
 * The home page's welcome text (design 2026-11-30, §5.5 and §7). The Finder shows it until it has
 * results: while it finds the visitor's location, when location is blocked, and in the prerendered
 * page search engines read. Once results come, the map and list have the page as before. The Finder's
 * status (the location prompt or "Finding campgrounds…") is projected in right after the intro.
 */
@Component({
  selector: 'app-home-intro',
  imports: [RouterLink],
  template: `
    <section class="home-intro">
      <h1 class="rt-title">Every public campground near you, on one map.</h1>
      <p>
        Campsites shows 7,000+ campgrounds run by the National Park Service, the Forest Service, the Bureau of
        Land Management, the Army Corps of Engineers and all 50 state park systems. Allow location and the
        closest ones come up first, with the miles to each.
      </p>
      <p>
        Narrow it down by who runs the campground, which state or national park it's in, and how far you want to
        drive. Most listings link straight to Recreation.gov or the state park's site to book, and every one has
        directions.
      </p>
      <p>Free to use. Sign up to save favorites, keep notes, and plan trips with several stops.</p>
    </section>
    <ng-content />
    <nav class="by-state" aria-labelledby="by-state-heading">
      <h2 class="rt-heading" id="by-state-heading">Browse by state</h2>
      <ul>
        @for (s of states; track s.code) {
          <li><a [routerLink]="['/campgrounds', s.slug]">{{ s.name }}</a></li>
        }
      </ul>
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }
    .home-intro {
      padding: 24px 32px 0;
      max-width: 720px;
    }
    .rt-title {
      font-size: 32px;
      line-height: 1.1;
      margin-bottom: 12px;
    }
    p {
      margin: 0 0 10px;
      line-height: 1.5;
    }
    .by-state {
      padding: 8px 32px 32px;
      max-width: 960px;
    }
    .by-state ul {
      list-style: none;
      margin: 12px 0 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
      gap: 6px 16px;
    }
    @media (max-width: 900px) {
      .home-intro {
        padding: 16px 16px 0;
      }
      .by-state {
        padding: 8px 16px 24px;
      }
      .rt-title {
        font-size: 26px;
      }
    }
  `,
})
export class HomeIntroComponent {
  protected readonly states = US_STATES;
}

import { Component } from '@angular/core';
import { StateLinksComponent } from '../../shared/ui/state-links/state-links.component';

/** /campgrounds: the list of states, where the Finder's "Browse by state" goes (design 2026-12-15). */
@Component({
  selector: 'app-states-page',
  imports: [StateLinksComponent],
  template: `
    <article class="rt-content">
      <header>
        <h1 class="rt-title">Campgrounds by state</h1>
        <p>Pick a state to see every public campground in it, on a map and in a list.</p>
      </header>
      <app-state-links />
    </article>
  `,
  styles: `
    :host {
      display: block;
    }
    .rt-content {
      max-width: 1024px;
    }
    .rt-title {
      font-size: 36px;
      line-height: 1.1;
    }
    p {
      margin: 12px 0 0;
      line-height: 1.5;
    }
    @media (max-width: 900px) {
      .rt-title {
        font-size: 28px;
      }
    }
  `,
})
export class StatesPageComponent {}

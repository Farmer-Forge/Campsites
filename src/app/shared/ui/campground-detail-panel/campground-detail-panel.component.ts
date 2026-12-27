import { Component, computed, input } from '@angular/core';
import { Campground, hasLocation } from '../../../core/models/campground.model';

@Component({
  selector: 'app-campground-detail-panel',
  template: `
    <div class="campground-detail-panel">
      @if (userAdded()) {
        <div class="description description--text">{{ campground().description }}</div>
      } @else {
        <div class="description" [innerHTML]="campground().description"></div>
      }
      <div class="links">
        @if (campground().reservationUrl) {
          <a
            class="rt-btn rt-btn--cherry rt-btn--shadow"
            [href]="campground().reservationUrl"
            target="_blank"
            rel="noopener"
            >{{ campground().agency === 'STATE' || userAdded() ? 'Visit website' : 'Reserve on recreation.gov' }}</a
          >
        }
        @if (showDirections()) {
          <a class="rt-btn" [href]="directionsHref()" target="_blank" rel="noopener">Directions</a>
        }
      </div>
    </div>
  `,
  styles: `
    .campground-detail-panel {
      display: flex;
      flex-direction: column;
      gap: 12px;
      cursor: default;
    }

    .description {
      font-size: 15px;
      line-height: 1.5;
      text-wrap: pretty;
      overflow-wrap: anywhere;
    }

    .description--text {
      white-space: pre-line;
    }

    .description :first-child {
      margin-top: 0;
    }

    .description :last-child {
      margin-bottom: 0;
    }

    .links {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
  `,
})
export class CampgroundDetailPanelComponent {
  campground = input.required<Campground>();

  /** A User-added campground (Source `user`): its description is plain text and its link is the place's own site. */
  userAdded = computed(() => this.campground().id.startsWith('user:'));

  showDirections = computed(() => hasLocation(this.campground()));

  directionsHref = computed(() => {
    const c = this.campground();
    return (
      c.directionsUrl ||
      `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`
    );
  });
}

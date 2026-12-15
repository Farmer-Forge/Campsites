import { Component, computed, DestroyRef, DOCUMENT, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Campground, hasLocation } from '../../core/models/campground.model';
import { SITE_URL } from '../../core/seo';
import { STATE_BY_CODE } from '../../core/us-states';
import { CampgroundMapComponent } from '../../shared/ui/campground-map/campground-map.component';
import { AGENCY_NAMES, StateCampground, StatePage } from './state-pages.service';

const JSON_LD_ID = 'state-page-json-ld';

/** The shared map takes whole campgrounds; a state page has only what it shows. */
function forMap(c: StateCampground, state: string): Campground {
  return {
    id: c.id,
    parkCode: null,
    name: c.name,
    description: '',
    lat: c.lat,
    lng: c.lng,
    agency: c.agency,
    state,
    amenities: {},
    fees: [],
    reservationUrl: c.reservationUrl ?? '',
    directionsUrl: c.directionsUrl ?? '',
    images: [],
    contact: null,
    distanceMeters: 0,
    retired: false,
  };
}

/**
 * A state's landing page (design 2026-11-30, §5.6): what a search for "campgrounds in <state>" lands on.
 * Prerendered for every state; the map draws only in the browser.
 */
@Component({
  selector: 'app-state-page',
  imports: [RouterLink, CampgroundMapComponent],
  templateUrl: './state-page.component.html',
  styleUrl: './state-page.component.scss',
})
export class StatePageComponent {
  private readonly document = inject(DOCUMENT);
  protected readonly agencyNames = AGENCY_NAMES;
  protected readonly page = toSignal(inject(ActivatedRoute).data.pipe(map((d) => d['page'] as StatePage)), {
    requireSync: true,
  });
  protected readonly near = computed(() => this.page().state.near.map((code) => STATE_BY_CODE.get(code)!));
  protected readonly mapCampgrounds = computed(() =>
    this.page()
      .campgrounds.filter(hasLocation)
      .map((c) => forMap(c, this.page().state.code)),
  );
  /** Which sources to credit: State campgrounds come from OpenStreetMap and, in Missouri, from MDC too. */
  protected readonly hasOsmRows = computed(() => this.page().campgrounds.some((c) => c.id.startsWith('osm:')));
  protected readonly hasMdcRows = computed(() => this.page().campgrounds.some((c) => c.id.startsWith('mdc:')));

  constructor() {
    // Search engines read the list as JSON-LD too; the prerendered page carries it, and the app keeps it current.
    inject(ActivatedRoute)
      .data.pipe(takeUntilDestroyed())
      .subscribe((d) => this.writeJsonLd(d['page'] as StatePage));
    inject(DestroyRef).onDestroy(() => this.document.getElementById(JSON_LD_ID)?.remove());
  }

  protected directions(c: StateCampground): string | null {
    if (!hasLocation(c)) return null;
    return c.directionsUrl || `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`;
  }

  /** The map's "View details": bring that campground's row into view. */
  protected show(id: string): void {
    const row = this.document.getElementById(`cg-${id}`);
    row?.scrollIntoView({ block: 'center' });
    row?.focus({ preventScroll: true });
  }

  private writeJsonLd(page: StatePage): void {
    const url = `${SITE_URL}/campgrounds/${page.state.slug}`;
    const data = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `Campgrounds in ${page.state.name}`,
      url,
      numberOfItems: page.campgrounds.length,
      itemListElement: page.campgrounds.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'Campground',
          name: c.name,
          url: c.reservationUrl || url,
          ...(hasLocation(c) ? { geo: { '@type': 'GeoCoordinates', latitude: c.lat, longitude: c.lng } } : {}),
          address: { '@type': 'PostalAddress', addressRegion: page.state.code, addressCountry: 'US' },
        },
      })),
    };
    let script = this.document.getElementById(JSON_LD_ID);
    if (!script) {
      script = this.document.createElement('script');
      script.id = JSON_LD_ID;
      script.setAttribute('type', 'application/ld+json');
      this.document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
  }
}

import {
  afterNextRender,
  AfterViewInit,
  Component,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  OnDestroy,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import * as L from 'leaflet';
import 'leaflet.markercluster';
import { Campground, hasLocation } from '../../../core/models/campground.model';
import { Coordinates } from '../../../core/services/campgrounds.service';
import { MapSizeService } from '../../../core/services/map-size.service';
import { SupabaseService } from '../../../core/services/supabase.service';

L.Icon.Default.imagePath = '';
L.Icon.Default.mergeOptions({
  iconUrl: 'marker-icon.png',
  iconRetinaUrl: 'marker-icon-2x.png',
  shadowUrl: 'marker-shadow.png',
});

const US_CENTER: L.LatLngTuple = [39.8283, -98.5795];
/** The wording HeiGIT's terms ask for. */
const ROUTE_CREDIT = '&copy; openrouteservice by HeiGIT | Data from OpenStreetMap';

/** A driving route to draw in place of the straight lines between stops. */
export interface RouteLine {
  points: [lat: number, lng: number][];
  /** It leaves from the trip's start area, so mark where it begins. */
  fromStartArea: boolean;
}

@Component({
  selector: 'app-campground-map',
  template: `<div #mapEl class="campground-map"></div>`,
  styleUrl: './campground-map.component.scss',
})
export class CampgroundMapComponent implements AfterViewInit, OnDestroy {
  private readonly supabase = inject(SupabaseService);
  private readonly mapSize = inject(MapSizeService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly campgrounds = input.required<Campground[]>();
  readonly selectedId = input<string | null>(null);
  readonly ordered = input(false);
  readonly fitToCampgrounds = input(false);
  /** With `ordered`: the driving route. Null draws straight lines between the stops. */
  readonly routeLine = input<RouteLine | null>(null);
  readonly searchLocation = input<Coordinates | null>(null);
  readonly allowLocationPick = input(false);
  /** Offer "Add to trip…" in popups (signed in). A state page has no trip picker, so it turns this off. */
  readonly tripActions = input(true);

  readonly viewDetails = output<string>();
  readonly addToTrip = output<string>();
  readonly locationPick = output<Coordinates>();
  /** "Suggest a campground here", from the same popup as "Search from here". */
  readonly suggestPick = output<Coordinates>();

  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('mapEl');

  private map: L.Map | null = null;
  private cluster: L.MarkerClusterGroup | null = null;
  private route: L.Polyline | null = null;
  private startMarker: L.Marker | null = null;
  private stopPoints: L.LatLngTuple[] = [];
  private locationMarker: L.Marker | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private sizeButton: HTMLAnchorElement | null = null;
  private markers = new Map<string, L.Marker>();
  private lookup = new Map<string, Campground>();
  private ready = false;
  private zooming = false;

  constructor() {
    effect(() => {
      const list = this.campgrounds();
      const ordered = this.ordered();
      const fit = this.fitToCampgrounds();
      if (!this.ready) {
        return;
      }
      untracked(() => this.renderMarkers(list, ordered, fit));
    });

    effect(() => {
      const line = this.routeLine();
      if (!this.ready) {
        return;
      }
      untracked(() => {
        this.drawRoute();
        if (line) {
          this.fitToRoute();
        }
      });
    });

    effect(() => {
      const id = this.selectedId();
      if (!this.ready || !id) {
        return;
      }
      untracked(() => this.centreOn(id));
    });

    effect(() => {
      const loc = this.searchLocation();
      if (!this.ready) {
        return;
      }
      untracked(() => this.renderSearchLocation(loc));
    });

    effect(() => {
      this.mapSize.maximized();
      untracked(() => this.paintSizeButton());
    });
  }

  ngAfterViewInit(): void {
    const map = L.map(this.mapEl().nativeElement).setView(US_CENTER, 6);
    this.map = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    // leaflet.markercluster attaches markerClusterGroup to the global Leaflet object (window.L).
    // In production builds the bundler's `import * as L` copy is taken before that, so call it there.
    this.cluster = (window as unknown as { L: typeof L }).L.markerClusterGroup({ chunkedLoading: true });
    map.addLayer(this.cluster);

    map.on('zoomstart', () => (this.zooming = true));
    map.on('zoomend', () => (this.zooming = false));
    map.on('contextmenu', (e: L.LeafletMouseEvent) => {
      if (this.allowLocationPick()) {
        this.openPickPopup(e.latlng);
      }
    });

    this.addSizeControl(map);
    if (this.mapSize.maximized()) {
      // Restored big (a reload, or another map page in this tab): show it, as a click would.
      afterNextRender(() => this.bringMapIntoView(), { injector: this.injector });
    }

    this.resizeObserver = new ResizeObserver(() => map.invalidateSize());
    this.resizeObserver.observe(this.mapEl().nativeElement);

    this.ready = true;
    this.renderMarkers(this.campgrounds(), this.ordered(), this.fitToCampgrounds());
    this.renderSearchLocation(this.searchLocation());
    const id = this.selectedId();
    if (id) {
      this.centreOn(id);
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    const map = this.map;
    this.map = null;
    if (this.zooming) {
      // Leaflet finishes a zoom on a timer, which fails on a removed map. "moveend" is the last thing it does.
      map?.once('moveend', () => map.remove());
    } else {
      map?.remove();
    }
  }

  private renderMarkers(list: Campground[], ordered: boolean, fit: boolean): void {
    const map = this.map;
    const cluster = this.cluster;
    if (!map || !cluster) {
      return;
    }
    cluster.clearLayers();
    this.markers = new Map();
    this.lookup = new Map(list.map((c) => [c.id, c]));

    const batch: L.Marker[] = [];
    const points: L.LatLngTuple[] = [];
    list.forEach((c, index) => {
      if (!hasLocation(c)) {
        return;
      }
      const marker = ordered
        ? L.marker([c.lat, c.lng], {
            icon: L.divIcon({
              className: 'trip-stop-marker',
              html: String(index + 1),
              iconSize: [28, 28],
            }),
          })
        : L.marker([c.lat, c.lng]);
      marker.bindPopup(() => this.buildPopup(c, marker));
      marker.on('click', () => {
        map.setView([c.lat, c.lng], Math.max(12, map.getZoom()));
      });
      this.markers.set(c.id, marker);
      batch.push(marker);
      points.push([c.lat, c.lng]);
    });
    cluster.addLayers(batch);

    this.stopPoints = points;
    this.drawRoute();
    if (ordered || fit) {
      this.fitToStops();
    }
  }

  /** The line through an ordered list's stops: the driving route if there is one, or else straight lines. */
  private drawRoute(): void {
    const map = this.map;
    if (!map) {
      return;
    }
    this.route?.remove();
    this.route = null;
    this.startMarker?.remove();
    this.startMarker = null;
    map.attributionControl.removeAttribution(ROUTE_CREDIT);
    if (!this.ordered()) {
      return;
    }
    const line = this.routeLine();
    if (line) {
      this.route = L.polyline(line.points).addTo(map);
      map.attributionControl.addAttribution(ROUTE_CREDIT);
      if (line.fromStartArea) {
        this.startMarker = L.marker(line.points[0], {
          icon: L.divIcon({ className: 'current-location-marker', iconSize: [16, 16] }),
          keyboard: false,
          zIndexOffset: -1000,
        })
          .bindTooltip('Start area (approximate)', { permanent: true, direction: 'top', offset: [0, -8] })
          .addTo(map);
      }
    } else if (this.stopPoints.length >= 2) {
      this.route = L.polyline(this.stopPoints).addTo(map);
    }
  }

  /** Zooms out to the whole route, unless a stop is open. Leaflet drops a zoom asked for during another, so wait. */
  private fitToRoute(): void {
    if (this.zooming) {
      this.map?.once('zoomend', () => this.fitToRoute());
    } else if (this.routeLine() && !this.selectedId()) {
      this.fitToStops();
    }
  }

  private fitToStops(): void {
    const points = [...this.stopPoints, ...((this.ordered() && this.routeLine()?.points) || [])];
    if (points.length > 0) {
      this.map?.fitBounds(L.latLngBounds(points), { padding: [32, 32] });
    }
  }

  private buildPopup(c: Campground, marker: L.Marker): HTMLElement {
    const root = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = c.name;
    root.appendChild(title);

    const details = document.createElement('button');
    details.type = 'button';
    details.className = 'view-details-button';
    details.textContent = 'View details ▸';
    details.addEventListener('click', () => {
      marker.closePopup();
      this.viewDetails.emit(c.id);
    });
    root.appendChild(document.createElement('br'));
    root.appendChild(details);

    if (this.supabase.session() && !c.retired && this.tripActions()) {
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'view-details-button';
      add.textContent = 'Add to trip…';
      add.addEventListener('click', () => {
        marker.closePopup();
        this.addToTrip.emit(c.id);
      });
      root.appendChild(document.createElement('br'));
      root.appendChild(add);
    }
    return root;
  }

  private centreOn(id: string): void {
    const map = this.map;
    const c = this.lookup.get(id);
    const marker = this.markers.get(id);
    if (!map || !c || !marker || !hasLocation(c)) {
      return;
    }
    map.setView([c.lat, c.lng], Math.max(12, map.getZoom()));
    this.cluster?.zoomToShowLayer(marker, () => undefined);
  }

  /**
   * The maximize / reduce switch (spec 3, change #13): a Leaflet control bar, top-right, built
   * like Leaflet's own zoom buttons (an <a role="button"> in a .leaflet-bar) so it looks like them.
   */
  private addSizeControl(map: L.Map): void {
    const SizeControl = L.Control.extend({
      onAdd: () => {
        const bar = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
        const button = L.DomUtil.create('a', 'map-size-toggle', bar);
        button.href = '#';
        button.setAttribute('role', 'button');
        L.DomUtil.create('span', 'pi', button).setAttribute('aria-hidden', 'true');
        L.DomEvent.disableClickPropagation(bar);
        const toggle = (e: Event): void => {
          L.DomEvent.preventDefault(e);
          this.mapSize.toggle();
          if (this.mapSize.maximized()) {
            afterNextRender(() => this.bringMapIntoView(), { injector: this.injector });
          }
        };
        L.DomEvent.on(button, 'click', toggle);
        // An <a> answers Enter only; a button also answers Space.
        L.DomEvent.on(button, 'keydown', (e) => {
          if ((e as KeyboardEvent).key === ' ') {
            toggle(e);
          }
        });
        this.sizeButton = button;
        this.paintSizeButton();
        return bar;
      },
    });
    new SizeControl({ position: 'topright' }).addTo(map);
  }

  /**
   * Under 900px the map stacks above the list, so the big map grows below the fold: scroll its
   * frame to the top of the scrolling area, so maximizing shows the map at once (spec 3, change #13).
   */
  private bringMapIntoView(): void {
    if (window.matchMedia('(max-width: 900px)').matches) {
      (this.host.nativeElement.closest('.rt-map-frame') ?? this.host.nativeElement).scrollIntoView({ block: 'start' });
    }
  }

  private paintSizeButton(): void {
    const button = this.sizeButton;
    if (!button) {
      return;
    }
    const max = this.mapSize.maximized();
    // A toggle keeps one name; aria-pressed says whether it's on. The tooltip says what a click does.
    button.setAttribute('aria-pressed', String(max));
    button.setAttribute('aria-label', 'Enlarge map');
    button.title = max ? 'Show list' : 'Enlarge map';
    const icon = button.querySelector('.pi');
    icon?.classList.toggle('pi-window-maximize', !max);
    icon?.classList.toggle('pi-window-minimize', max);
  }

  private renderSearchLocation(loc: Coordinates | null): void {
    const map = this.map;
    if (!map) {
      return;
    }
    this.locationMarker?.remove();
    this.locationMarker = null;
    if (!loc) {
      return;
    }
    this.locationMarker = L.marker([loc.lat, loc.lng], {
      icon: L.divIcon({ className: 'current-location-marker', iconSize: [16, 16] }),
      zIndexOffset: -1000,
    })
      .bindTooltip('Your search location')
      .addTo(map);
    map.setView([loc.lat, loc.lng], 9);
  }

  private openPickPopup(latlng: L.LatLng): void {
    const map = this.map;
    if (!map) {
      return;
    }
    const root = document.createElement('div');
    const coords = document.createElement('div');
    coords.textContent = `${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)}`;
    root.appendChild(coords);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'view-details-button';
    button.textContent = 'Search from here';
    button.addEventListener('click', () => {
      map.closePopup();
      this.locationPick.emit({ lat: latlng.lat, lng: latlng.lng });
    });
    root.appendChild(button);
    const suggest = document.createElement('button');
    suggest.type = 'button';
    suggest.className = 'view-details-button';
    suggest.textContent = 'Suggest a campground here';
    suggest.addEventListener('click', () => {
      map.closePopup();
      // The map repeats sideways: bring the longitude back to -180…180. Five decimals is about a metre.
      const { lat, lng } = latlng.wrap();
      this.suggestPick.emit({ lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) });
    });
    root.appendChild(document.createElement('br'));
    root.appendChild(suggest);
    L.popup().setLatLng(latlng).setContent(root).openOn(map);
  }
}

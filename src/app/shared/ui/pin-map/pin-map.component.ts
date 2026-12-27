import {
  AfterViewInit,
  Component,
  effect,
  ElementRef,
  input,
  OnDestroy,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import * as L from 'leaflet';
import { Coordinates } from '../../../core/services/campgrounds.service';

L.Icon.Default.imagePath = '';
L.Icon.Default.mergeOptions({
  iconUrl: 'marker-icon.png',
  iconRetinaUrl: 'marker-icon-2x.png',
  shadowUrl: 'marker-shadow.png',
});

const US_CENTER: L.LatLngTuple = [39.8283, -98.5795];

/** A place marked with a number on a pin map: a campground that's already listed. */
export interface NumberedPlace extends Coordinates {
  name: string;
}

/** A small map with one pin. A click puts the pin there, and it can be dragged. */
@Component({
  selector: 'app-pin-map',
  template: `<div #mapEl class="pin-map"></div>`,
  styles: `
    :host {
      display: block;
    }

    .pin-map {
      height: 200px;
      border: 2px solid var(--rt-ink);
      border-radius: 14px;
      /* Leaflet's own layers go up to 1000: keep them under the page's menus. */
      isolation: isolate;
    }
  `,
})
export class PinMapComponent implements AfterViewInit, OnDestroy {
  readonly pin = input<Coordinates | null>(null);
  /** Where the map opens when there's no pin yet. */
  readonly center = input<Coordinates | null>(null);
  /** Marked 1, 2, 3… in this order. */
  readonly places = input<NumberedPlace[]>([]);
  readonly fixed = input(false);

  readonly pinChange = output<Coordinates>();

  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('mapEl');
  private map: L.Map | null = null;
  private marker: L.Marker | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    effect(() => {
      const pin = this.pin();
      untracked(() => this.drawPin(pin));
    });
  }

  ngAfterViewInit(): void {
    const start = this.pin() ?? this.center();
    const map = L.map(this.mapEl().nativeElement).setView(
      start ? [start.lat, start.lng] : US_CENTER,
      this.pin() ? 12 : start ? 8 : 4,
    );
    this.map = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    this.places().forEach((place, index) => {
      // Text, not HTML: a tooltip given a string would read it as HTML.
      const name = document.createElement('span');
      name.textContent = place.name;
      L.marker([place.lat, place.lng], {
        icon: L.divIcon({ className: 'trip-stop-marker', html: String(index + 1), iconSize: [28, 28] }),
        interactive: true,
        keyboard: false,
      })
        .bindTooltip(name)
        .addTo(map);
    });
    if (!this.fixed()) {
      map.on('click', (e: L.LeafletMouseEvent) => this.move(e.latlng));
    }
    this.resizeObserver = new ResizeObserver(() => map.invalidateSize());
    this.resizeObserver.observe(this.mapEl().nativeElement);
    this.drawPin(this.pin());
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.map?.remove();
    this.map = null;
  }

  private move(latlng: L.LatLng): void {
    // The map repeats sideways: bring the longitude back to -180…180. Five decimals is about a metre.
    const { lat, lng } = latlng.wrap();
    this.pinChange.emit({ lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) });
  }

  private drawPin(pin: Coordinates | null): void {
    const map = this.map;
    if (!map) return;
    if (!pin) {
      this.marker?.remove();
      this.marker = null;
      return;
    }
    if (!this.marker) {
      const marker = L.marker([pin.lat, pin.lng], { draggable: !this.fixed(), alt: 'The campground' }).addTo(map);
      marker.on('dragend', () => this.move(marker.getLatLng()));
      this.marker = marker;
    } else {
      this.marker.setLatLng([pin.lat, pin.lng]);
    }
    // Typed coordinates can be anywhere: bring the pin into view.
    if (!map.getBounds().contains([pin.lat, pin.lng])) map.panTo([pin.lat, pin.lng]);
  }
}

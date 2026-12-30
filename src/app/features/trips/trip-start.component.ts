import { DatePipe } from '@angular/common';
import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Trip, TripStart, TripStartChange } from '../../core/models/trip.model';
import { GeolocationService } from '../../core/services/geolocation.service';
import { TripsService } from '../../core/services/trips.service';

/** Plain decimal degrees; anything else (a blank, "38.1N") is null. */
function degrees(text: string): number | null {
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(text.trim()) ? Number(text) : null;
}

/** A trip's start point and start date: one line that says what's set, and the panel that changes it. */
@Component({
  selector: 'app-trip-start',
  imports: [DatePipe, FormsModule],
  templateUrl: './trip-start.component.html',
  styles: `
    :host {
      flex: none;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .summary,
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .summary-text {
      min-width: 0;
      font-size: 14px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .use-location {
      align-self: flex-start;
    }
  `,
})
export class TripStartComponent {
  private readonly geolocation = inject(GeolocationService);
  private readonly tripsService = inject(TripsService);
  private readonly toggle = viewChild.required<ElementRef<HTMLButtonElement>>('toggle');

  readonly trip = input.required<Trip>();
  /** What was saved, once it is. */
  readonly changed = output<TripStartChange>();
  /** A save that moves or clears the start point, as it begins. It settles when the save ends, and never rejects. */
  readonly moving = output<Promise<void>>();

  protected readonly open = signal(false);
  protected readonly lat = signal('');
  protected readonly lng = signal('');
  protected readonly label = signal('');
  protected readonly date = signal('');
  protected readonly locating = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected openPanel(): void {
    const { start, startsOn } = this.trip();
    this.showStart(start);
    this.date.set(startsOn ?? '');
    this.error.set('');
    this.open.set(true);
  }

  protected closePanel(): void {
    this.open.set(false);
    this.toggle().nativeElement.focus();
  }

  private showStart(start: TripStart | null): void {
    this.lat.set(start ? String(start.lat) : '');
    this.lng.set(start ? String(start.lng) : '');
    this.label.set(start?.label ?? '');
  }

  protected async useMyLocation(): Promise<void> {
    this.error.set('');
    this.locating.set(true);
    try {
      const { lat, lng } = await this.geolocation.getCurrentPosition();
      // 5 decimals is about a metre.
      this.lat.set(String(Number(lat.toFixed(5))));
      this.lng.set(String(Number(lng.toFixed(5))));
    } catch {
      this.error.set("Your browser didn't share your location. Type the coordinates instead.");
    } finally {
      this.locating.set(false);
    }
  }

  /** The start point as typed (null when it's all blank), or what's wrong with it. */
  private typedStart(): TripStart | null | string {
    const label = this.label().trim() || null;
    if (!this.lat().trim() && !this.lng().trim()) {
      return label ? 'Add the latitude and longitude, or take out the name.' : null;
    }
    const lat = degrees(this.lat());
    const lng = degrees(this.lng());
    if (lat === null || lng === null) {
      return 'Type both the latitude and the longitude as numbers, like 38.1234 and -91.5678.';
    }
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return 'Latitude goes from -90 to 90, and longitude from -180 to 180.';
    }
    if (lat === 0 && lng === 0) {
      return "0, 0 is in the ocean. Type your start point's coordinates.";
    }
    return { label, lat, lng };
  }

  protected async save(dateBox: HTMLInputElement): Promise<void> {
    const start = this.typedStart();
    if (typeof start === 'string') {
      this.error.set(start);
      return;
    }
    const startsOn = this.date() || null;
    // A half-typed date reads as blank, so the box itself has to say it's unfinished.
    if (dateBox.validity.badInput || (startsOn && (startsOn < '2000-01-01' || startsOn > '2100-12-31'))) {
      this.error.set('Pick a start date from 2000 to 2100, or leave it blank.');
      return;
    }
    if (await this.store({ start, startsOn })) {
      this.closePanel();
    }
  }

  protected async clearStart(): Promise<void> {
    if (await this.store({ start: null })) {
      this.showStart(null);
    }
  }

  private async store(change: TripStartChange): Promise<boolean> {
    this.error.set('');
    this.saving.set(true);
    try {
      const { id, start } = this.trip();
      const save = this.tripsService.setStart(id, change);
      if (change.start !== undefined && (change.start?.lat !== start?.lat || change.start?.lng !== start?.lng)) {
        this.moving.emit(save.catch(() => undefined));
      }
      await save;
      this.changed.emit(change);
      return true;
    } catch {
      this.error.set("Couldn't save — try again.");
      return false;
    } finally {
      this.saving.set(false);
    }
  }
}

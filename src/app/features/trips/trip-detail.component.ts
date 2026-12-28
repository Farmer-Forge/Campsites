import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Campground } from '../../core/models/campground.model';
import { Trip, TripStartChange, TripStop } from '../../core/models/trip.model';
import { CampgroundsService } from '../../core/services/campgrounds.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { TripsService } from '../../core/services/trips.service';
import { CampgroundDetailPanelComponent } from '../../shared/ui/campground-detail-panel/campground-detail-panel.component';
import { CampgroundMapComponent } from '../../shared/ui/campground-map/campground-map.component';
import { MapSizeService } from '../../core/services/map-size.service';
import { arrivalDates, TripLink, tripLinks } from '../../core/util/trip-links';
import { TripStartComponent } from './trip-start.component';

@Component({
  selector: 'app-trip-detail',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    CampgroundMapComponent,
    CampgroundDetailPanelComponent,
    TripStartComponent,
  ],
  templateUrl: './trip-detail.component.html',
  styles: `
    :host {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    .back-link {
      align-self: flex-start;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--rt-teal);
      text-decoration: none;
    }
    .trip-header {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .rename-row {
      display: flex;
      gap: 8px;
    }
    .rename-row .rt-input {
      flex: 1;
      font-size: 18px;
      padding: 8px 14px;
    }
    .meta-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .meta {
      font-size: 14px;
      font-weight: 600;
      margin-right: auto;
    }
    .stop-card {
      flex: none;
      border: 2px solid var(--rt-ink);
      border-radius: 14px;
      background: var(--rt-card);
      box-shadow: 3px 3px 0 var(--rt-ink);
    }
    .stop-card.is-open {
      background: var(--rt-cream);
    }
    .card-main {
      display: flex;
      gap: 14px;
      align-items: center;
      padding: 12px 14px;
      cursor: pointer;
    }
    .stop-badge {
      width: 58px;
      height: 58px;
      flex: none;
      box-sizing: border-box;
      border-radius: 50%;
      background: var(--rt-cherry);
      color: var(--rt-cream);
      border: 2px solid var(--rt-ink);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      line-height: 1;
      gap: 2px;
    }
    .badge-top {
      font-family: var(--rt-display);
      font-size: 17px;
    }
    .badge-sub {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.1em;
    }
    .card-text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .campground-name-link {
      font-weight: 700;
      font-size: 17px;
      line-height: 1.3;
    }
    .tags {
      display: flex;
      gap: 6px;
    }
    .stay {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
      align-items: center;
      padding: 0 14px 12px 86px;
      font-size: 14px;
      font-weight: 600;
    }
    .nights {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .nights .rt-input {
      width: 72px;
    }
    .google {
      flex: none;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .reorder {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .reorder button {
      width: 30px;
      height: 24px;
      padding: 0;
      border: 2px solid var(--rt-ink);
      border-radius: 6px;
      background: var(--rt-cream);
      color: var(--rt-ink);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .reorder button:disabled {
      opacity: 0.3;
      cursor: default;
    }
    .detail {
      padding: 2px 14px 16px 86px;
    }
    .add-stop {
      display: flex;
      gap: 8px;
      padding-top: 14px;
      border-top: 2px dashed var(--rt-ink);
    }
    .add-stop .rt-input {
      flex: 1;
    }
    @media (max-width: 900px) {
      :host {
        flex: none;
      }
      .detail,
      .stay {
        padding-left: 14px;
      }
    }
  `,
})
export class TripDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tripsService = inject(TripsService);
  private readonly favoritesService = inject(FavoritesService);
  private readonly campgroundsService = inject(CampgroundsService);
  protected readonly mapSize = inject(MapSizeService);

  protected readonly trip = signal<Trip | null>(null);
  protected readonly stops = signal<TripStop[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly favorites = signal<Campground[]>([]);
  protected readonly openStopId = signal<string | null>(null);
  protected readonly renaming = signal(false);
  protected readonly nameDraft = signal('');
  protected readonly confirmingDelete = signal(false);
  protected readonly deleting = signal(false);
  protected readonly error = signal('');
  protected readonly addChoice = signal('');

  protected readonly campgrounds = computed(() => this.stops().map((s) => s.campground));
  protected readonly selectedCampgroundId = computed(
    () => this.stops().find((s) => s.stopId === this.openStopId())?.campground.id ?? null,
  );
  protected readonly google = computed(() =>
    tripLinks(
      this.trip()?.start ?? null,
      this.stops().map(({ campground: c }, i) => ({ number: i + 1, name: c.name, lat: c.lat, lng: c.lng })),
    ),
  );
  protected readonly leftOut = computed(() =>
    this.google()
      .leftOut.map((s) => `${s.name} (stop ${s.number})`)
      .join(', '),
  );
  protected readonly arrivals = computed(() =>
    arrivalDates(
      this.trip()?.startsOn ?? null,
      this.stops().map((s) => s.nights),
    ),
  );
  protected readonly nightsError = signal<{ stopId: string; message: string } | null>(null);
  /** The nights the database holds, for each stop being saved. */
  private readonly savedNights = new Map<string, number>();
  protected readonly addable = computed(() => {
    const inTrip = new Set(this.stops().map((s) => s.campground.id));
    return this.favorites().filter((c) => !inTrip.has(c.id) && !c.retired);
  });

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    this.loading.set(true);
    this.loadError.set(false);
    this.trip.set(null);
    if (!id) {
      this.loading.set(false);
      return;
    }
    try {
      const [trip, stops] = await Promise.all([this.tripsService.getTrip(id), this.tripsService.getTripStops(id)]);
      this.trip.set(trip);
      this.stops.set(stops);
    } catch {
      this.loadError.set(true);
      this.loading.set(false);
      return;
    }
    this.loading.set(false);
    if (!this.trip()) {
      return;
    }
    try {
      await this.favoritesService.loadFavoriteIds();
      this.favorites.set(await this.campgroundsService.getByIds([...this.favoritesService.favoriteIds()]));
    } catch {
      this.favorites.set([]);
    }
  }

  private async reloadStops(): Promise<void> {
    const trip = this.trip();
    if (trip) {
      const stops = await this.tripsService.getTripStops(trip.id);
      // Nights still being saved stay as typed: the rows just read may be older.
      this.stops.set(
        stops.map((s) => (this.savedNights.has(s.stopId) ? { ...s, nights: this.nightsOf(s.stopId) ?? s.nights } : s)),
      );
    }
  }

  protected applyStart(change: TripStartChange): void {
    this.trip.update((t) => t && { ...t, ...change });
  }

  protected linkLabel({ from, to }: TripLink): string {
    return from === to ? `Stop ${from}` : `Stops ${from}–${to}`;
  }

  private nightsOf(stopId: string): number | undefined {
    return this.stops().find((s) => s.stopId === stopId)?.nights;
  }

  private showNights(stopId: string, nights: number): void {
    this.stops.update((stops) => stops.map((s) => (s.stopId === stopId ? { ...s, nights } : s)));
  }

  protected async setNights({ stopId, nights: before }: TripStop, box: HTMLInputElement): Promise<void> {
    const trip = this.trip();
    const nights = box.value.trim() ? Number(box.value) : NaN;
    if (!trip || !Number.isInteger(nights) || nights < 0 || nights > 60) {
      box.value = String(before);
      this.nightsError.set({ stopId, message: 'Nights can be 0 to 60.' });
      return;
    }
    this.nightsError.set(null);
    this.showNights(stopId, nights);
    if (this.savedNights.has(stopId)) {
      return; // The save already running sends this number next.
    }
    this.savedNights.set(stopId, before);
    try {
      let next = this.nightsOf(stopId);
      while (next !== undefined && next !== this.savedNights.get(stopId)) {
        await this.tripsService.setNights(trip.id, stopId, next);
        this.savedNights.set(stopId, next);
        next = this.nightsOf(stopId);
      }
    } catch {
      this.showNights(stopId, this.savedNights.get(stopId) ?? before);
      this.nightsError.set({ stopId, message: "Couldn't save the nights — try again." });
    } finally {
      this.savedNights.delete(stopId);
    }
  }

  protected startRename(): void {
    this.nameDraft.set(this.trip()?.name ?? '');
    this.error.set('');
    this.renaming.set(true);
  }

  protected async saveRename(): Promise<void> {
    const trip = this.trip();
    const name = this.nameDraft().trim();
    if (!trip || !name) {
      return;
    }
    this.error.set('');
    try {
      await this.tripsService.renameTrip(trip.id, name);
      this.trip.update((t) => t && { ...t, name });
      this.renaming.set(false);
    } catch {
      this.error.set("Couldn't rename this trip — try again.");
    }
  }

  protected async deleteTrip(): Promise<void> {
    const trip = this.trip();
    if (!trip) {
      return;
    }
    this.deleting.set(true);
    this.error.set('');
    try {
      await this.tripsService.deleteTrip(trip.id);
      await this.router.navigate(['/trips']);
    } catch {
      this.error.set("Couldn't delete this trip — try again.");
    } finally {
      this.deleting.set(false);
    }
  }

  protected async move(index: number, delta: number): Promise<void> {
    const trip = this.trip();
    const target = index + delta;
    const before = this.stops();
    if (!trip || target < 0 || target >= before.length) {
      return;
    }
    const next = [...before];
    [next[index], next[target]] = [next[target], next[index]];
    this.stops.set(next);
    this.error.set('');
    try {
      await this.tripsService.reorderStops(
        trip.id,
        next.map((s) => s.stopId),
      );
    } catch {
      this.error.set("Couldn't reorder stops — try again.");
      try {
        await this.reloadStops();
      } catch {
        this.stops.set(before);
      }
    }
  }

  protected async remove(stopId: string): Promise<void> {
    const trip = this.trip();
    if (!trip) {
      return;
    }
    this.error.set('');
    try {
      await this.tripsService.removeStop(trip.id, stopId);
      this.stops.update((s) => s.filter((x) => x.stopId !== stopId));
    } catch {
      this.error.set("Couldn't remove that stop — try again.");
    }
  }

  protected async addStop(): Promise<void> {
    const trip = this.trip();
    const campgroundId = this.addChoice();
    if (!trip || !campgroundId) {
      return;
    }
    this.error.set('');
    try {
      await this.tripsService.addStop(trip.id, campgroundId);
      this.addChoice.set('');
      await this.reloadStops();
    } catch {
      this.error.set("Couldn't add that stop — try again.");
    }
  }

  protected toggleOpen(stopId: string): void {
    this.openStopId.update((id) => (id === stopId ? null : stopId));
  }
}

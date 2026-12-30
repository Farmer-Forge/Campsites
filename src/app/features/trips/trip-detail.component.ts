import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Campground, hasLocation } from '../../core/models/campground.model';
import { Trip, TripStartChange, TripStop } from '../../core/models/trip.model';
import { CampgroundsService } from '../../core/services/campgrounds.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { TripRouteService } from '../../core/services/trip-route.service';
import { TripsService } from '../../core/services/trips.service';
import { CampgroundDetailPanelComponent } from '../../shared/ui/campground-detail-panel/campground-detail-panel.component';
import { CampgroundMapComponent, RouteLine } from '../../shared/ui/campground-map/campground-map.component';
import { MapSizeService } from '../../core/services/map-size.service';
import { arrivalDates, TripLink, tripLinks } from '../../core/util/trip-links';
import { driveText, legLabels, routeFits, RouteStop, TripRoute } from '../../core/util/trip-route';
import { TripStartComponent } from './trip-start.component';

/** How long to wait after a change before asking for a new route, so a run of changes asks once. */
const SETTLE_MS = 1000;
/** Another tab is already working the route out: how often to ask again, and for how long. */
const RETRY_MS = 2000;
const GIVE_UP_MS = 15_000;
const MAX_RELOADS = 3;

const ROUTE_FAILED = "Couldn't work out the driving route right now.";
const ROUTE_MESSAGES = {
  no_route: '',
  too_many_stops: 'This trip has too many stops for a driving route. The limit is 50, counting the start.',
  limit_reached: "You've reached today's limit for new driving routes. Try again tomorrow.",
};

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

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
    .drive {
      flex: none;
      padding: 0 14px;
      font-weight: 600;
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
export class TripDetailComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tripsService = inject(TripsService);
  private readonly tripRouteService = inject(TripRouteService);
  private readonly favoritesService = inject(FavoritesService);
  private readonly campgroundsService = inject(CampgroundsService);
  protected readonly mapSize = inject(MapSizeService);
  protected readonly hasLocation = hasLocation;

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
  /** The driving route for the stops as they are now. Null while it's being worked out, and when there isn't one. */
  protected readonly drivingRoute = signal<TripRoute | null>(null);
  protected readonly routeMessage = signal('');
  protected readonly routeLine = computed<RouteLine | null>(() => {
    const route = this.drivingRoute();
    return route && { points: route.line.map(([lng, lat]) => [lat, lng]), fromStartArea: route.fromStartArea };
  });
  protected readonly routeTotal = computed(() => {
    const route = this.drivingRoute();
    return route && `${route.fromStartArea ? 'About ' : ''}${driveText(route.metres, route.seconds)} of driving`;
  });
  protected readonly drives = computed(() => {
    const route = this.drivingRoute();
    return route ? legLabels(route, this.routeStops()) : new Map<string, string>();
  });
  private readonly routeStops = computed<RouteStop[]>(() =>
    this.stops().map(({ stopId, campground: c }) => ({ stopId, name: c.name, placed: hasLocation(c) })),
  );
  /** Goes up whenever the route on the page stops being right, so an answer to an earlier question is ignored. */
  private routeTurn = 0;
  private routeTimer: ReturnType<typeof setTimeout> | undefined;
  private savesUnderWay = 0;
  private left = false;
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

  ngOnDestroy(): void {
    this.left = true;
    this.dropRoute();
  }

  protected async load(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    this.dropRoute();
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
    void this.askRoute(this.routeTurn);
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
      this.showStops(await this.tripsService.getTripStops(trip.id));
    }
  }

  private showStops(stops: TripStop[]): void {
    // Nights still being saved stay as typed: the rows just read may be older.
    this.stops.set(
      stops.map((s) => (this.savedNights.has(s.stopId) ? { ...s, nights: this.nightsOf(s.stopId) ?? s.nights } : s)),
    );
  }

  protected applyStart(change: TripStartChange): void {
    this.trip.update((t) => t && { ...t, ...change });
  }

  /** The start point is being moved or cleared. */
  protected startMoving(save: Promise<void>): void {
    void this.changingRoute(() => save);
  }

  /** Takes the route off the page and off the map: it's no longer this trip's, or may soon not be. */
  private dropRoute(): void {
    this.routeTurn++;
    clearTimeout(this.routeTimer);
    this.drivingRoute.set(null);
    this.routeMessage.set('');
  }

  private askRouteSoon(): void {
    clearTimeout(this.routeTimer);
    // While something is still being saved, that save asks when it ends.
    if (!this.savesUnderWay) {
      const turn = this.routeTurn;
      this.routeTimer = setTimeout(() => void this.askRoute(turn), SETTLE_MS);
    }
  }

  /** Runs a change to the stops or the start point. The old route goes at once, and a new one is asked for once every change is saved. */
  private async changingRoute(change: () => Promise<void>): Promise<void> {
    this.dropRoute();
    this.savesUnderWay++;
    try {
      await change();
    } finally {
      this.savesUnderWay--;
      this.askRouteSoon();
    }
  }

  /** Asks for the route and shows it, unless the trip changes first. The rest of the page never waits for it. */
  private async askRoute(turn: number): Promise<void> {
    const trip = this.trip();
    // A load or a save can end after the page is left: nothing is asked for then.
    if (!trip || this.left || turn !== this.routeTurn) {
      return;
    }
    const giveUpAt = Date.now() + GIVE_UP_MS;
    let reloads = 0;
    for (;;) {
      const answer = await this.tripRouteService.getRoute(trip.id);
      if (turn !== this.routeTurn) {
        return;
      }
      if (answer.status === 'ok' && routeFits(answer, this.routeStops(), !!this.trip()?.start)) {
        this.drivingRoute.set(answer);
        return;
      }
      if (answer.status === 'in_progress' && Date.now() + RETRY_MS <= giveUpAt) {
        await wait(RETRY_MS);
      } else if ((answer.status === 'out_of_date' || answer.status === 'ok') && reloads < MAX_RELOADS) {
        // The trip was changed somewhere else, in another tab for example.
        reloads++;
        try {
          const [latest, stops] = await Promise.all([
            this.tripsService.getTrip(trip.id),
            this.tripsService.getTripStops(trip.id),
          ]);
          if (turn === this.routeTurn && latest) {
            this.applyLatest(latest, stops);
          }
        } catch {
          // Ask again with what's on the page; the tries run out if it doesn't fit.
        }
      } else {
        this.routeMessage.set(
          answer.status in ROUTE_MESSAGES ? ROUTE_MESSAGES[answer.status as keyof typeof ROUTE_MESSAGES] : ROUTE_FAILED,
        );
        return;
      }
      if (turn !== this.routeTurn) {
        return;
      }
    }
  }

  private applyLatest({ start }: Trip, stops: TripStop[]): void {
    this.trip.update((t) => t && { ...t, start });
    this.showStops(stops);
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
    await this.changingRoute(async () => {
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
    });
  }

  protected async remove(stopId: string): Promise<void> {
    const trip = this.trip();
    if (!trip) {
      return;
    }
    await this.changingRoute(async () => {
      this.error.set('');
      try {
        await this.tripsService.removeStop(trip.id, stopId);
        this.stops.update((s) => s.filter((x) => x.stopId !== stopId));
      } catch {
        this.error.set("Couldn't remove that stop — try again.");
      }
    });
  }

  protected async addStop(): Promise<void> {
    const trip = this.trip();
    const campgroundId = this.addChoice();
    if (!trip || !campgroundId) {
      return;
    }
    await this.changingRoute(async () => {
      this.error.set('');
      try {
        await this.tripsService.addStop(trip.id, campgroundId);
        this.addChoice.set('');
        await this.reloadStops();
      } catch {
        this.error.set("Couldn't add that stop — try again.");
      }
    });
  }

  protected toggleOpen(stopId: string): void {
    this.openStopId.update((id) => (id === stopId ? null : stopId));
  }
}

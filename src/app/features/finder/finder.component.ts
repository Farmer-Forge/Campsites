import { Component, computed, inject, OnInit, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MultiSelect } from 'primeng/multiselect';
import { Campground, hasLocation } from '../../core/models/campground.model';
import { CampgroundsService, Coordinates, NameMatch } from '../../core/services/campgrounds.service';
import { FinderStateService } from '../../core/services/finder-state.service';
import { GeolocationService, LocationDeniedError } from '../../core/services/geolocation.service';
import { HomeIntroComponent } from './home-intro.component';
import { NameSearchComponent } from './name-search.component';
import { SuggestDialogComponent } from './suggest-dialog.component';
import { STATE_BY_CODE, UsState } from '../../core/us-states';
import { CampgroundMapComponent } from '../../shared/ui/campground-map/campground-map.component';
import { CampgroundTableComponent } from '../../shared/ui/campground-table/campground-table.component';
import { MapSizeService } from '../../core/services/map-size.service';
import { SavedFilter } from '../../core/models/saved-filter.model';
import { SavedFiltersService } from '../../core/services/saved-filters.service';
import { SupabaseService } from '../../core/services/supabase.service';

const METERS_PER_MILE = 1609.34;
const SHOW_ALL_METERS = 20038000;
const AGENCIES = ['NPS', 'USFS', 'BLM', 'USACE', 'FWS', 'STATE'];
const AGENCIES_VERSION = 2;
const RADIUS_CHOICES: (number | null)[] = [null, 25, 50, 100, 250];
/** MILES FROM ME starts at 250 (Shawn, 2026-12-18: "All" loaded every campground first, which got slow). */
const DEFAULT_RADIUS = 250;
const REGIONS: Record<string, string[]> = {
  Northeast: ['CT', 'ME', 'MA', 'NH', 'RI', 'VT', 'NJ', 'NY', 'PA'],
  Midwest: ['IL', 'IN', 'IA', 'KS', 'MI', 'MN', 'MO', 'NE', 'ND', 'OH', 'SD', 'WI'],
  South: ['AL', 'AR', 'DE', 'FL', 'GA', 'KY', 'LA', 'MD', 'MS', 'NC', 'OK', 'SC', 'TN', 'TX', 'VA', 'WV', 'DC'],
  West: ['AK', 'AZ', 'CA', 'CO', 'HI', 'ID', 'MT', 'NV', 'NM', 'OR', 'UT', 'WA', 'WY'],
};
const ALL_STATES = Object.values(REGIONS).flat();
const WHERE_OPTIONS = Object.entries(REGIONS).map(([region, states]) => ({
  label: region,
  value: region,
  items: states.map((s) => ({ label: s, value: s })),
}));
const PARK_LABEL_MAX = 30;
/** The Park filter's "Not in a national park": campgrounds with no park code (spec 3, change #15). */
const NO_PARK = '';
const NO_PARK_LABEL = 'Not in a national park';

/** The message for a failed save (spec 3, change #15). */
function saveErrorText(err: unknown, name: string): string {
  const e = (err ?? {}) as { code?: string; hint?: string };
  if (e.code === '23505') return `You already have a saved filter called “${name}”.`;
  if (e.hint === 'saved_filters_limit') return 'You can keep up to 20 saved filters.';
  return "Couldn't save. Try again.";
}

@Component({
  selector: 'app-finder',
  imports: [
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    MultiSelect,
    CampgroundMapComponent,
    CampgroundTableComponent,
    HomeIntroComponent,
    NameSearchComponent,
    SuggestDialogComponent,
  ],
  templateUrl: './finder.component.html',
  styleUrl: './finder.component.scss',
})
export class FinderComponent implements OnInit {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly campgroundsService = inject(CampgroundsService);
  private readonly geolocation = inject(GeolocationService);
  private readonly finderState = inject(FinderStateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly mapSize = inject(MapSizeService);
  protected readonly supabase = inject(SupabaseService);
  protected readonly savedFilters = inject(SavedFiltersService);

  protected readonly agencies = AGENCIES;
  protected readonly radiusChoices = RADIUS_CHOICES;
  protected readonly whereOptions = WHERE_OPTIONS;
  protected readonly noPark = NO_PARK;

  protected readonly selectedAgencies = signal<string[]>([...AGENCIES]);
  protected readonly selectedStates = signal<string[]>([...ALL_STATES]);
  protected readonly selectedParks = signal<string[]>([]);
  protected readonly parkCodes = signal<string[]>([]);
  protected readonly parkNames = signal<Record<string, string>>({});
  protected readonly nearMeEnabled = signal(true);
  protected readonly radiusMiles = signal(DEFAULT_RADIUS);

  protected readonly results = signal<Campground[]>([]);
  protected readonly searchLocation = signal<Coordinates | null>(null);
  protected readonly selected = signal<Campground | null>(null);
  protected readonly openPickerFor = signal<string | null>(null);

  protected readonly loading = signal(true);
  protected readonly updating = signal(false);
  protected readonly pageError = signal<string | null>(null);
  protected readonly deviceError = signal<string | null>(null);
  /** The name of a campground the person picked by name that their filters leave out of the list. */
  protected readonly hiddenPick = signal<string | null>(null);
  /** What the Suggest a campground dialog starts with; null while it's closed. */
  protected readonly suggesting = signal<{ name: string; pin: Coordinates | null } | null>(null);
  protected readonly locationBlocked = signal(false);
  /** The last location request was denied: its message is a prompt, not an error (design 2026-11-30, §5.5). */
  protected readonly locationDenied = signal(false);
  protected readonly manualOpen = signal(false);
  protected readonly manualLat = signal<number | null>(null);
  protected readonly manualLng = signal<number | null>(null);

  protected readonly savedOpen = signal(false);
  protected readonly savingName = signal<string | null>(null);
  protected readonly savedError = signal<string | null>(null);
  protected readonly saveBusy = signal(false);
  /** True only while the results of a search a saved filter started are shown: the map fits them. */
  protected readonly fitResults = signal(false);
  /** Set by applySaved; the next search consumes it when its results arrive. */
  private pendingFit = false;
  private parksLoaded: Promise<void> = Promise.resolve();

  private loaded = false;
  private requestId = 0;

  protected readonly allParksSelected = computed(
    () => this.parkCodes().length === 0 || this.selectedParks().length === this.parkCodes().length + 1,
  );
  protected readonly parkOptions = computed(() => {
    const names = this.parkNames();
    const sorted = this.parkCodes()
      .map((code) => {
        const name = names[code] ?? code;
        const label = name.length > PARK_LABEL_MAX ? `${name.slice(0, PARK_LABEL_MAX)}…` : name;
        return { label, value: code, sortKey: name };
      })
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    return [{ label: NO_PARK_LABEL, value: NO_PARK, sortKey: '' }, ...sorted];
  });
  protected readonly whereLabel = computed(() =>
    this.selectedStates().length === ALL_STATES.length ? 'All states' : '{0} states',
  );
  protected readonly parkLabel = computed(() => {
    if (this.allParksSelected()) return 'All parks';
    const parks = this.selectedParks().filter((c) => c !== NO_PARK).length;
    const count = `${parks} ${parks === 1 ? 'park' : 'parks'}`;
    if (!this.selectedParks().includes(NO_PARK)) return count;
    return parks === 0 ? 'Not in a park' : `${count} + not in a park`;
  });
  protected readonly atStartingFilters = computed(
    () =>
      this.selectedAgencies().length === AGENCIES.length &&
      this.selectedStates().length === ALL_STATES.length &&
      this.allParksSelected() &&
      this.nearMeEnabled() &&
      this.radiusMiles() === DEFAULT_RADIUS,
  );

  ngOnInit(): void {
    // Prerendering (no browser): no location, storage or data; the page is drawn in its loading state.
    if (!this.isBrowser) return;
    // ?state (a state page's "Open <state> in the finder") and ?campground (an added Suggestion's "See it in
    // the finder") leave the address once read, valid or not, so a reload or a later filter change isn't
    // pulled back to them.
    const stateParam = this.route.snapshot.queryParamMap.get('state');
    const campgroundParam = this.route.snapshot.queryParamMap.get('campground');
    if (stateParam !== null || campgroundParam !== null) {
      void this.router.navigate([], {
        queryParams: { state: null, campground: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
    const linked = STATE_BY_CODE.get(stateParam?.toUpperCase() ?? '');
    if (linked && ALL_STATES.includes(linked.code)) {
      this.openState(linked);
      return;
    }
    const saved = this.finderState.snapshot();
    if (!saved) {
      this.parksLoaded = this.loadParks(null);
      void this.startAt(campgroundParam);
      return;
    }
    // A snapshot from before the STATE chip has no agenciesVersion: turn STATE on for it.
    const savedAgencies =
      saved.agenciesVersion === AGENCIES_VERSION ? saved.agencies : [...saved.agencies, 'STATE'];
    this.selectedAgencies.set(AGENCIES.filter((a) => savedAgencies.includes(a)));
    this.selectedStates.set(ALL_STATES.filter((s) => saved.states.includes(s)));
    this.nearMeEnabled.set(saved.nearMeEnabled);
    if (RADIUS_CHOICES.includes(saved.radiusMiles)) {
      this.radiusMiles.set(saved.radiusMiles);
    }
    this.parksLoaded = this.loadParks(saved.parks);
    void this.parksLoaded.then(() => this.startAt(campgroundParam, saved.location));
  }

  /** The first search: at a linked campground, as if it were picked by name, else at the location given. */
  private async startAt(campgroundId: string | null, location?: Coordinates): Promise<void> {
    if (campgroundId) {
      const id = this.requestId;
      const [found] = await this.campgroundsService.getByIds([campgroundId]).catch((): Campground[] => []);
      if (id !== this.requestId) return;
      if (found && hasLocation(found) && !found.retired) return this.namePicked(found);
    }
    return this.loadNearest(location);
  }

  /**
   * "Open <state> in the finder" (design 2026-11-30, §5.6; Shawn, 2026-12-06): every campground in that
   * state, at any distance, with the map fitted to them. A visitor who already allows location searches
   * from where they are; anyone else from the middle of the state, so no location prompt appears and the
   * state's middle never stands in for a known location. Filters remembered from an earlier visit don't apply.
   */
  private openState(state: UsState): void {
    this.selectedStates.set([state.code]);
    this.nearMeEnabled.set(false);
    this.pendingFit = true;
    this.parksLoaded = this.loadParks(null);
    void this.geolocation
      .checkPermissionState()
      .then((permission) => this.loadNearest(permission === 'granted' ? undefined : state.center));
  }

  private async loadParks(saved: string[] | null): Promise<void> {
    try {
      const [codes, names] = await Promise.all([
        this.campgroundsService.getParkCodes(),
        this.campgroundsService.getParkNames().catch((): Record<string, string> => ({})),
      ]);
      this.parkNames.set(names);
      this.parkCodes.set(codes);
      const all = [NO_PARK, ...codes];
      this.selectedParks.set(saved ? all.filter((c) => saved.includes(c)) : all);
    } catch {
      // No park codes: the Park filter stays hidden.
    }
  }

  protected async loadNearest(coords?: Coordinates): Promise<void> {
    const id = ++this.requestId;
    // Only the search a saved filter started fits the map, and only once its results arrive.
    const fit = this.pendingFit;
    this.pendingFit = false;
    if (this.loaded) {
      this.updating.set(true);
    } else {
      this.loading.set(true);
    }
    this.pageError.set(null);
    this.hiddenPick.set(null);
    this.locationDenied.set(false);
    this.deviceError.set(null);
    if (!coords) {
      this.locationBlocked.set(false);
    }

    let location: Coordinates;
    try {
      location = coords ?? (await this.geolocation.getCurrentPosition());
    } catch (err) {
      if (id !== this.requestId) return;
      const blocked = (await this.geolocation.checkPermissionState()) === 'denied';
      if (id !== this.requestId) return;
      this.locationBlocked.set(blocked);
      this.locationDenied.set(err instanceof LocationDeniedError);
      const message = err instanceof Error ? err.message : 'Unable to determine your location.';
      if (this.searchLocation()) {
        this.deviceError.set(message);
      } else {
        this.pageError.set(message);
      }
      this.loading.set(false);
      this.updating.set(false);
      return;
    }

    try {
      const campgrounds = await this.campgroundsService.getNearest(
        location,
        this.selectedAgencies(),
        this.nearMeEnabled() ? this.radiusMiles() * METERS_PER_MILE : SHOW_ALL_METERS,
        this.selectedStates().length === ALL_STATES.length ? undefined : this.selectedStates(),
        this.parkFilter(),
      );
      if (id !== this.requestId) return;
      this.results.set(campgrounds);
      this.fitResults.set(fit);
      const current = this.searchLocation();
      if (!current || current.lat !== location.lat || current.lng !== location.lng) {
        this.searchLocation.set(location);
      }
      this.loaded = true;
      this.finderState.save({
        location,
        agencies: this.selectedAgencies(),
        states: this.selectedStates(),
        regions: Object.keys(REGIONS).filter((r) =>
          REGIONS[r].every((s) => this.selectedStates().includes(s)),
        ),
        parks: this.parkFilter() ?? null,
        nearMeEnabled: this.nearMeEnabled(),
        radiusMiles: this.radiusMiles(),
        agenciesVersion: AGENCIES_VERSION,
      });
    } catch (err) {
      if (id !== this.requestId) return;
      const message = (err as { message?: string } | null)?.message;
      this.pageError.set(message || 'Unable to load nearby campgrounds.');
    }
    this.loading.set(false);
    this.updating.set(false);
  }

  private parkFilter(): string[] | undefined {
    return this.parkCodes().length === 0 || this.allParksSelected() ? undefined : this.selectedParks();
  }

  private refresh(): void {
    const location = this.searchLocation();
    if (location) {
      void this.loadNearest(location);
    }
  }

  protected toggleAgency(agency: string): void {
    const on = this.selectedAgencies();
    this.selectedAgencies.set(AGENCIES.filter((a) => (a === agency ? !on.includes(a) : on.includes(a))));
    this.refresh();
  }

  protected onStatesChange(states: string[]): void {
    this.selectedStates.set(ALL_STATES.filter((s) => states.includes(s)));
    this.placePicked(this.selectedStates().length < ALL_STATES.length);
    this.refresh();
  }

  protected regionOn(region: string): boolean {
    return REGIONS[region].every((s) => this.selectedStates().includes(s));
  }

  protected toggleRegion(region: string): void {
    const states = REGIONS[region];
    const on = this.regionOn(region);
    this.onStatesChange(
      on
        ? this.selectedStates().filter((s) => !states.includes(s))
        : [...this.selectedStates(), ...states],
    );
  }

  protected onParksChange(parks: string[]): void {
    this.selectedParks.set([NO_PARK, ...this.parkCodes()].filter((c) => parks.includes(c)));
    this.placePicked(!this.allParksSelected());
    this.refresh();
  }

  /**
   * Picking a place turns MILES FROM ME to All (Shawn, 2026-12-18): from Minneapolis, Utah within 250 miles
   * would be empty. Only a change that leaves less than everything selected does it; a distance chosen
   * afterwards stays until the next one.
   */
  private placePicked(narrower: boolean): void {
    if (narrower) this.nearMeEnabled.set(false);
  }

  protected setRadius(miles: number | null): void {
    if (miles === null) {
      this.nearMeEnabled.set(false);
    } else {
      this.nearMeEnabled.set(true);
      this.radiusMiles.set(miles);
    }
    this.refresh();
  }

  protected resetFilters(): void {
    this.selectedAgencies.set([...AGENCIES]);
    this.selectedStates.set([...ALL_STATES]);
    this.selectedParks.set([NO_PARK, ...this.parkCodes()]);
    this.nearMeEnabled.set(true);
    this.radiusMiles.set(DEFAULT_RADIUS);
    this.refresh();
  }

  protected submitManual(): void {
    const lat = this.manualLat();
    const lng = this.manualLng();
    if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    this.manualOpen.set(false);
    void this.loadNearest({ lat, lng });
  }

  protected pickLocation(coords: Coordinates): Promise<void> {
    this.manualOpen.set(false);
    return this.loadNearest(coords);
  }

  /**
   * A campground picked from the name search: "Search from here" at its location. MILES FROM ME and the
   * filters stay as they are. If the search leaves the campground out (its agency, state or park is
   * filtered out), say so, with a way to clear the filters, instead of leaving it out silently.
   */
  protected async namePicked(match: NameMatch): Promise<void> {
    const search = this.pickLocation({ lat: match.lat, lng: match.lng });
    const id = this.requestId;
    await search;
    if (id !== this.requestId || this.pageError()) return;
    if (!this.results().some((c) => c.id === match.id)) {
      this.hiddenPick.set(match.name);
    }
  }

  /**
   * "Suggest it" from the name search's no-match state, for a signed-in visitor (a signed-out one goes
   * through /login and comes back to the Finder): the Suggest a campground dialog, the name filled in.
   */
  protected suggestRequested(name: string): void {
    this.suggesting.set({ name, pin: null });
  }

  /** "Suggest a campground here" from the map's right-click popup: the dialog, the pin filled in. */
  protected suggestHere(pin: Coordinates): void {
    if (!this.supabase.session()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: '/' } });
      return;
    }
    this.suggesting.set({ name: '', pin });
  }

  protected viewDetails(id: string): void {
    // From the big map, the list comes back so the card can open (spec 3, change #13).
    this.mapSize.reduce();
    this.selected.set(this.results().find((c) => c.id === id) ?? null);
  }

  protected addToTrip(id: string): void {
    this.viewDetails(id);
    this.openPickerFor.set(id);
  }

  protected closeSaved(toggle: HTMLElement): void {
    this.savedOpen.set(false);
    toggle.focus();
  }

  protected toggleSaved(): void {
    const open = !this.savedOpen();
    this.savedOpen.set(open);
    this.savingName.set(null);
    this.savedError.set(null);
    if (open && this.supabase.session()) {
      this.savedFilters.load().catch(() => this.savedError.set("Couldn't load your saved filters. Try again."));
    }
  }

  protected startSave(): void {
    this.savedError.set(null);
    this.savingName.set('');
  }

  protected async saveCurrent(): Promise<void> {
    const name = (this.savingName() ?? '').trim();
    if (!name || this.saveBusy()) return;
    this.savedError.set(null);
    const parks = this.parkFilter();
    if (this.selectedAgencies().length === 0) {
      this.savedError.set('Turn on at least one agency to save.');
      return;
    }
    if (this.selectedStates().length === 0 || (parks !== undefined && parks.length === 0)) {
      this.savedError.set('Choose at least one state and one park to save.');
      return;
    }
    this.saveBusy.set(true);
    try {
      await this.savedFilters.save({
        name,
        agencies: this.selectedAgencies(),
        states: this.selectedStates().length === ALL_STATES.length ? null : this.selectedStates(),
        parks: parks ?? null,
        isNearMe: this.nearMeEnabled(),
        radiusMiles: this.radiusMiles(),
      });
      this.savingName.set(null);
    } catch (err) {
      this.savedError.set(saveErrorText(err, name));
    } finally {
      this.saveBusy.set(false);
    }
  }

  protected async deleteSaved(filter: SavedFilter): Promise<void> {
    this.savedError.set(null);
    try {
      await this.savedFilters.remove(filter.id);
    } catch {
      this.savedError.set("Couldn't delete. Try again.");
    }
  }

  protected async applySaved(filter: SavedFilter): Promise<void> {
    this.savedOpen.set(false);
    // The park list may still be loading (a fresh tab): apply against the full list.
    await this.parksLoaded;
    this.selectedAgencies.set(AGENCIES.filter((a) => filter.agencies.includes(a)));
    this.selectedStates.set(filter.states ? ALL_STATES.filter((s) => filter.states!.includes(s)) : [...ALL_STATES]);
    const allParks = [NO_PARK, ...this.parkCodes()];
    this.selectedParks.set(filter.parks ? allParks.filter((c) => filter.parks!.includes(c)) : allParks);
    this.nearMeEnabled.set(filter.isNearMe);
    this.radiusMiles.set(RADIUS_CHOICES.includes(filter.radiusMiles) ? filter.radiusMiles : DEFAULT_RADIUS);
    this.pendingFit = true;
    // Before the first search has a location (a restored tab still loading, or location
    // blocked), search from the tab's saved location, else the device's.
    void this.loadNearest(this.searchLocation() ?? this.finderState.snapshot()?.location ?? undefined);
  }
}

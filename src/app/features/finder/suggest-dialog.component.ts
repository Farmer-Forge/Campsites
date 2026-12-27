import {
  AfterViewInit,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Coordinates } from '../../core/services/campgrounds.service';
import { suggestionError, SuggestionsService } from '../../core/services/suggestions.service';
import { PinMapComponent } from '../../shared/ui/pin-map/pin-map.component';

/** "Suggest a campground" (MDC design, Part C): opens as soon as it's drawn; the parent removes it on `closed`. */
@Component({
  selector: 'app-suggest-dialog',
  imports: [FormsModule, RouterLink, PinMapComponent],
  templateUrl: './suggest-dialog.component.html',
})
export class SuggestDialogComponent implements AfterViewInit {
  private readonly suggestions = inject(SuggestionsService);

  /** The name to start with (the text the name search didn't find). */
  readonly startName = input('');
  /** The pin to start with (the spot right-clicked on the map). */
  readonly startPin = input<Coordinates | null>(null);
  /** Where the map opens when there's no pin yet. */
  readonly center = input<Coordinates | null>(null);
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly doneButton = viewChild<ElementRef<HTMLButtonElement>>('done');

  protected readonly name = linkedSignal(() => this.startName().slice(0, 120));
  protected readonly lat = linkedSignal<number | null>(() => this.startPin()?.lat ?? null);
  protected readonly lng = linkedSignal<number | null>(() => this.startPin()?.lng ?? null);
  protected readonly website = signal('');
  protected readonly notes = signal('');
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly pin = computed<Coordinates | null>(() => {
    const lat = this.lat();
    const lng = this.lng();
    return lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180 ? null : { lat, lng };
  });

  constructor() {
    // The Send button is gone once it's sent: put the focus on Close.
    effect(() => this.doneButton()?.nativeElement.focus());
  }

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }

  protected movePin(to: Coordinates): void {
    this.lat.set(to.lat);
    this.lng.set(to.lng);
  }

  /** The database checks everything and says what to fix, so its sentences are shown as they are. */
  protected async send(): Promise<void> {
    if (this.sending()) return;
    this.sending.set(true);
    this.error.set(null);
    try {
      await this.suggestions.suggest({
        name: this.name(),
        lat: this.lat(),
        lng: this.lng(),
        website: this.website(),
        notes: this.notes(),
      });
      this.sent.set(true);
    } catch (err) {
      this.error.set(suggestionError(err, "Couldn't send your suggestion. Try again."));
    } finally {
      this.sending.set(false);
    }
  }
}

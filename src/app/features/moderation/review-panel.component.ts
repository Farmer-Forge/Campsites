import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Select } from 'primeng/select';
import { DuplicateHint, QueuedSuggestion } from '../../core/models/suggestion.model';
import { Coordinates } from '../../core/services/campgrounds.service';
import { isStaleReview, suggestionError, SuggestionsService } from '../../core/services/suggestions.service';
import { PinMapComponent } from '../../shared/ui/pin-map/pin-map.component';

const METERS_PER_MILE = 1609.34;
/** The agencies `approve_campground_suggestion` takes. */
const AGENCIES = [
  { value: 'NPS', label: 'NPS: National Park Service' },
  { value: 'USFS', label: 'USFS: Forest Service' },
  { value: 'BLM', label: 'BLM: Bureau of Land Management' },
  { value: 'USACE', label: 'USACE: Army Corps of Engineers' },
  { value: 'FWS', label: 'FWS: Fish & Wildlife Service' },
  { value: 'STATE', label: 'STATE: a state agency' },
];

export interface ReviewResult {
  text: string;
  isError: boolean;
}

/** One Suggestion, open for review: fix it up and approve it, or reject it with a note. */
@Component({
  selector: 'app-review-panel',
  imports: [FormsModule, RouterLink, Select, PinMapComponent],
  templateUrl: './review-panel.component.html',
  styles: `
    :host,
    .sent {
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow-wrap: anywhere;
    }
    .sent-notes {
      white-space: pre-line;
    }
    .hints {
      margin: 0;
      padding-left: 24px;
    }
    p,
    h3 {
      margin: 0;
    }
  `,
})
export class ReviewPanelComponent {
  private readonly suggestions = inject(SuggestionsService);

  readonly suggestion = input.required<QueuedSuggestion>();
  /** It's been reviewed, by this Moderator or (an error) by someone else: the queue needs loading again. */
  readonly reviewed = output<ReviewResult>();

  protected readonly agencies = AGENCIES;
  protected readonly name = linkedSignal(() => this.suggestion().name);
  protected readonly lat = linkedSignal<number | null>(() => this.suggestion().lat);
  protected readonly lng = linkedSignal<number | null>(() => this.suggestion().lng);
  protected readonly website = linkedSignal(() => this.suggestion().website ?? '');
  protected readonly description = linkedSignal(() => this.suggestion().notes ?? '');
  protected readonly agency = signal<string | null>(null);
  protected readonly rejecting = signal(false);
  protected readonly note = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly pin = computed<Coordinates | null>(() => {
    const lat = this.lat();
    const lng = this.lng();
    return lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180 ? null : { lat, lng };
  });

  protected movePin(to: Coordinates): void {
    this.lat.set(to.lat);
    this.lng.set(to.lng);
  }

  /** "STATE · MO, 0.3 miles away, name 85% alike". */
  protected hintDetail(hint: DuplicateHint): string {
    const where = hint.state ? `${hint.agency} · ${hint.state}` : hint.agency;
    const miles = (hint.distanceMeters / METERS_PER_MILE).toFixed(1);
    return `${where}, ${miles} miles away, name ${Math.round(hint.similarity * 100)}% alike`;
  }

  protected approve(): Promise<void> {
    const name = this.name().trim();
    return this.review(
      () =>
        this.suggestions.approve(this.suggestion().id, {
          name: this.name(),
          lat: this.lat(),
          lng: this.lng(),
          agency: this.agency(),
          website: this.website(),
          description: this.description(),
        }),
      `“${name}” is on the map.`,
    );
  }

  protected reject(): Promise<void> {
    return this.review(
      () => this.suggestions.reject(this.suggestion().id, this.note()),
      `“${this.suggestion().name}” wasn't added. The sender can read your note.`,
    );
  }

  private async review(action: () => Promise<void>, done: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      this.reviewed.emit({ text: done, isError: false });
    } catch (err) {
      const message = suggestionError(err, "Couldn't save your review. Try again.");
      if (isStaleReview(err)) this.reviewed.emit({ text: message, isError: true });
      else this.error.set(message);
    } finally {
      this.busy.set(false);
    }
  }
}

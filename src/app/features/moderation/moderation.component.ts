import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Select } from 'primeng/select';
import { QueuedSuggestion, STATUS_LABELS, SuggestionStatus } from '../../core/models/suggestion.model';
import { suggestionError, SuggestionsService } from '../../core/services/suggestions.service';
import { ReviewPanelComponent, ReviewResult } from './review-panel.component';

type Filter = SuggestionStatus | 'all';

/** The most rows `moderation_queue` returns. */
const QUEUE_LIMIT = 100;

/** The Moderators' queue of Suggestions (MDC design, Part C). */
@Component({
  selector: 'app-moderation',
  imports: [DatePipe, FormsModule, Select, ReviewPanelComponent],
  templateUrl: './moderation.component.html',
  styles: `
    .moderation {
      max-width: 860px;
    }
    .toolbar,
    .suggestion-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 14px;
    }
    .suggestion-head .rt-heading {
      flex: 1 1 200px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0;
    }
  `,
})
export class ModerationComponent implements OnInit {
  private readonly suggestions = inject(SuggestionsService);

  protected readonly labels = STATUS_LABELS;
  protected readonly limit = QUEUE_LIMIT;
  protected readonly filters: { label: string; value: Filter }[] = [
    { label: STATUS_LABELS.pending, value: 'pending' },
    { label: STATUS_LABELS.approved, value: 'approved' },
    { label: STATUS_LABELS.rejected, value: 'rejected' },
    { label: 'All', value: 'all' },
  ];

  protected readonly filter = signal<Filter>('pending');
  protected readonly list = signal<QueuedSuggestion[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly openId = signal<string | null>(null);
  /** What the last review did, above the list. */
  protected readonly result = signal<ReviewResult | null>(null);
  private requestId = 0;

  ngOnInit(): void {
    void this.load();
  }

  protected show(filter: Filter): void {
    this.filter.set(filter);
    this.result.set(null);
    void this.load();
  }

  protected toggle(id: string): void {
    this.openId.set(this.openId() === id ? null : id);
  }

  protected reviewed(result: ReviewResult): void {
    this.result.set(result);
    void this.load();
  }

  private async load(): Promise<void> {
    const id = ++this.requestId;
    this.openId.set(null);
    this.loading.set(true);
    this.error.set(null);
    try {
      const filter = this.filter();
      const list = await this.suggestions.queue(filter === 'all' ? null : filter);
      if (id !== this.requestId) return;
      this.list.set(list);
    } catch (err) {
      if (id !== this.requestId) return;
      this.list.set([]);
      this.error.set(suggestionError(err, "Couldn't load the suggestions. Reload the page to try again."));
    }
    this.loading.set(false);
  }
}

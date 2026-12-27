import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { STATUS_LABELS, Suggestion } from '../../core/models/suggestion.model';
import { SuggestionsService } from '../../core/services/suggestions.service';

/** The Account page's "My suggestions": what the user sent and what happened to it (MDC design, Part C). */
@Component({
  selector: 'app-my-suggestions',
  imports: [DatePipe, RouterLink],
  template: `
    <section class="rt-page-card" aria-labelledby="my-suggestions">
      <h2 class="rt-heading" id="my-suggestions">My suggestions</h2>
      @if (error()) {
        <p class="rt-error">Couldn't load your suggestions. Reload the page to try again.</p>
      } @else if (list(); as suggestions) {
        <ul class="suggestions">
          @for (s of suggestions; track s.id) {
            <li class="suggestion">
              <span class="suggestion-head">
                <strong>{{ s.name }}</strong>
                <span class="rt-tag rt-tag--outline">{{ labels[s.status] }}</span>
                <span>{{ s.createdAt | date }}</span>
              </span>
              @if (s.campgroundId) {
                <a routerLink="/" [queryParams]="{ campground: s.campgroundId }">See it in the finder</a>
              }
              @if (s.status === 'rejected') {
                <span>Moderator's note: {{ s.reviewNote }}</span>
              }
            </li>
          } @empty {
            <li>You haven't suggested a campground yet.</li>
          }
        </ul>
      } @else {
        <p class="rt-help">Loading…</p>
      }
    </section>
  `,
  styles: `
    .suggestions {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .suggestion {
      display: flex;
      flex-direction: column;
      gap: 4px;
      overflow-wrap: anywhere;
    }
    .suggestion-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
    }
  `,
})
export class MySuggestionsComponent implements OnInit {
  private readonly suggestions = inject(SuggestionsService);
  protected readonly labels = STATUS_LABELS;
  protected readonly list = signal<Suggestion[] | null>(null);
  protected readonly error = signal(false);

  async ngOnInit(): Promise<void> {
    try {
      this.list.set(await this.suggestions.mine());
    } catch {
      this.error.set(true);
    }
  }
}

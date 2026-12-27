import { Component, computed, inject, OnDestroy, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CampgroundsService, NameMatch } from '../../core/services/campgrounds.service';
import { SupabaseService } from '../../core/services/supabase.service';

const MIN_CHARS = 3;
const DEBOUNCE_MS = 250;

/** The Finder's "Find a campground by name" box and its dropdown (MDC design, Part B). */
@Component({
  selector: 'app-name-search',
  imports: [FormsModule, NgTemplateOutlet, RouterLink],
  templateUrl: './name-search.component.html',
  styleUrl: './name-search.component.scss',
})
export class NameSearchComponent implements OnDestroy {
  private readonly campgrounds = inject(CampgroundsService);
  protected readonly supabase = inject(SupabaseService);

  readonly picked = output<NameMatch>();
  /** "Suggest it" pressed by a signed-in visitor, with the text that found nothing. */
  readonly suggested = output<string>();

  protected readonly text = signal('');
  protected readonly matches = signal<NameMatch[]>([]);
  protected readonly open = signal(false);
  protected readonly searched = signal<string | null>(null);
  protected readonly failed = signal(false);
  protected readonly active = signal(-1);
  protected readonly showEmpty = computed(
    () => this.open() && !this.failed() && this.searched() !== null && this.matches().length === 0,
  );

  private timer: ReturnType<typeof setTimeout> | undefined;
  private requestId = 0;

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected onInput(value: string): void {
    this.text.set(value);
    clearTimeout(this.timer);
    const id = ++this.requestId;
    const query = value.trim();
    this.active.set(-1);
    // The rows on screen belong to the old text: drop them until this text's answer arrives.
    this.matches.set([]);
    this.searched.set(null);
    this.failed.set(false);
    this.open.set(false);
    if (query.length < MIN_CHARS) return;
    this.timer = setTimeout(() => void this.run(query, id), DEBOUNCE_MS);
  }

  private async run(query: string, id: number): Promise<void> {
    try {
      const found = await this.campgrounds.findByName(query);
      if (id !== this.requestId) return;
      this.matches.set(found);
      this.failed.set(false);
    } catch {
      if (id !== this.requestId) return;
      this.matches.set([]);
      this.failed.set(true);
    }
    this.searched.set(query);
    this.open.set(true);
  }

  protected pick(match: NameMatch): void {
    this.requestId++;
    clearTimeout(this.timer);
    this.text.set(match.name);
    this.open.set(false);
    this.active.set(-1);
    this.picked.emit(match);
  }

  protected suggest(): void {
    const name = this.searched() ?? this.text().trim();
    this.close();
    this.suggested.emit(name);
  }

  /** Closing (blur, Escape) also drops a search still on its way, so its answer can't reopen the list. */
  protected close(): void {
    clearTimeout(this.timer);
    this.requestId++;
    this.open.set(false);
    this.active.set(-1);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.matches().length;
    if (event.key === 'Escape') {
      this.close();
    } else if (event.key === 'ArrowDown' && count > 0) {
      event.preventDefault();
      this.open.set(true);
      this.activate((this.active() + 1) % count);
    } else if (event.key === 'ArrowUp' && count > 0) {
      event.preventDefault();
      this.activate((this.active() - 1 + count) % count);
    } else if (event.key === 'Enter' && this.open() && this.active() >= 0) {
      event.preventDefault();
      this.pick(this.matches()[this.active()]);
    }
  }

  private activate(index: number): void {
    this.active.set(index);
    document.getElementById(`name-search-option-${index}`)?.scrollIntoView({ block: 'nearest' });
  }

  protected detail(match: NameMatch): string {
    return match.state ? `${match.agency} · ${match.state}` : match.agency;
  }
}

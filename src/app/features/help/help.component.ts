import { afterNextRender, Component, ElementRef, inject } from '@angular/core';

/** The sections, in page order: id and question (the "Jump to a question" list). */
const SECTIONS = [
  { id: 'find', title: 'Find campgrounds near me' },
  { id: 'filters', title: 'Narrow the list' },
  { id: 'states', title: 'See every campground in a state' },
  { id: 'saved', title: 'Save my filters and use them again' },
  { id: 'map', title: 'Use the map and the list' },
  { id: 'suggest', title: "Can't find a campground?" },
  { id: 'favorites', title: 'Keep favorites' },
  { id: 'trips', title: 'Plan a trip' },
  { id: 'account', title: 'My account' },
  { id: 'no-longer-listed', title: 'What does “No longer listed” mean?' },
  { id: 'contact', title: 'Still stuck?' },
];

/** Plain-language how-tos for the app (spec 9, Help; spec 2, change #7). Words only: no screenshots. */
@Component({
  selector: 'app-help',
  templateUrl: './help.component.html',
  styleUrl: './help.component.scss',
})
export class HelpComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly sections = SECTIONS;
  protected readonly adminEmail = 'admin@Farmer-Forge.com';

  constructor() {
    // Opened as /help#saved (a shared link, a new tab): go to that section once the page is drawn.
    afterNextRender(() => {
      const id = window.location.hash.slice(1);
      if (id === 'top' || SECTIONS.some((s) => s.id === id)) this.show(id);
    });
  }

  /**
   * The page scrolls inside .app-main, not the window, so the router's fragment scrolling can't
   * move it: bring the target heading into view, give it focus (it has tabindex="-1") and put
   * its address in the bar, so copying the link points at it.
   */
  protected jump(event: Event, id: string): void {
    event.preventDefault();
    if (this.show(id)) {
      history.replaceState(history.state, '', `/help#${id}`);
    }
  }

  private show(id: string): boolean {
    const target = this.host.nativeElement.querySelector<HTMLElement>(`#${id}`);
    if (!target) return false;
    target.scrollIntoView({ block: 'start' });
    target.focus({ preventScroll: true });
    return true;
  }
}

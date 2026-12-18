import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { US_STATES } from '../../../core/us-states';

/** A link to every state's page, in alphabetical order: on the home page and at /campgrounds. */
@Component({
  selector: 'app-state-links',
  imports: [RouterLink],
  template: `
    <ul>
      @for (s of states; track s.code) {
        <li><a [routerLink]="['/campgrounds', s.slug]">{{ s.name }}</a></li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
      gap: 6px 16px;
    }
  `,
})
export class StateLinksComponent {
  protected readonly states = US_STATES;
}

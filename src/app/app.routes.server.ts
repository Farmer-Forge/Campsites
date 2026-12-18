import { RenderMode, ServerRoute } from '@angular/ssr';
import { US_STATES } from './core/us-states';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'about', renderMode: RenderMode.Prerender },
  { path: 'help', renderMode: RenderMode.Prerender },
  { path: 'campgrounds', renderMode: RenderMode.Prerender },
  {
    path: 'campgrounds/:state',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () => US_STATES.map((s) => ({ state: s.slug })),
  },
  { path: '**', renderMode: RenderMode.Client },
];

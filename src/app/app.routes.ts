import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { moderatorGuard } from './core/guards/moderator.guard';
import { PageSeo } from './core/seo';
import { STATE_BY_SLUG } from './core/us-states';
import {
  statePageResolver,
  stateSeoResolver,
  stateTitleResolver,
} from './features/state/state-pages.service';

/** The public pages' search tags (design 2026-11-30, §7). */
const HOME_SEO: PageSeo = {
  title: 'Campground Finder: Federal & State Campgrounds Near You',
  description:
    'Find public campgrounds near you on one free map: national parks, national forests, state parks, BLM and Army Corps sites in all 50 states.',
};
const ABOUT_SEO: PageSeo = {
  title: 'About Campsites · Forge Outdoors',
  description:
    'A free campground map built by one camper who got tired of checking five websites. Federal and state campgrounds, sorted by distance.',
};
const HELP_SEO: PageSeo = {
  title: 'How to Use Campsites · Forge Outdoors',
  description:
    'Find campgrounds near you, filter by agency and distance, save favorites, and plan multi-stop camping trips. Quick how-tos.',
};
const STATES_SEO: PageSeo = {
  title: 'Campgrounds by State | Campsites',
  description:
    'Pick a state to see its public campgrounds on one map: national parks, national forests, BLM land, Army Corps lakes and state lands.',
};

export const routes: Routes = [
  {
    path: '',
    data: { seo: HOME_SEO },
    loadComponent: () => import('./features/finder/finder.component').then((m) => m.FinderComponent),
  },
  {
    path: 'favorites',
    title: 'Favorites',
    loadComponent: () => import('./features/favorites/favorites.component').then((m) => m.FavoritesComponent),
    canActivate: [authGuard],
  },
  {
    path: 'trips',
    title: 'Trips',
    loadComponent: () => import('./features/trips/trips-list.component').then((m) => m.TripsListComponent),
    canActivate: [authGuard],
  },
  {
    path: 'trips/:id',
    title: 'Trip',
    loadComponent: () => import('./features/trips/trip-detail.component').then((m) => m.TripDetailComponent),
    canActivate: [authGuard],
  },
  {
    path: 'account',
    title: 'Account',
    loadComponent: () => import('./features/account/account.component').then((m) => m.AccountComponent),
    canActivate: [authGuard],
  },
  {
    path: 'admin',
    title: 'Admin',
    loadComponent: () => import('./features/admin/admin.component').then((m) => m.AdminComponent),
    canActivate: [adminGuard],
  },
  {
    path: 'moderation',
    title: 'Moderation',
    loadComponent: () => import('./features/moderation/moderation.component').then((m) => m.ModerationComponent),
    canActivate: [moderatorGuard],
  },
  {
    path: 'login',
    title: 'Sign in',
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
    canActivate: [guestGuard],
  },
  {
    path: 'signup',
    title: 'Sign up',
    loadComponent: () => import('./features/auth/signup.component').then((m) => m.SignupComponent),
    canActivate: [guestGuard],
  },
  {
    path: 'forgot-password',
    title: 'Forgot password',
    loadComponent: () => import('./features/auth/forgot-password.component').then((m) => m.ForgotPasswordComponent),
  },
  {
    path: 'reset-password',
    title: 'Reset password',
    loadComponent: () => import('./features/auth/reset-password.component').then((m) => m.ResetPasswordComponent),
  },
  {
    path: 'about',
    title: 'About Us',
    data: { seo: ABOUT_SEO },
    loadComponent: () => import('./features/about/about.component').then((m) => m.AboutComponent),
  },
  {
    path: 'help',
    title: 'Help',
    data: { seo: HELP_SEO },
    loadComponent: () => import('./features/help/help.component').then((m) => m.HelpComponent),
  },
  {
    // The list of states (design 2026-12-15), where the Finder's "Browse by state" goes.
    path: 'campgrounds',
    title: 'Campgrounds by state',
    data: { seo: STATES_SEO },
    loadComponent: () => import('./features/state/states-page.component').then((m) => m.StatesPageComponent),
  },
  {
    // A state's landing page (design 2026-11-30, §5.6); an unknown state falls through to "Page not found".
    path: 'campgrounds/:state',
    canMatch: [(_route: unknown, segments: { path: string }[]) => STATE_BY_SLUG.has(segments[1]?.path ?? '')],
    title: stateTitleResolver,
    resolve: { page: statePageResolver, seo: stateSeoResolver },
    loadComponent: () => import('./features/state/state-page.component').then((m) => m.StatePageComponent),
  },
  {
    path: '**',
    title: 'Page not found',
    loadComponent: () => import('./features/not-found/not-found.component').then((m) => m.NotFoundComponent),
  },
];

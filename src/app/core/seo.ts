/** The site's address: canonical links and share tags point here (design 2026-11-30, §5.3). */
export const SITE_URL = 'https://campsites.forgeoutdoors.app';

/** The 1200×630 share image (public/og-image.png); the real one replaces the placeholder file. */
export const SHARE_IMAGE = `${SITE_URL}/og-image.png`;

/** The name share cards show. */
export const SITE_NAME = 'Forge Outdoors · Campsites';

/**
 * A public page's search tags, as a route's `data.seo` (or a resolver of that name). The title is the
 * whole tab title. A page without one gets the brand suffix and `noindex`.
 */
export interface PageSeo {
  title: string;
  description: string;
}

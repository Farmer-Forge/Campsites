import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { PageSeo, SHARE_IMAGE, SITE_NAME, SITE_URL } from '../seo';

/** The end of every tab title (spec 2, change #6). */
export const SITE_TITLE = 'Campsites · Forge Outdoors';

/** The tags a public page gets and every other page loses (design 2026-11-30, §5.3). */
const SHARE_TAGS = ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image'];
const CARD_TAGS = ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'];

/**
 * Tab titles and search tags, on every navigation (and while prerendering).
 * - A route with `data.seo` (a public page): its title as the whole tab title, a meta description,
 *   a canonical link on SITE_URL (the path, no query), Open Graph and Twitter card tags, no robots tag.
 * - Any other route: "<route title> · Campsites · Forge Outdoors" (or just the suffix), `noindex`,
 *   and none of the tags above.
 */
@Injectable({ providedIn: 'root' })
export class BrandTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    let route = snapshot.root;
    while (route.firstChild) route = route.firstChild;
    const seo = route.data['seo'] as PageSeo | undefined;
    if (seo) {
      this.title.setTitle(seo.title);
      this.publicTags(seo, snapshot.url.split(/[?#]/)[0]);
    } else {
      const page = this.buildTitle(snapshot);
      this.title.setTitle(page ? `${page} · ${SITE_TITLE}` : SITE_TITLE);
      this.privateTags();
    }
  }

  private publicTags(seo: PageSeo, path: string): void {
    const url = SITE_URL + path;
    this.meta.removeTag('name="robots"');
    this.meta.updateTag({ name: 'description', content: seo.description });
    const share: Record<string, string> = {
      'og:type': 'website',
      'og:site_name': SITE_NAME,
      'og:title': seo.title,
      'og:description': seo.description,
      'og:url': url,
      'og:image': SHARE_IMAGE,
    };
    for (const [property, content] of Object.entries(share)) this.meta.updateTag({ property, content });
    const card: Record<string, string> = {
      'twitter:card': 'summary_large_image',
      'twitter:title': seo.title,
      'twitter:description': seo.description,
      'twitter:image': SHARE_IMAGE,
    };
    for (const [name, content] of Object.entries(card)) this.meta.updateTag({ name, content });
    this.canonical().setAttribute('href', url);
  }

  private privateTags(): void {
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
    this.meta.removeTag('name="description"');
    for (const property of SHARE_TAGS) this.meta.removeTag(`property="${property}"`);
    for (const name of CARD_TAGS) this.meta.removeTag(`name="${name}"`);
    this.document.head.querySelector('link[rel="canonical"]')?.remove();
  }

  /** The page's one <link rel="canonical">, made if it isn't there yet. */
  private canonical(): HTMLLinkElement {
    const head = this.document.head;
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    return link;
  }
}

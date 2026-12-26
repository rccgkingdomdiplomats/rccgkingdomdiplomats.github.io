import { useEffect } from 'react';
import { useChurch } from '@/app/auth';

const SITE = 'https://rccgkingdomdiplomats.github.io/';

function setMeta(attr: 'name' | 'property', key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', value);
}

/** Sets the tab title, description and social-sharing tags for the page being viewed. */
export function useSeo(title?: string, description?: string) {
  const church = useChurch();
  useEffect(() => {
    const full = title ? `${title} | ${church.name}` : `${church.name}: ${church.tagline}`;
    const desc = description || `${church.fullName}. ${church.tagline}. Service times, events, messages and ways to get involved.`;
    document.title = full;
    setMeta('name', 'description', desc);
    setMeta('property', 'og:title', full);
    setMeta('property', 'og:description', desc);
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:image', `${SITE}kd-logo.jpg`);
    setMeta('name', 'twitter:card', 'summary');
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
    link.href = SITE + (window.location.hash || '');
  }, [title, description, church.name, church.fullName, church.tagline]);
}

/**
 * Practice-wide facts shown in the header, footer, and contact section.
 *
 * TODO(content): replace every placeholder below with real details before
 * launch. The 555-01xx number is a reserved fictional range.
 */
export const SITE_INFO = {
  attorneyName: 'Jeannine Casselman',
  title: 'Public Interest Attorney',
  phone: {
    display: '(617) 555-0100',
    href: 'tel:+16175550100',
  },
  email: 'contact@example.com',
  address: {
    street: '100 Placeholder Street, Suite 000',
    city: 'Boston',
    state: 'MA',
    zip: '02108',
  },
  officeHours: 'Monday–Friday, 9:00 a.m.–5:00 p.m.',
} as const;

export interface NavItem {
  label: string;
  /** In-page section id on the home page. */
  fragment: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', fragment: 'home' },
  { label: 'About', fragment: 'about' },
  { label: 'Activism', fragment: 'activism' },
  { label: 'MLP', fragment: 'medical-legal-partnership' },
  { label: 'Leveraging AI', fragment: 'leveraging-ai' },
  { label: 'Contact', fragment: 'contact' },
];

/**
 * Spotify playlist embedded in the About section. The id is the part of the
 * playlist's share link after `/playlist/`
 * (https://open.spotify.com/playlist/<id>?si=...).
 *
 * TODO(content): replace the placeholder id with Jeannine's playlist.
 */
export const SPOTIFY_PLAYLIST = {
  id: '6dGtGFsZzRGem5neW54So0',
  title: 'What Jeannine listens to while fighting for you',
} as const;

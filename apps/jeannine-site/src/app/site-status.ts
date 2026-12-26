import { InjectionToken } from '@angular/core';

/**
 * While true, every URL shows the "Under construction" page and the header and
 * footer are hidden. The real pages stay in the code, untouched: set this to
 * false to bring the full site back.
 */
export const UNDER_CONSTRUCTION = true;

/** The same switch, injectable so specs can render either mode. */
export const SITE_UNDER_CONSTRUCTION = new InjectionToken<boolean>(
  'SITE_UNDER_CONSTRUCTION',
  { providedIn: 'root', factory: () => UNDER_CONSTRUCTION },
);

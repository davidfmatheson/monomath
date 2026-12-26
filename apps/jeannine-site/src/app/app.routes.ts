import { Route } from '@angular/router';
import { UNDER_CONSTRUCTION } from './site-status';

const siteRoutes: Route[] = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Jeannine Casselman | Public Interest Attorney in Boston, MA',
    loadComponent: () =>
      import('./home/home.page').then((m) => m.HomePageComponent),
  },
  {
    path: 'activism/:slug',
    loadComponent: () =>
      import('./activism/activism-detail.page').then(
        (m) => m.ActivismDetailPageComponent,
      ),
  },
  {
    path: '**',
    title: 'Page not found | Jeannine Casselman',
    loadComponent: () =>
      import('./not-found/not-found.page').then(
        (m) => m.NotFoundPageComponent,
      ),
  },
];

/** Every URL shows the placeholder page while the site is under construction. */
const underConstructionRoutes: Route[] = [
  {
    path: '**',
    title: 'Jeannine Casselman | Under construction',
    loadComponent: () =>
      import('./under-construction/under-construction.page').then(
        (m) => m.UnderConstructionPageComponent,
      ),
  },
];

export const appRoutes: Route[] = UNDER_CONSTRUCTION
  ? underConstructionRoutes
  : siteRoutes;

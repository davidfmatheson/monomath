import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
} from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { SITE_INFO } from '../content/site-info';

@Component({
  selector: 'app-under-construction-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      data-under-construction
      aria-labelledby="under-construction-heading"
      class="section flex min-h-screen items-center bg-gradient-to-b from-cream to-cream-dark"
    >
      <div class="container-page max-w-2xl text-center">
        <p class="eyebrow">{{ site.attorneyName }} · {{ site.title }}</p>
        <h1 id="under-construction-heading" class="mt-4 text-4xl font-bold sm:text-5xl">
          Under construction
        </h1>
        <p class="mt-6 text-lg leading-relaxed text-slate-700">
          This site is being built. Please check back soon.
        </p>
      </div>
    </section>
  `,
})
export class UnderConstructionPageComponent {
  protected readonly site = SITE_INFO;

  constructor() {
    // Keep search engines from indexing the placeholder as the site.
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex' });
    inject(DestroyRef).onDestroy(() => meta.removeTag('name="robots"'));
  }
}

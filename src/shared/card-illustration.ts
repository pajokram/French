import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

export function illustrationUrl(file?: string): string | undefined {
  if (!file || !/^[^.\\/\x00-\x1f][^\\/\x00-\x1f]*\.(svg|png)$/i.test(file)) return undefined;
  return 'illustrations/' + encodeURIComponent(file);
}

@Component({
  selector: 'card-illustration',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'shrink-0', '[class.hidden]': '!src() || failed()' },
  template: `
    @if (src(); as url) {
      <img
        class="h-full w-full object-contain"
        alt=""
        [src]="url"
        (error)="failed.set(true)"
        (load)="failed.set(false)"
      />
    }
  `,
})
export class CardIllustration {
  readonly file = input<string>();
  readonly revision = input(0);
  readonly failed = signal(false);
  readonly src = computed(() => {
    const url = illustrationUrl(this.file());
    return url && this.revision() ? url + '?v=' + this.revision() : url;
  });
}

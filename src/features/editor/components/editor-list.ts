import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';

// Keyboard selection may move to a row that has not been rendered yet.
export function revealRow(viewport: CdkVirtualScrollViewport, index: number, height: number) {
  const offset = viewport.measureScrollOffset();
  const bottom = offset + viewport.getViewportSize();
  if (index * height < offset) viewport.scrollToIndex(index);
  else if ((index + 1) * height > bottom) {
    viewport.scrollToOffset((index + 1) * height - viewport.getViewportSize());
  }
}

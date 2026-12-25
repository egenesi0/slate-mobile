// The iPhone's keyboard covers the page without resizing it, and iOS then pushes the
// whole page up to show the field, under the clock. Here the page stays where it is:
// --kb is the height the keyboard covers, and sheets and pages end above it (src/styles/ios.css).

export function followKeyboard() {
  const view = window.visualViewport;
  if (!view) return;
  const root = document.documentElement;
  let covered = 0;
  const field = () => (document.activeElement?.closest('.sheet__body, .page') ? document.activeElement : null);
  const fit = () => {
    const next = Math.max(0, Math.round(root.clientHeight - view.height));
    if (next !== covered) {
      covered = next;
      root.style.setProperty('--kb', `${covered}px`);
      // The sheet or page has just changed height: keep the field in sight inside it.
      if (covered) requestAnimationFrame(() => field()?.scrollIntoView({ block: 'nearest' }));
    }
    if ((view.offsetTop > 0 || window.scrollY > 0) && (field() || !covered)) window.scrollTo(0, 0);
  };
  view.addEventListener('resize', fit);
  view.addEventListener('scroll', fit);
}

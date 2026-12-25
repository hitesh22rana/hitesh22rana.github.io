(() => {
  const root = document.documentElement;
  const base = document.currentScript ? new URL('.', document.currentScript.src) : null;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let preference;
  try { preference = localStorage.getItem('theme'); } catch { /* Storage can be disabled. */ }
  if (preference !== 'light' && preference !== 'dark') preference = null;
  root.dataset.theme = preference || (system.matches ? 'dark' : 'light');
  root.dataset.js = 'true';
  // Hide reveal targets before first paint (see style.css); motion.js
  // takes over from here, or clears this if it cannot animate. The timeout
  // below is the failsafe if motion.js never runs.
  // No reveal at all on reload, back/forward, or a hash landing: the
  // reader is returning to a place, so content must paint in place at
  // full opacity. Hiding it to replay the fade is the blank-then-shift
  // on reload, whatever the animation does after. Fresh navigations
  // without a hash keep the reveal.
  const navType = performance.getEntriesByType?.('navigation')[0]?.type;
  const returning = navType === 'reload' || navType === 'back_forward' || location.hash;
  if (returning) root.dataset.reveal = 'skip';
  else if (!matchMedia('(prefers-reduced-motion: reduce)').matches) root.dataset.reveal = 'pending';
  // Armed now, not on DOMContentLoaded: deferred gsap/motion scripts block
  // that event, so a hung load would otherwise leave the page hidden.
  // Terminal state, not deletion: a motion.js arriving after this must not
  // hide already-visible content and replay the reveal (flash-hide-shift).
  setTimeout(() => { if (root.dataset.reveal === 'pending') root.dataset.reveal = 'expired'; }, 2000);
  // Glide same-page anchor clicks (navbar blogs link) instead of CSS
  // scroll-behavior: smooth, which also animates reload scroll
  // restoration and hash landings, scrolling the page down on reload.
  // Cross-page anchors (../#writings) keep the browser's instant landing,
  // and the skip link stays instant for keyboard users.
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest?.('a[href^="#"]');
    if (!link || link.classList.contains('skip-link')) return;
    if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let id = link.hash.slice(1);
    try { id = decodeURIComponent(id); } catch { return; }
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    // Native fragment navigation also moves focus and the sequential
    // navigation starting point; scrollIntoView alone does not, so Tab
    // would continue from the navbar instead of the destination.
    if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: 'smooth' });
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
  });

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('theme-toggle');
    const updateControls = () => {
      const icon = root.dataset.theme === 'dark' ? 'favicon-dark.svg' : 'favicon.svg';
      document.querySelector('link[rel="icon"]').setAttribute('href', base ? new URL(icon, base).href : icon);
      button.setAttribute('aria-label', `Switch to ${root.dataset.theme === 'dark' ? 'light' : 'dark'} theme`);
    };
    updateControls();
    button.hidden = false;

    // Circular theme reveal via View Transitions (as in chronoverse#304): the new
    // theme is applied inside the callback so its snapshot already shows it, and
    // a circle expands from the toggle centre over the held old page.
    let target = root.dataset.theme;
    let reveal = null;
    let request = 0;
    const clearReveal = () => {
      delete root.dataset.themeTransition;
      root.style.removeProperty('--theme-reveal-x');
      root.style.removeProperty('--theme-reveal-y');
      root.style.removeProperty('--theme-reveal-radius');
    };
    const applyTheme = (next) => {
      preference = next;
      root.dataset.theme = next;
      try { localStorage.setItem('theme', preference); } catch { /* Toggle still works without persistence. */ }
      updateControls();
    };
    button.addEventListener('click', () => {
      const next = target === 'dark' ? 'light' : 'dark';
      target = next;
      const mine = ++request;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof document.startViewTransition !== 'function') {
        try { reveal?.skipTransition(); } catch { /* Already finished. */ }
        reveal = null;
        clearReveal();
        applyTheme(next);
        return;
      }
      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 24;
      root.dataset.themeTransition = 'true';
      root.style.setProperty('--theme-reveal-x', `${x}px`);
      root.style.setProperty('--theme-reveal-y', `${y}px`);
      root.style.setProperty('--theme-reveal-radius', `${radius}px`);
      // A second click mid-reveal skips the running snapshot instead of stacking.
      try { reveal?.skipTransition(); } catch { /* Already finished. */ }
      let transition;
      try {
        transition = document.startViewTransition(() => {
          if (request !== mine) return; // Skipping does not cancel a superseded callback.
          applyTheme(next);
        });
      } catch { clearReveal(); applyTheme(next); return; }
      reveal = transition;
      transition.finished.catch(() => undefined).finally(() => {
        if (reveal === transition) reveal = null;
        if (request === mine) clearReveal();
      });
    });
    system.addEventListener('change', () => {
      if (!preference) {
        root.dataset.theme = system.matches ? 'dark' : 'light';
        target = root.dataset.theme;
        updateControls();
      }
    });
  });
})();

(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.gsap || !('IntersectionObserver' in window)) return;

  // Split a heading into masked words (screen readers keep the intact text).
  const splitWords = (el) => {
    const label = el.textContent.trim();
    const accent = el.querySelector('.accent')?.textContent || '';
    el.setAttribute('aria-label', label);
    el.innerHTML = label.split(' ').map((word, i, words) => {
      const html = accent && i === words.length - 1 && word.endsWith(accent)
        ? `${word.slice(0, -accent.length)}<span class="accent">${accent}</span>` : word;
      return `<span class="w" aria-hidden="true"><span class="wi">${html}</span></span>`;
    }).join(' ');
    return el.querySelectorAll('.wi');
  };
  const nameEl = document.getElementById('name');
  if (nameEl) splitWords(nameEl);

  // The one reveal vocabulary: words rise through masks, blocks rise and fade, icons pop.
  const RISE = { y: 28, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.08, force3D: true, clearProps: 'all' };
  const WORD = { yPercent: 115, rotation: 5, duration: 0.85, ease: 'expo.out', stagger: 0.06, force3D: true };
  const POP = { y: 14, scale: 0.6, opacity: 0, duration: 0.7, ease: 'back.out(2)', stagger: 0.07, force3D: true, clearProps: 'all' };

  // Hero entrance, once on load, tightly overlapped so it lands with the rest.
  const hero = gsap.timeline();
  hero.from('header', { y: -18, opacity: 0, duration: 0.6, ease: 'expo.out', clearProps: 'all' });
  if (nameEl) hero.from('#name .wi', { ...WORD }, 0.1);
  if (document.querySelector('.intro p')) hero.from('.intro p', { ...RISE, stagger: 0.1 }, 0.45);
  if (document.querySelector('.intro .social-links li')) hero.from('.intro .social-links li', { ...POP }, 0.85);

  // Cursor spotlight in the hero (fine pointers only); fades in on first move.
  const intro = document.querySelector('.intro');
  const spot = document.querySelector('.hero-spot');
  if (intro && spot && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    gsap.set(spot, { xPercent: -50, yPercent: -50 });
    const xTo = gsap.quickTo(spot, 'x', { duration: 0.6, ease: 'power3.out' });
    const yTo = gsap.quickTo(spot, 'y', { duration: 0.6, ease: 'power3.out' });
    intro.addEventListener('pointermove', (e) => {
      const r = intro.getBoundingClientRect();
      gsap.to(spot, { opacity: 1, duration: 0.4, overwrite: 'auto' });
      xTo(e.clientX - r.left); yTo(e.clientY - r.top);
    });
    intro.addEventListener('pointerleave', () => gsap.to(spot, { opacity: 0, duration: 0.5 }));
  }

  // Scroll reveals: one IntersectionObserver for everything. Visibility is
  // geometric, so it fires at load, on scroll, on anchor jumps and at page
  // bottom alike, unlike scroll-position triggers, which can be unreachable
  // (footer at max scroll) or already passed (in-view headings on reload).
  // Reduced-motion / no-JS never reach the hiding below, so content stays visible.
  const play = (el, delay = 0) => {
    if (el.dataset.revealed) return;
    el.dataset.revealed = 'true';
    if (el.dataset.reveal === 'word') {
      gsap.fromTo(el.querySelectorAll('.wi'),
        { yPercent: 115, rotation: 5 },
        { ...WORD, yPercent: 0, rotation: 0, delay });
    } else if (el.dataset.reveal === 'pop') {
      gsap.fromTo(el,
        { y: 14, scale: 0.6, opacity: 0 },
        { ...POP, y: 0, scale: 1, opacity: 1, delay });
    } else {
      gsap.fromTo(el,
        { y: 28, opacity: 0 },
        { ...RISE, y: 0, opacity: 1, delay });
    }
  };

  const targets = [];
  document.querySelectorAll('.section-heading h2').forEach((heading) => {
    heading.dataset.reveal = 'word';
    gsap.set(splitWords(heading), { yPercent: 115, rotation: 5 });
    targets.push(heading);
  });
  document.querySelectorAll('.projects > li, .experience > li, .company, .open-source, .more-link, .experiment-note, .blog-list > li, .post > h2, .post > figure, footer')
    .forEach((el) => { el.dataset.reveal = 'rise'; targets.push(el); });
  gsap.set('.projects > li, .experience > li, .company, .open-source, .more-link, .experiment-note, .blog-list > li, .post > h2, .post > figure, footer', { y: 28, opacity: 0 });
  document.querySelectorAll('footer .social-links li')
    .forEach((el) => { el.dataset.reveal = 'pop'; targets.push(el); });
  if (document.querySelector('footer .social-links li')) gsap.set('footer .social-links li', { y: 14, scale: 0.6, opacity: 0 });

  // Entries arriving together (load, jumps) stagger in document order.
  const io = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting)
      .sort((a, b) => (a.target.compareDocumentPosition(b.target) & 4) ? -1 : 1)
      .forEach((e, i) => { io.unobserve(e.target); play(e.target, i * 0.08); });
  }, { threshold: 0 });
  targets.forEach((el) => {
    io.observe(el);
    // Opacity (not autoAlpha) keeps below-fold targets in tab order; focusing
    // anything inside one (or the target itself) reveals it immediately.
    el.addEventListener('focusin', () => { io.unobserve(el); play(el); });
  });

  // Worker-lock diagram as a motion graphic: each claim draws in sequence,
  // A locks row 1, B skips to row 2, C finds row 3 leased. The markup ships
  // in its finished state and nothing is hidden until the figure first
  // plays, so no-JS, reduced-motion (early return above), a partly visible
  // figure and print all keep the complete diagram. Plays three cycles
  // while on screen, pauses on hover or focus, and leaving the viewport
  // restores the finished state instead of freezing mid-sequence.
  const claimFigure = document.querySelector('figure[data-motion="claim"]');
  if (claimFigure) {
    const q = (sel) => claimFigure.querySelector(sel);
    const lines = ['a', 'b', 'c'].map((k) => q(`.claim-line-${k}`));
    const armLines = () => lines.forEach((line) => {
      const len = line.getTotalLength();
      gsap.set(line, { strokeDasharray: len, strokeDashoffset: len });
    });
    const finishClaim = () => {
      lines.forEach((line) => gsap.set(line, { clearProps: 'strokeDasharray,strokeDashoffset' }));
      gsap.set(claimFigure.querySelectorAll('.claim-worker, .claim-label, .claim-status, .claim-arrow'),
        { autoAlpha: 1, clearProps: 'opacity,visibility' });
    };
    let claim = null;
    const buildClaim = () => {
      armLines();
      claim = gsap.timeline({
        paused: true, repeat: 2, repeatDelay: 1.8,
        defaults: { ease: 'power2.out' },
        onRepeat: armLines,
        onComplete: finishClaim,
      });
      claim
        .set(claimFigure.querySelectorAll('.claim-label, .claim-status, .claim-arrow'), { autoAlpha: 0 })
        .set(claimFigure.querySelectorAll('.claim-worker'), { autoAlpha: 0.35 })
        .to(q('.claim-worker-a'), { autoAlpha: 1, duration: 0.3 })
        .to(lines[0], { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, '<')
        .to([q('.claim-arrow-a'), q('.claim-label-a'), q('.claim-status-a')],
          { autoAlpha: 1, duration: 0.35, stagger: 0.12 }, '-=0.25')
        .to(q('.claim-worker-b'), { autoAlpha: 1, duration: 0.3 }, '+=0.35')
        .to(lines[1], { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, '<')
        .to([q('.claim-arrow-b'), q('.claim-label-b'), q('.claim-status-b')],
          { autoAlpha: 1, duration: 0.35, stagger: 0.12 }, '-=0.25')
        .to(q('.claim-worker-c'), { autoAlpha: 1, duration: 0.3 }, '+=0.35')
        .to(lines[2], { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, '<')
        .to([q('.claim-arrow-c'), q('.claim-label-c'), q('.claim-status-c')],
          { autoAlpha: 1, duration: 0.35, stagger: 0.12 }, '-=0.25')
        // Line C is dashed in the static diagram; dip while restoring the
        // dash pattern so the change does not pop.
        .to(lines[2], { autoAlpha: 0.25, duration: 0.15 })
        .set(lines[2], { clearProps: 'strokeDasharray,strokeDashoffset' })
        .to(lines[2], { autoAlpha: 1, duration: 0.25 })
        .to({}, { duration: 0.6 });
      return claim;
    };
    let claimVisible = false;
    let claimHover = false;
    let claimFocus = false;
    const syncClaim = () => {
      if (claimVisible && !claimHover && !claimFocus) {
        if (!claim) buildClaim();
        if (claim.time() === 0) armLines();
        claim.play();
      } else if (claim) {
        claim.pause();
      }
    };
    claimFigure.addEventListener('pointerenter', () => { claimHover = true; syncClaim(); });
    claimFigure.addEventListener('pointerleave', () => { claimHover = false; syncClaim(); });
    claimFigure.addEventListener('focusin', () => { claimFocus = true; syncClaim(); });
    claimFigure.addEventListener('focusout', () => { claimFocus = false; syncClaim(); });
    const claimIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        claimVisible = e.isIntersecting;
        if (e.isIntersecting) {
          syncClaim();
        } else if (claim) {
          claim.pause();
          claim.seek(0, false);
          finishClaim();
        }
      });
    }, { threshold: 0.35 });
    claimIO.observe(claimFigure);
  }

  // Theme toggle bounce, timed with the circular reveal in theme.js.
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    gsap.fromTo('#theme-toggle', { scale: 0.9 }, { scale: 1, duration: 0.45, ease: 'back.out(3)', clearProps: 'transform' });
  });
})();

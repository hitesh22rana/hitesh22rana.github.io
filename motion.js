(() => {
  // Reading progress bar (post pages): width follows scroll position.
  // Runs regardless of motion preferences since it only mirrors scrolling.
  const progress = document.querySelector('.reading-progress');
  if (progress) {
    let ticking = false;
    const updateProgress = () => {
      ticking = false;
      const max = document.documentElement.scrollHeight - innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
      progress.style.transform = `scaleX(${ratio})`;
    };
    addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(updateProgress); }
    }, { passive: true });
    addEventListener('resize', updateProgress);
    updateProgress();
  }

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

  // Post pages get the same entrance as the home hero: meta rises, the
  // title words come up through their masks, then the lede and opening
  // paragraphs rise in sequence. Later sections keep the scroll reveals.
  const post = document.querySelector('.post');
  if (post) {
    const title = post.querySelector('h1');
    if (title) splitWords(title);
    const opening = [];
    for (const el of post.children) {
      if (el.tagName === 'H2') break;
      if (el.classList.contains('lede') || (el.tagName === 'P' && !el.classList.contains('post-meta'))) opening.push(el);
    }
    if (post.querySelector('.post-meta')) hero.from('.post-meta', { ...RISE }, 0.05);
    if (title) hero.from('.post h1 .wi', { ...WORD }, 0.15);
    if (opening.length) hero.from(opening, { ...RISE, stagger: 0.1 }, 0.5);
  }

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
  document.querySelectorAll('.projects > li, .experience > li, .company, .open-source, .more-link, .blog-list > li, .post > h2, .post > figure, footer')
    .forEach((el) => { el.dataset.reveal = 'rise'; targets.push(el); });
  gsap.set('.projects > li, .experience > li, .company, .open-source, .more-link, .blog-list > li, .post > h2, .post > figure, footer', { y: 28, opacity: 0 });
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
  // figure and print all keep the complete diagram. Plays once while on
  // screen, hover or not, and leaving the viewport restores the finished
  // state instead of freezing mid-sequence or replaying on re-entry.
  const claimFigure = document.querySelector('figure[data-motion="claim"]');
  if (claimFigure) {
    const q = (sel) => claimFigure.querySelector(sel);
    const lines = ['a', 'b', 'c'].map((k) => q(`.claim-line-${k}`));
    // Only A and B draw in. C is dashed in the finished diagram, and arming
    // it the same way would overwrite that dash pattern with a solid one
    // until the end of the sequence, so C stays dashed and simply fades in
    // at its turn, hidden until then.
    const armLines = () => {
      lines.slice(0, 2).forEach((line) => {
        const len = line.getTotalLength();
        gsap.set(line, { strokeDasharray: len, strokeDashoffset: len });
      });
      gsap.set(lines[2], { autoAlpha: 0 });
    };
    const finishClaim = () => {
      lines.forEach((line) => gsap.set(line, { clearProps: 'strokeDasharray,strokeDashoffset,opacity,visibility' }));
      gsap.set(claimFigure.querySelectorAll('.claim-worker, .claim-label, .claim-status, .claim-arrow'),
        { autoAlpha: 1, clearProps: 'opacity,visibility' });
    };
    let claim = null;
    let claimDone = false;
    const buildClaim = () => {
      armLines();
      claim = gsap.timeline({
        paused: true,
        defaults: { ease: 'power2.out' },
        onComplete: () => { claimDone = true; finishClaim(); },
      });
      claim
        .set([lines[2], ...claimFigure.querySelectorAll('.claim-label, .claim-status, .claim-arrow')], { autoAlpha: 0 })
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
        .to(lines[2], { autoAlpha: 1, duration: 0.7, ease: 'power2.inOut' }, '<')
        .to([q('.claim-arrow-c'), q('.claim-label-c'), q('.claim-status-c')],
          { autoAlpha: 1, duration: 0.35, stagger: 0.12 }, '-=0.25')
        .to({}, { duration: 0.6 });
      return claim;
    };
    const syncClaim = () => {
      if (claimDone) return;
      if (!claim) buildClaim();
      if (claim.time() === 0) armLines();
      claim.play();
    };
    const claimIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.intersectionRatio >= 0.35) {
          syncClaim();
        } else if (!e.isIntersecting && claim && !claimDone) {
          claimDone = true;
          claim.pause();
          finishClaim();
        }
      });
    }, { threshold: 0.35 });
    claimIO.observe(claimFigure);
  }

  // Replication-slot diagrams reuse the claim diagram vocabulary: steps,
  // lines, labels and statuses appear in sequence, once, on screen. The
  // markup ships finished, so no-JS, reduced-motion and print keep the
  // complete diagram, and leaving the viewport restores it.
  const animateDiagram = (figure, stepSel, lineSel, fadeSel) => {
    if (!figure) return;
    let done = false;
    let tl = null;
    const finish = () => {
      done = true;
      if (tl) tl.pause();
      gsap.set(figure.querySelectorAll(`${stepSel}, ${lineSel}, ${fadeSel}`),
        { autoAlpha: 1, clearProps: 'opacity,visibility,strokeDasharray,strokeDashoffset' });
    };
    const build = () => {
      const lines = [...figure.querySelectorAll(lineSel)];
      lines.forEach((line) => {
        if (line.classList.contains('svg-dashed')) gsap.set(line, { autoAlpha: 0 });
        else {
          const len = line.getTotalLength();
          gsap.set(line, { strokeDasharray: len, strokeDashoffset: len });
        }
      });
      tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.out' }, onComplete: finish });
      tl.set(figure.querySelectorAll(fadeSel), { autoAlpha: 0 })
        .set(figure.querySelectorAll(stepSel), { autoAlpha: 0.35 });
      figure.querySelectorAll(stepSel).forEach((step, i) => {
        tl.to(step, { autoAlpha: 1, duration: 0.3 }, i ? '+=0.3' : undefined);
        if (lines[i]) {
          tl.to(lines[i], lines[i].classList.contains('svg-dashed')
            ? { autoAlpha: 1, duration: 0.6 }
            : { strokeDashoffset: 0, duration: 0.6, ease: 'power2.inOut' }, '<');
        }
        const suffix = 'abc'[i];
        const fades = suffix ? [...figure.querySelectorAll(fadeSel)].filter((el) =>
          [...el.classList].some((c) => c.endsWith(`-${suffix}`))) : [];
        if (fades.length) tl.to(fades, { autoAlpha: 1, duration: 0.35, stagger: 0.1 }, '-=0.2');
      });
      tl.to({}, { duration: 0.5 });
    };
    const io2 = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (done) return;
        if (e.intersectionRatio >= 0.35) { if (!tl) build(); tl.play(); }
        else if (!e.isIntersecting && tl) finish();
      });
    }, { threshold: 0.35 });
    io2.observe(figure);
  };
  animateDiagram(document.querySelector('figure[data-motion="stall"]'),
    '.stall-step', '.stall-line', '.stall-label, .stall-status, .stall-arrow');
  animateDiagram(document.querySelector('figure[data-motion="wal-status"]'),
    '.wal-step', '.wal-line', '.wal-arrow');

  // Theme toggle bounce, timed with the circular reveal in theme.js.
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    gsap.fromTo('#theme-toggle', { scale: 0.9 }, { scale: 1, duration: 0.45, ease: 'back.out(3)', clearProps: 'transform' });
  });
})();

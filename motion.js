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

  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.gsap || !('IntersectionObserver' in window)) {
    delete document.documentElement.dataset.reveal;
    return;
  }

  // One reveal for every page: the same fade, in document order, whether
  // an element is on screen at load or arrives on scroll. Headings, text,
  // lists, cards, icons and the footer all use it, so the page flows as
  // one motion instead of several competing ones.
  // Fade only, no translate: a rise starts every element shifted down, so
  // a reload reads as the content shifting and scrolling on its own, and
  // transformed text rasterises unevenly mid-animation (the jitter).
  // Short on purpose too, a long ease tail reads as lag.
  const REVEAL = { opacity: 0, duration: 0.28, ease: 'power2.out', clearProps: 'all' };
  const revealTargets = [...document.querySelectorAll(
    'header, .intro > h1, .intro > p, .intro .social-links, .section-heading, ' +
    '.projects > li, .experience > li, .company, .open-source, .more-link, ' +
    '.blog-list > li, .post > *, footer')];
  // If theme.js's 2s failsafe already expired, or this is a reload,
  // back/forward or hash landing (theme.js marks it "skip"), content is
  // visible in place: hiding it now to replay the reveal would
  // flash-hide-shift. Skip reveal hiding and observing; diagrams and
  // spotlight below still run.
  const revealExpired = ['expired', 'skip'].includes(document.documentElement.dataset.reveal);
  if (!revealExpired) {
    gsap.set(revealTargets, { opacity: 0 });
    // Inline styles hold the hidden state now; drop the pre-paint CSS
    // hiding theme.js set before first paint, no flash-hide-reveal.
    document.documentElement.dataset.reveal = 'ready';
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

  // Scroll reveals use the same REVEAL above. One IntersectionObserver for
  // everything: visibility is geometric, so it fires at load, on scroll, on
  // anchor jumps and at page bottom alike. Elements arriving together
  // stagger in document order, capped so a long jump never queues a lag.
  // Reduced-motion / no-JS never reach the hiding above, so content stays
  // visible, and opacity (not autoAlpha) keeps below-fold targets in tab
  // order: focusing anything inside one reveals it immediately.
  // On a reload with restored scroll (or an anchor landing), the reader is
  // already mid-page: content in view must appear in place at full opacity,
  // not fade in, or the page feels like it blanked and scrolled on its own.
  // Restoration can land after the first observer batch, so this is not
  // first-batch only: until the reader actually scrolls, anything already
  // in view at a restored position appears instantly. Their first wheel,
  // touch or scroll key ends that, and later arrivals animate.
  let readerScrolled = false;
  const markReaderScrolled = () => { readerScrolled = true; };
  // No once: a ctrl-wheel zoom must not consume the wheel listener, and
  // BFCache re-arm needs both listeners still alive. Marking is idempotent.
  addEventListener('wheel', (e) => { if (!e.ctrlKey) markReaderScrolled(); },
    { passive: true });
  addEventListener('touchmove', markReaderScrolled, { passive: true });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) {
      markReaderScrolled();
    }
  }, { passive: true });
  // A same-page anchor glide is reader-initiated too: without this, mouse
  // and keyboard users get instant reveal at the destination, touch users
  // get the animation. Observer callbacks are async, so click-time is
  // early enough.
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('a[href^="#"]:not(.skip-link)')) markReaderScrolled();
  });
  // Bound the instant window: scrollbar drags and other unlisted inputs
  // fire none of the listeners above, so without this they would get
  // instant reveal all session. Restoration landing over a second after
  // load would animate, a much narrower window.
  const expireInstant = () => setTimeout(markReaderScrolled, 1000);
  if (document.readyState === 'complete') expireInstant();
  else addEventListener('load', expireInstant, { once: true });
  // BFCache return is another restored landing: re-arm instant reveal.
  addEventListener('pageshow', (e) => {
    if (e.persisted) { readerScrolled = false; expireInstant(); }
  });
  const play = (el, delay = 0, instant = false) => {
    // Instant before the revealed check: focus arriving mid-tween must
    // still stop the fade, or the outline fades with it.
    if (!instant && el.dataset.revealed) return;
    if (instant) {
      el.dataset.revealed = 'true';
      gsap.killTweensOf(el);
      gsap.set(el, { clearProps: 'all' });
      return;
    }
    // Marked revealed on start, not on queue, so focus arriving during the
    // stagger delay can overwrite the queued tween and reveal immediately.
    gsap.fromTo(el, { opacity: 0 },
      { ...REVEAL, opacity: 1, delay, overwrite: 'auto',
        onStart: () => { el.dataset.revealed = 'true'; } });
  };
  const io = new IntersectionObserver((entries) => {
    const visible = entries.filter((e) => e.isIntersecting);
    if (!visible.length) return;
    // Sample scrollY here, not at script run: restoration may land after
    // this script executes and after earlier observer callbacks.
    const instant = !readerScrolled && scrollY > 4;
    visible
      .sort((a, b) => (a.target.compareDocumentPosition(b.target) & 4) ? -1 : 1)
      .forEach((e, i) => { io.unobserve(e.target); play(e.target, Math.min(i, 4) * 0.02, instant); });
  }, { threshold: 0 });
  if (!revealExpired) {
    revealTargets.forEach((el) => {
      io.observe(el);
      // Instant on focus: a fading target fades its focus outline too.
      el.addEventListener('focusin', () => { io.unobserve(el); play(el, 0, true); });
    });
  }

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

  // Post diagrams reuse the claim diagram vocabulary: steps, lines, labels
  // and statuses appear in sequence, once, on screen. The markup ships
  // finished, so no-JS, reduced-motion and print keep the complete
  // diagram, and leaving the viewport restores it.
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
        const suffix = 'abcde'[i];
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
  animateDiagram(document.querySelector('figure[data-motion="ack"]'),
    '.ack-step', '.ack-line', '.ack-label, .ack-status, .ack-arrow');
  animateDiagram(document.querySelector('figure[data-motion="boundary"]'),
    '.bound-step', '.bound-line', '.bound-label, .bound-status, .bound-arrow');
  animateDiagram(document.querySelector('figure[data-motion="rulers"]'),
    '.ruler-step', '.ruler-line', '.ruler-label');
  animateDiagram(document.querySelector('figure[data-motion="limit"]'),
    '.limit-step', '.limit-line', '.limit-label, .limit-status, .limit-arrow');
  animateDiagram(document.querySelector('figure[data-motion="copies"]'),
    '.copies-step', '.copies-line', '.copies-label, .copies-status');
  animateDiagram(document.querySelector('figure[data-motion="pointer"]'),
    '.pointer-step', '.pointer-line', '.pointer-label, .pointer-status, .pointer-arrow');
  animateDiagram(document.querySelector('figure[data-motion="fold"]'),
    '.fold-step', '.fold-line', '.fold-label, .fold-status');
  animateDiagram(document.querySelector('figure[data-motion="gap"]'),
    '.gap-step', '.gap-line', '.gap-label, .gap-status');
  animateDiagram(document.querySelector('figure[data-motion="engine"]'),
    '.engine-step', '.engine-line', '.engine-label, .engine-status');

  // Theme toggle bounce, timed with the circular reveal in theme.js.
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    gsap.fromTo('#theme-toggle', { scale: 0.9 }, { scale: 1, duration: 0.45, ease: 'back.out(3)', clearProps: 'transform' });
  });
})();

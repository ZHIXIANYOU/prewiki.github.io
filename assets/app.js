/* ==========================================================================
   iGEM 2027 Team Wiki — interactions
   Vanilla JavaScript, no dependencies, no external requests.
   All motion is driven by transform / opacity and respects prefers-reduced-motion.
   ========================================================================== */

(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Shared helpers + state
     ------------------------------------------------------------------------ */
  const root = document.documentElement;
  const body = document.body;

  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fineQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  const motionQuery = window.matchMedia('(min-width: 768px)');

  let reduced = reduceQuery.matches;
  const reducedHooks = [];

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const raf = (fn) => window.requestAnimationFrame(fn);
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const on = (target, type, handler, options) => target.addEventListener(type, handler, options);
  const animationSupported = typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';

  const currentPage = body.dataset.page || '';
  const pageEl = $('#page');
  const siteNav = $('#siteNav');
  const dockShell = $('.dock-shell');
  const dock = $('#dock');
  const navToggle = $('#navToggle');
  const crestFloat = $('.crest-float');
  const overviewToggle = $('#overviewToggle');
  const overview = $('#overview');
  const overviewCards = overview ? $$('.overview-card', overview) : [];
  const panelBackdrop = $('#panelBackdrop');
  const panels = $$('.panel');

  const state = {
    overviewOpen: false,
    overviewClosing: false,
    panelOpen: false,
    activePanel: null,
    activeTrigger: null,
    navPinned: false,
    navHovered: false,
    navCollapsed: false,
    openOverview: null,
    closeOverview: null,
    closePanel: null,
  };

  const modalBackground = [pageEl, siteNav, crestFloat, overviewToggle].filter(Boolean);

  function setBackgroundInert(flag) {
    modalBackground.forEach((el) => {
      if (flag) el.setAttribute('inert', '');
      else el.removeAttribute('inert');
    });
  }

  /* ------------------------------------------------------------------------
     Shared, rAF-throttled scroll dispatcher
     ------------------------------------------------------------------------ */
  const scrollHandlers = [];
  let scrollScheduled = false;

  function runScrollHandlers() {
    scrollScheduled = false;
    for (let i = 0; i < scrollHandlers.length; i += 1) scrollHandlers[i]();
  }

  on(window, 'scroll', () => {
    if (scrollScheduled) return;
    scrollScheduled = true;
    raf(runScrollHandlers);
  }, { passive: true });

  /* Page-enter CSS animation cleanup (also avoids transformed ancestors). */
  if (pageEl) {
    on(pageEl, 'animationend', (event) => {
      if (event.target === pageEl) root.classList.remove('page-enter');
    });
    window.setTimeout(() => root.classList.remove('page-enter'), 1600);
  }

  /* ------------------------------------------------------------------------
     Page transitions (View Transitions when available, CSS fallback otherwise)
     ------------------------------------------------------------------------ */
  const nativeVT = 'onpagereveal' in window && window.location.protocol !== 'file:';
  let leaving = false;

  function navigateWithTransition(href) {
    if (leaving) return;
    leaving = true;
    if (reduced || nativeVT) {
      window.location.href = href;
      return;
    }
    root.classList.add('is-leaving');
    window.setTimeout(() => {
      window.location.href = href;
    }, 380);
  }

  on(window, 'pageshow', (event) => {
    if (!event.persisted) return;
    root.classList.remove('is-leaving');
    root.classList.remove('page-enter');
    leaving = false;
  });

  /* ------------------------------------------------------------------------
     Glass dock + liquid highlight + magnification + collapse-to-crest
     ------------------------------------------------------------------------ */
  function initNav() {
    if (!dock || !dockShell || !siteNav || !navToggle) return;

    const indicator = $('.dock-indicator', dock);
    const links = $$('.dock-link', dock);
    if (!links.length) return;

    const active = links.find((link) => link.getAttribute('aria-current') === 'page') || links[0];
    const icons = links.map((link) => $('.dock-icon', link));

    let shown = null;
    let indicatorAnim = null;
    let hoverLink = null;

    /* Layout metrics are transform-independent, so they stay correct while
       the collapsed dock is scaled or animated. */
    function measure(link) {
      return { x: link.offsetLeft, w: link.offsetWidth };
    }

    function place(link, animate, isHover) {
      if (!indicator || !link) return;
      const target = measure(link);

      if (!shown || !animate) {
        indicator.style.width = target.w + 'px';
        indicator.style.transform = 'translateX(' + target.x + 'px)';
        indicator.classList.add('is-ready');
        shown = target;
        return;
      }

      if (Math.abs(shown.x - target.x) < 0.5 && Math.abs(shown.w - target.w) < 0.5) {
        indicator.style.width = target.w + 'px';
        indicator.style.transform = 'translateX(' + target.x + 'px)';
        shown = target;
        return;
      }

      const old = shown;
      indicator.style.width = target.w + 'px';
      if (indicatorAnim) {
        indicatorAnim.cancel();
        indicatorAnim = null;
      }
      indicator.style.transform = 'translateX(' + target.x + 'px)';

      if (!reduced && animationSupported) {
        const fromCenter = old.x + old.w / 2;
        const toCenter = target.x + target.w / 2;
        const dx = fromCenter - toCenter;
        const sx = old.w / target.w;

        indicatorAnim = indicator.animate([
          { transform: 'translateX(' + (target.x + dx) + 'px) scaleX(' + sx + ')' },
          { transform: 'translateX(' + target.x + 'px) scaleX(' + (isHover ? 1.1 : 1.16) + ')', offset: 0.62 },
          { transform: 'translateX(' + target.x + 'px) scaleX(1)' }
        ], {
          duration: isHover ? 440 : 640,
          easing: 'cubic-bezier(0.3, 1.25, 0.35, 1)'
        });
        indicatorAnim.onfinish = () => {
          indicatorAnim = null;
          indicator.style.transform = 'translateX(' + target.x + 'px)';
        };
      }

      shown = target;
    }

    links.forEach((link) => {
      on(link, 'pointerenter', (event) => {
        if (event.pointerType === 'touch') return;
        hoverLink = link;
        place(link, true, true);
      });
      on(link, 'focus', () => {
        hoverLink = link;
        place(link, true, true);
      });
    });

    on(dock, 'pointerleave', () => {
      hoverLink = null;
      place(active, true, true);
    });

    on(dock, 'focusout', (event) => {
      if (!dock.contains(event.relatedTarget)) {
        hoverLink = null;
        place(active, true, true);
      }
    });

    /* macOS-dock style icon magnification in a wave around the cursor. */
    let magRaf = 0;
    let magX = 0;

    function applyMagnify() {
      magRaf = 0;
      links.forEach((link, index) => {
        const rect = link.getBoundingClientRect();
        const dist = magX - (rect.left + rect.width / 2);
        const scale = 1 + 0.4 * Math.exp(-(dist * dist) / (2 * 64 * 64));
        if (icons[index]) icons[index].style.transform = 'scale(' + scale.toFixed(3) + ')';
      });
    }

    function resetMagnify() {
      dock.classList.remove('is-magnifying');
      if (magRaf) {
        cancelAnimationFrame(magRaf);
        magRaf = 0;
      }
      icons.forEach((icon) => {
        if (icon) icon.style.transform = '';
      });
    }

    on(dock, 'pointermove', (event) => {
      if (event.pointerType !== 'mouse' || reduced || !fineQuery.matches) return;
      magX = event.clientX;
      dock.classList.add('is-magnifying');
      if (!magRaf) magRaf = raf(applyMagnify);
    });
    on(dock, 'pointerleave', resetMagnify);
    reducedHooks.push(resetMagnify);

    /* Collapse to a circular crest button at the top-right after ~120px of
       scroll. Hovering the circle reveals the navigation; leaving it collapses
       the dock again after a short grace period. Click/Enter stays available
       for touch and keyboard users. */
    let navHideTimer = 0;

    function isPastHeroNav() {
      return (window.scrollY || window.pageYOffset || 0) > 120;
    }

    function clearNavHideTimer() {
      if (!navHideTimer) return;
      window.clearTimeout(navHideTimer);
      navHideTimer = 0;
    }

    function updateCollapse() {
      const past = isPastHeroNav();
      if (!past) {
        state.navPinned = false;
        state.navHovered = false;
        clearNavHideTimer();
      }

      const collapsed = past && !state.navPinned && !state.navHovered;
      if (collapsed === state.navCollapsed) return;
      state.navCollapsed = collapsed;

      siteNav.classList.toggle('is-collapsed', collapsed);

      if (collapsed) {
        dockShell.setAttribute('inert', '');
        navToggle.removeAttribute('tabindex');
        navToggle.removeAttribute('aria-hidden');
        navToggle.setAttribute('aria-expanded', 'false');
        navToggle.setAttribute('aria-label', 'Expand navigation');
        resetMagnify();
        if (dock.contains(document.activeElement)) navToggle.focus({ preventScroll: true });
      } else {
        dockShell.removeAttribute('inert');
        navToggle.setAttribute('tabindex', '-1');
        navToggle.setAttribute('aria-hidden', 'true');
        navToggle.setAttribute('aria-expanded', state.navPinned ? 'true' : 'false');
        place(active, false, false);
      }
    }

    function revealNavByHover() {
      if (!isPastHeroNav()) return;
      clearNavHideTimer();
      if (state.navHovered) return;
      state.navHovered = true;
      updateCollapse();
    }

    function hideNavByHover() {
      if (!state.navHovered || state.navPinned) return;
      clearNavHideTimer();
      navHideTimer = window.setTimeout(() => {
        navHideTimer = 0;
        if (state.navPinned || !state.navHovered) return;
        if (navToggle.matches(':hover') || dockShell.matches(':hover')) return;
        state.navHovered = false;
        updateCollapse();
      }, 480);
    }

    scrollHandlers.push(updateCollapse);

    /* Hovering the collapsed circle opens the nav. Pointer handlers are bound
       to both the circle and the dock so moving between them keeps it open. */
    on(navToggle, 'pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      revealNavByHover();
    });
    on(dockShell, 'pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      revealNavByHover();
    });
    on(navToggle, 'pointerleave', (event) => {
      if (event.pointerType === 'touch') return;
      hideNavByHover();
    });
    on(dockShell, 'pointerleave', (event) => {
      if (event.pointerType === 'touch') return;
      hideNavByHover();
    });

    on(navToggle, 'click', () => {
      if (!isPastHeroNav()) return;
      state.navPinned = true;
      state.navHovered = false;
      clearNavHideTimer();
      state.navCollapsed = true; /* force the change check to reopen the dock */
      updateCollapse();
      place(hoverLink || active, false, false);
      active.focus({ preventScroll: true });
    });

    /* Tapping or clicking outside an open dock closes it again. */
    on(document, 'pointerdown', (event) => {
      if ((!state.navPinned && !state.navHovered) || !isPastHeroNav()) return;
      if (siteNav.contains(event.target)) return;
      state.navPinned = false;
      state.navHovered = false;
      clearNavHideTimer();
      updateCollapse();
    });

    function collapseNavAgain() {
      if (!state.navPinned && !state.navHovered) return;
      if (!isPastHeroNav()) return;
      state.navPinned = false;
      state.navHovered = false;
      clearNavHideTimer();
      state.navCollapsed = false; /* force the change check to collapse it */
      updateCollapse();
      if (!navToggle.hasAttribute('tabindex')) navToggle.focus({ preventScroll: true });
    }
    state.collapseNavAgain = collapseNavAgain;

    let resizeRaf = 0;
    on(window, 'resize', () => {
      if (resizeRaf) return;
      resizeRaf = raf(() => {
        resizeRaf = 0;
        place(hoverLink || active, false, false);
      });
    });

    place(active, false, false);
    updateCollapse();
  }

  /* ------------------------------------------------------------------------
     Staggered reveal with IntersectionObserver
     ------------------------------------------------------------------------ */
  function initReveal() {
    const items = $$('[data-reveal]');
    if (!items.length) return;

    if (reduced || !('IntersectionObserver' in window)) {
      items.forEach((item) => item.classList.add('is-revealed'));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

    items.forEach((item) => observer.observe(item));
  }

  /* ------------------------------------------------------------------------
     Card spotlight (CSS custom properties driven by pointer position)
     ------------------------------------------------------------------------ */
  function initSpotlight() {
    on(document, 'pointermove', (event) => {
      if (event.pointerType === 'touch' || reduced) return;
      const card = event.target.closest ? event.target.closest('.spotlight') : null;
      if (!card) return;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      card.style.setProperty('--mx', (((event.clientX - rect.left) / rect.width) * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (((event.clientY - rect.top) / rect.height) * 100).toFixed(1) + '%');
    }, { passive: true });
  }

  /* ------------------------------------------------------------------------
     Magnetic primary buttons (fine pointers only)
     ------------------------------------------------------------------------ */
  function initMagnetic() {
    const buttons = $$('.magnetic');
    if (!buttons.length) return;

    buttons.forEach((button) => {
      let rafId = 0;
      let pointerX = 0;
      let pointerY = 0;
      let magX = 0;
      let magY = 0;

      function reset() {
        magX = 0;
        magY = 0;
        button.style.removeProperty('--mag-x');
        button.style.removeProperty('--mag-y');
      }

      function update() {
        rafId = 0;
        if (reduced || !fineQuery.matches || state.panelOpen || state.overviewOpen) {
          reset();
          return;
        }
        const rect = button.getBoundingClientRect();
        const baseLeft = rect.left - magX;
        const baseTop = rect.top - magY;
        const cx = baseLeft + rect.width / 2;
        const cy = baseTop + rect.height / 2;
        const px = pointerX - cx;
        const py = pointerY - cy;

        const outsideX = Math.max(0, Math.abs(px) - rect.width / 2);
        const outsideY = Math.max(0, Math.abs(py) - rect.height / 2);
        const dist = Math.hypot(outsideX, outsideY);
        const reach = 100;

        if (dist > reach) {
          magX = 0;
          magY = 0;
        } else {
          const falloff = 1 - dist / reach;
          const cap = 14 * Math.max(0.25, falloff);
          magX = clamp(px * 0.28, -cap, cap);
          magY = clamp(py * 0.32, -cap, cap);
        }

        button.style.setProperty('--mag-x', magX.toFixed(2) + 'px');
        button.style.setProperty('--mag-y', magY.toFixed(2) + 'px');
      }

      on(document, 'pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (!rafId) rafId = raf(update);
      }, { passive: true });

      on(document, 'mouseleave', reset);
      on(window, 'blur', reset);
      reducedHooks.push(reset);
    });
  }

  /* ------------------------------------------------------------------------
     Press-in scale + pointer ripple for buttons and cards
     ------------------------------------------------------------------------ */
  function initPress() {
    let pressed = null;

    function releasePress() {
      if (!pressed) return;
      pressed.classList.remove('is-pressing');
      pressed = null;
      window.removeEventListener('pointerup', releasePress);
      window.removeEventListener('pointercancel', releasePress);
    }

    on(document, 'pointerdown', (event) => {
      const target = event.target.closest ? event.target.closest('.pressable') : null;
      if (!target) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;

      if (pressed) releasePress();
      pressed = target;
      target.classList.add('is-pressing');
      window.addEventListener('pointerup', releasePress);
      window.addEventListener('pointercancel', releasePress);

      if (!reduced && animationSupported) {
        const rect = target.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height) * 2.2;
        const ripple = document.createElement('span');
        ripple.className = 'ripple';
        ripple.setAttribute('aria-hidden', 'true');
        ripple.style.width = size + 'px';
        ripple.style.height = size + 'px';
        ripple.style.left = (event.clientX - rect.left - size / 2) + 'px';
        ripple.style.top = (event.clientY - rect.top - size / 2) + 'px';
        target.appendChild(ripple);

        const anim = ripple.animate([
          { transform: 'scale(0)', opacity: 0.5 },
          { transform: 'scale(1)', opacity: 0 }
        ], { duration: 620, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' });
        const cleanup = () => ripple.remove();
        anim.onfinish = cleanup;
        anim.oncancel = cleanup;
      }
    });
  }

  /* ------------------------------------------------------------------------
     Dolly zoom on the Home hero (smoothed scroll progress)
     ------------------------------------------------------------------------ */
  function initDolly() {
    const hero = $('#hero');
    if (!hero) return;
    const content = $('.hero-content', hero);
    const backdrop = $('.hero-backdrop', hero);
    if (!content || !backdrop) return;

    let heroHeight = hero.offsetHeight || 1;
    let target = 0;
    let current = 0;
    let rafId = 0;

    function reset() {
      target = 0;
      current = 0;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      content.style.transform = '';
      backdrop.style.transform = '';
    }

    function tick() {
      rafId = 0;
      if (reduced) {
        reset();
        return;
      }
      current += (target - current) * 0.14;
      if (Math.abs(target - current) < 0.0008) current = target;

      if (current === 0) {
        content.style.transform = '';
        backdrop.style.transform = '';
        return;
      }

      content.style.transform = 'scale(' + (1 + current * 0.16).toFixed(4) + ')';
      backdrop.style.transform = 'scale(' + (1 - current * 0.15).toFixed(4) + ')';

      if (current !== target) rafId = raf(tick);
    }

    function read() {
      if (reduced) {
        reset();
        return;
      }
      const y = window.scrollY || window.pageYOffset || 0;
      const next = clamp(y / heroHeight, 0, 1);
      if (next === target) return;
      target = next;
      if (!rafId) rafId = raf(tick);
    }

    scrollHandlers.push(read);
    on(window, 'resize', () => {
      heroHeight = hero.offsetHeight || 1;
    });
    reducedHooks.push(reset);
    read();
  }

  /* ------------------------------------------------------------------------
     Perspective carousel (Home)
     ------------------------------------------------------------------------ */
  function initCarousel() {
    const carousel = $('[data-carousel]');
    if (!carousel) return;
    const stage = $('.carousel-stage', carousel);
    const ring = $('.carousel-ring', carousel);
    if (!stage || !ring) return;
    const cards = $$('.carousel-card', ring);
    if (!cards.length) return;
    const dots = $$('.carousel-dot', carousel);
    const prevBtn = $('[data-carousel-prev]', carousel);
    const nextBtn = $('[data-carousel-next]', carousel);

    const count = cards.length;
    const step = 360 / count;
    let threeD = motionQuery.matches;
    let rot = 0;
    let vel = 0;
    let dragging = false;
    let activePointer = null;
    let lastX = 0;
    let lastT = 0;
    let inertiaId = 0;
    let settleId = 0;
    let resizeId = 0;

    function normalizeAngle(angle) {
      return (((angle + 180) % 360) + 360) % 360 - 180;
    }

    function nearestIndex() {
      return ((Math.round(-rot / step) % count) + count) % count;
    }

    function render() {
      ring.style.setProperty('--rot', rot.toFixed(3));
      if (!threeD) return;

      cards.forEach((card, index) => {
        const angle = normalizeAngle(index * step + rot);
        const front = Math.cos((angle * Math.PI) / 180);
        const shade = clamp((1 - front) * 0.24 + 0.02, 0, 0.5);
        card.style.setProperty('--shade', shade.toFixed(3));
      });

      const index = nearestIndex();
      dots.forEach((dot, i) => {
        if (i === index) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
    }

    function stopMotion() {
      if (inertiaId) {
        cancelAnimationFrame(inertiaId);
        inertiaId = 0;
      }
      if (settleId) {
        cancelAnimationFrame(settleId);
        settleId = 0;
      }
    }

    function settleTo(target, withVelocity) {
      stopMotion();
      if (reduced || !animationSupported) {
        rot = target;
        vel = 0;
        render();
        return;
      }
      if (!withVelocity) vel = 0;

      let last = performance.now();
      const frame = (now) => {
        settleId = 0;
        const dt = Math.min(48, now - last) / 16.667;
        last = now;
        const diff = target - rot;
        if (dt > 0) {
          vel += diff * 0.055 * dt;
          vel *= Math.pow(0.84, dt);
          rot += vel * dt;
        }
        render();
        if (Math.abs(target - rot) < 0.02 && Math.abs(vel) < 0.02) {
          rot = target;
          vel = 0;
          render();
          return;
        }
        settleId = raf(frame);
      };
      settleId = raf(frame);
    }

    function goToIndex(index) {
      if (!threeD) return;
      let target = -index * step;
      /* take the shortest way around the ring */
      target += Math.round((rot - target) / 360) * 360;
      if (reduced || !animationSupported) {
        rot = target;
        vel = 0;
        render();
        return;
      }
      settleTo(target, false);
    }

    function goRelative(direction) {
      if (!threeD) return;
      const index = (nearestIndex() + direction + count) % count;
      goToIndex(index);
    }

    function startInertia() {
      if (inertiaId) {
        cancelAnimationFrame(inertiaId);
        inertiaId = 0;
      }
      let last = performance.now();
      const frame = (now) => {
        inertiaId = 0;
        const dt = Math.min(48, now - last) / 16.667;
        last = now;
        if (Math.abs(vel) < 0.9) {
          const target = -Math.round(-rot / step) * step;
          settleTo(target, true);
          return;
        }
        rot += vel * dt;
        vel *= Math.pow(0.94, dt);
        render();
        inertiaId = raf(frame);
      };
      inertiaId = raf(frame);
    }

    function layout() {
      threeD = motionQuery.matches;
      stopMotion();
      vel = 0;

      if (!threeD) {
        rot = 0;
        ring.style.removeProperty('--radius');
        cards.forEach((card) => card.style.removeProperty('--shade'));
        render();
        return;
      }

      const cardWidth = ring.offsetWidth;
      const radius = Math.round(((cardWidth / 2) / Math.tan(Math.PI / count)) * 1.22);
      ring.style.setProperty('--radius', radius + 'px');
      ring.style.setProperty('--step', step.toFixed(3) + 'deg');
      cards.forEach((card, index) => card.style.setProperty('--i', String(index)));

      if (rot !== 0) {
        rot = -Math.round(-rot / step) * step;
      }
      render();
    }

    /* Drag / swipe with momentum and spring settle */
    on(stage, 'pointerdown', (event) => {
      if (!threeD || reduced || !animationSupported) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      dragging = true;
      activePointer = event.pointerId;
      lastX = event.clientX;
      lastT = performance.now();
      vel = 0;
      stopMotion();
      stage.classList.add('is-dragging');
      try {
        stage.setPointerCapture(event.pointerId);
      } catch (error) {
        /* pointer capture is a progressive enhancement */
      }
    });

    on(stage, 'pointermove', (event) => {
      if (!dragging || event.pointerId !== activePointer) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastT);
      const delta = (event.clientX - lastX) * 0.22;
      rot += delta;
      vel = lerp(vel, (delta / dt) * 16.667, 0.5);
      lastX = event.clientX;
      lastT = now;
      render();
    });

    function endDrag(event, cancelled) {
      if (!dragging || (event && event.pointerId !== activePointer)) return;
      dragging = false;
      activePointer = null;
      stage.classList.remove('is-dragging');
      if (!threeD || !animationSupported) return;

      if (performance.now() - lastT > 90) vel = 0;
      if (cancelled) vel = 0;

      if (reduced) {
        rot = -Math.round(-rot / step) * step;
        render();
        return;
      }
      startInertia();
    }

    on(stage, 'pointerup', (event) => endDrag(event, false));
    on(stage, 'pointercancel', (event) => endDrag(event, true));
    on(stage, 'lostpointercapture', (event) => {
      if (dragging) endDrag(event, true);
    });

    /* Keyboard + buttons + dots */
    on(carousel, 'keydown', (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goRelative(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goRelative(1);
      }
    });
    if (prevBtn) on(prevBtn, 'click', () => goRelative(-1));
    if (nextBtn) on(nextBtn, 'click', () => goRelative(1));
    dots.forEach((dot, index) => on(dot, 'click', () => goToIndex(index)));

    reducedHooks.push(() => {
      stopMotion();
      if (threeD) {
        rot = -Math.round(-rot / step) * step;
        render();
      }
    });

    if (motionQuery.addEventListener) motionQuery.addEventListener('change', layout);
    else if (motionQuery.addListener) motionQuery.addListener(layout);

    on(window, 'resize', () => {
      if (resizeId) return;
      resizeId = raf(() => {
        resizeId = 0;
        layout();
      });
    });

    layout();
  }

  /* ------------------------------------------------------------------------
     Background drag parallax with inertia + click particles
     ------------------------------------------------------------------------ */
  function burstParticles(x, y) {
    if (reduced || !animationSupported) return;
    for (let i = 0; i < 9; i += 1) {
      const particle = document.createElement('span');
      particle.className = 'particle';
      particle.setAttribute('aria-hidden', 'true');
      const size = (5 + Math.random() * 8).toFixed(1);
      particle.style.width = size + 'px';
      particle.style.height = size + 'px';
      particle.style.left = x + 'px';
      particle.style.top = y + 'px';

      const angle = Math.random() * Math.PI * 2;
      const distance = 20 + Math.random() * 44;
      const ox = (Math.cos(angle) * distance).toFixed(1);
      const oy = (Math.sin(angle) * distance).toFixed(1);

      body.appendChild(particle);
      const anim = particle.animate([
        { transform: 'translate(-50%, -50%) scale(0.5)', opacity: 0.8 },
        { transform: 'translate(calc(-50% + ' + ox + 'px), calc(-50% + ' + oy + 'px)) scale(1)', opacity: 0 }
      ], {
        duration: 520 + Math.random() * 380,
        easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)'
      });
      const cleanup = () => particle.remove();
      anim.onfinish = cleanup;
      anim.oncancel = cleanup;
    }
  }

  function initBackground() {
    const layers = $('#bgLayers');
    if (!layers) return;

    const BLOCKERS = [
      'a', 'button', 'input', 'textarea', 'select', 'label', '[role="button"]',
      '.card', '.panel', '.overview', '.carousel', '.site-nav', '.crest-float',
      '.overview-toggle', '.record', '.result-card', '.placeholder-block',
      '.placeholder-figure', '.member', 'h1', 'h2', 'h3', 'p', 'li', 'svg'
    ].join(', ');

    const MAX = 44;
    let gesture = null;
    let parX = 0;
    let parY = 0;
    let velX = 0;
    let velY = 0;
    let inertiaId = 0;

    function applyParallax() {
      layers.style.setProperty('--par-x', parX.toFixed(2) + 'px');
      layers.style.setProperty('--par-y', parY.toFixed(2) + 'px');
    }

    function isBackground(target) {
      if (!(target instanceof Element)) return false;
      if (target === body || target === root) return true;
      if (target.closest(BLOCKERS)) return false;
      return true;
    }

    function stopInertia() {
      if (inertiaId) {
        cancelAnimationFrame(inertiaId);
        inertiaId = 0;
      }
    }

    function startInertia() {
      stopInertia();
      const stepFrame = () => {
        inertiaId = 0;
        parX += velX;
        parY += velY;
        velX *= 0.92;
        velY *= 0.92;

        const nextX = clamp(parX, -MAX, MAX);
        const nextY = clamp(parY, -MAX, MAX);
        if (nextX !== parX) velX = 0;
        if (nextY !== parY) velY = 0;
        parX = nextX;
        parY = nextY;
        applyParallax();

        if (Math.abs(velX) > 0.05 || Math.abs(velY) > 0.05) inertiaId = raf(stepFrame);
      };
      if (Math.abs(velX) > 0.05 || Math.abs(velY) > 0.05) inertiaId = raf(stepFrame);
    }

    on(document, 'pointerdown', (event) => {
      if (state.overviewOpen || state.panelOpen) return;
      if (!isBackground(event.target)) return;

      stopInertia();
      gesture = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastT: performance.now(),
        moved: false,
        drag: event.pointerType === 'mouse' && event.button === 0 && !reduced
      };
      if (gesture.drag) event.preventDefault();
    });

    on(window, 'pointermove', (event) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (!gesture.moved && Math.hypot(dx, dy) > 5) gesture.moved = true;
      if (!gesture.drag || !gesture.moved) return;

      const now = performance.now();
      const dt = Math.max(1, now - gesture.lastT);
      const nextX = clamp(dx * 0.11, -MAX, MAX);
      const nextY = clamp(dy * 0.11, -MAX, MAX);
      velX = ((nextX - parX) / dt) * 16.667;
      velY = ((nextY - parY) / dt) * 16.667;
      parX = nextX;
      parY = nextY;
      applyParallax();
      gesture.lastT = now;
    }, { passive: true });

    function endGesture(event, cancelled) {
      if (!gesture || event.pointerId !== gesture.id) return;
      const ended = gesture;
      gesture = null;
      if (ended.drag && ended.moved && !cancelled) {
        if (performance.now() - ended.lastT > 80) {
          velX = 0;
          velY = 0;
        }
        startInertia();
      } else if (!ended.moved && !cancelled && !reduced) {
        burstParticles(event.clientX, event.clientY);
      }
    }

    on(window, 'pointerup', (event) => endGesture(event, false));
    on(window, 'pointercancel', (event) => endGesture(event, true));
    reducedHooks.push(() => {
      stopInertia();
      velX = 0;
      velY = 0;
    });
  }

  /* ------------------------------------------------------------------------
     In-place expand: FLIP from a Project card to a full-screen panel
     ------------------------------------------------------------------------ */
  function initPanels() {
    const triggers = $$('[data-expand]');
    if (!triggers.length || !panelBackdrop) return;

    function openPanel(trigger, panel) {
      if (!panel || state.panelOpen || state.overviewOpen) return;

      const first = trigger.getBoundingClientRect();
      state.panelOpen = true;
      state.activePanel = panel;
      state.activeTrigger = trigger;

      root.classList.add('panel-open');
      panelBackdrop.hidden = false;
      panel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      panel.scrollTop = 0;
      setBackgroundInert(true);

      if (!reduced && animationSupported) {
        const last = panel.getBoundingClientRect();
        const sx = first.width / last.width;
        const sy = first.height / last.height;
        const tx = first.left - last.left;
        const ty = first.top - last.top;

        panel.animate([
          { transform: 'translate(' + tx + 'px, ' + ty + 'px) scale(' + sx + ', ' + sy + ')' },
          { transform: 'translate(0px, 0px) scale(1, 1)' }
        ], {
          duration: 560,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
        });

        panelBackdrop.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 360,
          easing: 'ease-out'
        });

        const shell = $('.panel-shell', panel);
        if (shell) {
          shell.animate([
            { opacity: 0, transform: 'translateY(16px)' },
            { opacity: 1, transform: 'translateY(0)' }
          ], {
            duration: 420,
            delay: 160,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'backwards'
          });
        }
      }

      const closeButton = $('[data-panel-close]', panel);
      if (closeButton) closeButton.focus({ preventScroll: true });
      else panel.focus({ preventScroll: true });
    }

    function closePanel() {
      if (!state.panelOpen || !state.activePanel) return;
      const panel = state.activePanel;
      const trigger = state.activeTrigger;
      state.panelOpen = false;
      state.activePanel = null;
      state.activeTrigger = null;

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        panel.hidden = true;
        panelBackdrop.hidden = true;
        root.classList.remove('panel-open');
        panel.style.removeProperty('transform');
        setBackgroundInert(false);
        if (trigger) {
          trigger.setAttribute('aria-expanded', 'false');
          trigger.focus({ preventScroll: true });
        }
      };

      if (reduced || !animationSupported || !trigger) {
        finish();
        return;
      }

      const first = trigger.getBoundingClientRect();
      const last = panel.getBoundingClientRect();
      const sx = first.width / last.width;
      const sy = first.height / last.height;
      const tx = first.left - last.left;
      const ty = first.top - last.top;

      const anim = panel.animate([
        { transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1 },
        { transform: 'translate(' + tx + 'px, ' + ty + 'px) scale(' + sx + ', ' + sy + ')', opacity: 0.35 }
      ], {
        duration: 380,
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)'
      });
      anim.onfinish = finish;
      anim.oncancel = finish;

      panelBackdrop.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 320,
        easing: 'ease-in'
      });

      window.setTimeout(finish, 460);
    }

    triggers.forEach((trigger) => {
      const panel = document.getElementById('panel-' + trigger.dataset.expand);
      if (!panel) return;

      on(trigger, 'click', () => openPanel(trigger, panel));
      on(trigger, 'keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openPanel(trigger, panel);
        }
      });
    });

    $$('[data-panel-close]').forEach((button) => on(button, 'click', closePanel));
    on(panelBackdrop, 'click', closePanel);

    panels.forEach((panel) => {
      on(panel, 'keydown', (event) => {
        if (event.key !== 'Tab') return;
        const focusables = $$('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])', panel)
          .filter((el) => el.offsetParent !== null);
        if (!focusables.length) {
          event.preventDefault();
          return;
        }
        const firstEl = focusables[0];
        const lastEl = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === firstEl) {
          event.preventDefault();
          lastEl.focus();
        } else if (!event.shiftKey && document.activeElement === lastEl) {
          event.preventDefault();
          firstEl.focus();
        }
      });
    });

    state.closePanel = closePanel;
  }

  /* ------------------------------------------------------------------------
     Overview mode (scaled page + grid of five mini page cards)
     ------------------------------------------------------------------------ */
  function initOverview() {
    if (!overview || !overviewToggle) return;
    const closeButton = $('.overview-close', overview);
    let lastFocus = null;

    function openOverview() {
      if (state.overviewOpen || state.overviewClosing || state.panelOpen) return;
      state.overviewOpen = true;
      lastFocus = document.activeElement;

      overview.hidden = false;
      overview.scrollTop = 0;
      root.classList.add('is-overview');
      overviewToggle.setAttribute('aria-expanded', 'true');
      setBackgroundInert(true);

      const current = overviewCards.find((card) => card.dataset.page === currentPage) || overviewCards[0];

      if (!reduced && animationSupported) {
        overview.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 220,
          easing: 'ease-out'
        });
        overviewCards.forEach((card, index) => {
          card.animate([
            { opacity: 0, transform: 'translateY(18px) scale(0.96)' },
            { opacity: 1, transform: 'translateY(0) scale(1)' }
          ], {
            duration: 420,
            delay: 50 + index * 55,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'backwards'
          });
        });
      }

      if (current) current.focus({ preventScroll: true });
      else if (closeButton) closeButton.focus({ preventScroll: true });
    }

    function closeOverview(options) {
      if (!state.overviewOpen || state.overviewClosing) return;
      const restore = !options || options.restoreFocus !== false;
      state.overviewOpen = false;
      state.overviewClosing = true;

      root.classList.remove('is-overview');
      overviewToggle.setAttribute('aria-expanded', 'false');

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        overview.hidden = true;
        state.overviewClosing = false;
        setBackgroundInert(false);
        if (restore && lastFocus && typeof lastFocus.focus === 'function') {
          lastFocus.focus({ preventScroll: true });
        }
        lastFocus = null;
      };

      if (reduced || !animationSupported) {
        finish();
        return;
      }

      const anim = overview.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 180,
        easing: 'ease-in'
      });
      anim.onfinish = finish;
      anim.oncancel = finish;
      window.setTimeout(finish, 420);
    }

    function navigateFromOverview(card, href) {
      if (!href) return;
      state.overviewOpen = false;
      state.overviewClosing = true;
      root.classList.remove('is-overview');
      overviewToggle.setAttribute('aria-expanded', 'false');

      if (reduced || nativeVT || !animationSupported) {
        overview.hidden = true;
        setBackgroundInert(false);
        window.location.href = href;
        return;
      }

      leaving = true;
      const fade = overview.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 200,
        easing: 'ease-in'
      });
      card.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }], {
        duration: 200,
        easing: 'ease-in'
      });
      const go = () => {
        window.location.href = href;
      };
      fade.onfinish = go;
      window.setTimeout(go, 260);
    }

    on(overview, 'click', (event) => {
      const card = event.target.closest ? event.target.closest('.overview-card') : null;
      if (card) {
        event.preventDefault();
        if (card.dataset.page === currentPage) {
          closeOverview();
          return;
        }
        navigateFromOverview(card, card.getAttribute('href'));
        return;
      }
      if (!event.target.closest('.overview-panel')) closeOverview();
    });

    on(overviewToggle, 'click', () => {
      if (state.overviewOpen) closeOverview();
      else openOverview();
    });

    if (closeButton) on(closeButton, 'click', () => closeOverview());

    on(overview, 'keydown', (event) => {
      if (event.key !== 'Tab') return;
      const focusables = $$('a[href], button:not([disabled])', overview)
        .filter((el) => el.offsetParent !== null);
      if (!focusables.length) return;
      const firstEl = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === firstEl) {
        event.preventDefault();
        lastEl.focus();
      } else if (!event.shiftKey && document.activeElement === lastEl) {
        event.preventDefault();
        firstEl.focus();
      }
    });

    state.openOverview = openOverview;
    state.closeOverview = closeOverview;
  }

  /* ------------------------------------------------------------------------
     Internal link interception for the CSS-fallback page transition
     ------------------------------------------------------------------------ */
  function initLinks() {
    on(document, 'click', (event) => {
      if (event.defaultPrevented) return;
      if (state.overviewOpen || state.overviewClosing || state.panelOpen) return;
      if (!(event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)) return;

      const link = event.target.closest ? event.target.closest('a[href]') : null;
      if (!link) return;
      if (link.target && link.target !== '_self') return;
      if (link.hasAttribute('download')) return;

      const href = link.getAttribute('href');
      if (!href || href.charAt(0) === '#') return;
      if (/^(mailto:|tel:|javascript:)/i.test(href)) return;
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return;

      /* Native cross-document View Transitions take over on http(s). */
      if (nativeVT) return;

      event.preventDefault();
      navigateWithTransition(href);
    });
  }

  /* ------------------------------------------------------------------------
     Global keyboard: O toggles overview, Escape closes the topmost layer
     ------------------------------------------------------------------------ */
  function initKeys() {
    on(document, 'keydown', (event) => {
      if (event.defaultPrevented) return;
      const target = event.target;
      const typing = target && (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable
      );
      if (typing) return;

      if (event.key === 'Escape') {
        if (state.overviewOpen && state.closeOverview) {
          event.preventDefault();
          state.closeOverview();
          return;
        }
        if (state.panelOpen && state.closePanel) {
          event.preventDefault();
          state.closePanel();
          return;
        }
        if ((state.navPinned || state.navHovered) && state.collapseNavAgain) {
          event.preventDefault();
          state.collapseNavAgain();
        }
        return;
      }

      if ((event.key === 'o' || event.key === 'O') && !event.metaKey && !event.ctrlKey && !event.altKey && !event.repeat) {
        if (state.overviewOpen) {
          if (state.closeOverview) {
            event.preventDefault();
            state.closeOverview();
          }
        } else if (state.openOverview && !state.panelOpen) {
          event.preventDefault();
          state.openOverview();
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     Reduced-motion preference changes at runtime
     ------------------------------------------------------------------------ */
  function handleReducedChange(event) {
    reduced = event.matches;
    if (!reduced) return;
    $$('[data-reveal]').forEach((el) => el.classList.add('is-revealed'));
    reducedHooks.forEach((hook) => {
      try {
        hook();
      } catch (error) {
        /* keep every hook independent */
      }
    });
  }

  if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', handleReducedChange);
  else if (reduceQuery.addListener) reduceQuery.addListener(handleReducedChange);

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  initNav();
  initReveal();
  initSpotlight();
  initMagnetic();
  initPress();
  initDolly();
  initCarousel();
  initBackground();
  initPanels();
  initOverview();
  initLinks();
  initKeys();
})();

// Motion: springs computed from physics and played as CSS linear() easings, plus FLIP for lists that re-order.
// Every animation collapses to an instant change when the system asks for reduced motion.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const SAMPLES = 48, SETTLE = 0.004; // closer than this to rest reads as still

  // a damped spring from 0 to 1: response is the undamped period in seconds, damping the ratio (1 = no overshoot)
  function springCurve(response, damping) {
    const w0 = (2 * Math.PI) / response, zw = damping * w0;
    const x = damping < 1
      ? ((wd) => (t) => 1 - Math.exp(-zw * t) * (Math.cos(wd * t) + (zw / wd) * Math.sin(wd * t)))(w0 * Math.sqrt(1 - damping * damping))
      : (t) => 1 - Math.exp(-w0 * t) * (1 + w0 * t);
    let end = Math.log(1 / SETTLE) / zw; // when the envelope falls under SETTLE
    if (damping >= 1) while (Math.abs(1 - x(end)) > SETTLE) end *= 1.1;
    const points = Array.from({ length: SAMPLES + 1 }, (_, i) => +x((end * i) / SAMPLES).toFixed(4));
    points[SAMPLES] = 1;
    return { easing: `linear(${points.join(', ')})`, duration: Math.round(end * 1000) };
  }
  const PRESETS = {
    snappy: springCurve(0.32, 0.86), // selection, small moves
    smooth: springCurve(0.42, 1),    // layout, re-ordering
    bouncy: springCurve(0.5, 0.74),  // the panel arriving, tokens landing
    gentle: springCurve(0.6, 1),     // big morphs
  };
  const OUT = { easing: 'cubic-bezier(.4, 0, 1, 1)', duration: 140 };
  // the same springs for CSS transitions: var(--snappy) and var(--snappy-ms)
  Object.entries(PRESETS).forEach(([k, v]) => {
    document.documentElement.style.setProperty(`--${k}`, v.easing);
    document.documentElement.style.setProperty(`--${k}-ms`, `${v.duration}ms`);
  }); // leaving is quicker than arriving, as on the Mac

  // play keyframes on an element; resolves when done (at once with reduced motion)
  function animate(el, frames, timing = 'smooth', extra = {}) {
    if (!el) return Promise.resolve();
    const t = typeof timing === 'string' ? (timing === 'out' ? OUT : PRESETS[timing]) : timing;
    const a = el.animate(frames, { duration: reduce.matches ? 0 : t.duration, easing: t.easing, fill: 'both', ...extra });
    return a.finished.then(() => a, () => a);
  }

  // FLIP: remember where each keyed child was, change the DOM, then slide every survivor from its old place;
  // children that are new rise in with a small stagger
  function flip(container, mutate, { stagger = 14, enter = true } = {}) {
    const before = new Map();
    container.querySelectorAll('[data-key]').forEach((n) => before.set(n.dataset.key, n.offsetTop));
    mutate();
    if (reduce.matches) return;
    let fresh = 0;
    container.querySelectorAll('[data-key]').forEach((n) => {
      const was = before.get(n.dataset.key);
      if (was == null) {
        if (!enter) return;
        const delay = Math.min(fresh++, 8) * stagger;
        n.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
          { duration: PRESETS.smooth.duration, easing: PRESETS.smooth.easing, delay, fill: 'backwards' });
        return;
      }
      const dy = was - n.offsetTop;
      if (Math.abs(dy) > 0.5) n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], PRESETS.smooth);
    });
  }

  // fly a copy of one element to where another is, e.g. a row's name into the search bar or a preview to full screen
  function fly(from, toRect, { timing = 'bouncy', fade = false, radius } = {}) {
    const r = from.getBoundingClientRect();
    if (!r.width || !r.height) return Promise.resolve(null); // hidden (Seek opened from a closed state): nothing to fly
    const ghost = from.cloneNode(true);
    Object.assign(ghost.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
      margin: 0, zIndex: 100, pointerEvents: 'none', transformOrigin: '0 0' });
    document.body.append(ghost);
    const sx = toRect.width / r.width, sy = toRect.height / r.height;
    const end = { transform: `translate(${toRect.left - r.left}px, ${toRect.top - r.top}px) scale(${sx}, ${sy})`, opacity: fade ? 0 : 1 };
    if (radius != null) end.borderRadius = radius;
    return animate(ghost, [{ transform: 'none', opacity: 1 }, end], timing).then(() => ghost);
  }

  window.Motion = { animate, flip, fly, spring: (name) => PRESETS[name], get reduced() { return reduce.matches; } };
})();

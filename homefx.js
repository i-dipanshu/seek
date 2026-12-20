// Motion on the new tab: dock magnification, the spring orb behind the desk, the dock hop. Taken from the author's
// homepage; keep the two alike.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // macOS dock: icons near the pointer grow on a cosine falloff, eased toward their target every frame
  const LONG_MAX = 1.35;
  function magnify(dock, { max = 1.6, reach = 150 } = {}) {
    const cur = new Map(); // scale per icon; icons can be added later (recent tabs), so they are looked up every frame
    let x = null, raf = 0;
    const frame = () => {
      raf = 0;
      const apps = [...dock.querySelectorAll('.app')];
      const centres = apps.map((a) => { const r = a.getBoundingClientRect(); return r.left + r.width / 2; });
      let moving = false;
      apps.forEach((a, i) => {
        const d = x == null ? Infinity : Math.abs(x - centres[i]);
        // a dock too long for the screen scrolls: there icons grow in place (--m, a transform) instead of in width,
        // so the row doesn't shove about under the pointer
        const long = dock.classList.contains('long'), top = long ? LONG_MAX : max;
        const target = d < reach ? 1 + (top - 1) * Math.cos((d / reach) * (Math.PI / 2)) ** 2 : 1;
        let s = cur.get(a) || 1;
        s += (target - s) * 0.3;
        if (Math.abs(target - s) < 0.002) s = target; else moving = true;
        cur.set(a, s);
        a.style.setProperty(long ? '--m' : '--s', s.toFixed(3));
        a.style.setProperty(long ? '--s' : '--m', '1');
      });
      if (moving) raf = requestAnimationFrame(frame);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    dock.addEventListener('pointermove', (e) => { x = e.clientX; kick(); });
    dock.addEventListener('pointerleave', () => { x = null; kick(); });
  }

  // the background orb chases the pointer on a spring (stiffness 200, damping 18, mass 1, the feel of motion.dev's
  // default), stretching along its direction of travel; at rest it stops animating. Reduced motion: it jumps.
  function orb(node, { k = 200, c = 18 } = {}) {
    const p = { x: innerWidth * 0.64, y: innerHeight * 0.31 }, t = { ...p }, v = { x: 0, y: 0 };
    let raf = 0, last = 0;
    const paint = () => {
      const sp = Math.hypot(v.x, v.y);
      node.style.setProperty('--ox', `${p.x.toFixed(1)}px`);
      node.style.setProperty('--oy', `${p.y.toFixed(1)}px`);
      node.style.setProperty('--oa', `${Math.atan2(v.y, v.x).toFixed(3)}rad`);
      node.style.setProperty('--osx', Math.min(1.7, 1 + sp / 2600).toFixed(3));
      node.style.setProperty('--osy', Math.max(0.7, 1 - sp / 6000).toFixed(3));
    };
    const step = (now) => {
      const dt = Math.min(0.032, last ? (now - last) / 1000 : 1 / 60);
      last = now;
      let moving = false;
      for (const a of ['x', 'y']) {
        v[a] += (-k * (p[a] - t[a]) - c * v[a]) * dt;
        p[a] += v[a] * dt;
        if (Math.abs(v[a]) > 2 || Math.abs(t[a] - p[a]) > 0.5) moving = true;
      }
      if (!moving) { v.x = 0; v.y = 0; }
      paint();
      raf = moving ? requestAnimationFrame(step) : 0;
      if (!raf) last = 0;
    };
    addEventListener('pointermove', (e) => {
      t.x = e.clientX; t.y = e.clientY;
      if (reduce.matches) { p.x = t.x; p.y = t.y; paint(); return; }
      if (!raf) raf = requestAnimationFrame(step);
    });
    paint();
  }

  // the launch hop of a dock icon
  function bounce(node) {
    node.classList.remove('bounce');
    void node.offsetWidth;
    node.classList.add('bounce');
    node.addEventListener('animationend', () => node.classList.remove('bounce'), { once: true });
  }

  window.Fx = { magnify, orb, bounce };
})();

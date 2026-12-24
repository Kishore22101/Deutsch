(() => {
  const add = c => { const d = document.createElement('div'); d.className = c; d.setAttribute('aria-hidden', 'true'); document.body.append(d); return d; };
  const bar = add('pm-bar');
  add('pm-curtain').addEventListener('animationend', e => e.target.remove());
  const root = document.documentElement;
  addEventListener('scroll', () => {
    bar.style.transform = `scaleX(${scrollY / Math.max(1, root.scrollHeight - innerHeight)})`;
    root.classList.toggle('pm-scrolled', scrollY > 20);
  }, { passive: true });
  const CARDS = '.glass-card,.diff-card,.metric-card,.trust-card';
  addEventListener('pointermove', e => {
    const c = e.target.closest?.(CARDS);
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', e.clientX - r.left + 'px');
    c.style.setProperty('--my', e.clientY - r.top + 'px');
  }, { passive: true });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.IntersectionObserver) return;

  const io = new IntersectionObserver(list => list.forEach(({ target: t, isIntersecting: v, boundingClientRect: r }) => {
    t.classList.toggle('pm-in', v);
    if (!v) t.classList.toggle('pm-up', r.top < 0);
    else if (t.matches('.q-card')) io.unobserve(t); // no replays during exams
  }));
  const letters = s => window.Intl?.Segmenter ? [...new Intl.Segmenter().segment(s)].map(x => x.segment) : [...s];
  const skip = el => el.dataset.pm || el.closest('.dmat-modal-overlay,.auth-modal-backdrop,.exam-container,.clara-backdrop');

  function split(h) {
    if (skip(h)) return;
    h.dataset.pm = 1;
    const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    if (!h.id && !h.querySelector('[id]')) h.setAttribute('aria-label', h.textContent.replace(/\s+/g, ' ').trim());
    let i = 0;
    nodes.forEach(n => {
      if (n.parentElement.closest('svg')) return;
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(word => {
        if (!word.trim()) return frag.append(word);
        const w = document.createElement('span');
        w.className = 'pm-w';
        letters(word).forEach(ch => {
          const c = document.createElement('span');
          c.className = 'pm-c';
          c.textContent = ch;
          c.style.setProperty('--i', Math.min(i++, 40));
          w.append(c);
        });
        frag.append(w);
      });
      n.replaceWith(frag);
    });
    h.classList.add('pm-split');
    io.observe(h);
  }

  function scan() {
    document.querySelectorAll('h1,h2,h3,h4,.diff-title,.card-title').forEach(split);
    document.querySelectorAll(CARDS + ',.q-card,.lp-section-head,.lp-section p,.page-hero p,footer,main p,main li,.h-stat-item,.lp-dash-kpi,.lp-faq-item,.lp-price-card,.sr-stat,.ak-list a,.ak-tips>div,.ak-track>div').forEach(el => {
      if (skip(el)) return;
      el.dataset.pm = 1;
      el.style.setProperty('--d', ([...el.parentElement.children].indexOf(el) % 4) * 80 + 'ms');
      el.classList.add('pm-r');
      io.observe(el);
    });
  }
  scan();
  let timer;
  new MutationObserver(() => { timer ||= setTimeout(() => { timer = 0; scan(); }, 80); })
    .observe(document.body, { childList: true, subtree: true });
})();

// cinematic layer: off for reduced motion and on test pages
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (/official_exam|figures|math|latin|assessment|practice|admin/.test(location.pathname)) return;
  const el = (tag, cls, to = document.body) => { const n = document.createElement(tag); n.className = cls; n.setAttribute('aria-hidden', 'true'); to.append(n); return n; };
  let seen;
  try { seen = sessionStorage.cnIntro; sessionStorage.cnIntro = 1; } catch {}
  if (/^\/(index(\.html)?)?$/.test(location.pathname) && !seen) {
    const intro = el('div', 'cn-intro');
    intro.innerHTML = '<b></b><b></b><p>Learning Portal</p>';
    setTimeout(() => intro.remove(), 2750);
  }
  const hero = document.querySelector('.page-hero');
  if (hero) {
    addEventListener('scroll', () => hero.style.setProperty('--p', Math.min(1, scrollY / (innerHeight * .85))), { passive: true });
    const c = el('canvas', 'cn-dust', hero), x = c.getContext('2d');
    const dots = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.5 + .3, v: Math.random() * .0006 + .0001 }));
    (function draw() {
      if (c.offsetWidth && scrollY < innerHeight) {
        if (c.width !== c.offsetWidth || c.height !== c.offsetHeight) { c.width = c.offsetWidth; c.height = c.offsetHeight; }
        x.clearRect(0, 0, c.width, c.height);
        dots.forEach(d => {
          d.y = (d.y - d.v + 1) % 1;
          x.fillStyle = `rgba(255,255,255,${d.r / 3})`;
          x.beginPath(); x.arc(d.x * c.width, d.y * c.height, d.r, 0, 7); x.fill();
        });
      }
      requestAnimationFrame(draw);
    })();
  }
  const TILT = '.glass-card:not(.locked),.lp-price-card', PULL = '.lp-btn-primary,.lp-btn-secondary,.btn-primary';
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const card = e.target.closest?.(TILT), btn = e.target.closest?.(PULL);
    if (card) {
      const r = card.getBoundingClientRect();
      card.style.transform = `perspective(900px) rotateX(${(.5 - (e.clientY - r.top) / r.height) * 7}deg) rotateY(${((e.clientX - r.left) / r.width - .5) * 7}deg)`;
    }
    if (btn) {
      const r = btn.getBoundingClientRect();
      btn.style.translate = `${(e.clientX - r.left - r.width / 2) * .15}px ${(e.clientY - r.top - r.height / 2) * .3}px`;
    }
  }, { passive: true });
  addEventListener('pointerout', e => {
    const n = e.target.closest?.(TILT + ',' + PULL);
    if (n && !n.contains(e.relatedTarget)) { n.style.transform = ''; n.style.translate = ''; }
  });
})();

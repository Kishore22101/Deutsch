// portal_ux.js – Lightweight Monochrome UI/UX Motion & Polish Engine
// Respects prefers-reduced-motion. Zero dependencies.

(function () {
  'use strict';

  if (window.__lpUxInit) return;
  window.__lpUxInit = true;

  const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initHeaderScroll() {
    const header = document.querySelector('.site-header');
    if (!header) return;

    let bar = document.getElementById('lp-scroll-progress');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'lp-scroll-progress';
      bar.className = 'lp-scroll-progress';
      bar.setAttribute('aria-hidden', 'true');
      header.appendChild(bar);
    }

    let ticking = false;
    function update() {
      ticking = false;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      header.classList.toggle('is-scrolled', y > 12);
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const pct = max > 0 ? Math.min(100, Math.max(0, (y / max) * 100)) : 0;
      bar.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
    }

    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  function initRevealAnimations() {
    const selectors = [
      '.page-hero',
      '.hub-option-card',
      '.dmat-cat-card',
      '.lp-step-card',
      '.lp-clara-card',
      '.lp-price-card',
      '.lp-faq-item',
      '.lp-final-cta',
      '.lp-progress-box',
      '.lp-unlock-box',
      '.lp-resume-card',
      '.lp-dash-kpi',
      '.action-card',
      '.trust-card',
      '.subject-card',
      '.cards-grid > .glass-card'
    ];
    const nodes = Array.from(document.querySelectorAll(selectors.join(',')));
    if (!nodes.length) return;

    if (REDUCED || typeof IntersectionObserver !== 'function') {
      nodes.forEach(el => el.classList.add('is-revealed'));
      return;
    }

    // Group siblings for crisp stagger delays
    const siblingCounts = new WeakMap();
    nodes.forEach(el => {
      if (el.dataset.lpRevealBound) return;
      el.dataset.lpRevealBound = '1';
      el.classList.add('lp-reveal');
      const parent = el.parentElement;
      if (parent) {
        const idx = siblingCounts.get(parent) || 0;
        siblingCounts.set(parent, idx + 1);
        const delay = Math.min(idx * 55, 280);
        el.style.setProperty('--lp-reveal-delay', `${delay}ms`);
      }
    });

    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -24px 0px' });

    nodes.forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        requestAnimationFrame(() => el.classList.add('is-revealed'));
      } else {
        io.observe(el);
      }
    });

    // Safety fallback: ensure nothing ever remains hidden after view switches (e.g., #german)
    function revealVisible() {
      nodes.forEach(el => {
        if (el.classList.contains('is-revealed')) return;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight * 1.15) {
          el.classList.add('is-revealed');
          io.unobserve(el);
        }
      });
    }
    window.addEventListener('hashchange', () => setTimeout(revealVisible, 60));
    window.addEventListener('lp-progress-updated', () => setTimeout(revealVisible, 60));
    setTimeout(revealVisible, 1200);
  }

  function initSpotlightCards() {
    if (REDUCED || (window.matchMedia && !window.matchMedia('(hover: hover)').matches)) return;
    const cards = document.querySelectorAll('.hub-option-card, .dmat-cat-card, .lp-price-card, .lp-dash-kpi, .lp-step-card, .lp-clara-card, .action-card, .trust-card');
    cards.forEach(card => {
      card.classList.add('lp-spotlight');
      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
        const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
        card.style.setProperty('--mx', `${x.toFixed(1)}%`);
        card.style.setProperty('--my', `${y.toFixed(1)}%`);
      }, { passive: true });
    });
  }

  function initFaqSmooth() {
    document.querySelectorAll('details.lp-faq-item').forEach(details => {
      details.addEventListener('toggle', () => {
        if (details.open && !REDUCED) {
          const p = details.querySelector('p, .lp-faq-body');
          if (p) {
            p.classList.remove('lp-faq-anim');
            void p.offsetWidth;
            p.classList.add('lp-faq-anim');
          }
        }
      });
    });
  }

  function boot() {
    initHeaderScroll();
    initRevealAnimations();
    initSpotlightCards();
    initFaqSmooth();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

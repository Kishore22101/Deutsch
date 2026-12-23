(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.HeroMotion = api;
  }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  function normalizeSlideIndex(index, total) {
    if (!Number.isFinite(total) || total <= 0) return 0;
    const mod = Math.floor(index) % total;
    return mod < 0 ? mod + total : mod;
  }

  function nextSlideIndex(current, total, delta) {
    const step = Number.isFinite(delta) ? delta : 1;
    return normalizeSlideIndex(current + step, total);
  }

  function formatCounter(index, total) {
    const safeTotal = Math.max(1, Math.floor(total || 1));
    const safeIndex = normalizeSlideIndex(index, safeTotal);
    const pad = (n) => String(n).padStart(2, '0');
    return {
      current: pad(safeIndex + 1),
      total: pad(safeTotal)
    };
  }

  function getSwipeDirection(startX, endX, startY, endY, threshold) {
    const minDistance = Number.isFinite(threshold) ? threshold : 44;
    const dx = endX - startX;
    const dy = endY - startY;
    if (Math.abs(dx) < minDistance || Math.abs(dx) <= Math.abs(dy) * 1.2) {
      return 0;
    }
    return dx < 0 ? 1 : -1;
  }

  function mountHeroShowcase() {
    if (typeof document === 'undefined') return null;
    const showcase = document.getElementById('hero-showcase');
    if (!showcase) return null;

    const slides = Array.from(showcase.querySelectorAll('.hero-slide'));
    if (slides.length === 0) return null;

    const dots = Array.from(showcase.querySelectorAll('.hero-dot-btn'));
    const counterCurrent = showcase.querySelector('[data-hero-current]');
    const counterTotal = showcase.querySelector('[data-hero-total]');
    const stageLabel = showcase.querySelector('[data-hero-label]');
    const prevBtn = showcase.querySelector('[data-hero-prev]');
    const nextBtn = showcase.querySelector('[data-hero-next]');
    const scrollBtn = document.getElementById('hero-scroll-btn');
    const homeSection = document.getElementById('section-home-menu');

    const AUTO_MS = 5000;
    const EXIT_CLEANUP_MS = 1150;
    const reducedMotion = typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let currentIndex = 0;
    let timerId = null;
    let cleanupTimers = [];
    let isHovered = false;
    let isFocused = false;
    let touchStartX = null;
    let touchStartY = null;

    function isHomeVisible() {
      if (!homeSection) return true;
      return !homeSection.classList.contains('hidden');
    }

    function clearCleanupTimers() {
      cleanupTimers.forEach((id) => window.clearTimeout(id));
      cleanupTimers = [];
    }

    function stopTimer() {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    }

    function syncPauseClass() {
      const paused = isHovered || isFocused || document.hidden || !isHomeVisible();
      showcase.classList.toggle('is-paused', paused);
      return paused;
    }

    function scheduleAutoAdvance() {
      stopTimer();
      if (slides.length <= 1 || reducedMotion) return;
      if (syncPauseClass()) return;
      timerId = window.setTimeout(() => {
        goTo(nextSlideIndex(currentIndex, slides.length, 1));
      }, AUTO_MS);
    }

    function restartProgressDot(index) {
      dots.forEach((dot, i) => {
        dot.classList.remove('is-active', 'is-done');
        dot.removeAttribute('aria-current');
        if (i < index) {
          dot.classList.add('is-done');
        }
      });
      const activeDot = dots[index];
      if (!activeDot) return;
      // Force reflow so the hairline progress animation restarts cleanly
      void activeDot.offsetWidth;
      activeDot.classList.add('is-active');
      activeDot.setAttribute('aria-current', 'true');
    }

    function updateMeta(index) {
      const formatted = formatCounter(index, slides.length);
      if (counterCurrent) counterCurrent.textContent = formatted.current;
      if (counterTotal) counterTotal.textContent = formatted.total;
      const activeSlide = slides[index];
      if (stageLabel && activeSlide) {
        stageLabel.textContent = activeSlide.getAttribute('data-stage-label') || '';
      }
      showcase.setAttribute('data-active-slide', String(index));
    }

    function goTo(targetIndex) {
      const next = normalizeSlideIndex(targetIndex, slides.length);
      if (next === currentIndex) {
        restartProgressDot(currentIndex);
        scheduleAutoAdvance();
        return;
      }

      const prevSlide = slides[currentIndex];
      const nextSlide = slides[next];

      clearCleanupTimers();
      slides.forEach((slide, i) => {
        if (i !== currentIndex && i !== next) {
          slide.classList.remove('is-active', 'is-exiting', 'is-initial');
          slide.setAttribute('aria-hidden', 'true');
        }
      });

      prevSlide.classList.remove('is-active', 'is-initial');
      prevSlide.classList.add('is-exiting');
      prevSlide.setAttribute('aria-hidden', 'true');

      nextSlide.classList.remove('is-exiting', 'is-initial', 'is-active');
      void nextSlide.offsetWidth;
      nextSlide.classList.add('is-active');
      nextSlide.setAttribute('aria-hidden', 'false');

      currentIndex = next;
      updateMeta(currentIndex);
      restartProgressDot(currentIndex);

      const cleanupId = window.setTimeout(() => {
        prevSlide.classList.remove('is-exiting');
      }, reducedMotion ? 280 : EXIT_CLEANUP_MS);
      cleanupTimers.push(cleanupId);

      scheduleAutoAdvance();
    }

    // Bind initial state cleanly
    slides.forEach((slide, i) => {
      slide.classList.remove('is-active', 'is-exiting', 'is-initial');
      if (i === 0) {
        slide.classList.add('is-initial');
        slide.setAttribute('aria-hidden', 'false');
      } else {
        slide.setAttribute('aria-hidden', 'true');
      }
    });
    updateMeta(0);
    restartProgressDot(0);
    scheduleAutoAdvance();

    // Controls
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        goTo(nextSlideIndex(currentIndex, slides.length, -1));
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        goTo(nextSlideIndex(currentIndex, slides.length, 1));
      });
    }

    dots.forEach((dot) => {
      dot.addEventListener('click', () => {
        const idx = Number(dot.getAttribute('data-slide-to'));
        goTo(idx);
      });
    });

    // Slide action buttons that trigger existing app actions
    showcase.querySelectorAll('[data-hero-action="german"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const germanCard = document.getElementById('hub-opt-german');
        if (germanCard) germanCard.click();
      });
    });

    showcase.querySelectorAll('[data-hero-action="clara"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const claraFab = document.getElementById('lp-ai-fab');
        if (claraFab) {
          claraFab.click();
        }
      });
    });

    // Bottom-right circular scroll button -> scrolls smoothly to the 2 track cards
    if (scrollBtn) {
      scrollBtn.addEventListener('click', () => {
        const tracks = document.getElementById('hub-tracks');
        if (tracks) {
          tracks.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
        }
      });
    }

    // Pause on hover & focus within showcase
    showcase.addEventListener('mouseenter', () => {
      isHovered = true;
      stopTimer();
      syncPauseClass();
    });

    showcase.addEventListener('mouseleave', () => {
      isHovered = false;
      scheduleAutoAdvance();
    });

    showcase.addEventListener('focusin', () => {
      isFocused = true;
      stopTimer();
      syncPauseClass();
    });

    showcase.addEventListener('focusout', (event) => {
      if (!showcase.contains(event.relatedTarget)) {
        isFocused = false;
        scheduleAutoAdvance();
      }
    });

    // Keyboard navigation when showcase holds focus
    showcase.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goTo(nextSlideIndex(currentIndex, slides.length, 1));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goTo(nextSlideIndex(currentIndex, slides.length, -1));
      }
    });

    // Touch swipe support on mobile
    showcase.addEventListener('touchstart', (event) => {
      if (!event.touches || event.touches.length === 0) return;
      touchStartX = event.touches[0].clientX;
      touchStartY = event.touches[0].clientY;
    }, { passive: true });

    showcase.addEventListener('touchend', (event) => {
      if (touchStartX === null || !event.changedTouches || event.changedTouches.length === 0) {
        touchStartX = null;
        touchStartY = null;
        return;
      }
      const dir = getSwipeDirection(
        touchStartX,
        event.changedTouches[0].clientX,
        touchStartY,
        event.changedTouches[0].clientY,
        44
      );
      touchStartX = null;
      touchStartY = null;
      if (dir !== 0) {
        goTo(nextSlideIndex(currentIndex, slides.length, dir));
      }
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopTimer();
        syncPauseClass();
      } else {
        scheduleAutoAdvance();
      }
    });

    // Pause cleanly when switching to #german levels view
    if (homeSection && typeof MutationObserver === 'function') {
      const observer = new MutationObserver(() => {
        if (isHomeVisible()) {
          scheduleAutoAdvance();
        } else {
          stopTimer();
          syncPauseClass();
        }
      });
      observer.observe(homeSection, { attributes: true, attributeFilter: ['class'] });
    }

    return {
      goTo,
      getCurrentIndex: () => currentIndex,
      next: () => goTo(nextSlideIndex(currentIndex, slides.length, 1)),
      prev: () => goTo(nextSlideIndex(currentIndex, slides.length, -1))
    };
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountHeroShowcase);
    } else {
      mountHeroShowcase();
    }
  }

  return {
    normalizeSlideIndex,
    nextSlideIndex,
    formatCounter,
    getSwipeDirection,
    mountHeroShowcase
  };
});

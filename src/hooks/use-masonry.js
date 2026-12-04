import { useLayoutEffect, useRef } from 'react';

const MIN_MOVE_PX = 0.5;
const RESIZING_CLASS = 'resizing';

const prefersReducedMotion = () =>
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Masonry on top of CSS Grid. The grid keeps its normal column template; rows
// are tiny fixed tracks (`grid-auto-rows`, `row-gap: 0`) and each child spans
// as many tracks as its height plus the vertical gap — which reuses the
// grid's `column-gap` so both directions match.
//
// A ResizeObserver re-spans a child whenever its height changes
// (expand/collapse, KPIs loading in, minimizing), and animates the change:
// - children that move are FLIP-animated via their CSS `transition: transform`;
// - the resized child's box (its first element child) is held at its old
//   height and released to the new one while the child carries the
//   `resizing` class, which is expected to supply a `transition: height` and
//   clip the content the box hasn't grown to reveal yet.
// The span is set to the final height up front, so the box grows into space
// that the children below are already sliding to make. Column-width changes
// (window resize) and reduced motion snap instead of animating.
const useMasonry = (gridRef) => {
  const state = useRef({
    grid: null,
    resize: null,
    mutation: null,
    observed: new Set(),
    // Children whose box height is mid-animation.
    resizing: new Set(),
    width: null,
  }).current;

  useLayoutEffect(() => {
    const finishResize = (el) => {
      el.classList.remove(RESIZING_CLASS);
      const box = el.firstElementChild;
      if (box) {
        box.style.height = '';
        box.style.boxSizing = '';
      }
      state.resizing.delete(el);
    };

    state.layout = () => {
      const { grid } = state;
      if (!grid) return;

      const items = [...grid.children];
      const styles = window.getComputedStyle(grid);
      const track = parseFloat(styles.gridAutoRows) || 1;
      const gap = parseFloat(styles.columnGap) || 0;

      const width = grid.clientWidth;
      const animate = state.width === width && !prefersReducedMotion();
      state.width = width;

      // FIRST: where each already-placed child is on screen right now, and
      // how tall its box looks — mid-animation boxes report their in-flight
      // height, the rest their last measured one (their content has already
      // changed, so offsetHeight would be the new height).
      const first = new Map();
      for (const el of items) {
        if (!el.dataset.span) continue;
        first.set(el, {
          rect: el.getBoundingClientRect(),
          height: state.resizing.has(el)
            ? el.offsetHeight
            : Number(el.dataset.height),
        });
      }

      // Release any in-flight height animation so the natural height can be
      // measured; it restarts below from where it was.
      const wasResizing = state.resizing.size > 0;
      for (const el of [...state.resizing]) finishResize(el);

      let changed = false;
      for (const el of items) {
        const height = el.offsetHeight;
        const span = String(Math.max(1, Math.ceil((height + gap) / track)));
        el.dataset.height = String(height);
        if (el.dataset.span !== span) {
          el.dataset.span = span;
          el.style.gridRowEnd = `span ${span}`;
          changed = true;
        }
      }
      if ((!changed && !wasResizing) || !animate || first.size === 0) return;

      // LAST: cancel in-flight transitions so rects reflect the new layout,
      // then INVERT each moved child back to where it was and each resized box
      // back to its old height...
      for (const el of first.keys()) el.style.transition = 'none';
      const resized = [];
      for (const [el, from] of first) {
        const to = el.getBoundingClientRect();
        const dx = from.rect.left - to.left;
        const dy = from.rect.top - to.top;
        if (Math.abs(dx) > MIN_MOVE_PX || Math.abs(dy) > MIN_MOVE_PX) {
          el.style.transform = `translate(${dx}px, ${dy}px)`;
        }
        const box = el.firstElementChild;
        if (box && Math.abs(from.height - to.height) > MIN_MOVE_PX) {
          // Heights are measured border-box; hold the box the same way.
          box.style.boxSizing = 'border-box';
          box.style.height = `${from.height}px`;
          resized.push([el, box, to.height]);
        }
      }
      // ...force a style flush so the inverted state is committed, then PLAY
      // by releasing everything to its CSS transitions.
      void grid.offsetWidth;
      for (const el of first.keys()) {
        el.style.transition = '';
        el.style.transform = '';
      }
      for (const [el, box, height] of resized) {
        el.classList.add(RESIZING_CLASS);
        box.style.height = `${height}px`;
        state.resizing.add(el);
      }
    };

    // An animating box changes size every frame; those notifications are our
    // own doing, so only re-layout for children that aren't mid-animation.
    state.resize = new ResizeObserver((entries) => {
      if (entries.some((e) => !state.resizing.has(e.target))) state.layout();
    });

    // A held box no longer resizes with its content, so watch for content
    // changes inside one (e.g. collapsing mid-expand) to retarget it.
    state.mutation = new MutationObserver((records) => {
      if (state.resizing.size === 0) return;
      const resizing = [...state.resizing];
      if (records.some((r) => resizing.some((el) => el.contains(r.target)))) {
        state.layout();
      }
    });

    state.onTransitionEnd = (e) => {
      if (e.propertyName !== 'height') return;
      const el = e.target.parentElement;
      if (state.resizing.has(el) && e.target === el.firstElementChild) {
        finishResize(el);
      }
    };

    return () => {
      state.resize.disconnect();
      state.mutation.disconnect();
      state.grid?.removeEventListener('transitionend', state.onTransitionEnd);
      state.grid = null;
      state.observed.clear();
      state.resizing.clear();
    };
  }, [state]);

  // Keep the observers attached to the current grid element and its current
  // children. Observing a new child fires the ResizeObserver for it, which
  // assigns its initial span.
  useLayoutEffect(() => {
    const grid = gridRef.current;

    if (grid !== state.grid) {
      state.grid?.removeEventListener('transitionend', state.onTransitionEnd);
      state.resize.disconnect();
      state.mutation.disconnect();
      state.observed.clear();
      state.resizing.clear();
      state.width = null;
      state.grid = grid;
      if (grid) {
        grid.addEventListener('transitionend', state.onTransitionEnd);
        state.mutation.observe(grid, { childList: true, subtree: true });
      }
    }
    if (!grid) return;

    const current = new Set(grid.children);
    for (const el of state.observed) {
      if (!current.has(el)) {
        state.resize.unobserve(el);
        state.observed.delete(el);
        state.resizing.delete(el);
      }
    }
    for (const el of current) {
      if (!state.observed.has(el)) {
        state.resize.observe(el);
        state.observed.add(el);
      }
    }
  });
};

export default useMasonry;

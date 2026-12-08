import {useLayoutEffect, type RefObject} from 'react';

const focusable = 'button, input, select, textarea, a[href], summary, [tabindex]';

function tabStops(surface: HTMLElement) {
  return Array.from(surface.querySelectorAll<HTMLElement>(focusable)).filter(node =>
    node.tabIndex >= 0 && !node.matches(':disabled') && !node.closest('[inert]') &&
    node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible');
}

export function trapSurfaceFocus(surface: HTMLElement) {
  const focusFirst = () => (tabStops(surface)[0] ?? surface.querySelector<HTMLElement>('[role="dialog"]'))?.focus();
  const keepFocus = (event: FocusEvent) => {
    if (event.target instanceof Node && !surface.contains(event.target)) focusFirst();
  };
  const key = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Tab') {
      const controls = tabStops(surface);
      const index = controls.findIndex(node => node === document.activeElement);
      event.preventDefault();
      if (!controls.length) return;
      const next = index < 0 ? (event.shiftKey ? controls.length - 1 : 0)
        : (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
      controls[next].focus();
    } else if ((event.key === 'Enter' || event.key === ' ') &&
      !(event.target instanceof Node && surface.contains(event.target))) {
      event.preventDefault();
      event.stopPropagation();
      focusFirst();
    }
  };
  document.addEventListener('focusin', keepFocus, true);
  document.addEventListener('keydown', key, true);
  return () => {
    document.removeEventListener('focusin', keepFocus, true);
    document.removeEventListener('keydown', key, true);
  };
}

export function useDirectoryFocus(
  overlay: RefObject<HTMLDivElement>, scope: string, lastResult: RefObject<HTMLElement>
) {
  // The original overview button stays mounted while its float is hidden.
  useLayoutEffect(() => {
    const app = overlay.current?.parentElement;
    const opener = app?.querySelector<HTMLElement>('[data-float-id="enterprise"] button');
    return () => {
      requestAnimationFrame(() => {
        if (!app?.isConnected || app.querySelector('.enterprise-dialog, .atlas-assistant[open], .card-overlay, .image-lightbox')) return;
        const target = opener?.getClientRects().length ? opener : app.querySelector<HTMLElement>('.return-root');
        target?.focus({preventScroll:true});
      });
    };
  }, [overlay]);

  useLayoutEffect(() => {
    const directory = overlay.current;
    const app = directory?.parentElement;
    if (!directory || !app) return;
    const surface = scope === 'directory' ? directory : scope === 'image'
      ? app.querySelector<HTMLElement>(':scope > .image-lightbox')
      : app.querySelector<HTMLElement>(':scope > .card-overlay');
    if (!surface) return;
    const inactive = Array.from(app.children).filter(child => child !== surface && !child.hasAttribute('inert'));
    inactive.forEach(child => child.setAttribute('inert', ''));

    const focusFirst = () => (tabStops(surface)[0] ?? surface.querySelector<HTMLElement>('[role="dialog"]'))?.focus();
    const remembered = scope === 'directory' ? lastResult.current : null;
    if (remembered && surface.contains(remembered) && remembered.isConnected) {
      remembered.focus({preventScroll:true});
    } else if (!surface.contains(document.activeElement)) {
      const close = surface.querySelector<HTMLElement>('.function-close,.card-close');
      if (close) close.focus({preventScroll:true});
      else focusFirst();
    }

    const releaseFocus = trapSurfaceFocus(surface);
    return () => {
      releaseFocus();
      inactive.forEach(child => child.removeAttribute('inert'));
    };
  }, [overlay, scope, lastResult]);
}

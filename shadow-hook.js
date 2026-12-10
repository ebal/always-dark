'use strict';

/*
 * Always Dark: shadow root announcer
 *
 * Runs in the page's own JavaScript world (manifest "world": "MAIN") at
 * document_start, before the page's scripts. It wraps
 * Element.prototype.attachShadow so that every new shadow root is announced
 * with an "always-dark-shadow-root" event on its host. content.js, in the
 * extension's isolated world, cannot see attachShadow calls itself; it
 * listens for the event and puts its rules inside the new shadow root.
 *
 * The wrapper returns exactly what the original returns and never throws on
 * its own, so pages behave as before. Nothing else is shared with the page.
 */

(() => {
  const proto = Element.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'attachShadow');
  const MARK = Symbol.for('always-dark.attachShadow');

  if (!descriptor || typeof descriptor.value !== 'function' || descriptor.value[MARK]) {
    return;
  }

  const original = descriptor.value;

  // A method definition, like the original, so it cannot be used with "new".
  const wrapper = {
    attachShadow(init) {
      const shadowRoot = original.call(this, init);

      try {
        // composed: the event must leave enclosing shadow trees to reach the
        // capturing listener on the document; content.js reads the real host
        // from composedPath(). It does not bubble, so only capturing
        // listeners ever see it.
        this.dispatchEvent(
          new CustomEvent('always-dark-shadow-root', { bubbles: false, composed: true })
        );
      } catch {
        // Announcing is best effort; the page must never notice a failure.
      }

      return shadowRoot;
    }
  };

  const attachShadow = wrapper.attachShadow;
  Object.defineProperty(attachShadow, MARK, { value: true });

  Object.defineProperty(proto, 'attachShadow', {
    ...descriptor,
    value: attachShadow
  });
})();

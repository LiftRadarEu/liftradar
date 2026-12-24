// Making elements, closing a popover from elsewhere on the page, and a phone's search kept clear of the keyboard.

// A <details> popover closes on a click elsewhere and on Escape, like the language menu.
/** @param {HTMLDetailsElement} details */
export function closeOnOutside(details) {
  document.addEventListener("click", (event) => {
    if (details.open && !details.contains(/** @type {Node} */ (event.target))) details.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !details.open) return;
    details.open = false;
    details.querySelector("summary")?.focus();
  });
}

export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

// Windows as small as a phone's, held either way.
const PHONE = "(max-width: 760px), (max-height: 500px)";
// A window that loses more height than this has the keyboard over it (the browser's own bars take less).
const KEYBOARD = 120;

// On a phone the keyboard covers the lower half of the window: while `input` has the focus, `bar` (the search with
// what's around it) goes to the top, so the results under it show. The bar has the class `searching` meanwhile, and
// `--visible`, the height the keyboard leaves.
/** @param {HTMLInputElement} input @param {HTMLElement} bar */
export function raiseOnFocus(input, bar) {
  const viewport = window.visualViewport;
  let full = 0;
  let keyboard = false;
  const focused = () => document.activeElement === input;
  const raise = () => bar.scrollIntoView({ block: "start", behavior: "instant" });
  // By the scale, so that zooming in isn't taken for the keyboard.
  const height = () => (viewport ? viewport.height * viewport.scale : innerHeight);
  const resized = () => {
    full = Math.max(full, height());
    bar.style.setProperty("--visible", `${Math.round(height())}px`);
    const covered = full - height() > KEYBOARD;
    if (covered === keyboard) return;
    keyboard = covered;
    // Again once the keyboard is up: the browser may have scrolled to the box by itself. Put away (Android keeps the
    // focus then), the search is over.
    if (keyboard) raise();
    else input.blur();
  };
  input.addEventListener("focus", () => {
    if (!matchMedia(PHONE).matches) return;
    // After the tap's own events, which are for where things were.
    requestAnimationFrame(() => {
      if (!focused()) return;
      bar.classList.add("searching");
      resized();
      raise();
      viewport?.addEventListener("resize", resized);
    });
  });
  input.addEventListener("blur", () => {
    // Not at once: a tap on a result takes the focus first, and the result mustn't move from under it.
    setTimeout(() => {
      if (focused()) return;
      viewport?.removeEventListener("resize", resized);
      keyboard = false;
      bar.classList.remove("searching");
      bar.style.removeProperty("--visible");
    }, 300);
  });
}

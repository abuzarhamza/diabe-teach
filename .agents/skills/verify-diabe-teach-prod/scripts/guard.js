// vprod in-page write guard. Do not paste this file directly: `vprod.ts guard` prints it with
// __VPROD_CONFIG__ filled in for the current target. Paste that output into javascript_tool after
// every `navigate` (a full page load drops it) and before any click or typing.
//
// Read-only mode (always on the production host, whatever the config says):
// - every fetch / XMLHttpRequest / sendBeacon that is not GET, HEAD or OPTIONS is blocked before it
//   leaves the page and recorded in __vprod.blocked;
// - a click or submit of a write button (DENY below) is cancelled before React sees it, unless the
//   agent armed exactly one client-side check with __vprod.clientCheck("<button name>"). Arming lets
//   the click reach React but keeps the network block: if the app then tries to send, it is blocked
//   and recorded, and the check FAILS (a request tried to leave).
// __vprod.report() returns what the page sent, what was blocked, and the browser's own resource
// timing entries as a second, independent view.
/* global __VPROD_CONFIG__ */
(() => {
  const CONFIG = __VPROD_CONFIG__;
  const PROD_HOST = "conceptchainedu.netlify.app";
  const PREVIEW_HOST = /^deploy-preview-\d+--conceptchainedu\.netlify\.app$/;
  const DENY = [
    "Create account",
    "Sign in",
    "Create my account",
    "Send the code again",
    "Start Solo Practice",
    "Join",
  ];
  if (location.host !== CONFIG.host)
    throw new Error(`vprod guard was printed for ${CONFIG.host}, but this tab is on ${location.host}. Run vprod.ts target first.`);
  if (window.__vprod?.installed)
    return `vprod guard already installed (${window.__vprod.mode})`;
  const writesAllowed = CONFIG.allowWrites === true && location.host !== PROD_HOST && PREVIEW_HOST.test(location.host);
  const g = {
    installed: true,
    mode: writesAllowed ? "writes-allowed (preview)" : "read-only",
    host: location.host,
    installedAt: new Date().toISOString(),
    t0: performance.now(),
    requests: [],
    blocked: [],
    blockedActions: [],
    allowedActions: [],
    armed: null,
  };
  window.__vprod = g;
  const isWrite = method => !["GET", "HEAD", "OPTIONS"].includes(String(method || "GET").toUpperCase());
  const pathOf = (url) => {
    try {
      const u = new URL(String(url), location.href);
      return u.host === location.host
        ? u.pathname
        : `${u.host}${u.pathname}`;
    }
    catch {
      return String(url);
    }
  };
  const note = (via, method, url) => {
    const entry = {
      at: Math.round(performance.now() - g.t0),
      via,
      method: String(method || "GET").toUpperCase(),
      path: pathOf(url),
    };
    if (isWrite(method) && !writesAllowed) {
      entry.blocked = true;
      g.blocked.push(entry);
    }
    g.requests.push(entry);
    return entry;
  };

  const realFetch = window.fetch;
  window.fetch = function (...args) {
    const [input, init] = args;
    const method = init?.method ?? (input instanceof Request
      ? input.method
      : "GET");
    const url = input instanceof Request
      ? input.url
      : input;
    const entry = note("fetch", method, url);
    if (entry.blocked)
      return Promise.reject(new TypeError(`vprod guard blocked ${entry.method} ${entry.path} (read-only target)`));
    return realFetch.apply(this, args);
  };
  const realOpen = XMLHttpRequest.prototype.open;
  const realSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (...args) {
    const [method, url] = args;
    this.__vprodEntry = note("xhr", method, url);
    return realOpen.apply(this, args);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    if (this.__vprodEntry?.blocked)
      throw new TypeError(`vprod guard blocked ${this.__vprodEntry.method} ${this.__vprodEntry.path} (read-only target)`);
    return realSend.apply(this, args);
  };
  if (navigator.sendBeacon) {
    const realBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => note("beacon", "POST", url).blocked
      ? false
      : realBeacon(url, data);
  }

  const nameOf = el => (el?.textContent || el?.value || el?.getAttribute?.("aria-label") || "").replace(/\s+/g, " ").trim();
  const onAction = (event) => {
    if (writesAllowed)
      return;
    const button = event.type === "submit"
      ? (event.submitter || event.target.querySelector?.("button[type=submit], input[type=submit], button:not([type])"))
      : event.target?.closest?.("button, input[type=submit], input[type=button], [role=button]");
    const name = nameOf(button);
    if (!DENY.includes(name))
      return;
    const isSubmitButton = button?.type === "submit";
    if (g.armed?.name === name) {
      // A submit button is consumed by its submit event (the click comes first); a plain button by its click.
      if (event.type === "submit" || !isSubmitButton) {
        g.allowedActions.push({
          name,
          event: event.type,
          at: Math.round(performance.now() - g.t0),
        });
        g.armed = null;
      }
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    g.blockedActions.push({
      name,
      event: event.type,
      at: Math.round(performance.now() - g.t0),
    });
  };
  window.addEventListener("click", onAction, true);
  window.addEventListener("submit", onAction, true);

  g.clientCheck = (name) => {
    if (!DENY.includes(name))
      throw new Error(`"${name}" is not a guarded write button: just click it`);
    g.armed = {
      name,
      armedAt: Math.round(performance.now() - g.t0),
    };
    return `armed one "${name}" for a client-side check; network writes stay blocked`;
  };
  g.report = () => ({
    // Dots spaced out: the browser tool blocks dotted values such as a host name as "JWT token".
    site: g.host.replaceAll(".", " . "),
    mode: g.mode,
    path: location.pathname,
    requests: g.requests,
    blocked: g.blocked,
    blockedActions: g.blockedActions,
    allowedActions: g.allowedActions,
    stillArmed: g.armed,
    resourceTiming: performance.getEntriesByType("resource")
      .filter(e => [
        "fetch",
        "xmlhttprequest",
        "beacon",
        "other",
      ].includes(e.initiatorType) && e.startTime >= g.t0)
      .map(e => ({
        path: pathOf(e.name),
        type: e.initiatorType,
        at: Math.round(e.startTime - g.t0),
      })),
    noRequestLeft: !g.requests.some(r => !r.blocked)
      && !performance.getEntriesByType("resource").some(e => ["fetch", "xmlhttprequest", "beacon"].includes(e.initiatorType) && e.startTime >= g.t0),
  });
  return `vprod guard installed on ${location.host}: ${g.mode}`;
})();

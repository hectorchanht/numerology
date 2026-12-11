// The shared Dawn chrome (https://dawnstudio.app/lib/dawn-chrome/v1/dawn-chrome.mjs),
// generated from dawn-chrome.json into chrome/dawn-chrome.html
// (node scripts/dawn-chrome.mjs sync at the repo root). Rendered verbatim with its
// markers so the served HTML is checkable by `dawn-chrome.mjs live`. Never hand-edit.
import chromeHtml from "../chrome/dawn-chrome.html?raw";

export const region = (html: string, name: string): string => {
  const open = `<!--dawn-chrome:${name}-->`;
  const close = `<!--/dawn-chrome:${name}-->`;
  const a = html.indexOf(open);
  const b = html.indexOf(close, a);
  if (a < 0 || b < 0 || !html.slice(a, b).includes(`data-dawn-chrome="${name}"`))
    throw new Error(`dawn-chrome: ${name} region missing from apps/web/chrome/dawn-chrome.html`);
  return html.slice(a, b + close.length);
};

// Module constants: React 19 re-assigns innerHTML whenever the object changes identity.
const STYLE_HTML = { __html: region(chromeHtml, "style") };
const FOOTER_HTML = { __html: region(chromeHtml, "footer") };

export function DawnStyle() {
  return <div hidden dangerouslySetInnerHTML={STYLE_HTML} />;
}

/** Fleet footer below every page; clears the fixed tab bar. */
export function DawnFooter() {
  return <div className="dawn-footer-wrap" dangerouslySetInnerHTML={FOOTER_HTML} />;
}

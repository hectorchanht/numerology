/**
 * 顯示層字形鎖——React 以外嘅靜態字(<title>、Dawn 共用 footer 呢類 innerHTML 區塊)。
 *
 * 呢啲字喺 server 以繁體正本輸出(Next metadata、dawn-chrome.html 唔准手改),
 * React 組件嘅 z()/zT() 掂唔到,所以 zhs 頁會漏繁體(conv-460/461)。呢度喺 client
 * 按 locale 將佢哋鎖去界面字形:每個 text node / 屬性記住原文(WeakMap),切返繁體
 * 就還原原文,唔會做 簡→繁 來回轉換而失真。
 *
 * 只處理 dangerouslySetInnerHTML 嘅區塊——React 管理嘅節點一律用 z()/zT()。
 */

const ATTRS = ["aria-label", "title", "alt"] as const;

const origText = new WeakMap<Text, string>();
const origAttr = new WeakMap<Element, Map<string, string>>();

/** 將 root 底下所有 text node 同 aria-label/title/alt 用 lock 轉(原文為準,冪等)。 */
export function lockDomScript(root: Element, lock: (s: string) => string): void {
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const orig = origText.get(n) ?? n.data;
    origText.set(n, orig);
    const next = lock(orig);
    if (n.data !== next) n.data = next;
  }
  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    for (const a of ATTRS) {
      const cur = el.getAttribute(a);
      if (cur == null) continue;
      let m = origAttr.get(el);
      if (!m) origAttr.set(el, (m = new Map()));
      const orig = m.get(a) ?? cur;
      m.set(a, orig);
      const next = lock(orig);
      if (cur !== next) el.setAttribute(a, next);
    }
  }
}

let titleOrig: string | null = null;
let titleLocked: string | null = null;

/**
 * document.title:Next 轉頁會寫返繁體正本;title 同上次鎖出嚟嘅唔同 → 當係新原文。
 */
export function lockDocumentTitle(doc: Document, lock: (s: string) => string): void {
  if (doc.title !== titleLocked) titleOrig = doc.title;
  const next = lock(titleOrig ?? doc.title);
  titleLocked = next;
  if (doc.title !== next) doc.title = next;
}

import {reviewAnchorRectLimit, reviewOutlineLimit, reviewProtocolVersion} from "./protocol.ts";
import {storageShimScript} from "./storage-shim.ts";

/** Install the reader relay inside the opaque artifact. Coordinates here are
 * inner viewport CSS pixels; ReviewFrame converts them before speaking to host.
 * The artifact remains untrusted: its messages are schema/source checked again.
 */
export function withReaderBridge(html: string): string {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const script = parsed.createElement("script");
  script.textContent = `(() => {${storageShimScript}
    const hostOrigin = ${JSON.stringify(window.location.origin)};
    let annotations = [];
    let boardMode = false;
    let headings = [];
    let scheduled = false;
    let lastOutline = '';
    let lastRects = '';
    const headingIds = new WeakMap();
    let nextId = 0;
    const send = data => parent.postMessage({...data, v: ${reviewProtocolVersion}}, hostOrigin);
    // Text selections may have no CSS selector. Resolve the exact quote across
    // adjacent text nodes without treating scripts or annotation UI as content.
    // Several occurrences: the one whose surroundings match what was stored when
    // the passage was selected, else the nearest to where it started, else the first.
    // A match that starts and ends on a word boundary wins a tie, so a quote
    // such as "Ris" never settles on the heading "Risks" by coming first (Q3).
    const wordChar = /[A-Za-z0-9_\u00C0-\u024F]/u;
    // Where one text node ends and the next begins (list items, cells) is a
    // boundary too: the page's text runs them together with no space.
    let nodeStarts = new Set();
    function wholeWord(text, from, length) {
      return (nodeStarts.has(from) || !wordChar.test(text.charAt(from - 1)))
        && (nodeStarts.has(from + length) || !wordChar.test(text.charAt(from + length)));
    }
    function pickOccurrence(text, quote, context) {
      const first = text.indexOf(quote);
      if (first < 0) return first;
      if (!context || typeof context.prefix !== 'string' || typeof context.suffix !== 'string') {
        for (let from = first, guard = 0; from >= 0 && guard < 2000; from = text.indexOf(quote, from + 1), guard++) {
          if (wholeWord(text, from, quote.length)) return from;
        }
        return first;
      }
      let best = first;
      let bestScore = -1;
      let bestDistance = 0;
      for (let from = first, guard = 0; from >= 0 && guard < 2000; from = text.indexOf(quote, from + 1), guard++) {
        const before = text.slice(Math.max(0, from - context.prefix.length), from);
        const after = text.slice(from + quote.length, from + quote.length + context.suffix.length);
        const score = (before === context.prefix ? 2 : 0) + (after === context.suffix ? 2 : 0) + (wholeWord(text, from, quote.length) ? 1 : 0);
        const distance = Math.abs(from - (Number(context.offset) || 0));
        if (score > bestScore || (score === bestScore && distance < bestDistance)) {best = from; bestScore = score; bestDistance = distance;}
      }
      return best;
    }
    function textIndex() {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: node => node.parentElement?.closest('script,style,noscript,[data-plannotator-vim-ui]')
          ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
      });
      const nodes = [];
      let text = '';
      let node;
      while ((node = walker.nextNode())) {
        nodes.push({node, start: text.length});
        text += node.textContent;
      }
      nodeStarts = new Set(nodes.map(item => item.start));
      return {nodes, text};
    }
    function quoteRect(quote, context) {
      if (typeof quote !== 'string' || !quote.trim()) return null;
      const {nodes, text} = textIndex();
      const start = pickOccurrence(text, quote, context);
      if (start < 0) return null;
      const end = start + quote.length;
      const first = nodes.find(item => item.start + item.node.length > start);
      const last = nodes.find(item => item.start + item.node.length >= end);
      if (!first || !last) return null;
      const range = document.createRange();
      range.setStart(first.node, start - first.start);
      range.setEnd(last.node, end - last.start);
      return range.getBoundingClientRect();
    }
    // Where each comment's passage resolves in the page, top to bottom: the
    // host numbers and lists the cards in this order in every mode (Q3, Q4).
    let orderDirty = true;
    let lastOrder = '';
    function elementOffset(index, element) {
      for (const item of index.nodes) {
        if (element.contains(item.node)) return item.start;
        if (element.compareDocumentPosition(item.node) & Node.DOCUMENT_POSITION_FOLLOWING) return item.start;
      }
      return index.text.length;
    }
    function reportOrder() {
      orderDirty = false;
      const index = textIndex();
      const placed = [];
      for (const annotation of annotations) {
        const anchor = annotation.anchor?.htmlAnchor;
        let offset = -1;
        if (anchor && typeof anchor.selector === 'string') {
          let node = null;
          try {node = document.querySelector(anchor.selector);} catch {node = null;}
          if (node) offset = elementOffset(index, node);
        } else if (typeof annotation.anchor?.originalText === 'string' && annotation.anchor.originalText.trim()) {
          offset = pickOccurrence(index.text, annotation.anchor.originalText, annotation.anchor.textContext);
        }
        if (offset >= 0) placed.push({threadId: annotation.threadId, offset});
      }
      const threadIds = placed.sort((a, b) => a.offset - b.offset).map(item => item.threadId);
      const orderJson = JSON.stringify(threadIds);
      if (orderJson !== lastOrder) {lastOrder = orderJson; send({type:'as-review-anchor-order', threadIds});}
    }
    function measure() {
      scheduled = false;
      if (orderDirty) reportOrder();
      headings = Array.from(document.querySelectorAll('h1,h2,h3')).filter(node =>
        !node.closest('[data-plannotator-vim-ui]') && node.textContent.trim() && node.getClientRects().length
      ).slice(0, ${reviewOutlineLimit});
      let active = headings[0];
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= 96) active = heading;
      }
      const entries = headings.map(heading => {
        if (!headingIds.has(heading)) headingIds.set(heading, 'as-heading-' + nextId++);
        return {id: headingIds.get(heading), title: heading.textContent.trim().slice(0, 300),
          level: Number(heading.tagName.slice(1)), active: heading === active};
      });
      const outlineJson = JSON.stringify(entries);
      if (outlineJson !== lastOutline) {lastOutline = outlineJson; send({type:'as-review-outline', entries});}
      const rects = [];
      for (const annotation of annotations) {
        const anchor = annotation.anchor?.htmlAnchor;
        let rect;
        if (anchor && typeof anchor.selector === 'string') {
          let node;
          try {node = document.querySelector(anchor.selector);} catch {continue;}
          if (!node || !node.getClientRects().length) continue;
          rect = node.getBoundingClientRect();
        } else rect = quoteRect(annotation.anchor?.originalText, annotation.anchor?.textContext);
        if (!rect || rect.width <= 0 || rect.height <= 0) continue;
        if (rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) continue;
        rects.push({threadId: annotation.threadId, x: Math.max(0, rect.x), y: Math.max(0, rect.y), width: Math.min(innerWidth, rect.right) - Math.max(0, rect.x), height: Math.min(innerHeight, rect.bottom) - Math.max(0, rect.y)});
      }
      const rectsJson = JSON.stringify(rects);
      if (rectsJson !== lastRects) {lastRects = rectsJson; send({type:'as-review-anchor-rects', rects});}
    }
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(measure);
    }
    addEventListener('message', event => {
      if (event.source !== parent || event.origin !== hostOrigin || event.data?.v !== ${reviewProtocolVersion}) return;
      const data = event.data;
      if (data.type === 'as-review-board-mode' && typeof data.enabled === 'boolean') boardMode = data.enabled;
      if (data.type === 'as-review-board-annotations' && Array.isArray(data.annotations) && data.annotations.length <= ${reviewAnchorRectLimit}) {
        annotations = data.annotations; orderDirty = true; schedule();
      }
      if (data.type === 'as-review-outline-scroll' && typeof data.id === 'string' && data.id.length <= 128) {
        const heading = headings.find(node => headingIds.get(node) === data.id);
        heading?.scrollIntoView({behavior: 'instant', block:'start'}); schedule();
      }
    });
    addEventListener('wheel', event => {
      if (!boardMode || (!event.ctrlKey && !event.metaKey) || !Number.isFinite(event.deltaY)) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
      const delta = Math.max(-2000, Math.min(2000, event.deltaY * unit));
      if (delta !== 0) send({type:'as-review-board-zoom', delta});
    }, {passive:false, capture:true});
    addEventListener('scroll', schedule, {passive:true, capture:true});
    addEventListener('resize', () => {lastRects = ''; schedule();});
    addEventListener('load', () => {orderDirty = true; schedule();}, true);
    function start() {
      new MutationObserver(records => {
        if (records.some(record => record.type !== 'attributes')) orderDirty = true;
        schedule();
      }).observe(document.body, {subtree:true, childList:true, characterData:true, attributes:true});
      new ResizeObserver(schedule).observe(document.body);
      document.fonts?.ready.then(schedule);
      send({type:'as-review-reader-ready'});
      schedule();
    }
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start, {once:true});
    else start();
  })();`;
  parsed.head.prepend(script);
  return `${/<!doctype\b[^>]*>/iu.exec(html)?.[0] ?? ""}${parsed.documentElement.outerHTML}`;
}

// Find the AI answer on the page and the sentence each cited link belongs to.
// Engine-specific containers first; otherwise the reader's selection; otherwise the block
// with the most outbound links. Defines window.saysWhoExtract(doc) -> [{sentence, link, el}].
(() => {
  const ENGINES = [
    { host: /(^|\.)perplexity\.ai$/, answer: "[id^='markdown-content'], .prose" },
    { host: /(^|\.)chatgpt\.com$/, answer: "[data-message-author-role='assistant']" },
    { host: /(^|\.)copilot\.microsoft\.com$/, answer: "[data-content='ai-message'], cib-message-group[source='bot']" },
    { host: /(^|\.)google\.[a-z.]+$/, answer: "[data-attrid='AIOverview'], [jsname][data-subtree='aimc'], #m-x-content" },
  ];
  const BLOCK = "p, li, td, blockquote, h1, h2, h3, h4, dd";

  function unwrap(href) {
    try {
      const u = new URL(href);
      if (/(^|\.)google\./.test(u.hostname) && u.pathname === "/url") return u.searchParams.get("q") || u.searchParams.get("url") || href;
      return href;
    } catch {
      return null;
    }
  }

  function outbound(a, pageHost) {
    const href = unwrap(a.href);
    if (!href || !/^https?:/.test(href)) return null;
    const h = new URL(href).hostname.replace(/^www\./, "");
    if (h === pageHost.replace(/^www\./, "")) return null;
    return href;
  }

  function containers(doc) {
    const host = doc.location ? doc.location.hostname : "";
    const engine = ENGINES.find((e) => e.host.test(host));
    if (engine) {
      const found = [...doc.querySelectorAll(engine.answer)];
      if (found.length) return [found[found.length - 1]]; // the latest answer
    }
    const sel = doc.getSelection && doc.getSelection();
    if (sel && sel.rangeCount && !sel.isCollapsed) {
      const node = sel.getRangeAt(0).commonAncestorContainer;
      return [node.nodeType === 1 ? node : node.parentElement];
    }
    // Fallback: the element whose own blocks hold the most outbound links.
    let best = doc.body;
    let bestN = 0;
    for (const el of doc.querySelectorAll("main, article, section, div")) {
      const n = el.querySelectorAll("a[href^='http']").length;
      const text = (el.innerText || el.textContent || "").length;
      if (n >= 1 && text > 200 && n <= 60 && n * 1000 + text / 100 > bestN && el.querySelectorAll("div").length < 400) {
        bestN = n * 1000 + text / 100;
        best = el;
      }
    }
    return [best];
  }

  /** The sentence around the link: the text of its block, narrowed to the sentence it ends or sits in. */
  function sentenceFor(a) {
    const block = a.closest(BLOCK) || a.parentElement;
    const clone = block.cloneNode(true);
    // Mark where the link sits, drop citation chips' own text (domain names, numbers).
    const marker = "⁣";
    const links = clone.querySelectorAll("a");
    const original = block.querySelectorAll("a");
    links.forEach((l, i) => {
      const isThis = original[i] === a;
      const t = (l.textContent || "").trim();
      const chip = t.length < 40 && (/^\[?\d+\]?$/.test(t) || /^[\w.-]+\.[a-z]{2,}(\s*\+\d+)?$/i.test(t) || /^[\w .&-]{2,30}$/.test(t) && !/\s\w+\s\w+\s/.test(t));
      if (chip) l.textContent = isThis ? marker : "";
      else if (isThis) l.textContent = t + marker;
    });
    const text = (clone.textContent || "").replace(/\s+/g, " ").trim();
    const at = text.indexOf(marker);
    const sentences = text.split(/(?<=[.!?…])\s+(?=[A-Z“"‘'(])/);
    let pos = 0;
    for (const s of sentences) {
      pos += s.length + 1;
      if (at >= 0 && pos > at) return s.replace(marker, "").replace(/\s+([.,;:!?])/g, "$1").trim();
    }
    return text.replace(marker, "").trim();
  }

  window.saysWhoExtract = (doc) => {
    const pageHost = doc.location ? doc.location.hostname : "";
    const out = [];
    const seen = new Set();
    for (const root of containers(doc)) {
      for (const a of root.querySelectorAll("a[href]")) {
        const link = outbound(a, pageHost);
        if (!link) continue;
        const sentence = sentenceFor(a).slice(0, 1500);
        const key = sentence + "|" + link;
        if (!sentence || seen.has(key)) continue;
        seen.add(key);
        out.push({ sentence, link, el: a });
      }
    }
    return out;
  };
})();

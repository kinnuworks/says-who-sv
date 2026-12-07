// Find the AI answer on the page and the sentence each cited link belongs to.
// Engine-specific containers first; otherwise the reader's selection; otherwise the block
// with the most outbound links. Defines window.saysWhoExtract(doc) -> [{sentence, link, el}].
(() => {
  const ENGINES = [
    { host: /(^|\.)perplexity\.ai$/, answer: "[id^='markdown-content'], .prose" },
    { host: /(^|\.)chatgpt\.com$/, answer: "[data-message-author-role='assistant']" },
    { host: /(^|\.)copilot\.microsoft\.com$/, answer: "[data-content='ai-message'], cib-message-group[source='bot']" },
    // DuckDuckGo's Search Assist: the short answer and its expanded version share this module.
    // Its "try asking Duck.ai" link is the engine's own, not a source.
    { host: /(^|\.)duckduckgo\.com$/, answer: "[data-react-module-id='wikinlp']", own: /(^|\.)(duck\.ai|duckduckgo\.com)$/ },
    { host: /(^|\.)google\.[a-z.]+$/, answer: "[data-attrid='AIOverview'], #m-x-content, [data-subtree='aimc']" },
  ];
  const BLOCK = "p, li, td, blockquote, h1, h2, h3, h4, dd";
  // Source lists beside an answer (Google's side panel) are not citations of a sentence.
  const NOT_CITATION = "aside, [data-xid^='aim-aside'], [data-src-id]";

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

  const engineFor = (doc) => ENGINES.find((e) => e.host.test(doc.location ? doc.location.hostname : ""));

  function containers(doc) {
    const engine = engineFor(doc);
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

  /** The block a link sits in: its paragraph or list item, or else the nearest ancestor with a sentence's worth of text. */
  function blockOf(a, root) {
    const b = a.closest(BLOCK);
    if (b && root.contains(b)) return b;
    let el = a.parentElement;
    while (el && el !== root && (el.textContent || "").trim().length < 80 && !el.matches("div")) el = el.parentElement;
    return el || a.parentElement;
  }

  /** Text with a space after each block element, so stacked parts ("4 hours ago", "BBC") stay apart. */
  function spacedText(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll("div, p, li, br").forEach((d) => d.after(" "));
    return (c.textContent || "").replace(/\[Highlight (start|end)\]/g, " ").replace(/\s+/g, " ").trim();
  }

  function splitSentences(text) {
    const sentences = [];
    for (const piece of text.split(/(?<=[.!?…])\s+(?=[A-Z“"‘'(])/)) {
      // "Kennedy Jr. and", "Dr. Lee" or "9 p.m. ET": an abbreviation, not the end of a sentence.
      if (sentences.length && /\b(Jr|Sr|Dr|Mr|Mrs|Ms|St|Gov|Sen|Rep|Gen|Lt|Col|No|U\.S|U\.K|[A-Z]|[ap]\.m|[AP]\.M|etc|vs|e\.g|i\.e)\.$/.test(sentences[sentences.length - 1])) sentences[sentences.length - 1] += " " + piece;
      else if (piece) sentences.push(piece);
    }
    return sentences;
  }

  const words = (t) => (t.match(/[A-Za-z0-9]+/g) || []).length;

  /** A block's text once its links, buttons and headings are taken out, with its blocks kept apart. */
  function textWithoutLinks(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll("a, button, [role='button'], h1, h2, h3, h4, h5, h6").forEach((x) => x.remove());
    c.querySelectorAll("div, p, li, br, td, th").forEach((d) => d.after(" "));
    return (c.textContent || "").replace(/\s+/g, " ").trim();
  }

  /** A row that holds only links (chips under a paragraph) cites the nearest text above it: its last three sentences. */
  function textAbove(block, root) {
    for (let el = block; el && el !== root; el = el.parentElement) {
      for (let p = el.previousElementSibling; p; p = p.previousElementSibling) {
        if (p.matches("h1, h2, h3, h4, h5, h6, button, [role='button']")) continue;
        const t = textWithoutLinks(p);
        if (words(t) >= 3) return splitSentences(t).slice(-3).join(" ");
      }
    }
    return null;
  }

  /** The sentence around the link: the text of its block, narrowed to the sentence it ends or sits in. */
  function sentenceFor(a, root) {
    // A news card (a link wrapping its own headline, age and outlet): the card is the claim.
    if (a.querySelector("div")) return spacedText(a);
    const block = blockOf(a, root);
    if (words(textWithoutLinks(block)) < 3) {
      const above = textAbove(block, root);
      if (above) return above;
    }
    const clone = block.cloneNode(true);
    // Chip buttons carry their own labels ("Harbour Board | Official site +2"): never sentence text.
    clone.querySelectorAll("button, [role='button']").forEach((b) => b.remove());
    const marker = "\u2063";
    const links = clone.querySelectorAll("a");
    const original = block.querySelectorAll("a");
    let prevChip = false;
    links.forEach((l, i) => {
      const isThis = original[i] === a;
      const t = (l.textContent || "").trim();
      // What comes before the link decides a short name: "prompting the CDC to" is sentence text,
      // "...gatherings. Reuters" is a citation chip.
      const range = block.ownerDocument.createRange();
      range.setStart(block, 0);
      range.setEndBefore(original[i]);
      const before = range.toString().replace(/\s+$/, "");
      // Right after another chip, with nothing between them, is still after the sentence.
      let between = null;
      if (i > 0) {
        const gap = block.ownerDocument.createRange();
        gap.setStartAfter(original[i - 1]);
        gap.setEndBefore(original[i]);
        between = gap.toString();
      }
      const afterSentence = before === "" || /[.!?)\]"”:;]$/.test(before) || (prevChip && between !== null && between.trim() === "");
      const nameLike = /^[\w .&'-]{2,30}(\s*\+\d+)?$/.test(t) && !/\s\w+\s\w+\s/.test(t);
      const chip = t === "" || /^\[?\d+\]?$/.test(t) || /^[\w.-]+\.[a-z]{2,}(\s*\+\d+)?$/i.test(t) || /\+\d+$/.test(t) || (nameLike && afterSentence);
      prevChip = chip;
      if (chip) l.textContent = isThis ? marker : "";
      else if (isThis) l.textContent = t + marker;
    });
    // Google marks highlighted words with hidden "[Highlight start]" labels for screen readers.
    const text = (clone.textContent || "").replace(/\[Highlight (start|end)\]/g, " ").replace(/\s+/g, " ").trim();
    const at = text.indexOf(marker);
    const sentences = splitSentences(text);
    let pos = 0;
    for (const s of sentences) {
      pos = text.indexOf(s, pos) + s.length;
      if (at >= 0 && pos >= at) return s.replace(marker, "").replace(/\s+([.,;:!?])/g, "$1").trim();
    }
    return text.replace(marker, "").trim();
  }

  window.saysWhoExtract = (doc) => {
    const pageHost = doc.location ? doc.location.hostname : "";
    const engine = engineFor(doc);
    const out = [];
    const seen = new Set();
    for (const root of containers(doc)) {
      for (const a of root.querySelectorAll("a[href]")) {
        if (a.closest(NOT_CITATION)) continue;
        const link = outbound(a, pageHost);
        if (!link || (engine && engine.own && engine.own.test(new URL(link).hostname))) continue;
        const sentence = sentenceFor(a, root).slice(0, 1500);
        const key = sentence + "|" + link;
        if (!sentence || seen.has(key)) continue;
        seen.add(key);
        out.push({ sentence, link, el: a });
      }
    }
    return out;
  };
})();

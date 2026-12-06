// Runs in the page after extract.js: sends the citations, then badges each link in place.
(() => {
  const found = window.saysWhoExtract(document);
  const panel = document.getElementById("says-who-panel") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "says-who-panel" }));
  panel.setAttribute("role", "status");
  if (!found.length) {
    panel.textContent = "Says Who: no source links found in this answer.";
    return;
  }
  panel.textContent = `Says Who: opening ${found.length} cited link${found.length === 1 ? "" : "s"}…`;
  const LABEL = { holds: "holds", wrong: "wrong", "couldn't verify": "couldn't verify" };
  chrome.runtime.sendMessage({ type: "says-who:check", citations: found.map(({ sentence, link }) => ({ sentence, link })) }, (res) => {
    if (!res || !res.ok) {
      panel.textContent = `Says Who: ${res ? res.error : "no answer from the checker"}`;
      return;
    }
    document.querySelectorAll(".says-who-badge").forEach((b) => b.remove());
    res.data.citations.forEach((c, i) => {
      const a = found[i] && found[i].el;
      if (!a) return;
      const badge = document.createElement("span");
      badge.className = `says-who-badge says-who-${c.check.verdict.replace(/\W+/g, "-")}`;
      badge.textContent = LABEL[c.check.verdict] + (c.check.kind !== "article" ? ` · ${c.check.kind}` : "");
      badge.title = c.check.reasons.join("\n") || "outlet, quote, headline and date match the page";
      a.insertAdjacentElement("afterend", badge);
    });
    const s = res.data.summary;
    panel.textContent = `Says Who: ${res.data.citations.length} citations, ${s.wrong} wrong, ${s.holds} hold, ${s.unverified} couldn't be verified. Hover a badge for why.`;
  });
})();

// Runs in the page after extract.js: sends the citations, then badges each link in place.
(() => {
  const found = window.saysWhoExtract(document);
  const panel = document.getElementById("says-who-panel") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "says-who-panel" }));
  panel.setAttribute("role", "status");
  // "Says Who" as the card's title, the message under it.
  const say = (text) => {
    panel.textContent = "";
    const name = document.createElement("span");
    name.className = "says-who-name";
    name.textContent = "Says Who";
    panel.append(name, text.replace(/^Says Who: /, ""));
  };
  if (!found.length) {
    say("Says Who: no source links found in this answer.");
    return;
  }
  say(`Says Who: opening ${found.length} cited link${found.length === 1 ? "" : "s"}…`);
  const LABEL = { holds: "holds", wrong: "wrong", "couldn't verify": "couldn't verify" };
  // A wrong badge names its cause, the same words the web app's summary uses.
  const CAUSE = { copy: "copy", error: "dead page", homepage: "homepage", search: "search page" };
  const cause = (k) => (k.kind === "paper" ? (/^no such paper/.test(k.reasons[0] || "") ? "no such paper" : /about something else/.test(k.reasons[0] || "") ? "different topic" : "wrong paper details") : k.kind !== "article" ? CAUSE[k.kind] || k.kind : k.outlet === "no" ? "other outlet" : k.quote && k.quote.kind === "absent" ? "quote not on page" : "");
  chrome.runtime.sendMessage({ type: "says-who:check", citations: found.map(({ sentence, link }) => ({ sentence, link })) }, (res) => {
    if (!res || !res.ok) {
      say(`Says Who: ${res ? res.error : "no answer from the checker"}`);
      return;
    }
    document.querySelectorAll(".says-who-badge").forEach((b) => b.remove());
    res.data.citations.forEach((c, i) => {
      const a = found[i] && found[i].el;
      if (!a) return;
      const badge = document.createElement("span");
      badge.className = `says-who-badge says-who-${c.check.verdict.replace(/\W+/g, "-")}`;
      const why = c.check.verdict === "wrong" ? cause(c.check) : "";
      badge.textContent = LABEL[c.check.verdict] + (why ? `: ${why}` : "");
      badge.title = c.check.reasons.join("\n") || "outlet, quote, headline and date match the page";
      a.insertAdjacentElement("afterend", badge);
    });
    const s = res.data.summary;
    say(`Says Who: ${res.data.citations.length} citations, ${s.wrong} wrong, ${s.holds} hold, ${s.unverified} couldn't be verified. Hover a badge for why.`);
  });
})();

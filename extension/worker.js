// Clicking the toolbar button reads the answer on the current tab, sends its citations to the
// checker, and draws the verdicts in place. Page fetching happens on the checker's server.
import { DEFAULT_API } from "./config.js";

async function apiBase() {
  const { api } = await chrome.storage.sync.get("api");
  return (api || DEFAULT_API).replace(/\/$/, "");
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ["badge.css"] });
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extract.js", "content.js"] });
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== "says-who:check") return;
  (async () => {
    try {
      const r = await fetch(`${await apiBase()}/api/check`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ citations: msg.citations }),
      });
      const data = await r.json();
      reply(r.ok ? { ok: true, data: data.result } : { ok: false, error: data.error || `Checker returned ${r.status}` });
    } catch (e) {
      reply({ ok: false, error: "Couldn't reach the checker." });
    }
  })();
  return true; // keeps the reply channel open for the async answer
});

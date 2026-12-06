import { DEFAULT_API } from "./config.js";
const input = document.getElementById("api");
chrome.storage.sync.get("api").then(({ api }) => (input.value = api || DEFAULT_API));
document.getElementById("save").onclick = async () => {
  const api = input.value.trim().replace(/\/$/, "");
  // A checker other than the default needs the reader's permission for that one origin.
  if (api !== DEFAULT_API && !api.startsWith("http://localhost")) {
    const granted = await chrome.permissions.request({ origins: [new URL(api).origin + "/*"] });
    if (!granted) {
      document.getElementById("saved").textContent = "Not saved: permission for that address was declined.";
      return;
    }
  }
  await chrome.storage.sync.set({ api });
  document.getElementById("saved").textContent = "Saved.";
};

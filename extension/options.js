import { DEFAULT_API } from "./config.js";
const input = document.getElementById("api");
chrome.storage.sync.get("api").then(({ api }) => (input.value = api || DEFAULT_API));
document.getElementById("save").onclick = async () => {
  await chrome.storage.sync.set({ api: input.value.trim() });
  document.getElementById("saved").textContent = "Saved.";
};

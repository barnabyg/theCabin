/** Keep the procedural landscape playable until the woodland atlas is ready. */
export function loadArtwork(load: () => Promise<void>) {
  const panel = document.createElement("div");
  panel.className = "art-loading";
  const message = document.createElement("span");
  message.setAttribute("role", "status");
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Retry artwork";
  panel.append(message, retry);
  document.querySelector(".topbar")?.append(panel);
  async function run() {
    retry.hidden = true;
    message.textContent = "Loading woodland…";
    try {
      await load();
      panel.hidden = true;
    } catch (error) {
      console.warn("Could not load woodland", error);
      message.textContent = "Using simpler artwork for woodland.";
      retry.hidden = false;
    }
  }
  retry.onclick = run;
  void run();
}

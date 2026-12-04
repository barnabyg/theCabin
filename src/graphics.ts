export const presets = {
  Medium: { range: 10, surface: 128, density: 0.65, rain: 900, shadow: 0, pixels: 1 },
  High: { range: 17, surface: 256, density: 0.82, rain: 2100, shadow: 2048, pixels: 1.5 },
  Ultra: { range: 26, surface: 512, density: 1, rain: 3500, shadow: 4096, pixels: 2 },
};
type Quality = keyof typeof presets;
const key = "cabin.graphics";
function valid(value: string | null): value is Quality {
  return value !== null && Object.hasOwn(presets, value);
}

export function graphicsControl(defaultQuality: Quality, apply: (quality: Quality) => void) {
  const select = document.querySelector<HTMLSelectElement>("#graphics");
  if (!select) throw Error("Missing graphics control");
  let quality = defaultQuality;
  try {
    const saved = localStorage.getItem(key);
    if (valid(saved)) quality = saved;
  } catch {
    // Private browsing can deny access to storage.
  }
  select.value = quality;
  apply(quality);
  select.addEventListener("change", () => {
    if (!valid(select.value)) return;
    apply(select.value);
    try {
      localStorage.setItem(key, select.value);
    } catch {
      select.title = "Graphics changed for this session. Browser storage is unavailable.";
    }
  });
}

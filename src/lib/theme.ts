// Light / dark mode. index.html sets data-theme before first paint so the
// page never flashes the wrong colours; this module reads and changes it.

export type ThemeMode = "light" | "dark";

const STORAGE_KEY = "sportify-theme";
const META_COLOR: Record<ThemeMode, string> = { dark: "#000000", light: "#f5f5f7" };

export function getTheme(): ThemeMode {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function setTheme(mode: ThemeMode) {
  const root = document.documentElement;
  root.classList.add("theme-switching");
  root.dataset.theme = mode;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", META_COLOR[mode]);
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* storage can be blocked; the choice still applies for this visit */
  }
  window.setTimeout(() => root.classList.remove("theme-switching"), 350);
}

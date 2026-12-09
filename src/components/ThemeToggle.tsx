import { useState } from "react";
import Icon from "./Icon";
import { getTheme, setTheme, type ThemeMode } from "../lib/theme";

export default function ThemeToggle({ className = "shell__icon-btn" }: { className?: string }) {
  const [mode, setMode] = useState<ThemeMode>(getTheme);
  const next: ThemeMode = mode === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      className={`theme-toggle ${className}`}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      onClick={() => {
        setTheme(next);
        setMode(next);
      }}
    >
      <span key={mode} className="theme-toggle__icon">
        <Icon name={mode === "dark" ? "moon" : "sun"} />
      </span>
    </button>
  );
}

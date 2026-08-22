/** Built-in badge URLs so room cards always show a crest even if API logos fail. */
const FALLBACK_LOGOS: Record<string, string> = {
  Arsenal: "https://upload.wikimedia.org/wikipedia/en/5/53/Arsenal_FC.svg",
  Liverpool: "https://upload.wikimedia.org/wikipedia/en/0/0c/Liverpool_FC.svg",
  "Manchester City":
    "https://upload.wikimedia.org/wikipedia/en/e/eb/Manchester_City_FC_badge.svg",
  "Real Madrid":
    "https://upload.wikimedia.org/wikipedia/en/5/56/Real_Madrid_CF.svg",
  "FC Barcelona":
    "https://upload.wikimedia.org/wikipedia/en/4/47/FC_Barcelona_%28crest%29.svg",
  Pakistan:
    "https://upload.wikimedia.org/wikipedia/commons/3/32/Flag_of_Pakistan.svg",
  India:
    "https://upload.wikimedia.org/wikipedia/en/4/41/Flag_of_India.svg",
  "Los Angeles Lakers":
    "https://upload.wikimedia.org/wikipedia/commons/3/3c/Los_Angeles_Lakers_logo.svg",
  "Golden State Warriors":
    "https://upload.wikimedia.org/wikipedia/en/0/01/Golden_State_Warriors_logo.svg",
  "Boston Celtics":
    "https://upload.wikimedia.org/wikipedia/en/8/8f/Boston_Celtics.svg",
};

export function buildTeamLogoMap(
  teams: { name: string; logoUrl?: string }[]
): Record<string, string> {
  const map: Record<string, string> = { ...FALLBACK_LOGOS };
  for (const t of teams) {
    if (t.name && t.logoUrl) map[t.name] = t.logoUrl;
  }
  return map;
}

export function teamLogo(
  name: string | undefined,
  logos: Record<string, string> = {}
): string | undefined {
  if (!name) return undefined;
  return logos[name] || FALLBACK_LOGOS[name];
}

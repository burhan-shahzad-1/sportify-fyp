export const ALLOWED_SPORTS = ["Football", "Cricket"] as const;

export function isAllowedSport(name: string) {
  const value = name.trim().toLowerCase();
  return ALLOWED_SPORTS.some((sport) => sport.toLowerCase() === value);
}

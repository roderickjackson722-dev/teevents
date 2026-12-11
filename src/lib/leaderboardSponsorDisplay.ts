export type SponsorDisplayMode = "single" | "multiple" | "none";

export function parseSponsorDisplayMode(value: unknown): SponsorDisplayMode | null {
  return value === "single" || value === "multiple" || value === "none" ? value : null;
}

/** Existing events keep their current sponsor layout until an organizer saves an explicit choice. */
export function fallbackSponsorDisplayMode(showSingle: boolean, multipleEnabled: boolean): SponsorDisplayMode {
  if (showSingle) return "single";
  return multipleEnabled ? "multiple" : "none";
}

export function sponsorPartsForMode(mode: SponsorDisplayMode) {
  return {
    headline: mode === "single",
    rotating: mode === "multiple",
    otherPlacements: mode === "multiple",
  } as const;
}

/** Merge only this editor's changes, preserving settings saved by other cards. */
export function mergeLeaderboardDesignChanges<T extends object>(current: Record<string, unknown>, loaded: T, edited: T): T {
  const changes: Record<string, unknown> = {};
  for (const key of Object.keys(edited) as (keyof T & string)[]) {
    // Sponsor mode belongs to the Sponsored by card, never the design editor.
    if (key === "sponsor_display_mode") continue;
    if (JSON.stringify(edited[key]) !== JSON.stringify(loaded[key])) changes[key] = edited[key];
  }
  return { ...edited, ...current, ...changes } as T;
}

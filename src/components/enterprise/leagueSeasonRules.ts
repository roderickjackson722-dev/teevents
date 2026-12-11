/** Enterprise-only projections; never call the shared standings writer here. */
export interface SeasonEntrant { id: string; name: string }
export interface SeasonEvent { id: string; leagueId: string; seasonId: string; date: string | null }
export interface EventFinish { eventId: string; entrantId: string; position: number | null }
export interface SeasonPoints { eventId: string; entrantId: string; points: number }
export interface SeasonStanding extends SeasonEntrant {
  position: number;
  eventsPlayed: number;
  totalPoints: number;
  latestEventPoints: number;
}

/** Use saved finish positions, not a new interpretation of the event's scoring format. */
export function projectSeason(
  leagueId: string,
  seasonId: string,
  entrants: SeasonEntrant[],
  events: SeasonEvent[],
  finishes: EventFinish[],
  pointsByPosition: Record<string, number>,
): { points: SeasonPoints[]; standings: SeasonStanding[] } {
  const seasonEvents = events.filter(event => event.leagueId === leagueId && event.seasonId === seasonId);
  const eventIds = new Set(seasonEvents.map(event => event.id));
  const entrantIds = new Set(entrants.map(entrant => entrant.id));
  // Replacing a result replaces its projection; it can never add a second event played.
  const latestFinishes = new Map<string, EventFinish>();
  for (const finish of finishes) {
    if (eventIds.has(finish.eventId) && entrantIds.has(finish.entrantId)) {
      latestFinishes.set(JSON.stringify([finish.eventId, finish.entrantId]), finish);
    }
  }
  const points: SeasonPoints[] = [];
  for (const finish of latestFinishes.values()) {
    if (finish.position == null || !Number.isInteger(finish.position) || finish.position < 1) continue;
    const award = pointsByPosition[String(finish.position)];
    points.push({ eventId: finish.eventId, entrantId: finish.entrantId,
      points: award != null && Number.isFinite(award) ? award : 0 });
  }
  const latestEvent = seasonEvents.filter(event => event.date != null)
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.id.localeCompare(b.id))[0];
  const standings = entrants.map(entrant => {
    const results = points.filter(point => point.entrantId === entrant.id);
    return { ...entrant, position: 0, eventsPlayed: results.length,
      totalPoints: results.reduce((sum, result) => sum + result.points, 0),
      latestEventPoints: results.find(result => result.eventId === latestEvent?.id)?.points ?? 0 };
  }).sort((a, b) => b.totalPoints - a.totalPoints || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  standings.forEach((standing, index) => {
    standing.position = standings.findIndex(other => other.totalPoints === standing.totalPoints) + 1;
  });
  return { points, standings };
}
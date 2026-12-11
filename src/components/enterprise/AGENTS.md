# Enterprise presentation

- League season projections stay in `leagueSeasonRules.ts` and use saved finish positions scoped to league and season; never invoke the shared standings writer, because its existing league-wide behavior must remain unchanged.

- Clubhouse TV stays inside Leaderboard & Scoring and uses existing read endpoints and shared leaderboard row math without performance telemetry; this preserves routes, score writes and public displays while making TV strictly read-only.
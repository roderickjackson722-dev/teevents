import { describe, expect, it } from "vitest";
import { projectSeason, type EventFinish } from "./leagueSeasonRules";

const entrants = [{ id: "a", name: "Alex Entire Team Name" }, { id: "b", name: "Blair" }];
const events = [
  { id: "first", leagueId: "league", seasonId: "season", date: "2026-12-01" },
  { id: "latest", leagueId: "league", seasonId: "season", date: "2026-12-08" },
];
const awards = { "1": 10, "2": 6 };
const calculate = (finishes: EventFinish[]) => projectSeason("league", "season", entrants, events, finishes, awards);

describe("Enterprise season points", () => {
  it("applies the same staff finishing-position schedule to every event", () => {
    const result = calculate([{ eventId: "first", entrantId: "a", position: 1 }, { eventId: "latest", entrantId: "a", position: 2 }]);
    expect(result.points.map(point => point.points)).toEqual([10, 6]);
    expect(result.standings[0]).toMatchObject({ totalPoints: 16, eventsPlayed: 2, latestEventPoints: 6 });
  });
  it("gives no-result entrants no points and no event played", () => {
    const result = calculate([{ eventId: "first", entrantId: "a", position: 1 }, { eventId: "latest", entrantId: "a", position: null }]);
    expect(result.standings.find(row => row.id === "a")).toMatchObject({ totalPoints: 10, eventsPlayed: 1, latestEventPoints: 0 });
    expect(result.standings.find(row => row.id === "b")).toMatchObject({ totalPoints: 0, eventsPlayed: 0, latestEventPoints: 0 });
    expect(result.points).toHaveLength(1);
  });
  it("replaces edited results rather than double-counting points or events", () => {
    const result = calculate([{ eventId: "first", entrantId: "a", position: 1 }, { eventId: "first", entrantId: "a", position: 2 }]);
    expect(result.points).toHaveLength(1);
    expect(result.standings[0]).toMatchObject({ totalPoints: 6, eventsPlayed: 1 });
  });
  it("removes an event's points when its result is cleared", () => {
    const result = calculate([{ eventId: "first", entrantId: "a", position: 1 }, { eventId: "first", entrantId: "a", position: null }]);
    expect(result.points).toEqual([]);
    expect(result.standings[0]?.eventsPlayed).toBe(0);
  });
  it("does not combine leagues or seasons", () => {
    const result = projectSeason("league", "season", entrants,
      [...events, { id: "other", leagueId: "league", seasonId: "other-season", date: "2027-01-01" },
        { id: "elsewhere", leagueId: "other-league", seasonId: "season", date: "2027-01-02" }],
      [{ eventId: "first", entrantId: "a", position: 1 }, { eventId: "other", entrantId: "a", position: 1 },
        { eventId: "elsewhere", entrantId: "a", position: 1 }], awards);
    expect(result.points).toHaveLength(1);
    expect(result.standings[0]?.totalPoints).toBe(10);
  });
  it("counts a valid finish outside the paid points positions as an event played", () => {
    const result = calculate([{ eventId: "latest", entrantId: "a", position: 3 }]);
    expect(result.standings.find(row => row.id === "a")).toMatchObject({ totalPoints: 0, eventsPlayed: 1 });
  });
  it("uses full player or team names and one row per entrant", () => {
    const result = calculate([{ eventId: "first", entrantId: "a", position: 1 }, { eventId: "latest", entrantId: "a", position: 1 }]);
    expect(result.standings).toHaveLength(2);
    expect(result.standings[0]?.name).toBe("Alex Entire Team Name");
  });
});
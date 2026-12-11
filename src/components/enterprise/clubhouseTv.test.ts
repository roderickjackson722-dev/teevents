import { describe, expect, it } from "vitest";
import { enabledTvBoards, nextTvBoard, TV_ROTATION_MS, tvLeaderboard } from "./clubhouseTv";

describe("Clubhouse TV rules", () => {
  it("rotates every 15 seconds", () => { expect(TV_ROTATION_MS).toBe(15000); });
  it("skips disabled games in the requested order", () => {
    expect(enabledTvBoards(true, false, true, false)).toEqual(["Gross leaderboard", "Skins results"]);
    expect(enabledTvBoards(true, true, true, true)).toEqual(["Gross leaderboard", "Net leaderboard", "Skins results", "Closest to Pin results"]);
  });
  it("wraps the last board back to the first", () => { expect(nextTvBoard(3, 4)).toBe(0); });
  it("keeps one row per team and complete team names", () => {
    const name = "The Entire Clubhouse Championship Team Name";
    const scores = ["a", "b"].map((id) => ({ registration_id: id, hole_number: 1, strokes: 5, group_number: 1, group_id: "team", team_name: name, first_name: id }));
    const rows = tvLeaderboard(scores, { scoring_format: "scramble_2", course_par: 72 }, [4], false, []);
    expect(rows).toHaveLength(1); expect(rows[0]?.name).toBe(name); expect(rows[0]?.toPar).toBe(1); expect(rows[0]?.thru).toBe(1);
  });
  it("keeps one row per individual and uses stored hole allowances for Net without mutating scores", () => {
    const scores = [{ registration_id: "a", hole_number: 1, strokes: 5, first_name: "Alex", last_name: "Full Name" }, { registration_id: "b", hole_number: 1, strokes: 4, first_name: "Bob" }];
    const rows = tvLeaderboard(scores, { scoring_format: "stroke_play", course_par: 72 }, [4], true, [{ id: "a", strokes_per_hole: [2] }]);
    expect(rows).toHaveLength(2); expect(rows[0]?.name).toBe("Alex Full Name"); expect(rows[0]?.toPar).toBe(-1); expect(scores[0]?.strokes).toBe(5);
  });
});
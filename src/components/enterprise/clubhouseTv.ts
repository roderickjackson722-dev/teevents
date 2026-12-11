import { buildLeaderboard, type LeaderboardTournamentInfo } from "@/lib/liveLeaderboardRows";

export const TV_ROTATION_MS = 15_000;
export type TvBoard = "Gross leaderboard" | "Net leaderboard" | "Skins results" | "Closest to Pin results";
export function enabledTvBoards(gross: boolean, net: boolean, skins: boolean, closest: boolean): TvBoard[] {
  return [gross && "Gross leaderboard", net && "Net leaderboard", skins && "Skins results", closest && "Closest to Pin results"].filter((v): v is TvBoard => Boolean(v));
}
export function nextTvBoard(index: number, count: number) { return count ? (index + 1) % count : 0; }
export function tvScore(value: number) { return value === 0 ? "E" : value > 0 ? `+${value}` : String(value); }

export interface TvScoreRow {
  registration_id: string; hole_number: number; strokes: number; round_number?: number;
  [key: string]: unknown;
}
export interface TvHandicap { id: string; strokes_per_hole: number[] | null }
/** Use the live leaderboard's grouping, counting scores and names, with saved hole allowances for Net. */
export function tvLeaderboard(scores: TvScoreRow[], tournament: LeaderboardTournamentInfo, pars: number[] | null, net: boolean, handicaps: TvHandicap[]) {
  const allowances = new Map(handicaps.map((r) => [r.id, r.strokes_per_hole]));
  const source = net ? scores.map((s) => ({ ...s, strokes: s.strokes - (allowances.get(s.registration_id)?.[s.hole_number - 1] || 0) })) : scores;
  return buildLeaderboard(source, tournament, pars).map((row, index, rows) => {
    const strokes = Object.values(row.holesByRound || {}).reduce((total, holes) => total + Object.values(holes).reduce((sum, v) => sum + v, 0), 0);
    const playedPar = row.parPlayed ?? Object.values(row.holesByRound || {}).reduce((total, holes) => total + Object.keys(holes).reduce((sum, h) => sum + (pars?.[Number(h) - 1] ?? (tournament.course_par || 72) / 18), 0), 0);
    const first = rows.findIndex((other) => other.total === row.total && other.parPlayed === row.parPlayed);
    const tied = rows.filter((other) => other.total === row.total && other.parPlayed === row.parPlayed).length > 1;
    return { ...row, position: `${tied ? "T" : ""}${first >= 0 ? first + 1 : index + 1}`, toPar: Math.round(strokes - playedPar) };
  });
}
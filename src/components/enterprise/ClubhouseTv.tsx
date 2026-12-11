import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages } from "@/lib/fetchLeaderboardScores";
import type { EnterpriseEventLite } from "./useEnterpriseEvent";
import type { EnterpriseSettings } from "@/lib/enterprise";
import type { LeaderboardTournamentInfo } from "@/lib/liveLeaderboardRows";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";
import { enabledTvBoards, nextTvBoard, TV_ROTATION_MS, tvLeaderboard, tvScore, type TvHandicap, type TvScoreRow } from "./clubhouseTv";
import "./ClubhouseTv.css";

interface Skin { game_id: string; game_name: string; division_name: string | null; round_number: number; hole_number: number | null; player_name: string | null; score: number | null; }
interface Contest { id: string; name: string; is_active: boolean | null; }
interface Snapshot { scores: TvScoreRow[]; handicaps: TvHandicap[]; skins: Skin[]; contests: Contest[]; tournament: LeaderboardTournamentInfo & { skins_enabled?: boolean; leaderboard_show_gross?: boolean; leaderboard_show_net?: boolean }; pars: number[] | null; }
const EMPTY: Snapshot = { scores: [], handicaps: [], skins: [], contests: [], tournament: {}, pars: null };

/** Enterprise-only presentation; existing read endpoints and shared row math, never telemetry or writes. */
export default function ClubhouseTv({ event, settings, onExit }: { event: EnterpriseEventLite; settings: EnterpriseSettings; onExit: () => void }) {
  const [data, setData] = useState<Snapshot>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [index, setIndex] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [small, setSmall] = useState(false);

  useEffect(() => {
    const resize = () => setSmall(window.innerWidth < 700 || window.innerHeight < 650);
    resize(); window.addEventListener("resize", resize);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onExit(); };
    window.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("resize", resize); window.removeEventListener("keydown", key); document.body.style.overflow = overflow; };
  }, [onExit]);

  useEffect(() => {
    let alive = true;
    let running = false;
    const pull = async () => {
      if (running) return;
      running = true;
      try {
        const [scores, regs, tournament, course, skins, contests] = await Promise.all([
          // Direct pagination intentionally avoids the shared fetch wrapper's write-only performance telemetry.
          fetchAllPages<TvScoreRow>(() => (supabase as any).rpc("get_public_leaderboard_scores", { _tournament_id: event.id }).order("registration_id").order("round_number").order("hole_number")),
          fetchAllPages<TvHandicap>(() => (supabase as any).from("tournament_registrations").select("id, strokes_per_hole").eq("tournament_id", event.id).order("id")),
          (supabase as any).from("tournaments").select("scoring_format, course_par, best_ball_counting_scores, skins_enabled, leaderboard_show_gross, leaderboard_show_net").eq("id", event.id).maybeSingle(),
          supabase.from("golf_courses").select("hole_pars").eq("tournament_id", event.id).limit(1).maybeSingle(),
          (supabase as any).rpc("get_public_division_skins", { _tournament_id: event.id }),
          supabase.from("tournament_contests").select("id, name, is_active").eq("tournament_id", event.id).order("sort_order"),
        ]);
        if (tournament.error || course.error || skins.error || contests.error) throw new Error("Read unavailable");
        if (alive) {
          setData({ scores, handicaps: regs, tournament: tournament.data || {}, pars: (course.data?.hole_pars as number[] | null) || event.hole_pars, skins: skins.data || [], contests: contests.data || [] });
          setUpdated(new Date()); setError(false);
        }
      } catch { if (alive) setError(true); }
      finally { running = false; if (alive) setLoading(false); }
    };
    void pull();
    const timer = window.setInterval(() => void pull(), 10_000);
    const channel = supabase.channel(`enterprise-clubhouse-${event.id}`);
    for (const table of ["tournament_scores", "tournament_team_scores", "tournament_registrations", "tournament_contests", "division_skins_games"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `tournament_id=eq.${event.id}` }, () => void pull());
    }
    channel.on("postgres_changes", { event: "*", schema: "public", table: "division_skin_winners" }, () => void pull()).subscribe();
    return () => { alive = false; window.clearInterval(timer); void supabase.removeChannel(channel); };
  }, [event.id]);

  const closest = data.contests.filter((c) => c.is_active !== false && /closest\s+to\s+(?:the\s+)?pin|\bctp\b/i.test(c.name));
  const boards = enabledTvBoards(data.tournament.leaderboard_show_gross ?? settings.leaderboard.showGross, data.tournament.leaderboard_show_net ?? settings.leaderboard.showNet, data.tournament.skins_enabled ?? (settings.skinsGross || settings.skinsNet || data.skins.length > 0), closest.length > 0);
  const boardKey = boards.join("|");
  useEffect(() => {
    setIndex(0); setCycle(0);
    const timer = window.setInterval(() => {
      setIndex((i) => nextTvBoard(i, boards.length));
      setCycle((c) => c + 1);
    }, TV_ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [boardKey]);
  const board = boards[index] || boards[0];
  const rows = useMemo(() => tvLeaderboard(data.scores, data.tournament, data.pars, board === "Net leaderboard", data.handicaps), [data, board]);
  const winners = data.skins.filter((s) => s.hole_number != null && s.player_name);
  const count = board === "Skins results" ? winners.length : board === "Closest to Pin results" ? closest.length : rows.length;
  const pageSize = small ? 3 : 6;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const page = Math.floor(cycle / Math.max(1, boards.length)) % pages;
  const start = page * pageSize;

  return createPortal(
    <section className="clubhouse-tv enterprise-shell" aria-label="Clubhouse TV Display">
      <header className="clubhouse-tv-header">
        <div><h1>{event.course_name || "Course not set"}</h1><p>{event.title}</p></div>
        <Button variant="ghost" onClick={onExit}><LogOut />Exit TV Display</Button>
      </header>
      <h2>{board || "Leaderboard"}</h2>
      <div className="clubhouse-tv-content">
        {loading ? <p className="clubhouse-tv-message">Loading scores…</p> : error && !updated ? <p className="clubhouse-tv-message">Scores are temporarily unavailable. Reconnecting…</p> : !board ? <p className="clubhouse-tv-message">No leaderboard games enabled.</p> : board === "Closest to Pin results" ? (
          <table><thead><tr><th>Position</th><th>Contest</th><th>Winner</th><th>Result</th></tr></thead><tbody>{closest.slice(start, start + pageSize).map((c) => <tr key={c.id}><td>—</td><td className="clubhouse-tv-name">{c.name}</td><td>—</td><td>Pending</td></tr>)}</tbody></table>
        ) : board === "Skins results" ? (
          winners.length ? <table><thead><tr><th>Hole</th><th>Player or team</th><th>Score</th><th>Round</th></tr></thead><tbody>{winners.slice(start, start + pageSize).map((s) => <tr key={`${s.game_id}-${s.round_number}-${s.hole_number}`}><td>{s.hole_number}</td><td className="clubhouse-tv-name">{s.player_name}<div className="text-base font-normal text-muted-foreground">{s.division_name || s.game_name}</div></td><td>{s.score ?? "—"}</td><td>{s.round_number || 1}</td></tr>)}</tbody></table> : <p className="clubhouse-tv-message">No skins results posted yet.</p>
        ) : rows.length ? (
          <table><thead><tr><th>Position</th><th>Player or team</th><th>To par</th><th>Thru</th></tr></thead><tbody>{rows.slice(start, start + pageSize).map((row) => <tr key={row.key || row.name}><td>{row.position}</td><td className="clubhouse-tv-name">{row.name}</td><td>{tvScore(row.toPar)}</td><td>{row.thru}</td></tr>)}</tbody></table>
        ) : <p className="clubhouse-tv-message">No scores entered yet.</p>}
      </div>
      <footer><span>{error ? "Reconnecting · showing last received scores" : updated ? `Updated ${updated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : "Connecting…"}</span><span>{board ? `${index + 1} / ${boards.length}` : ""}{pages > 1 ? ` · Page ${page + 1} / ${pages}` : ""}</span></footer>
    </section>, document.body,
  );
}
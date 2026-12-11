import { useEffect, useRef, useState } from "react";
import RemoveLogoBackgroundButton from "@/components/shared/RemoveLogoBackgroundButton";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "@/hooks/use-toast";
import { mergeLeaderboardDesignChanges } from "@/lib/leaderboardSponsorDisplay";
import type { NameDisplayMode } from "@/lib/leaderboardNameDisplay";
import { Copy, RotateCcw, Save, ExternalLink, Tv2, Upload, X, Loader2 } from "lucide-react";


export interface LeaderboardDesign {
  title: string;
  show_position: boolean;
  show_player: boolean;
  show_gross: boolean;
  show_net: boolean;
  show_thru: boolean;
  /** Show the current round's Today column on the public leaderboard. */
  show_today: boolean;
  /** Show photos attached through Leaderboard Gallery without deleting them. */
  show_gallery: boolean;
  /** Which names the public board shows. Missing values keep showing both. */
  name_display_mode?: NameDisplayMode;
  default_view: "gross" | "net" | "both";
  auto_refresh_seconds: number;
  max_rows: number;
  background_color: string;
  header_background: string;
  text_color: string;
  accent_color: string;
  row_stripe: boolean;
  font_size: "small" | "medium" | "large";
  font_family: string;
  show_sponsor_banner: boolean;
  /** Optional explicit Sponsored by choice. Missing values preserve legacy event behavior. */
  sponsor_display_mode?: "single" | "multiple" | "none";
  sponsor_banner_position: "top" | "bottom" | "sidebar";
  sponsor_rotation_seconds: number;
  sponsor_filter: "all" | "selected";
  show_ticker: boolean;
  ticker_text: string;
  ticker_speed: "slow" | "normal" | "fast";
  /** Background of the scrolling sponsor logo panel (separate from the leaderboard background). */
  sponsor_panel_bg: string;
  /** Sponsor panel title wording: "" (none) | "Leaderboard presented by" | "Sponsored by". */
  sponsor_panel_title: string;
  sponsor_panel_text: string;
  sponsor_panel_logo_url: string;
  /** How multiple flights are displayed on the public leaderboard. */
  flight_display_mode: "tabs" | "grid" | "rotate";
  /** Columns used when several flight leaderboards share one screen. */
  flight_columns: number;
  /** Seconds each flight stays on screen in rotate mode. */
  flight_rotate_seconds: number;
  /** Include a combined "Overall" board alongside the flights. */
  flight_include_overall: boolean;
  /** Flight ids shown publicly. Empty array = show every active flight. */
  public_flight_ids: string[];
  /** Show the skins payout summary on the public leaderboard. */
  show_skins_payouts: boolean;
  /** Where the tournament title sits in the header. */
  title_align: "center" | "left" | "right";
  /** Logo shown to the left of the tournament title. */
  left_logo_url: string;
  /** Logo shown to the right of the title (replaces the trophy icon). */
  right_logo_url: string;
  /** Overrides the date shown under the leaderboard title. */
  display_date: string;
  /** Whether long fields scroll on one page or rotate page by page. */
  row_paging_mode: "scroll" | "pages";
  /** Seconds each page of names stays on screen in page-by-page mode. */
  row_page_seconds: number;
}

export const DEFAULT_DESIGN: LeaderboardDesign = {
  title: "",
  show_position: true,
  show_player: true,
  show_gross: true,
  show_net: true,
  show_thru: true,
  show_today: true,
  show_gallery: true,
  name_display_mode: "both",
  default_view: "both",
  auto_refresh_seconds: 10,
  max_rows: 20,
  background_color: "#1a5c38",
  header_background: "#0d3b26",
  text_color: "#FFFFFF",
  accent_color: "#F5A623",
  row_stripe: true,
  font_size: "medium",
  font_family: "Inter",
  show_sponsor_banner: true,
  sponsor_banner_position: "top",
  sponsor_rotation_seconds: 5,
  sponsor_filter: "all",
  show_ticker: false,
  ticker_text: "",
  ticker_speed: "normal",
  sponsor_panel_bg: "#ffffff",
  sponsor_panel_title: "",
  sponsor_panel_text: "",
  sponsor_panel_logo_url: "",
  flight_display_mode: "tabs",
  flight_columns: 2,
  flight_rotate_seconds: 15,
  flight_include_overall: true,
  public_flight_ids: [],
  show_skins_payouts: true,
  title_align: "center",
  left_logo_url: "",
  right_logo_url: "",
  display_date: "",
  row_paging_mode: "pages",
  row_page_seconds: 10,
};



const FONT_OPTIONS = ["Inter", "Roboto", "Montserrat", "Open Sans", "Lato", "Poppins"];
const FONT_SIZE_PX: Record<string, number> = { small: 14, medium: 16, large: 20 };

/** Color-only presets. "TeeVents Default" restores the original board colors. */
type ColorKeys = Pick<
  LeaderboardDesign,
  "background_color" | "header_background" | "text_color" | "accent_color"
>;

export const COLOR_PRESETS: { id: string; name: string; colors: ColorKeys }[] = [
  {
    id: "teevents",
    name: "TeeVents Default (green & gold)",
    colors: {
      background_color: DEFAULT_DESIGN.background_color,
      header_background: DEFAULT_DESIGN.header_background,
      text_color: DEFAULT_DESIGN.text_color,
      accent_color: DEFAULT_DESIGN.accent_color,
    },
  },
  {
    id: "midnight",
    name: "Midnight (navy & gold)",
    colors: {
      background_color: "#0f172a",
      header_background: "#1e293b",
      text_color: "#FFFFFF",
      accent_color: "#F5A623",
    },
  },
  {
    id: "classic-dark",
    name: "Classic Dark (charcoal & white)",
    colors: {
      background_color: "#1a1a1a",
      header_background: "#000000",
      text_color: "#FFFFFF",
      accent_color: "#E5E7EB",
    },
  },
  {
    id: "light",
    name: "Light (white & green)",
    colors: {
      background_color: "#FFFFFF",
      header_background: "#1a5c38",
      text_color: "#111827",
      accent_color: "#1a5c38",
    },
  },
];

function matchPresetId(d: LeaderboardDesign): string {
  const hit = COLOR_PRESETS.find(
    (p) =>
      p.colors.background_color.toLowerCase() === (d.background_color || "").toLowerCase() &&
      p.colors.header_background.toLowerCase() === (d.header_background || "").toLowerCase() &&
      p.colors.text_color.toLowerCase() === (d.text_color || "").toLowerCase() &&
      p.colors.accent_color.toLowerCase() === (d.accent_color || "").toLowerCase(),
  );
  return hit?.id || "custom";
}


interface Props {
  tournamentId: string;
  tournamentSlug: string | null;
  /** Organization id — used as the storage folder for uploaded logos. */
  orgId?: string;
}

export default function LeaderboardDesignCard({ tournamentId, tournamentSlug, orgId }: Props) {
  const [design, setDesign] = useState<LeaderboardDesign>(DEFAULT_DESIGN);
  const loadedDesign = useRef<LeaderboardDesign>(DEFAULT_DESIGN);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);

  const uploadLogo = async (
    field: "left_logo_url" | "right_logo_url",
    file: File,
  ) => {
    setUploading(field);
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `${orgId || "shared"}/${tournamentId}/leaderboard-${field}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("tournament-assets").upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("tournament-assets").getPublicUrl(path);
      setDesign((d) => ({ ...d, [field]: data.publicUrl }));
      toast({ title: "Logo uploaded", description: "Remember to save your leaderboard design." });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e.message, variant: "destructive" });
    } finally {
      setUploading(null);
    }
  };


  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);
  const [flights, setFlights] = useState<{ id: string; tier_name: string }[]>([]);

  useEffect(() => {
    if (!tournamentId) return;
    (supabase as any)
      .from("tournament_tiers")
      .select("id, tier_name, display_order")
      .eq("tournament_id", tournamentId)
      .eq("is_active", true)
      .order("display_order", { ascending: true })
      .then(({ data }: any) => setFlights(data || []));
  }, [tournamentId]);

  /** Empty selection means "show every active flight". */
  const toggleFlight = (id: string, on: boolean) =>
    setDesign((d) => {
      const current = d.public_flight_ids?.length ? d.public_flight_ids : flights.map((f) => f.id);
      const next = on ? [...new Set([...current, id])] : current.filter((f) => f !== id);
      return { ...d, public_flight_ids: next };
    });


  useEffect(() => {
    if (!tournamentId) return;
    setLoading(true);
    supabase
      .from("tournaments")
      .select("leaderboard_design, site_logo_url, organization_id")
      .eq("id", tournamentId)
      .maybeSingle()
      .then(({ data }) => {
        const d = (data as any)?.leaderboard_design;
        loadedDesign.current = { ...DEFAULT_DESIGN, ...(d || {}) };
        setDesign(loadedDesign.current);
        setOrgLogoUrl(((data as any)?.site_logo_url as string) || null);
        setPanelOrgId(((data as any)?.organization_id as string) || "");
        setLoading(false);
      });
  }, [tournamentId]);


  const [panelOrgId, setPanelOrgId] = useState("");
  const [panelUploading, setPanelUploading] = useState(false);
  const uploadPanelLogo = async (file: File) => {
    setPanelUploading(true);
    const ext = file.name.split(".").pop();
    const path = `${panelOrgId}/${tournamentId}/sponsors/ticker-title-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("tournament-assets").upload(path, file, { upsert: true });
    setPanelUploading(false);
    if (error) { toast({ title: "Upload failed", description: error.message, variant: "destructive" }); return; }
    update("sponsor_panel_logo_url", supabase.storage.from("tournament-assets").getPublicUrl(path).data.publicUrl);
  };

  const update = <K extends keyof LeaderboardDesign>(k: K, v: LeaderboardDesign[K]) =>
    setDesign((d) => ({ ...d, [k]: v }));

  const save = async () => {
    setSaving(true);
    const { data: current, error: readError } = await supabase
      .from("tournaments")
      .select("leaderboard_design")
      .eq("id", tournamentId)
      .single();
    if (readError) {
      setSaving(false);
      toast({ title: "Save failed", description: readError.message, variant: "destructive" });
      return;
    }
    const merged = mergeLeaderboardDesignChanges((current as any).leaderboard_design || {}, loadedDesign.current, design);
    const { error } = await supabase
      .from("tournaments")
      .update({ leaderboard_design: merged } as any)
      .eq("id", tournamentId);
    setSaving(false);
    if (error) toast({ title: "Save failed", description: error.message, variant: "destructive" });
    else {
      loadedDesign.current = merged;
      setDesign(merged);
      toast({ title: "Leaderboard design saved" });
    }
  };

  const reset = () => {
    if (!confirm("Reset all leaderboard design settings to defaults?")) return;
    setDesign({ ...DEFAULT_DESIGN });
  };

  const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
  const publicUrl = tournamentSlug ? `${baseUrl}/live/${tournamentSlug}` : "";
  const tvUrl = tournamentSlug ? `${publicUrl}?display=1` : "";
  const qrUrl = tvUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(tvUrl)}`
    : "";

  const copy = (s: string) => {
    navigator.clipboard.writeText(s);
    toast({ title: "Copied!" });
  };




  if (loading) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">Loading design settings…</CardContent>
      </Card>
    );
  }

  return (
    <Card id="leaderboard-design-settings" className="scroll-mt-24">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Tv2 className="w-5 h-5" /> Live Leaderboard Design</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* DISPLAY SETTINGS */}


        {/* DISPLAY SETTINGS */}
        <section className="space-y-3 border-t pt-5">
          <Label className="text-base font-semibold">Display Settings</Label>
          <div>
            <Label className="text-xs">Leaderboard Title (optional)</Label>
            <Input value={design.title} onChange={(e) => update("title", e.target.value)} placeholder="e.g. Pebble Beach Classic Leaderboard" />
          </div>
          <div>
            <Label className="text-xs">Show Columns</Label>
            <div className="flex flex-wrap gap-4 mt-1">
              <Check label="Position" checked={design.show_position} onChange={(v) => update("show_position", v)} />
              <Check label="Player / Team" checked={design.show_player} onChange={(v) => update("show_player", v)} />
              <Check label="Gross" checked={design.show_gross} onChange={(v) => update("show_gross", v)} />
              <Check label="Net" checked={design.show_net} onChange={(v) => update("show_net", v)} />
              <Check label="Thru" checked={design.show_thru} onChange={(v) => update("show_thru", v)} />
              <Check label="Today" checked={design.show_today} onChange={(v) => update("show_today", v)} />
            </div>
          </div>
          <div>
            <Label className="text-xs">Names Shown</Label>
            <RadioGroup
              value={design.name_display_mode || "both"}
              onValueChange={(v) => update("name_display_mode", v as NameDisplayMode)}
              className="flex flex-wrap gap-4 mt-1"
            >
              <RadioOpt value="both" label="Both player and team names" idPrefix="ndm" />
              <RadioOpt value="player" label="Player names only" idPrefix="ndm" />
              <RadioOpt value="team" label="Team names only" idPrefix="ndm" />
            </RadioGroup>
            <p className="text-xs text-muted-foreground mt-1">
              Team names only keeps rows shortest for phones. Player names only lists the players and hides the team name.
            </p>
          </div>
          <div className="rounded-md border border-border p-3 space-y-2">
            <Check label="Show leaderboard photos" checked={design.show_gallery} onChange={(v) => update("show_gallery", v)} />
            <p className="text-xs text-muted-foreground">Turn this off to hide all attached photos without deleting them. Remove individual photos under <a className="underline" href="#leaderboard-photo-settings">Photos</a>.</p>
          </div>
          <div>
            <Label className="text-xs">Default View</Label>
            <RadioGroup value={design.default_view} onValueChange={(v) => update("default_view", v as any)} className="flex flex-wrap gap-4 mt-1">
              <RadioOpt value="gross" label="Gross Only" />
              <RadioOpt value="net" label="Net Only" />
              <RadioOpt value="both" label="Both (toggle)" />
            </RadioGroup>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">Auto-Refresh: {design.auto_refresh_seconds}s</Label>
              <Slider min={5} max={60} step={1} value={[design.auto_refresh_seconds]} onValueChange={([v]) => update("auto_refresh_seconds", v)} />
            </div>
            <div>
              <Label className="text-xs">Rows to Show: {design.max_rows}</Label>
              <Slider min={5} max={50} step={1} value={[design.max_rows]} onValueChange={([v]) => update("max_rows", v)} />
            </div>
          </div>
        </section>

        {/* COLOR & STYLE */}
        <section className="space-y-3 border-t pt-5">
          <Label className="text-base font-semibold">Color &amp; Style</Label>

          {/* Color presets — quick way back to the default TeeVents board colors */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px]">
              <Label className="text-xs">Color Theme</Label>
              <Select
                value={matchPresetId(design)}
                onValueChange={(id) => {
                  const preset = COLOR_PRESETS.find((p) => p.id === id);
                  if (preset) setDesign((d) => ({ ...d, ...preset.colors }));
                }}
              >
                <SelectTrigger><SelectValue placeholder="Choose a theme" /></SelectTrigger>
                <SelectContent>
                  {COLOR_PRESETS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                  <SelectItem value="custom">Custom colors</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setDesign((d) => ({ ...d, ...COLOR_PRESETS[0].colors }))
              }
            >
              <RotateCcw className="w-4 h-4 mr-1" /> Reset to default colors
            </Button>
            <div className="flex items-center gap-1">
              {[design.background_color, design.header_background, design.text_color, design.accent_color].map((c, i) => (
                <span
                  key={i}
                  className="h-6 w-6 rounded border border-border"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Pick a theme for one-click colors, or fine-tune each color below. Remember to save.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Color label="Background" value={design.background_color} onChange={(v) => update("background_color", v)} />
            <Color label="Header BG" value={design.header_background} onChange={(v) => update("header_background", v)} />
            <Color label="Text" value={design.text_color} onChange={(v) => update("text_color", v)} />
            <Color label="Accent" value={design.accent_color} onChange={(v) => update("accent_color", v)} />
          </div>
          <Check label="Alternate row colors (stripe)" checked={design.row_stripe} onChange={(v) => update("row_stripe", v)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Font Size</Label>
              <Select value={design.font_size} onValueChange={(v) => update("font_size", v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="small">Small</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="large">Large</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Font Family</Label>
              <Select value={design.font_family} onValueChange={(v) => update("font_family", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FONT_OPTIONS.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        {/* BRANDING & LOGOS */}
        <section className="space-y-3 border-t pt-5">
          <Label className="text-base font-semibold">Leaderboard Branding</Label>
          <div>
            <Label className="text-xs">Title Alignment</Label>
            <RadioGroup
              value={design.title_align}
              onValueChange={(v) => update("title_align", v as LeaderboardDesign["title_align"])}
              className="flex flex-wrap gap-4 mt-1"
            >
              <RadioOpt value="center" label="Center" />
              <RadioOpt value="left" label="Left" />
              <RadioOpt value="right" label="Right" />
            </RadioGroup>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <LogoField
              label="Left Logo"
              value={design.left_logo_url}
              uploading={uploading === "left_logo_url"}
              onUpload={(f) => uploadLogo("left_logo_url", f)}
              onClear={() => update("left_logo_url", "")}
              orgLogoUrl={orgLogoUrl}
              onUseOrgLogo={() => update("left_logo_url", orgLogoUrl || "")}
              bgFolder={`${orgId || "shared"}/${tournamentId}`}
              onBackgroundRemoved={(u) => update("left_logo_url", u)}
            />
            <LogoField
              label="Right Logo (replaces trophy icon)"
              value={design.right_logo_url}
              uploading={uploading === "right_logo_url"}
              onUpload={(f) => uploadLogo("right_logo_url", f)}
              onClear={() => update("right_logo_url", "")}
              orgLogoUrl={orgLogoUrl}
              onUseOrgLogo={() => update("right_logo_url", orgLogoUrl || "")}
              bgFolder={`${orgId || "shared"}/${tournamentId}`}
              onBackgroundRemoved={(u) => update("right_logo_url", u)}
            />

          </div>
          <p className="text-xs text-muted-foreground">
            Logos render on a light plate so they stay visible on dark leaderboard backgrounds.
            Use the "Presented by" card below to set the headline sponsor text and logo.
          </p>
        </section>

        {/* LEADERBOARD DATE */}
        <section className="space-y-2 border-t pt-5">
          <Label className="text-base font-semibold">Leaderboard Date</Label>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <Label className="text-xs">Display Date</Label>
              <Input
                type="date"
                value={design.display_date}
                onChange={(e) => update("display_date", e.target.value)}
                className="w-[200px]"
              />
            </div>
            {design.display_date && (
              <Button type="button" variant="ghost" size="sm" onClick={() => update("display_date", "")}>
                Use tournament date
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            This date appears on the live leaderboard. Leave blank to use the tournament start date.
          </p>
        </section>

        <details className="border-t pt-5">
          <summary className="cursor-pointer text-base font-semibold">Advanced: Rotation Settings</summary>
          <div className="pt-3">
        {/* ROTATION / PAGING */}
        <section className="space-y-3 border-t pt-5">
          <Label className="text-base font-semibold">Rotation Settings</Label>
          <div>
            <Label className="text-xs">Display</Label>
            <RadioGroup
              value={design.row_paging_mode}
              onValueChange={(v) => update("row_paging_mode", v as LeaderboardDesign["row_paging_mode"])}
              className="flex flex-col gap-2 mt-1"
            >
              <RadioOpt value="scroll" label="All names on one page (scrolling)" />
              <RadioOpt value="pages" label="Page by page (rotate through pages)" />
            </RadioGroup>
          </div>
          {design.row_paging_mode === "pages" && (
            <div>
              <Label className="text-xs">Rotation Speed: {design.row_page_seconds}s per page</Label>
              <Slider
                min={3}
                max={60}
                step={1}
                value={[design.row_page_seconds]}
                onValueChange={([v]) => update("row_page_seconds", v)}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Every name in the field or flight is shown — the board advances to the next page until it loops back to the top.
              </p>
            </div>
          )}
        </section>



        {/* SPONSOR BANNER */}
          </div>
        </details>

        <section className="space-y-3 border-t pt-5">
          <Label className="text-base font-semibold">Sponsor Banner</Label>
          <p className="text-xs text-muted-foreground">Choose one image, multiple rotating images, or no sponsor section under <a className="underline" href="#leaderboard-sponsor-settings">Sponsored by</a>.</p>
          <Check label="Show sponsor banner on leaderboard" checked={design.show_sponsor_banner} onChange={(v) => update("show_sponsor_banner", v)} />
          {design.show_sponsor_banner && (
            <>
              <div>
                <Label className="text-xs">Banner Position</Label>
                <RadioGroup value={design.sponsor_banner_position} onValueChange={(v) => update("sponsor_banner_position", v as any)} className="flex flex-wrap gap-4 mt-1">
                  <RadioOpt value="top" label="Top" />
                  <RadioOpt value="bottom" label="Bottom" />
                  <RadioOpt value="sidebar" label="Sidebar" />
                </RadioGroup>
              </div>
              <div>
                <Label className="text-xs">Rotation Speed: {design.sponsor_rotation_seconds}s between logos</Label>
                <Slider min={2} max={20} step={1} value={[design.sponsor_rotation_seconds]} onValueChange={([v]) => update("sponsor_rotation_seconds", v)} />
              </div>
              <div>
                <Label className="text-xs">Sponsor Display</Label>
                <RadioGroup value={design.sponsor_filter} onValueChange={(v) => update("sponsor_filter", v as any)} className="flex flex-wrap gap-4 mt-1">
                  <RadioOpt value="all" label="All sponsors" />
                  <RadioOpt value="selected" label="Selected only (use the ticker sponsor list below)" />
                </RadioGroup>
              </div>
              <div className="space-y-3 rounded-md border p-3">
                <Label className="text-xs font-semibold">Scrolling Sponsor Panel</Label>
                <div className="flex items-center gap-3">
                  <input type="color" aria-label="Sponsor panel background color" value={design.sponsor_panel_bg || "#ffffff"} onChange={(e) => update("sponsor_panel_bg", e.target.value)} className="h-9 w-12 rounded border cursor-pointer" />
                  <span className="text-xs text-muted-foreground">Panel background (default white) so every logo reads clearly</span>
                </div>
                <div>
                  <Label className="text-xs">Title</Label>
                  <RadioGroup value={design.sponsor_panel_title || "none"} onValueChange={(v) => update("sponsor_panel_title", v === "none" ? "" : v)} className="flex flex-wrap gap-4 mt-1">
                    <RadioOpt value="none" label="No title" />
                    <RadioOpt value="Leaderboard presented by" label="Leaderboard presented by" />
                    <RadioOpt value="Sponsored by" label="Sponsored by" />
                  </RadioGroup>
                </div>
                <div>
                  <Label className="text-xs">Sponsor text (optional)</Label>
                  <Input value={design.sponsor_panel_text || ""} onChange={(e) => update("sponsor_panel_text", e.target.value)} placeholder="Acme Bank" />
                </div>
                <div className="flex items-center gap-2">
                  {design.sponsor_panel_logo_url && <img src={design.sponsor_panel_logo_url} alt="" className="h-9 w-auto max-w-[120px] object-contain border rounded" />}
                  <Button type="button" variant="outline" size="sm" asChild disabled={panelUploading || !panelOrgId}>
                    <label className="cursor-pointer">
                      {panelUploading ? "Uploading…" : "Upload Title Logo"}
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadPanelLogo(f); e.target.value = ""; }} />
                    </label>
                  </Button>
                  {design.sponsor_panel_logo_url && <Button type="button" variant="ghost" size="sm" onClick={() => update("sponsor_panel_logo_url", "")}>Remove</Button>}
                  <RemoveLogoBackgroundButton imageUrl={design.sponsor_panel_logo_url} folder={`${orgId || "shared"}/${tournamentId}`} onDone={(u) => update("sponsor_panel_logo_url", u)} />
                </div>
                <p className="text-xs text-muted-foreground">Top or bottom placement is set under Live Leaderboard settings → Banner position.</p>
              </div>
            </>
          )}
        </section>

        {/* FLIGHTS / MULTIPLE LEADERBOARDS */}
        <section className="space-y-3 border-t pt-5">
          <Label className="text-base font-semibold">Flights &amp; Multiple Leaderboards</Label>
          <p className="text-xs text-muted-foreground">
            If your event has flights or divisions, choose how the public leaderboard shows them.
            Players always enter scores for their own flight only.
          </p>
          <RadioGroup
            value={design.flight_display_mode}
            onValueChange={(v) => update("flight_display_mode", v as LeaderboardDesign["flight_display_mode"])}
            className="flex flex-col gap-2 mt-1"
          >
            <RadioOpt value="tabs" label="Flight tabs — viewers pick a flight" />
            <RadioOpt value="grid" label="Multi-screen grid — all flights on one screen (big monitor / TV)" />
            <RadioOpt value="rotate" label="Auto-rotate — cycle through flights on a timer" />
          </RadioGroup>
          {design.flight_display_mode === "grid" && (
            <div>
              <Label className="text-xs">Boards per row: {design.flight_columns}</Label>
              <Slider min={1} max={4} step={1} value={[design.flight_columns]} onValueChange={([v]) => update("flight_columns", v)} />
            </div>
          )}
          {design.flight_display_mode === "rotate" && (
            <div>
              <Label className="text-xs">Seconds per flight: {design.flight_rotate_seconds}s</Label>
              <Slider min={5} max={60} step={1} value={[design.flight_rotate_seconds]} onValueChange={([v]) => update("flight_rotate_seconds", v)} />
            </div>
          )}
          <Check
            label='Include a combined "Overall" leaderboard'
            checked={design.flight_include_overall}
            onChange={(v) => update("flight_include_overall", v)}
          />

          {flights.length > 0 && (
            <div className="space-y-2 pt-2">
              <Label className="text-xs">Flights shown on the public leaderboard</Label>
              <p className="text-xs text-muted-foreground">
                Uncheck a flight to hide its board from spectators. Scores are still recorded.
              </p>
              {flights.map((f) => (
                <Check
                  key={f.id}
                  label={f.tier_name}
                  checked={
                    design.public_flight_ids?.length ? design.public_flight_ids.includes(f.id) : true
                  }
                  onChange={(v) => toggleFlight(f.id, v)}
                />
              ))}
            </div>
          )}
        </section>

        {/* SKINS PAYOUTS */}
        <section className="space-y-3 border-t pt-5">
          <Label className="text-base font-semibold">Skins Payouts</Label>
          <p className="text-xs text-muted-foreground">
            Controls whether the skins payout summary appears under the public leaderboard.
          </p>
          <Check
            label="Show skins payouts on the public leaderboard"
            checked={design.show_skins_payouts !== false}
            onChange={(v) => update("show_skins_payouts", v)}
          />
        </section>


        {/* SCROLLING TICKER */}
        <section className="space-y-3 border-t pt-5">
          <Label className="text-base font-semibold">Scrolling Ticker</Label>
          <Check label="Enable scrolling ticker" checked={design.show_ticker} onChange={(v) => update("show_ticker", v)} />
          {design.show_ticker && (
            <>
              <div>
                <Label className="text-xs">Ticker Text</Label>
                <Input value={design.ticker_text} onChange={(e) => update("ticker_text", e.target.value)} placeholder="Thank you to our sponsors!" />
              </div>
              <div>
                <Label className="text-xs">Ticker Speed</Label>
                <Select value={design.ticker_speed} onValueChange={(v) => update("ticker_speed", v as any)}>
                  <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="slow">Slow</SelectItem>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="fast">Fast</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
        </section>

        {/* TV DISPLAY MODE */}
        {tournamentSlug && (
          <section className="space-y-3 border-t pt-5">
            <Label className="text-base font-semibold">TV Display Mode (Public URL)</Label>
            <div>
              <Label className="text-xs">TV Display URL</Label>
              <div className="flex gap-2 mt-1">
                <Input readOnly value={tvUrl} className="font-mono text-xs" />
                <Button type="button" variant="outline" size="sm" onClick={() => copy(tvUrl)}><Copy className="w-4 h-4 mr-1" /> Copy</Button>
                <a href={tvUrl} target="_blank" rel="noreferrer">
                  <Button type="button" variant="outline" size="sm"><ExternalLink className="w-4 h-4 mr-1" /> Open</Button>
                </a>
              </div>
              <p className="text-xs text-muted-foreground mt-1">Add <code>?display=1</code> for full-screen TV mode (no chrome, auto-refresh).</p>
            </div>
            {qrUrl && (
              <div className="flex items-center gap-4 flex-wrap">
                <img src={qrUrl} alt="TV display QR code" className="border rounded bg-white p-2" />
                <a href={qrUrl} download={`leaderboard-qr-${tournamentSlug}.png`} target="_blank" rel="noreferrer">
                  <Button type="button" variant="outline" size="sm">Download QR Code</Button>
                </a>
              </div>
            )}
          </section>
        )}

        <div className="flex flex-wrap gap-3 pt-4 border-t">
          <Button onClick={save} disabled={saving} className="bg-[#F5A623] text-[#1a5c38] hover:bg-[#F5A623]/90">
            {saving ? "Saving…" : (<><Save className="w-4 h-4 mr-1" /> Save Leaderboard Design</>)}
          </Button>
          <Button variant="ghost" onClick={reset}><RotateCcw className="w-4 h-4 mr-1" /> Reset to Default</Button>
        </div>
      </CardContent>
    </Card>
  );
}





function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <Switch checked={checked} onCheckedChange={onChange} />
      <span className="text-sm">{label}</span>
    </label>
  );
}

function RadioOpt({ value, label, idPrefix = "ropt" }: { value: string; label: string; idPrefix?: string }) {
  const id = `${idPrefix}-${value}`;
  return (
    <div className="flex items-center gap-2">
      <RadioGroupItem value={value} id={id} />
      <Label htmlFor={id} className="font-normal cursor-pointer">{label}</Label>
    </div>
  );
}

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-10 w-12 rounded border cursor-pointer bg-transparent shrink-0" />
        <Input value={value} onChange={(e) => onChange(e.target.value)} className="flex-1 text-xs font-mono" />
      </div>
    </div>
  );
}

/** Upload / preview / clear control for a leaderboard logo. */
function LogoField({
  label,
  value,
  uploading,
  onUpload,
  onClear,
  orgLogoUrl,
  onUseOrgLogo,
  bgFolder,
  onBackgroundRemoved,
}: {
  label: string;
  value: string;
  uploading: boolean;
  onUpload: (file: File) => void;
  onClear: () => void;
  /** Organizer logo already shown on the public tournament page, if any. */
  orgLogoUrl?: string | null;
  onUseOrgLogo?: () => void;
  bgFolder?: string;
  onBackgroundRemoved?: (url: string) => void;
}) {

  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-3 mt-1">
        {value ? (
          <div className="relative">
            <img src={value} alt={label} className="h-14 max-w-[160px] object-contain bg-white rounded border p-1" />
            <button
              type="button"
              onClick={onClear}
              aria-label={`Remove ${label}`}
              className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-0.5"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <div className="h-14 w-32 border-2 border-dashed rounded flex items-center justify-center text-xs text-muted-foreground">
            No logo
          </div>
        )}
        <input
          ref={ref}
          type="file"
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          hidden
          onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])}
        />
        <Button type="button" variant="outline" size="sm" onClick={() => ref.current?.click()} disabled={uploading}>
          {uploading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Upload className="h-4 w-4 mr-1" />}
          {value ? "Replace" : "Choose File"}
        </Button>
        {bgFolder && onBackgroundRemoved && (
          <RemoveLogoBackgroundButton imageUrl={value} folder={bgFolder} onDone={onBackgroundRemoved} />
        )}
      </div>
      {orgLogoUrl && onUseOrgLogo && orgLogoUrl !== value && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-1 h-7 px-2 text-xs"
          onClick={onUseOrgLogo}
        >
          <img src={orgLogoUrl} alt="" className="h-4 w-4 mr-1.5 object-contain" />
          Use organizer logo
        </Button>
      )}
    </div>
  );
}


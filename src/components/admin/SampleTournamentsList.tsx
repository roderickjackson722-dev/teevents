import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { openClientDemo, convertClientDemo } from "@/lib/clientDemo.functions";
import { clientDemoDashboardLink, clientEventStage, canSaveConversion } from "@/lib/clientDemo";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";
import { buildSampleShareEmailHtml, defaultSampleEmailMessage } from "@/lib/sampleShareEmail";
import {
  Copy,
  ExternalLink,
  Mail,
  MessageSquare,
  Pencil,
  Save,
  Trash2,
  TrendingUp,
  Upload,
  LayoutDashboard,
} from "lucide-react";

export interface SampleRow {
  id: string;
  tournament_name: string;
  unique_slug: string;
  event_date: string | null;
  location: string | null;
  registration_fee_cents: number | null;
  logo_url: string | null;
  hero_image_url: string | null;
  primary_color: string | null;
  secondary_color: string | null;
  prospect_name: string | null;
  prospect_email: string | null;
  prospect_phone: string | null;
  prospect_company: string | null;
  sample_share_link: string | null;
  view_count: number;
  tour_completed: boolean;
  conversion_status: string;
  converted_at: string | null;
  converted_tournament_id: string | null;
  conversion_notes: string | null;
  created_at: string;
}

const STATUSES: { value: string; label: string }[] = [
  { value: "created", label: "Created" },
  { value: "sent", label: "Sample sent" },
  { value: "viewed", label: "Viewed by customer" },
  { value: "interested", label: "Interested" },
  { value: "converted", label: "Converted" },
  { value: "lost", label: "Not moving forward" },
];

function statusBadge(s: string): { label: string; variant: "default" | "secondary" | "outline" | "destructive" } {
  switch (s) {
    case "converted":
      return { label: "✅ Converted", variant: "default" };
    case "interested":
      return { label: "🔥 Interested", variant: "secondary" };
    case "viewed":
      return { label: "👀 Viewed", variant: "secondary" };
    case "sent":
      return { label: "📤 Sent", variant: "outline" };
    case "lost":
      return { label: "Not moving forward", variant: "destructive" };
    default:
      return { label: "Created", variant: "outline" };
  }
}

const SELECT_COLS =
  "id, tournament_name, unique_slug, event_date, location, registration_fee_cents, logo_url, hero_image_url, primary_color, secondary_color, prospect_name, prospect_email, prospect_phone, prospect_company, sample_share_link, view_count, tour_completed, conversion_status, converted_at, converted_tournament_id, conversion_notes, created_at";

function ConvertModeChoice({ mode, onChange }: { mode: "hold" | "client"; onChange: (mode: "hold" | "client") => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Who runs this event for now?</legend>
      <label className="flex items-start gap-2 text-sm"><input type="radio" name="convert-mode" checked={mode === "hold"} onChange={() => onChange("hold")} /><span>Keep with TeeVents for now <span className="text-muted-foreground">— no client account needed yet</span></span></label>
      <label className="flex items-start gap-2 text-sm"><input type="radio" name="convert-mode" checked={mode === "client"} onChange={() => onChange("client")} /><span>Hand over to the client now</span></label>
    </fieldset>
  );
}

export default function SampleTournamentsList({ reloadKey }: { reloadKey?: number }) {
  const provisionDemo = useServerFn(openClientDemo);
  const convertDemo = useServerFn(convertClientDemo);
  const [dashboardBusy, setDashboardBusy] = useState<string | null>(null);
  const [clientOrgs, setClientOrgs] = useState<{ id: string; name: string }[]>([]);
  const [clientOrgId, setClientOrgId] = useState("");
  const [convertConfirmed, setConvertConfirmed] = useState(false);
  const [hasEditableDemo, setHasEditableDemo] = useState(false);
  const [convertMode, setConvertMode] = useState<"hold" | "client">("client");
  // Real events TeeVents still holds, keyed by sample id.
  const [heldEvents, setHeldEvents] = useState<Record<string, { slug: string | null }>>({});
  const [rows, setRows] = useState<SampleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyUpload, setBusyUpload] = useState(false);

  const [editTarget, setEditTarget] = useState<SampleRow | null>(null);
  const [editForm, setEditForm] = useState({
    tournament_name: "",
    event_date: "",
    location: "",
    registration_fee_dollars: "",
    primary_color: "#1a5c38",
    secondary_color: "#F5A623",
    logo_url: "",
    hero_image_url: "",
    prospect_name: "",
    prospect_email: "",
    prospect_phone: "",
  });
  const logoRef = useRef<HTMLInputElement>(null);
  const heroRef = useRef<HTMLInputElement>(null);

  const [convTarget, setConvTarget] = useState<SampleRow | null>(null);
  const [convForm, setConvForm] = useState({
    conversion_status: "converted",
    converted_tournament_id: "",
    conversion_notes: "",
  });
  const [liveTournaments, setLiveTournaments] = useState<{ id: string; title: string }[]>([]);

  const [emailTarget, setEmailTarget] = useState<SampleRow | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailForm, setEmailForm] = useState({
    to: "",
    subject: "",
    heading: "",
    button_label: "View Your Sample Event Page",
    message: "",
  });

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("sample_tournaments")
      .select(SELECT_COLS)
      .order("created_at", { ascending: false });
    if (error) toast({ title: "Could not load samples", description: error.message, variant: "destructive" });
    setRows(((data as unknown) as SampleRow[]) || []);
    const { data: converted } = await supabase.from("tournaments").select("client_sample_id, organization_id, slug, is_converted_from_sample").not("client_sample_id", "is", null).eq("is_converted_from_sample", true);
    const orgIds = (converted || []).map((t) => t.organization_id).filter((id): id is string => Boolean(id));
    const { data: holding } = orgIds.length ? await supabase.from("organizations").select("id").in("id", orgIds).not("client_demo_sample_id", "is", null) : { data: [] as { id: string }[] };
    const holdingIds = new Set((holding || []).map((o) => o.id));
    const held: Record<string, { slug: string | null }> = {};
    for (const t of converted || []) {
      if (t.client_sample_id && clientEventStage({ is_converted_from_sample: t.is_converted_from_sample, in_holding_organization: holdingIds.has(t.organization_id) }) === "held") held[t.client_sample_id] = { slug: t.slug };
    }
    setHeldEvents(held);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, [reloadKey]);

  function linkFor(r: SampleRow) {
    return r.sample_share_link || `${window.location.origin}/sample/${r.unique_slug}`;
  }

  async function openDashboard(r: SampleRow) {
    setDashboardBusy(r.id);
    try {
      if (r.conversion_status === "converted" && r.converted_tournament_id) {
        const { data, error } = await supabase.from("tournaments").select("id, organization_id").eq("id", r.converted_tournament_id).single();
        if (error || !data) throw new Error(error?.message || "Client event not found");
        window.location.assign(clientDemoDashboardLink({ tournament_id: data.id, organization_id: data.organization_id }));
      } else {
        const demo = await provisionDemo({ data: { sampleId: r.id } });
        window.location.assign(clientDemoDashboardLink(demo));
      }
    } catch (error) {
      toast({ title: "Could not open dashboard", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
      setDashboardBusy(null);
    }
  }

  async function setStatus(r: SampleRow, status: string) {
    if (status === "converted" && r.conversion_status !== "converted") { await openConvert(r); return; }
    const patch: Record<string, unknown> = { conversion_status: status };
    if (status === "converted" && !r.converted_at) patch.converted_at = new Date().toISOString();
    if (status !== "converted") patch.converted_at = null;
    const { error } = await supabase.from("sample_tournaments").update(patch as never).eq("id", r.id);
    if (error) {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
      return;
    }
    await load();
  }

  async function markShared(r: SampleRow) {
    await supabase
      .from("sample_tournaments")
      .update({ shared_at: new Date().toISOString(), conversion_status: r.conversion_status === "created" ? "sent" : r.conversion_status } as never)
      .eq("id", r.id);
    await load();
  }

  function openEmail(r: SampleRow) {
    setEmailTarget(r);
    setEmailForm({
      to: r.prospect_email || "",
      subject: `Your sample event page – ${r.tournament_name}`,
      heading: `Your Sample Event Page – ${r.tournament_name}`,
      button_label: "View Your Sample Event Page",
      message: defaultSampleEmailMessage({ customerName: r.prospect_name, eventName: r.tournament_name }),
    });
  }

  async function sendEmail() {
    if (!emailTarget) return;
    if (!emailForm.to.trim() || !emailForm.subject.trim() || !emailForm.message.trim()) {
      toast({ title: "Add a recipient, subject and message", variant: "destructive" });
      return;
    }
    setSendingEmail(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      setSendingEmail(false);
      toast({ title: "Please sign in again", variant: "destructive" });
      return;
    }
    const res = await fetch("/api/public/sample-share-email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        sample_id: emailTarget.id,
        to: emailForm.to.trim(),
        subject: emailForm.subject.trim(),
        heading: emailForm.heading.trim() || emailForm.subject.trim(),
        button_label: emailForm.button_label.trim(),
        message: emailForm.message,
        link: linkFor(emailTarget),
      }),
    });
    const payload = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
    setSendingEmail(false);
    if (!res.ok) {
      toast({
        title: "Email not sent",
        description: payload.detail || payload.error || "Please try again.",
        variant: "destructive",
      });
      return;
    }
    toast({ title: "Email sent", description: `Sent to ${emailForm.to.trim()}` });
    const target = emailTarget;
    setEmailTarget(null);
    await markShared(target);
  }

  async function openEdit(r: SampleRow) {
    const { data: demo } = await supabase.from("tournaments").select("id").eq("client_sample_id", r.id).maybeSingle();
    if (demo) { await openDashboard(r); return; }
    setEditTarget(r);
    setEditForm({
      tournament_name: r.tournament_name || "",
      event_date: r.event_date || "",
      location: r.location || "",
      registration_fee_dollars: r.registration_fee_cents != null ? (r.registration_fee_cents / 100).toFixed(0) : "",
      primary_color: r.primary_color || "#1a5c38",
      secondary_color: r.secondary_color || "#F5A623",
      logo_url: r.logo_url || "",
      hero_image_url: r.hero_image_url || "",
      prospect_name: r.prospect_name || "",
      prospect_email: r.prospect_email || "",
      prospect_phone: r.prospect_phone || "",
    });
  }

  async function upload(file: File, kind: "logo" | "hero") {
    if (kind === "logo" && file.size > 2 * 1024 * 1024) {
      toast({ title: "Logo too large", description: "Please use a PNG or JPG under 2MB.", variant: "destructive" });
      return;
    }
    setBusyUpload(true);
    const ext = file.name.split(".").pop() || "png";
    const path = `samples/${Date.now()}-${kind}.${ext}`;
    const { error } = await supabase.storage.from("tournament-assets").upload(path, file, { upsert: true });
    setBusyUpload(false);
    if (error) {
      toast({ title: "Upload failed", description: error.message, variant: "destructive" });
      return;
    }
    const { data } = supabase.storage.from("tournament-assets").getPublicUrl(path);
    setEditForm((f) => (kind === "logo" ? { ...f, logo_url: data.publicUrl } : { ...f, hero_image_url: data.publicUrl }));
    toast({ title: kind === "logo" ? "Logo uploaded" : "Hero image uploaded" });
  }

  async function saveEdit() {
    if (!editTarget) return;
    if (!editForm.tournament_name.trim()) {
      toast({ title: "Event name is required", variant: "destructive" });
      return;
    }
    setSaving(true);
    const feeStr = editForm.registration_fee_dollars.trim();
    const feeCents = feeStr ? Math.max(0, Math.round(Number(feeStr) * 100)) : null;
    const { error } = await supabase
      .from("sample_tournaments")
      .update({
        tournament_name: editForm.tournament_name.trim(),
        event_date: editForm.event_date || null,
        location: editForm.location || null,
        registration_fee_cents: feeCents,
        team_fee_cents: feeCents != null ? feeCents * 4 : null,
        primary_color: editForm.primary_color,
        secondary_color: editForm.secondary_color,
        logo_url: editForm.logo_url || null,
        hero_image_url: editForm.hero_image_url || null,
        prospect_name: editForm.prospect_name || null,
        prospect_email: editForm.prospect_email || null,
        prospect_phone: editForm.prospect_phone || null,
      } as never)
      .eq("id", editTarget.id);
    setSaving(false);
    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Sample updated", description: "The customer's link now shows the new details." });
    setEditTarget(null);
    await load();
  }

  async function openConvert(r: SampleRow) {
    setClientOrgId(""); setConvertConfirmed(false); setHasEditableDemo(false); setConvertMode("client");
    setConvTarget(r);
    if (r.conversion_status !== "converted") {
      try { await provisionDemo({ data: { sampleId: r.id } }); }
      catch (error) { setConvTarget(null); toast({ title: "Could not prepare conversion", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" }); return; }
    }
    setConvForm({
      conversion_status: r.conversion_status === "converted" ? "converted" : "converted",
      converted_tournament_id: r.converted_tournament_id || "",
      conversion_notes: r.conversion_notes || "",
    });
    const { data } = await supabase
      .from("tournaments")
      .select("id, title")
      .order("created_at", { ascending: false })
      .limit(100);
    setLiveTournaments(((data as unknown) as { id: string; title: string }[]) || []);
    const [demo, orgs] = await Promise.all([
      supabase.from("tournaments").select("id").eq("client_sample_id", r.id).eq("is_converted_from_sample", false).maybeSingle(),
      supabase.from("organizations").select("id, name").is("client_demo_sample_id", null).order("name"),
    ]);
    setHasEditableDemo(Boolean(demo.data));
    setClientOrgs(orgs.data || []);
  }

  async function saveConversion() {
    if (!convTarget) return;
    const handingOver = Boolean(heldEvents[convTarget.id]);
    if ((hasEditableDemo || handingOver) && convForm.conversion_status === "converted") {
      const mode = handingOver ? "client" : convertMode;
      if (!canSaveConversion({ mode, organizationId: clientOrgId, confirmed: convertConfirmed })) return;
      setSaving(true);
      try {
        await convertDemo({ data: { sampleId: convTarget.id, organizationId: mode === "hold" ? null : clientOrgId, notes: convForm.conversion_notes } });
        toast(handingOver
          ? { title: "Event handed over", description: "The event now belongs to the client's organization. Its page and settings were left as they are. No email was sent." }
          : mode === "hold"
            ? { title: "Now a real event", description: "It left Demos and stays with TeeVents until you hand it over. It is unpublished with registration closed. No email was sent." }
            : { title: "Sample converted", description: "Saved edits were preserved. The client event remains unpublished with registration closed. No email was sent." });
        setConvTarget(null); await load();
      } catch (error) {
        toast({ title: "Conversion failed", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
      } finally { setSaving(false); }
      return;
    }
    setSaving(true);
    const converted = convForm.conversion_status === "converted";
    const { error } = await supabase
      .from("sample_tournaments")
      .update({
        conversion_status: convForm.conversion_status,
        converted_tournament_id: convForm.converted_tournament_id || null,
        conversion_notes: convForm.conversion_notes || null,
        converted_at: converted ? convTarget.converted_at || new Date().toISOString() : null,
      } as never)
      .eq("id", convTarget.id);
    setSaving(false);
    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: converted ? "Marked as converted" : "Conversion updated" });
    setConvTarget(null);
    await load();
  }

  async function remove(r: SampleRow) {
    if (r.conversion_status === "converted" && r.converted_tournament_id) {
      toast({ title: "Client event retained", description: "Converted samples remain linked to their client event. Manage the client event separately." });
      return;
    }
    if (!confirm(`Delete the sample "${r.tournament_name}"? The customer's link will stop working.`)) return;
    const { error } = await supabase.from("sample_tournaments").delete().eq("id", r.id);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Sample deleted" });
    await load();
  }

  const total = rows.length;
  const sent = rows.filter((r) => r.conversion_status !== "created").length;
  const convertedCount = rows.filter((r) => r.conversion_status === "converted").length;
  const rate = sent ? Math.round((convertedCount / sent) * 100) : 0;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Sample Tournaments</CardTitle>
          <CardDescription>
            Every sample you build appears here with who it was sent to. Edit the images and colors any time, and
            track which samples turn into paying events.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Samples built", value: total },
              { label: "Shared with customers", value: sent },
              { label: "Converted", value: convertedCount },
              { label: "Conversion rate", value: `${rate}%` },
            ].map((s) => (
              <div key={s.label} className="rounded-lg border border-border p-3">
                <div className="text-xs text-muted-foreground">{s.label}</div>
                <div className="text-2xl font-semibold">{s.value}</div>
              </div>
            ))}
          </div>

          {loading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : rows.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              No samples yet. Build one in <strong>Build Customer Sample</strong> above.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead>Sent to</TableHead>
                    <TableHead>Views</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => {
                    const b = statusBadge(r.conversion_status);
                    return (
                      <TableRow key={r.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {r.logo_url ? (
                              <img src={r.logo_url} alt="" className="h-8 w-8 object-contain rounded" />
                            ) : (
                              <div
                                className="h-8 w-8 rounded"
                                style={{ background: r.primary_color || "#1a5c38" }}
                              />
                            )}
                            <div>
                              <div className="font-medium">{r.tournament_name} {heldEvents[r.id] ? <Badge variant="secondary">Real event • held by TeeVents</Badge> : <Badge variant="outline">Sample</Badge>}</div>
                              <div className="text-xs text-muted-foreground">
                                {r.event_date || "No date"} {r.location ? `• ${r.location}` : ""}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">
                          <div>{r.prospect_name || "—"}</div>
                          <div className="text-xs text-muted-foreground">{r.prospect_email || "No email"}</div>
                          <div className="text-xs text-muted-foreground">{r.prospect_phone || "No mobile"}</div>
                        </TableCell>
                        <TableCell className="text-sm">
                          {r.view_count}
                          {r.tour_completed && <div className="text-xs text-emerald-600">Tour finished</div>}
                        </TableCell>
                        <TableCell>
                          <Badge variant={b.variant}>{b.label}</Badge>
                          <Select value={r.conversion_status} onValueChange={(v) => setStatus(r, v)}>
                            <SelectTrigger className="mt-1 h-7 w-[170px] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {STATUSES.map((s) => (
                                <SelectItem key={s.value} value={s.value}>
                                  {s.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex flex-wrap justify-end gap-1">
                            <Button size="sm" variant="outline" disabled={dashboardBusy === r.id} onClick={() => openDashboard(r)}><LayoutDashboard className="h-3 w-3 mr-1" />{dashboardBusy === r.id ? "Opening…" : "Open Dashboard"}</Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                navigator.clipboard.writeText(linkFor(r));
                                toast({ title: "Link copied" });
                                markShared(r);
                              }}
                            >
                              <Copy className="h-3 w-3 mr-1" /> Copy Link
                            </Button>
                            <Button size="sm" variant="outline" asChild>
                              <a href={heldEvents[r.id]?.slug ? `/t/${heldEvents[r.id]?.slug}` : `/sample/${r.unique_slug}`} target="_blank" rel="noreferrer">
                                <ExternalLink className="h-3 w-3 mr-1" /> Preview
                              </a>
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => openEmail(r)}>
                              <Mail className="h-3 w-3 mr-1" /> Email
                            </Button>
                            {r.prospect_phone && (
                              <Button size="sm" variant="outline" asChild onClick={() => markShared(r)}>
                                <a
                                  href={`sms:${r.prospect_phone}?&body=${encodeURIComponent(
                                    `Hi ${r.prospect_name || "there"} — here's the sample event page for ${r.tournament_name}: ${linkFor(r)}`,
                                  )}`}
                                >
                                  <MessageSquare className="h-3 w-3 mr-1" /> Text
                                </a>
                              </Button>
                            )}
                            <Button size="sm" variant="secondary" onClick={() => openEdit(r)}>
                              <Pencil className="h-3 w-3 mr-1" /> Edit
                            </Button>
                            <Button size="sm" variant="outline" onClick={async () => {
                              const { error } = await (supabase as any).rpc("duplicate_client_sample", { _sample_id: r.id });
                              if (error) { toast({ title: "Could not duplicate", description: error.message, variant: "destructive" }); return; }
                              toast({ title: "Sample duplicated", description: "The copy is a new unshared Sample." });
                              load();
                            }}>
                              <Copy className="h-3 w-3 mr-1" /> Duplicate
                            </Button>
                            <Button
                              size="sm"
                              className="bg-[#1a5c38] text-white hover:bg-[#1a5c38]/90"
                              onClick={() => openConvert(r)}
                            >
                              <TrendingUp className="h-3 w-3 mr-1" />
                              {heldEvents[r.id] ? "Hand over to client" : r.conversion_status === "converted" ? "Conversion" : "Convert"}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => remove(r)}>
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Preview, edit and send the customer email */}
      <Dialog open={!!emailTarget} onOpenChange={(o) => !o && setEmailTarget(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Email the sample link</DialogTitle>
            <DialogDescription>
              Review and edit the wording, see exactly what the customer will receive, then send it from
              info@notifications.teevents.golf.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <div>
                <Label>To</Label>
                <Input
                  type="email"
                  value={emailForm.to}
                  onChange={(e) => setEmailForm({ ...emailForm, to: e.target.value })}
                  placeholder="customer@example.com"
                />
              </div>
              <div>
                <Label>Subject</Label>
                <Input
                  value={emailForm.subject}
                  onChange={(e) => setEmailForm({ ...emailForm, subject: e.target.value })}
                />
              </div>
              <div>
                <Label>Headline in the email</Label>
                <Input
                  value={emailForm.heading}
                  onChange={(e) => setEmailForm({ ...emailForm, heading: e.target.value })}
                />
              </div>
              <div>
                <Label>Button text</Label>
                <Input
                  value={emailForm.button_label}
                  onChange={(e) => setEmailForm({ ...emailForm, button_label: e.target.value })}
                />
              </div>
              <div>
                <Label>Message</Label>
                <Textarea
                  rows={12}
                  value={emailForm.message}
                  onChange={(e) => setEmailForm({ ...emailForm, message: e.target.value })}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  The sample link and button are added automatically below your message.
                </p>
              </div>
            </div>
            <div>
              <Label>Preview</Label>
              <div className="mt-1 rounded-lg border border-border bg-white p-3">
                <div
                  className="text-sm"
                  dangerouslySetInnerHTML={{
                    __html: buildSampleShareEmailHtml({
                      heading: emailForm.heading || emailForm.subject,
                      message: emailForm.message,
                      link: emailTarget ? linkFor(emailTarget) : "",
                      buttonLabel: emailForm.button_label,
                      logoUrl: emailTarget?.logo_url,
                      primaryColor: emailTarget?.primary_color,
                      secondaryColor: emailTarget?.secondary_color,
                    }),
                  }}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEmailTarget(null)}>
              Cancel
            </Button>
            <Button
              className="bg-[#F5A623] text-[#1a5c38] hover:bg-[#F5A623]/90"
              onClick={sendEmail}
              disabled={sendingEmail}
            >
              <Mail className="h-4 w-4 mr-1" /> {sendingEmail ? "Sending…" : "Send Email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit sample */}
      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Sample</DialogTitle>
            <DialogDescription>
              Update the event details, colors, and images the customer sees on their sample link.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Event Name</Label>
              <Input
                value={editForm.tournament_name}
                onChange={(e) => setEditForm({ ...editForm, tournament_name: e.target.value })}
              />
            </div>
            <div>
              <Label>Event Date</Label>
              <Input
                type="date"
                value={editForm.event_date}
                onChange={(e) => setEditForm({ ...editForm, event_date: e.target.value })}
              />
            </div>
            <div>
              <Label>Registration Fee ($)</Label>
              <Input
                type="number"
                value={editForm.registration_fee_dollars}
                onChange={(e) => setEditForm({ ...editForm, registration_fee_dollars: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Location</Label>
              <Input
                value={editForm.location}
                onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
              />
            </div>
            <div>
              <Label>Primary Color</Label>
              <Input
                type="color"
                className="h-10 w-24 p-1"
                value={editForm.primary_color}
                onChange={(e) => setEditForm({ ...editForm, primary_color: e.target.value })}
              />
            </div>
            <div>
              <Label>Secondary Color</Label>
              <Input
                type="color"
                className="h-10 w-24 p-1"
                value={editForm.secondary_color}
                onChange={(e) => setEditForm({ ...editForm, secondary_color: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Logo</Label>
              <input
                ref={logoRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], "logo")}
              />
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" disabled={busyUpload} onClick={() => logoRef.current?.click()}>
                  <Upload className="h-4 w-4 mr-1" /> Upload
                </Button>
                {editForm.logo_url && <img src={editForm.logo_url} alt="Logo" className="h-10 object-contain" />}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Hero Image</Label>
              <input
                ref={heroRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], "hero")}
              />
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" disabled={busyUpload} onClick={() => heroRef.current?.click()}>
                  <Upload className="h-4 w-4 mr-1" /> Upload
                </Button>
                {editForm.hero_image_url && (
                  <img src={editForm.hero_image_url} alt="Hero" className="h-10 w-20 object-cover rounded" />
                )}
              </div>
            </div>
            <div className="sm:col-span-2 border-t pt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <Label>Customer Name</Label>
                <Input
                  value={editForm.prospect_name}
                  onChange={(e) => setEditForm({ ...editForm, prospect_name: e.target.value })}
                />
              </div>
              <div>
                <Label>Email</Label>
                <Input
                  type="email"
                  value={editForm.prospect_email}
                  onChange={(e) => setEditForm({ ...editForm, prospect_email: e.target.value })}
                />
              </div>
              <div>
                <Label>Mobile</Label>
                <Input
                  value={editForm.prospect_phone}
                  onChange={(e) => setEditForm({ ...editForm, prospect_phone: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={saveEdit}
              disabled={saving}
              className="bg-[#F5A623] text-[#1a5c38] hover:bg-[#F5A623]/90 font-semibold"
            >
              <Save className="h-4 w-4 mr-1" /> {saving ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Conversion tracking */}
      <Dialog open={!!convTarget} onOpenChange={(o) => !o && setConvTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{convTarget && heldEvents[convTarget.id] ? "Hand Over to Client" : "Convert Sample"}</DialogTitle>
            <DialogDescription>
              {convTarget?.tournament_name} — {convTarget && heldEvents[convTarget.id] ? "move this real event to the client's organization. Everything you built stays as it is." : "make this a real event while preserving your saved event edits."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Status</Label>
              <Select
                value={convForm.conversion_status}
                onValueChange={(v) => setConvForm({ ...convForm, conversion_status: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {convTarget && heldEvents[convTarget.id] ? <div className="space-y-3">
              <Label>Client organization</Label>
              <Select value={clientOrgId} onValueChange={setClientOrgId}><SelectTrigger aria-label="Client organization"><SelectValue placeholder="Choose the client's organization" /></SelectTrigger><SelectContent>{clientOrgs.map(org => <SelectItem key={org.id} value={org.id}>{org.name}</SelectItem>)}</SelectContent></Select>
              <p className="text-sm text-muted-foreground">The client must create their organizer account first. The handoff moves the event to their organization without changing its page, registration setting or sign-ups, and without sending email.</p>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={convertConfirmed} onChange={e => setConvertConfirmed(e.target.checked)} /><span>I confirm I want to hand this event over to the client.</span></label>
            </div> : hasEditableDemo && convertMode === "hold" ? <div className="space-y-3">
              <ConvertModeChoice mode={convertMode} onChange={(m) => { setConvertMode(m); setConvertConfirmed(false); }} />
              <p className="text-sm text-muted-foreground">The event leaves Demos and becomes a real event you run from the dashboard, with its real event page instead of the sample page. It starts unpublished with registration closed, keeps every edit, and no email is sent. Hand it over to the client whenever you are ready.</p>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={convertConfirmed} onChange={e => setConvertConfirmed(e.target.checked)} /><span>I confirm I want to make this a real event and keep it with TeeVents for now.</span></label>
            </div> : hasEditableDemo ? <div className="space-y-3">
              <ConvertModeChoice mode={convertMode} onChange={(m) => { setConvertMode(m); setConvertConfirmed(false); }} />
              <Label>Client organization</Label>
              <Select value={clientOrgId} onValueChange={setClientOrgId}><SelectTrigger aria-label="Client organization"><SelectValue placeholder="Choose the client's organization" /></SelectTrigger><SelectContent>{clientOrgs.map(org => <SelectItem key={org.id} value={org.id}>{org.name}</SelectItem>)}</SelectContent></Select>
              <p className="text-sm text-muted-foreground">The client must create their organizer account first. Conversion moves this edited event to their organization without publishing, opening registration or sending email.</p>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={convertConfirmed} onChange={e => setConvertConfirmed(e.target.checked)} /><span>I confirm this client handoff and want to convert the sample.</span></label>
            </div> : <div>
              <Label>Live event they became (optional)</Label>
              <Select
                value={convForm.converted_tournament_id || "none"}
                onValueChange={(v) => setConvForm({ ...convForm, converted_tournament_id: v === "none" ? "" : v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Not linked yet" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not linked yet</SelectItem>
                  {liveTournaments.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>}
            <div>
              <Label>Notes</Label>
              <textarea
                className="w-full min-h-[90px] rounded-md border border-input bg-background p-2 text-sm"
                value={convForm.conversion_notes}
                onChange={(e) => setConvForm({ ...convForm, conversion_notes: e.target.value })}
                placeholder="What did they say? Next steps?"
              />
            </div>
            {convTarget?.prospect_email && (
              <Button variant="outline" size="sm" asChild>
                <a
                  href={`mailto:${convTarget.prospect_email}?subject=${encodeURIComponent(
                    `Ready to go live – ${convTarget.tournament_name}`,
                  )}&body=${encodeURIComponent(
                    `Hi ${convTarget.prospect_name || "there"},\n\nGlad you liked the sample for ${convTarget.tournament_name}. Here's the link to create your account and go live:\n\n${window.location.origin}/signup\n\nOnce you're in, I'll move your event details over so you can open registration right away.\n\n— Roderick`,
                  )}`}
                >
                  <Mail className="h-4 w-4 mr-1" /> Email signup link
                </a>
              </Button>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConvTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={saveConversion}
              disabled={saving || ((hasEditableDemo || Boolean(convTarget && heldEvents[convTarget.id])) && convForm.conversion_status === "converted" && !canSaveConversion({ mode: convTarget && heldEvents[convTarget.id] ? "client" : convertMode, organizationId: clientOrgId, confirmed: convertConfirmed }))}
              className="bg-[#F5A623] text-[#1a5c38] hover:bg-[#F5A623]/90 font-semibold"
            >
              <Save className="h-4 w-4 mr-1" /> {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

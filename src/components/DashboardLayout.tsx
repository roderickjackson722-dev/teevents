import DashboardEventSwitcher from "@/components/DashboardEventSwitcher";
import StripeConnectBanner from "@/components/dashboard/StripeConnectBanner";
import MoneyTabs, { MONEY_PATHS } from "@/components/dashboard/MoneyTabs";
import PromoteTabs, { PROMOTE_PATHS } from "@/components/dashboard/PromoteTabs";
import TeamTabs, { TEAM_PATHS } from "@/components/dashboard/TeamTabs";
import WrapUpTabs, { WRAPUP_PATHS } from "@/components/dashboard/WrapUpTabs";
import HelpSettingsTabs, { HELP_SETTINGS_PATHS } from "@/components/dashboard/HelpSettingsTabs";
import FundraisingTabs, { FUNDRAISING_PATHS } from "@/components/dashboard/FundraisingTabs";
import { ReactNode, useEffect, useState } from "react";
import { useNavigate, Link, useSearchParams, useLocation } from "react-router-dom";
import { resolveDashboardContext, readDashboardContext, writeDashboardContext, clearDashboardContext } from "@/lib/dashboardContext";
import { supabase } from "@/integrations/supabase/client";
import { loadTournamentTeamContext } from "@/lib/tournamentTeamContext";
import { canTournamentRoleOpenPath } from "@/lib/tournamentAccess";
import { dashboardSignInUrl } from "@/lib/dashboardSignIn";
import { SidebarProvider, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { DashboardSidebar } from "./DashboardSidebar";
import { DashboardChatAssistant } from "./DashboardChatAssistant";
import { Loader2, Eye, ArrowRight, ArrowLeft, ShieldCheck, Sparkles, ExternalLink } from "lucide-react";
import { useDemoMode } from "@/hooks/useDemoMode";
import { useSampleMode, setSampleModeActive } from "@/hooks/useSampleMode";
import { Button } from "@/components/ui/button";
import IntakeAfterPayment from "@/components/intake/IntakeAfterPayment";

interface DashboardLayoutProps {
  children: ReactNode;
}

export interface OrgContext {
  orgId: string;
  orgName: string;
  accessScope?: "organization" | "tournament";
  tournamentId?: string | null;
}

/**
 * "Open Dashboard" control. On mobile the dashboard menu slides in from the
 * left, so the button sits to the LEFT of the event title with a left-pointing
 * arrow and opens the slide-in menu (navigating did nothing on mobile before).
 */
const OpenDashboardButton = ({ href }: { href: string }) => {
  const { isMobile, setOpenMobile, setOpen } = useSidebar();
  const navigate = useNavigate();
  return (
    <button
      type="button"
      aria-label="Open Dashboard"
      title="Open Dashboard"
      onClick={() => {
        if (isMobile) {
          setOpenMobile(true);
        } else {
          setOpen(true);
          navigate(href);
        }
      }}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-secondary px-3 py-1.5 text-sm md:text-base font-semibold text-primary shadow-sm transition-colors hover:bg-secondary/80 hover:shadow"
    >
      <ArrowLeft className="h-4 w-4" /> Open Dashboard
    </button>
  );
};

const DashboardLayout = ({ children }: DashboardLayoutProps) => {
  const [loading, setLoading] = useState(true);
  const [orgContext, setOrgContext] = useState<OrgContext | null>(null);
  const [isAdminOverride, setIsAdminOverride] = useState(false);
  const [teamAccess, setTeamAccess] = useState<{ role: string; tournamentId: string } | null>(null);
  const [clientDemoSlug, setClientDemoSlug] = useState<string | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isDemoMode } = useDemoMode();
  const { isSampleMode, sampleDaysRemaining } = useSampleMode();
  const location = useLocation();
  const searchKey = searchParams.toString();

  // Restore the remembered admin org / selected tournament before a page
  // renders, so a link that forgot them can't drop the admin into another
  // organization or tournament.
  const [contextChecked, setContextChecked] = useState(false);
  useEffect(() => {
    const { redirect, next } = resolveDashboardContext(location.pathname, searchParams, readDashboardContext());
    if (redirect) {
      navigate(`${location.pathname}?${redirect.toString()}${location.hash || ""}`, { replace: true });
      return;
    }
    writeDashboardContext(next);
    setContextChecked(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, searchKey]);


  useEffect(() => {
    const signInUrl = dashboardSignInUrl(`${location.pathname}${location.search}${location.hash}`);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate(signInUrl, { replace: true });
      }
    });

    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate(signInUrl, { replace: true });
        return;
      }

      // Force temporary password change before allowing dashboard access
      if (session.user.user_metadata?.force_password_change) {
        navigate("/force-password-change");
        return;
      }

      // Check for admin org override
      const adminOrgId = searchParams.get("admin_org");
      if (adminOrgId) {
        const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: session.user.id, _role: "admin" });
        if (isAdmin) {
          const { data: org } = await supabase
            .from("organizations")
            .select("id, name, dashboard_name")
            .eq("id", adminOrgId)
            .single();

          if (org) {
            const eventId = searchParams.get("tournament_id");
            setClientDemoSlug(null);
            if (eventId) {
              const { data: event } = await supabase.from("tournaments").select("client_sample_id, is_converted_from_sample").eq("id", eventId).eq("organization_id", org.id).maybeSingle();
              if (event?.client_sample_id && !event.is_converted_from_sample) {
                const { data: sample } = await supabase.from("sample_tournaments").select("unique_slug").eq("id", event.client_sample_id).maybeSingle();
                setClientDemoSlug(sample?.unique_slug || null);
              }
            }
            setOrgContext({ orgId: org.id, orgName: (org as any).dashboard_name || org.name });
            setIsAdminOverride(true);
            setLoading(false);
            return;
          }
        }
      }

      const applyTeamContext = (team: any) => {
        setOrgContext({
          orgId: team.organization.id,
          orgName: team.organization.dashboard_name || team.organization.name,
          accessScope: "tournament",
          tournamentId: team.tournamentId,
        });
        setTeamAccess({ role: team.role, tournamentId: team.tournamentId });
        setClientDemoSlug(null);
        setLoading(false);
      };

      const explicitTeamId = searchParams.get("tournament_id");
      if (explicitTeamId) {
        const team = await loadTournamentTeamContext(session.user.id, explicitTeamId);
        if (team) { applyTeamContext(team); return; }
      }

      const { data: memberships } = await supabase
        .from("org_members")
        .select("organization_id, created_at")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: true });

      if (!memberships || memberships.length === 0) {
        const team = await loadTournamentTeamContext(session.user.id);
        if (team) { applyTeamContext(team); return; }
        navigate("/onboarding");
        return;
      }
      setTeamAccess(null);

      let membership = memberships[0];
      const sampleOrgId = searchParams.get("sample_org");
      if (sampleOrgId) {
        const pinned = memberships.find((m: any) => m.organization_id === sampleOrgId);
        if (pinned) membership = pinned;
      } else if (memberships.length > 1) {
        // Prefer an org that actually owns at least one tournament,
        // so users who belong to multiple orgs don't land on an empty placeholder.
        const orgIds = memberships.map((m: any) => m.organization_id);
        const { data: tRows } = await supabase
          .from("tournaments")
          .select("organization_id")
          .in("organization_id", orgIds);
        const withT = new Set((tRows || []).map((r: any) => r.organization_id));
        const preferred = memberships.find((m: any) => withT.has(m.organization_id));
        if (preferred) membership = preferred;
      }

      const { data: org } = await supabase
        .from("organizations")
        .select("id, name, dashboard_name")
        .eq("id", membership.organization_id)
        .single();

      if (org) {
        setOrgContext({ orgId: org.id, orgName: (org as any).dashboard_name || org.name });
        // Record login (RPC throttles to once per 10 min)
        supabase.rpc("record_org_login" as any, { _organization_id: org.id, _user_agent: navigator.userAgent });
      }

      setLoading(false);
    };

    init();
    return () => subscription.unsubscribe();
  }, [navigate, searchParams, location.pathname, location.search, location.hash]);

  // When a specific tournament is selected via ?tournament_id=, label the
  // dashboard with that tournament's name instead of the organization name.
  const selectedTournamentId = searchParams.get("tournament_id");
  const [tournamentLabel, setTournamentLabel] = useState<string | null>(null);
  const [tournamentSlug, setTournamentSlug] = useState<string | null>(null);
  useEffect(() => {
    if (!selectedTournamentId) { setTournamentLabel(null); setTournamentSlug(null); return; }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("tournaments")
        .select("title, slug, custom_slug")
        .eq("id", selectedTournamentId)
        .maybeSingle();
      if (!cancelled) {
        setTournamentLabel((data as any)?.title ?? null);
        setTournamentSlug(((data as any)?.custom_slug || (data as any)?.slug || null));
      }
    })();
    return () => { cancelled = true; };
  }, [selectedTournamentId]);

  const displayName = tournamentLabel || orgContext?.orgName || "";

  // Keep the current context (admin override / sample org / selected tournament)
  // when linking back to the dashboard home, so the link never jumps to a
  // different organization's event.
  const dashboardHref = (() => {
    const keep = new URLSearchParams();
    for (const key of ["admin_org", "sample_org", "tournament_id"]) {
      const v = searchParams.get(key);
      if (v) keep.set(key, v);
    }
    const qs = keep.toString();
    return qs ? `/dashboard?${qs}` : "/dashboard";
  })();


  // Collapsible sidebar state, persisted in localStorage across sessions.
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("teevents:dashboard-sidebar");
      if (saved !== null) setSidebarOpen(saved === "true");
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("teevents:dashboard-sidebar", String(sidebarOpen));
    } catch { /* ignore */ }
  }, [sidebarOpen]);




  const financeRedirect = !loading && teamAccess?.role === "finance" && !canTournamentRoleOpenPath(teamAccess.role, location.pathname);
  useEffect(() => {
    if (financeRedirect && teamAccess) {
      navigate(`/dashboard/finances?tournament_id=${encodeURIComponent(teamAccess.tournamentId)}`, { replace: true });
    }
  }, [financeRedirect, teamAccess, navigate]);

  if (loading || !contextChecked || financeRedirect) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-golf-cream">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen}>
      <div className="min-h-screen flex flex-col w-full">
        {clientDemoSlug && <div className="bg-secondary text-secondary-foreground px-3 py-2 flex flex-wrap justify-center items-center gap-3 text-sm font-semibold"><span>Sample • No payments or public registration</span><Button size="sm" variant="outline" asChild><a href={`/sample/${clientDemoSlug}`} target="_blank" rel="noreferrer"><Eye className="h-4 w-4 mr-1" /> Preview Sample</a></Button></div>}
        {isAdminOverride && (
          <div className="bg-destructive text-destructive-foreground px-3 sm:px-4 py-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:flex-wrap sm:justify-center sm:gap-3 text-xs sm:text-sm font-medium z-50">
            <span className="flex min-w-0 items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span className="truncate">Admin Mode — <strong>{displayName}</strong></span>
            </span>
            <Link
              to="/admin"
              className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 bg-destructive-foreground/20 hover:bg-destructive-foreground/30 px-2.5 py-1 rounded-md text-xs font-semibold uppercase tracking-wider transition-colors sm:order-last"
            >
              <ArrowLeft className="h-3 w-3" /> Admin
            </Link>
            {orgContext && (
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <DashboardEventSwitcher orgId={orgContext.orgId} />
              </div>
            )}
          </div>
        )}
        {isDemoMode && !isSampleMode && (
          <div className="bg-secondary text-secondary-foreground px-4 py-2.5 flex items-center justify-center gap-3 text-sm font-medium z-50">
            <Eye className="h-4 w-4 flex-shrink-0" />
            <span>You're viewing a sample dashboard — changes will not be saved.</span>
            <Link
              to="/get-started"
              className="inline-flex items-center gap-1 bg-secondary-foreground/20 hover:bg-secondary-foreground/30 px-3 py-1 rounded-md text-xs font-semibold uppercase tracking-wider transition-colors"
            >
              Get Started <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        )}
        {isSampleMode && (
          <div className="bg-amber-400 text-amber-950 px-4 py-2.5 flex flex-wrap items-center justify-center gap-3 text-sm font-semibold z-50">
            <Sparkles className="h-4 w-4 flex-shrink-0" />
            <span>
              🔍 DEMO MODE — This is a preview of the tournament dashboard. You can click through all
              features, but no changes are saved.
            </span>
            {sampleDaysRemaining !== null && (
              <span className="bg-amber-950/15 px-2 py-0.5 rounded-md text-xs uppercase tracking-wider">
                {sampleDaysRemaining} {sampleDaysRemaining === 1 ? "day" : "days"} remaining
              </span>
            )}

            <Link
              to="/request-sample"
              className="inline-flex items-center gap-1 bg-amber-950/15 hover:bg-amber-950/25 px-3 py-1 rounded-md text-xs uppercase tracking-wider transition-colors"
            >
              Upgrade to Live <ArrowRight className="h-3 w-3" />
            </Link>
            <button
              onClick={async () => {
                setSampleModeActive(false);
                clearDashboardContext();
                await supabase.auth.signOut();
                navigate("/");
              }}
              className="inline-flex items-center gap-1 bg-amber-950/10 hover:bg-amber-950/20 px-3 py-1 rounded-md text-xs uppercase tracking-wider transition-colors"
            >
              Exit
            </button>
          </div>
        )}
        <div className="flex flex-1 min-w-0 w-full overflow-hidden">
          <DashboardSidebar />
          <div className="flex-1 flex flex-col min-w-0 w-full">
             <header className="h-16 md:h-20 flex items-center justify-between border-b-2 border-secondary bg-primary px-4 text-primary-foreground shadow-lg">
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 sm:flex min-w-0">
                <SidebarTrigger
                  aria-label={sidebarOpen ? "Collapse menu" : "Expand menu"}
                  title={sidebarOpen ? "Collapse menu" : "Expand menu"}
                  className="shrink-0 border border-secondary/60 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground"
                />
                {orgContext && (
                  <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                    <OpenDashboardButton href={teamAccess?.role === "finance" ? `/dashboard/finances?tournament_id=${encodeURIComponent(teamAccess.tournamentId)}` : dashboardHref} />
                    <span className="hidden sm:inline text-primary-foreground/30">|</span>
                    <span className="min-w-0">
                      <span className="block truncate text-base md:text-xl font-display font-bold text-primary-foreground">
                        {displayName}
                      </span>
                      <span className="hidden md:block h-0.5 w-10 bg-secondary" />
                    </span>
                  </div>
                )}
              </div>

              {orgContext && !isAdminOverride && (
                <div className="ml-2 hidden min-w-0 sm:block">
                  <DashboardEventSwitcher orgId={orgContext.orgId} />
                </div>
              )}
              {isAdminOverride && (
                <Link
                  to="/admin"
                  className="hidden sm:inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 text-sm font-medium text-primary-foreground/80 hover:text-primary-foreground transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to Admin
                </Link>
              )}
            </header>
            {tournamentSlug && (
              <div className="border-b bg-secondary/10 px-3 sm:px-4 py-3">
                <a
                  href={clientDemoSlug ? `/sample/${clientDemoSlug}` : `/t/${tournamentSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-secondary px-4 py-3 text-sm sm:text-base font-bold text-primary shadow-sm transition-colors hover:bg-secondary/80"
                >
                  <ExternalLink className="h-5 w-5" /> {clientDemoSlug ? "Preview Sample Event" : "View Live Tournament Page"}
                </a>
              </div>
            )}
            <main className="flex-1 bg-muted/30 p-3 sm:p-4 md:p-8 overflow-x-auto dashboard-scroll min-w-0 w-full max-w-full">
              {orgContext && orgContext.accessScope !== "tournament" && !isDemoMode && !isSampleMode && !clientDemoSlug && !isAdminOverride && <IntakeAfterPayment />}
              {orgContext && !isDemoMode && !isSampleMode && !clientDemoSlug && <StripeConnectBanner organizationId={orgContext.orgId} loginReminder={!isAdminOverride && !searchParams.has("admin_org")} />}
              {typeof window !== "undefined" && FUNDRAISING_PATHS.includes(window.location.pathname) ? (
                <div className="fundraising-stack"><FundraisingTabs />{children}</div>
              ) : typeof window !== "undefined" && MONEY_PATHS.includes(window.location.pathname) ? (
                <div className="money-layout"><MoneyTabs />{children}</div>
              ) : typeof window !== "undefined" && PROMOTE_PATHS.includes(window.location.pathname) ? (
                <div className="promote-layout"><PromoteTabs />{children}</div>
              ) : typeof window !== "undefined" && TEAM_PATHS.includes(window.location.pathname) ? (
                <div className="team-layout"><TeamTabs />{children}</div>
              ) : typeof window !== "undefined" && WRAPUP_PATHS.includes(window.location.pathname) ? (
                <div className="team-layout"><WrapUpTabs />{children}</div>
              ) : typeof window !== "undefined" && HELP_SETTINGS_PATHS.includes(window.location.pathname) ? (
                <div className="team-layout"><HelpSettingsTabs />{children}</div>
              ) : children}
            </main>
          </div>
          <DashboardChatAssistant />
        </div>
      </div>
    </SidebarProvider>
  );
};

export default DashboardLayout;

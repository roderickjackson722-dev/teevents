import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useServerFn } from "@tanstack/react-start";
import {
  getTournamentInvitation,
  acceptTournamentInvitation,
  requestTournamentInvitationReplacement,
} from "@/lib/tournamentTeam.functions";
import { tournamentInviteLanding, tournamentRoleLabel } from "@/lib/tournamentAccess";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { CalendarDays, Loader2, Mail, MapPin } from "lucide-react";
import logoBlack from "@/assets/logo-black.png";

/** "2027-05-04" → "May 4, 2027" without a time-zone shift. */
function formatInviteDate(value: string | null | undefined) {
  if (!value) return "";
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(year, month - 1, day).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

const AcceptTeamInvitation = () => {
  const [params] = useSearchParams();
  // New links carry the token in the path (/invite/<token>); earlier emails used ?token=.
  const { token: pathToken } = useParams<{ token: string }>();
  const token = pathToken || params.get("token") || "";
  const navigate = useNavigate();
  const { toast } = useToast();
  const fetchInvite = useServerFn(getTournamentInvitation);
  const accept = useServerFn(acceptTournamentInvitation);
  const requestReplacement = useServerFn(requestTournamentInvitationReplacement);

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<any>(null);
  const [error, setError] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState<"password" | "magiclink" | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [replacementRequested, setReplacementRequested] = useState(false);

  useEffect(() => {
    (async () => {
      if (!token) {
        setError("This link is missing its invitation token.");
        setLoading(false);
        return;
      }
      try {
        const res: any = await fetchInvite({ data: { token } });
        if (!res?.valid) setError(res?.reason || "This invitation is not valid.");
        else {
          setInvite(res);
          const parts = String(res.name || "").trim().split(/\s+/).filter(Boolean);
          setFirstName(parts[0] || "");
          setLastName(parts.slice(1).join(" "));
        }
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const openDashboard = (res: any) => {
    navigate(tournamentInviteLanding({ role: res.role, tournamentId: res.tournamentId, stripeConnected: res.stripeConnected }));
  };

  /** New person: create the login, sign in, and go straight to this tournament. */
  const handleCreateLogin = async () => {
    setSubmitting("password");
    try {
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      const res: any = await accept({ data: { token, password, fullName, method: "password" } });
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: res.email, password });
      if (signInError) {
        toast({ title: "Login created", description: "Please sign in with your new password." });
        navigate("/get-started?mode=signin");
        return;
      }
      openDashboard(res);
    } catch (err: any) {
      toast({ title: "Couldn't create your login", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(null);
    }
  };

  /** Existing account: prove the password first, then open this tournament. */
  const handleSignIn = async () => {
    setSubmitting("password");
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: invite.email, password });
      if (signInError) throw new Error("That password didn't match this email. Try again or use the secure email link.");
      const res: any = await accept({ data: { token, method: "password" } });
      openDashboard(res);
    } catch (err: any) {
      toast({ title: "Couldn't sign you in", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(null);
    }
  };

  const handleSecureLink = async () => {
    setSubmitting("magiclink");
    try {
      const res: any = await accept({ data: { token, method: "magiclink" } });
      if (!res?.tokenHash) throw new Error("The secure sign-in link was not returned.");
      const { error: signInError } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: res.tokenHash });
      if (signInError) throw signInError;
      openDashboard(res);
    } catch (err: any) {
      toast({ title: "Couldn't sign you in", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(null);
    }
  };

  const handleReplacementRequest = async () => {
    setRequesting(true);
    try {
      const result: any = await requestReplacement({ data: { token } });
      if (!result?.ok) throw new Error(result?.error || "Please try again.");
      setReplacementRequested(true);
      toast({ title: "Request sent", description: "The TeeVents admin has been asked to send you a new link." });
    } catch (err: any) {
      toast({ title: "Could not request a new link", description: err.message, variant: "destructive" });
    } finally {
      setRequesting(false);
    }
  };

  const eventDate = formatInviteDate(invite?.tournamentDate);
  const canCreate = firstName.trim().length > 0 && lastName.trim().length > 0 && password.length >= 8;

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10 sm:py-16">
      <Card className="w-full max-w-md">
        {loading ? (
          <CardContent className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </CardContent>
        ) : error ? (
          <>
            <CardHeader>
              <img src={logoBlack} alt="TeeVents" className="mx-auto mb-2 h-14 w-14 object-contain" />
              <CardTitle>This invitation link is no longer available</CardTitle>
              <CardDescription>{error} You can ask the TeeVents admin for a fresh secure link.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button className="w-full" onClick={handleReplacementRequest} disabled={requesting || replacementRequested || !token}>
                {requesting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                {replacementRequested ? "New link requested" : "Request a new link"}
              </Button>
              <Button variant="outline" className="w-full" onClick={() => navigate("/")}>Back to TeeVents</Button>
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader className="text-center">
              <img src={logoBlack} alt="TeeVents" className="mx-auto mb-2 h-14 w-14 object-contain" />
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">Your tournament invitation</p>
              <p data-testid="invite-tournament" className="font-display text-3xl font-bold leading-tight text-foreground break-words">{invite.tournamentTitle}</p>
              {(eventDate || invite.courseName) && (
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 text-sm text-muted-foreground">
                  {eventDate && <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 shrink-0" />{eventDate}</span>}
                  {invite.courseName && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0" />{invite.courseName}</span>}
                </div>
              )}
              <p className="pt-1 text-sm font-semibold text-primary">Your role: {tournamentRoleLabel(invite.role)}</p>
              <CardTitle className="pt-4 text-xl">{invite.hasAccount ? "Sign in to open your dashboard" : "Your tournament page is ready."}</CardTitle>
              <CardDescription className="leading-relaxed">
                {invite.hasAccount
                  ? "Sign in with your existing TeeVents login to accept access to this tournament. You will not be asked to create another tournament or choose a plan."
                  : "Create a TeeVents login so you can manage this tournament. You will not be asked to create another tournament or choose a plan. The final step inside is connecting your Stripe account so registration money goes directly to you."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!invite.hasAccount && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="first-name">First name</Label>
                    <Input id="first-name" autoComplete="given-name" value={firstName} onChange={(event) => setFirstName(event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="last-name">Last name</Label>
                    <Input id="last-name" autoComplete="family-name" value={lastName} onChange={(event) => setLastName(event.target.value)} />
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="invite-email">Email</Label>
                <Input id="invite-email" type="email" value={invite.email} readOnly disabled className="disabled:opacity-100 bg-muted" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{invite.hasAccount ? "Password" : "Create password"}</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={invite.hasAccount ? "current-password" : "new-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={invite.hasAccount ? "" : "At least 8 characters"}
                />
              </div>
              {invite.hasAccount ? (
                <>
                  <Button className="h-12 w-full text-base" onClick={handleSignIn} disabled={!!submitting || !password}>
                    {submitting === "password" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Sign in and open my dashboard
                  </Button>
                  <Button variant="outline" className="w-full" onClick={handleSecureLink} disabled={!!submitting}>
                    {submitting === "magiclink" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                    Forgot your password? Continue with secure link
                  </Button>
                </>
              ) : (
                <Button className="h-12 w-full text-base" onClick={handleCreateLogin} disabled={!!submitting || !canCreate}>
                  {submitting === "password" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create login and open my dashboard
                </Button>
              )}
              <p className="text-center text-xs text-muted-foreground">This invitation works only for {invite.email}, expires in 7 days, and can be used once.</p>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
};

export default AcceptTeamInvitation;

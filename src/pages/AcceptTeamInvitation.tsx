import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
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
import { Loader2, Mail, ShieldCheck } from "lucide-react";

const AcceptTeamInvitation = () => {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const navigate = useNavigate();
  const { toast } = useToast();
  const fetchInvite = useServerFn(getTournamentInvitation);
  const accept = useServerFn(acceptTournamentInvitation);
  const requestReplacement = useServerFn(requestTournamentInvitationReplacement);

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<any>(null);
  const [error, setError] = useState("");
  const [fullName, setFullName] = useState("");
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
          setFullName(res.name || "");
        }
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleAccept = async (method: "password" | "magiclink") => {
    setSubmitting(method);
    try {
      const res: any = await accept({ data: { token, password, fullName, method } });
      if (method === "magiclink") {
        if (!res?.tokenHash) throw new Error("The secure sign-in link was not returned.");
        const { error: signInError } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: res.tokenHash });
        if (signInError) throw signInError;
      } else if (res?.createdAccount) {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: res.email, password });
        if (signInError) {
          toast({ title: "Account created", description: "Please sign in with your new password." });
          navigate("/login");
          return;
        }
      }
      toast({ title: "You're in!", description: "This tournament is now in your dashboard." });
      navigate(tournamentInviteLanding({ role: res.role, tournamentId: res.tournamentId, stripeConnected: res.stripeConnected }));
    } catch (err: any) {
      toast({ title: "Couldn't accept invitation", description: err.message, variant: "destructive" });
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

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-16">
      <Card className="w-full max-w-md">
        {loading ? (
          <CardContent className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </CardContent>
        ) : error ? (
          <>
            <CardHeader>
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
            <CardHeader>
              <div className="mb-2 flex items-center gap-2 text-primary">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-sm font-semibold">Tournament team invitation</span>
              </div>
              <p className="text-sm font-medium text-foreground">{invite.tournamentTitle}</p>
              <p className="text-xs text-muted-foreground">Invited by {invite.inviterName} · {tournamentRoleLabel(invite.role)} access</p>
              <CardTitle className="pt-3">Your tournament page is ready</CardTitle>
              <CardDescription className="leading-relaxed">
                Create your login to access your organizer dashboard. The final step inside is connecting your Stripe account so registration money goes directly to you.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="invite-email">Email</Label>
                <Input id="invite-email" type="email" value={invite.email} readOnly />
              </div>
              {!invite.hasAccount && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="name">Your name</Label>
                    <Input id="name" value={fullName} onChange={(event) => setFullName(event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">Create a password</Label>
                    <Input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" />
                  </div>
                  <Button className="w-full" onClick={() => handleAccept("password")} disabled={!!submitting || password.length < 8}>
                    {submitting === "password" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Create account & sign in
                  </Button>
                </>
              )}
              <Button variant={invite.hasAccount ? "default" : "outline"} className="w-full" onClick={() => handleAccept("magiclink")} disabled={!!submitting}>
                {submitting === "magiclink" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                Continue with secure email link
              </Button>
              <p className="text-center text-xs text-muted-foreground">This invitation works only for {invite.email}, expires in 7 days, and can be used once.</p>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
};

export default AcceptTeamInvitation;

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { inviteTournamentTeamMember } from "@/lib/tournamentTeam.functions";
import { sendOrganizerHandoverEmail } from "@/lib/organizerHandover.functions";
import { organizerHandoverContent, organizerHandoverCopyText } from "@/lib/organizerHandover";
import { FINANCE_TOURNAMENT_PERMISSIONS } from "@/lib/tournamentAccess";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

async function copyText(value: string) {
  await navigator.clipboard.writeText(value);
}

export default function OrganizerInviteDialog({ tournament, open, onOpenChange }: {
  tournament: { id: string; title: string } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const invite = useServerFn(inviteTournamentTeamMember);
  const sendHandover = useServerFn(sendOrganizerHandoverEmail);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"admin" | "finance">("admin");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [secureLink, setSecureLink] = useState("");
  const [copied, setCopied] = useState<"email" | "link" | null>(null);

  useEffect(() => {
    if (!open || !tournament) return;
    const initial = organizerHandoverContent({ name: "", eventName: tournament.title });
    setEmail("");
    setName("");
    setRole("admin");
    setSubject(initial.subject);
    setMessage(initial.message);
    setSecureLink("");
    setCopied(null);
  }, [open, tournament]);

  const inviteMutation = useMutation({
    mutationFn: invite,
    onSuccess: (result: any) => {
      const link = result?.inviteUrl || "";
      if (link) setSecureLink(link);
      if (result?.emailSent) {
        toast.success(result.hasAccount ? "Secure sign-in invite sent" : "Secure organizer invite sent");
      } else {
        toast.error(`Invite saved, but its email was not sent${result?.emailError ? `: ${result.emailError}` : "."} Copy the secure link below instead.`);
      }
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not create the invite."),
  });

  const handoverMutation = useMutation({
    mutationFn: sendHandover,
    onSuccess: () => toast.success(`Handover email sent to ${email.trim()}`),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Handover email was not sent. You can copy it instead."),
  });

  const applyName = (value: string) => {
    setName(value);
    if (!tournament) return;
    const initial = organizerHandoverContent({ name: value, eventName: tournament.title });
    const previous = organizerHandoverContent({ name, eventName: tournament.title });
    if (message === previous.message) setMessage(initial.message);
  };

  const copyEmail = async () => {
    try {
      await copyText(organizerHandoverCopyText(subject, message));
      setCopied("email");
      toast.success("Handover email copied");
    } catch {
      toast.error("Your browser blocked copying. Select the subject and message to copy them manually.");
    }
  };

  const copyLink = async () => {
    try {
      await copyText(secureLink);
      setCopied("link");
      toast.success("Secure link copied");
    } catch {
      toast.error("Your browser blocked copying. Select the secure link to copy it manually.");
    }
  };

  const valid = email.trim() && subject.trim() && message.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Invite organizer — {tournament?.title}</DialogTitle>
          <DialogDescription>
            Send the secure login invite and your separate handover email. You can edit and copy the handover wording before sending.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="handover-name">Customer name</Label>
              <Input id="handover-name" value={name} onChange={(event) => applyName(event.target.value)} placeholder="Customer name" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="handover-email">Customer email</Label>
              <Input id="handover-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="customer@example.com" />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Access for this tournament only</Label>
            <Select value={role} onValueChange={(value) => setRole(value as "admin" | "finance")}>
              <SelectTrigger aria-label="Organizer role"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Tournament Admin — full dashboard access for this tournament only</SelectItem>
                <SelectItem value="finance">Finance — Money, Transactions, Payouts, Budget, and Reports only</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
            The secure link expires in 7 days and works once. Send it with <strong className="text-foreground">Send secure invite</strong>, then send the separate handover email below.
          </div>
          <div className="space-y-2">
            <Label htmlFor="handover-subject">Handover email subject</Label>
            <Input id="handover-subject" value={subject} onChange={(event) => setSubject(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="handover-message">Handover email message</Label>
            <Textarea id="handover-message" rows={15} value={message} onChange={(event) => setMessage(event.target.value)} />
            <p className="text-xs text-muted-foreground">Copy this into your own email app if spam filters block delivery. The secure login link is separate.</p>
          </div>
          {secureLink && (
            <div className="space-y-2 rounded-lg border p-3">
              <Label htmlFor="secure-invite-link">Secure login link</Label>
              <div className="flex gap-2">
                <Input id="secure-invite-link" readOnly value={secureLink} />
                <Button type="button" variant="outline" onClick={copyLink}>
                  {copied === "link" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span className="sr-only">Copy secure link</span>
                </Button>
              </div>
            </div>
          )}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button type="button" variant="ghost" onClick={copyEmail} disabled={!subject.trim() || !message.trim()}>
            {copied === "email" ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}Copy email
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              disabled={!valid || handoverMutation.isPending}
              onClick={() => handoverMutation.mutate({ data: { tournamentId: tournament!.id, email: email.trim(), subject: subject.trim(), message } })}
            >
              <Mail className="mr-2 h-4 w-4" />{handoverMutation.isPending ? "Sending…" : "Send handover email"}
            </Button>
            <Button
              type="button"
              disabled={!valid || inviteMutation.isPending}
              onClick={() => inviteMutation.mutate({ data: {
                tournamentId: tournament!.id,
                email: email.trim(),
                name: name.trim(),
                role,
                permissions: role === "finance" ? [...FINANCE_TOURNAMENT_PERMISSIONS] : [],
              } })}
            >
              <Send className="mr-2 h-4 w-4" />{inviteMutation.isPending ? "Sending…" : "Send secure invite"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useState, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useOrgContext } from "@/hooks/useOrgContext";
import { useDemoMode } from "@/hooks/useDemoMode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SendPreviewDialog from "@/components/enterprise/SendPreviewDialog";
import { brandEmailHtml, whiteLabelFrom } from "@/lib/whiteLabel";
import { teeventsEmailPreviewHtml } from "@/lib/brandEmail";
import { dayBeforeAllRecipients, templateEmailRecipients } from "@/lib/sendPreview";
import { toast } from "sonner";
import { useTournamentIdParam, pickTournamentId, getPreferredTournamentId } from "@/hooks/useTournamentIdParam";
import {
  Mail, Save, Eye, Send, Loader2, Palette, Type, Image, Layout,
  RotateCcw, Copy, CheckCircle, Users, RefreshCw, Pencil, CalendarClock, ShoppingBag,
  ArrowUp,
  ArrowDown,
  Building2,
} from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { formatTournamentDate } from "@/lib/formatDate";
import { autoFormatAgenda } from "@/lib/formatAgenda";
import { dayCfgOf, parsePairingsConfig, roundDateFor, startingHoleLabelForGroup, teeTimeForGroup } from "@/lib/pairingsConfig";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import SponsorDayOfSender from "@/components/dashboard/SponsorDayOfSender";
import ReceiptEmailSender, { RECEIPT_TYPE_LABELS, type ReceiptType } from "@/components/dashboard/ReceiptEmailSender";
import ScheduledEmailCard from "@/components/dashboard/ScheduledEmailCard";
import DOMPurify from "dompurify";
import { useServerFn } from "@tanstack/react-start";
import { loadEmailLibrary } from "@/lib/emailLibrary.functions";
import SavedTemplateSender from "@/components/email-library/SavedTemplateSender";

// Email previews keep inline styles/layout but strip scripts and event handlers.
const DOMPURIFY_EMAIL_OPTS = { ADD_ATTR: ["target"] };
const sanitizePreviewHtml = (html: string, _opts?: unknown) =>
  typeof window === "undefined" || !DOMPurify.isSupported ? "" : DOMPurify.sanitize(html, DOMPURIFY_EMAIL_OPTS);

interface EmailConfig {
  subject: string;
  greeting: string;
  body_text: string;
  closing_text: string;
  footer_text: string;
  primary_color: string;
  secondary_color: string;
  header_bg_color: string;
  text_color: string;
  show_event_details: boolean;
  show_logo: boolean;
  logo_url: string;
  logo_alignment: "left" | "center" | "right";
  /** Max rendered height of the header logo in the email, in px. */
  logo_max_height?: number;
  button_text: string;
  button_url: string;
  show_button: boolean;
  font_family: string;
  /** Day-before reminder: include the add-ons ("Don't Forget Your Mulligans!") section. */
  show_addons?: boolean;
  addons_heading?: string;
  addons_intro?: string;
  /** Day-before reminder: big action buttons for live scoring / leaderboard. */
  show_scoring_button?: boolean;
  scoring_button_text?: string;
  show_leaderboard_button?: boolean;
  leaderboard_button_text?: string;
  /** Editable headline shown in the colored email header band. */
  header_title?: string;
  /** Text color of the headline inside the colored header band. */
  header_text_color?: string;
  /** Organizer-edited schedule text used for {{event_schedule}} in this email. */
  schedule_override?: string;
  /** Day-before reminder: show the schedule block. */
  show_schedule?: boolean;
  schedule_heading?: string;
  /** Day-before reminder: show the plain "Event Homepage: <url>" text line. */
  show_homepage_link?: boolean;
  homepage_link_label?: string;
  /** Day-before reminder: order of the body sections, top to bottom. */
  section_order?: string[];
  /** Auto "Date & Location" block: labels and optional text overrides. */
  event_details_date_label?: string;
  event_details_location_label?: string;
  event_details_date_override?: string;
  event_details_location_override?: string;
}

/** Every movable block in the Day Before reminder, in default order. */
const DAY_BEFORE_SECTIONS: { id: string; label: string; hint: string }[] = [
  { id: "body", label: "Body text", hint: "Your main details paragraph (tee time, scoring code, etc.)" },
  { id: "schedule", label: "Event schedule", hint: "The schedule block from the Content tab / your event page" },
  { id: "closing", label: "Closing text", hint: "Your closing message" },
  { id: "action_buttons", label: "Scoring & Leaderboard buttons", hint: "“Enter My Scores” + “View Live Leaderboard”" },
  { id: "homepage_button", label: "“View Event Homepage” button", hint: "The gold call-to-action button" },
  { id: "homepage_link", label: "Event homepage link (text URL)", hint: "The plain “🔗 Event Homepage: https://…” line" },
  { id: "addons", label: "Add-ons / “Don’t Forget Your Mulligans!”", hint: "Purchasable add-on list with buy buttons" },
  { id: "footer", label: "Footer sign-off", hint: "Your closing sign-off line (e.g. “See you on the course!”)" },
];
const DEFAULT_SECTION_ORDER = DAY_BEFORE_SECTIONS.map((s) => s.id);

type TemplateKind = "confirmation" | "sponsor" | "vendor" | "post_event" | "day_before" | "sponsor_day_of" | "sponsorship_day_of" | "pairings_update" | "tee_times" | "survey" | "receipt";


const DEFAULT_CONFIG: EmailConfig = {
  subject: "You're Registered — {{event_name}}",
  greeting: "Hi {{first_name}},",
  body_text: "We've received your registration for {{event_name}}. Thank you for signing up!",
  closing_text: "We look forward to seeing you there! Keep an eye on your inbox for any updates leading up to the event.",
  footer_text: "See you on the course! ⛳",
  primary_color: "#1a5c38",
  secondary_color: "#ffffff",
  header_bg_color: "#1a5c38",
  text_color: "#374151",
  show_event_details: true,
  show_logo: false,
  logo_url: "",
  logo_alignment: "center",
  logo_max_height: 60,
  button_text: "View Event Details",
  button_url: "",
  show_button: false,
  font_family: "Arial, sans-serif",
};

const DEFAULT_SPONSOR_CONFIG: EmailConfig = {
  ...DEFAULT_CONFIG,
  subject: "Thank you for sponsoring {{event_name}}!",
  greeting: "Hi {{first_name}},",
  body_text: "Thank you for your generous sponsorship of {{event_name}}. Your support makes this event possible and helps us deliver a memorable experience for every participant.",
  closing_text: "Our team will be in touch shortly with next steps, including logo submission and on-site benefits. In the meantime, please don't hesitate to reach out with any questions.",
  footer_text: "Thank you for partnering with us! ⛳",
  button_text: "View Sponsorship Details",
  show_event_details: true,
};

const DEFAULT_VENDOR_CONFIG: EmailConfig = {
  ...DEFAULT_CONFIG,
  subject: "Vendor Registration Confirmed — {{event_name}}",
  greeting: "Hi {{first_name}},",
  body_text: "Your vendor booth is confirmed for {{event_name}}. Thank you for being part of the event.",
  closing_text: "Details on setup times, booth location, and load-in instructions will follow closer to the event date. Please reach out with any questions.",
  footer_text: "See you at the event! ⛳",
  button_text: "View Event Details",
  show_event_details: true,
};

const DEFAULT_POST_EVENT_CONFIG: EmailConfig = {
  subject: "Thanks for playing in {{event_name}}!",
  greeting: "Hi {{first_name}},",
  body_text:
    "Thank you for joining us at {{event_name}}! It was a fantastic day on the course and we couldn't have done it without you. Keep an eye out for final results, photos, and a recap coming soon.",
  closing_text:
    "Want to be the first to know about our next tournament? Click below to stay in the loop or sign up for the next event.",
  footer_text: "We hope to see you again soon! ⛳",
  primary_color: "#1a5c38",
  secondary_color: "#ffffff",
  header_bg_color: "#1a5c38",
  text_color: "#374151",
  show_event_details: false,
  show_logo: false,
  logo_url: "",
  logo_alignment: "center",
  logo_max_height: 60,
  button_text: "Sign Up for the Next Event",
  button_url: "",
  show_button: true,
  font_family: "Arial, sans-serif",
};

const DEFAULT_DAY_BEFORE_CONFIG: EmailConfig = {
  ...DEFAULT_CONFIG,
  subject: "{{event_name}} – Your tournament is almost here!",

  greeting: "Hello {{first_name}},",
  header_title: "Your Tournament Is Almost Here!",
  body_text:
    "Here are your final details for {{event_name}} at {{course_name}}.\n\n📅 Date: {{event_date}}\n📍 Location: {{event_location}}\n🏠 Address: {{course_address}}\n⏰ Tee Time: {{tee_time}}\n🏌️ Starting Hole: {{hole_number}}\n🔑 Your Scoring Code: {{scoring_code}}",
  closing_text:
    "Please arrive 30 minutes before your tee time.\n\nEnter your scores with your scoring code at:\n👉 {{scoring_link}}",
  footer_text: "See you on the course! ⛳",
  button_text: "View Event Homepage",
  show_event_details: false,
  show_scoring_button: true,
  scoring_button_text: "Enter My Scores",
  show_leaderboard_button: true,
  leaderboard_button_text: "View Live Leaderboard",
  show_schedule: true,
  schedule_heading: "🗓 Event Schedule",
  show_homepage_link: true,
  homepage_link_label: "🔗 Event Homepage",
  section_order: DEFAULT_SECTION_ORDER,
};


const DEFAULT_SPONSOR_DAY_OF_CONFIG: EmailConfig = {
  ...DEFAULT_CONFIG,
  subject: "{{event_name}} – Sponsor Event Day Details",
  header_title: "Sponsor Event Day Details",
  greeting: "Hello {{sponsor_name}},",
  body_text:
    "Thank you for sponsoring {{event_name}}! We are excited to have you on board.\n\nHere are the details for event day:\n\n📅 Date: {{event_date}}\n📍 Course: {{course_name}}\n🕒 Check-in Time: {{checkin_time}}\n🏌️ Hole Assignment: Hole {{hole_number}}\n🅿️ Parking: {{parking_info}}\n📞 Event Contact: {{contact_name}} – {{contact_phone}}\n\nSpecial Notes:\n{{custom_notes}}",
  closing_text:
    "Important:\n• Please arrive at least 30 minutes before your assigned time to set up.\n• A table and two chairs will be provided at your hole.\n• If you need additional space or have special requests, please let us know in advance.\n\nIf you have any questions, contact us at info@teevents.golf.",
  footer_text: "We look forward to seeing you there!",
  show_event_details: false,
  show_button: false,
};

const DEFAULT_SPONSORSHIP_DAY_OF_CONFIG: EmailConfig = {
  ...DEFAULT_CONFIG,
  subject: "{{event_name}} – Your Hole Sponsor Details",
  header_title: "Thank You for Your Sponsorship!",
  greeting: "Dear {{sponsor_name}},",
  body_text:
    "Thank you for your generous support of {{event_name}}! We truly appreciate your partnership and are excited to have you as a Hole Sponsor.\n\nWe wanted to share a few quick details about your sponsorship:\n\n• Your company logo will be displayed on a hole sign at the tee box – your support will be visible to all players throughout the day.\n\n• Your logo will also be featured on our live scoring page and leaderboard – giving you additional exposure during and after the event.\n\nNo further action is needed on your part. We'll take care of everything to ensure your brand is recognized.",
  closing_text:
    "Thank you again for helping make this tournament a success. We look forward to seeing you on event day!\n\nBest regards,\n{{contact_name}}\n{{organization_name}}\n{{contact_phone}}\n{{contact_email}}",
  footer_text: "Thank you for your support! ⛳",
  show_event_details: false,
  show_button: false,
};

/** Updated pairings / hole assignments announcement. Pulls the live values from Players & Pairings. */
const DEFAULT_PAIRINGS_UPDATE_CONFIG: EmailConfig = {
  ...DEFAULT_CONFIG,
  subject: "{{event_name}} – Updated Hole Assignments",
  header_title: "Updated Hole Assignments",
  greeting: "Hello {{first_name}},",
  body_text:
    "We've updated the pairings for {{event_name}}. Please review your current assignment below — it may be different from your original confirmation email.\n\n🏌️ Starting Hole: {{hole_number}}\n👥 Team / Group: {{team_name}}\n⏰ Tee Time: {{tee_time}}\n🔑 Your Scoring Code: {{scoring_code}}",
  closing_text:
    "Please plan to check in 30 minutes before your tee time and report directly to your starting hole.\n\nQuestions? Reply to this email or contact {{contact_name}} at {{contact_phone}}.",
  footer_text: "See you on the course! ⛳",
  button_text: "View Event Homepage",
  show_event_details: true,
  show_button: true,
};

/** Individual tee-time notice with a link to the full public pairings page. */
const DEFAULT_TEE_TIMES_CONFIG: EmailConfig = {
  ...DEFAULT_CONFIG,
  subject: "{{event_name}} – Your Tee Time & Pairings",
  header_title: "Your Tee Time",
  greeting: "Hello {{first_name}},",
  body_text:
    "Here are your tee time details for {{event_name}}:\n\n⏰ Tee Time: {{tee_time}}\n🏌️ Starting Hole: {{hole_number}}\n👥 Your Team: {{team_name}}\n📅 Date: {{event_date}}\n📍 Course: {{course_name}}\n🔑 Your Scoring Code: {{scoring_code}}",
  closing_text:
    "Please arrive at least 30 minutes before your tee time and check in at the registration table.\n\nQuestions? Contact {{contact_name}} at {{contact_phone}}.",
  footer_text: "See you on the course! ⛳",
  button_text: "View All Tee Times & Pairings",
  show_event_details: true,
  show_button: true,
};

/**
 * Post-event survey invitation. The action button resolves to each player's
 * unique survey link at send time.
 */
const DEFAULT_SURVEY_CONFIG: EmailConfig = {
  ...DEFAULT_CONFIG,
  subject: "Tell us about your day at {{event_name}}",
  greeting: "Hi {{first_name}},",
  header_title: "We'd Love Your Feedback",
  body_text:
    "Thank you for playing in {{event_name}}! Your feedback helps us make next year's event even better.\n\nThe survey takes less than two minutes.",
  closing_text: "This survey link is unique to you, so you only need to fill it out once.",
  footer_text: "Thanks again for joining us! ⛳",
  button_text: "Take the Survey",
  button_url: "",
  show_button: true,
  show_event_details: false,
};

/**
 * Itemized payment receipt. The amounts (item, service fee, processing /
 * credit card fee, total) are auto-filled from the real payment on the Send tab
 * and can be edited before sending.
 */
const DEFAULT_RECEIPT_CONFIG: EmailConfig = {
  ...DEFAULT_CONFIG,
  subject: "Your receipt for {{event_name}}",
  header_title: "Payment Receipt",
  greeting: "Hi {{payer_name}},",
  body_text:
    "Thank you for your payment for {{event_name}}. Here is your receipt for your records.\n\nReceipt #: {{receipt_number}}\nDate: {{receipt_date}}\nPaid by: {{payment_method}}\n\nItem: {{receipt_item}}\nAmount: {{receipt_subtotal}}\nService fee: {{service_fee}}\nProcessing / credit card fee: {{processing_fee}}\n\nTotal charged: {{receipt_total}}",
  closing_text:
    "Please keep this receipt for your records. If anything looks incorrect, reply to this email and we'll take care of it.",
  footer_text: "Thank you for your support! ⛳",
  show_event_details: true,
  show_button: false,
};

const RECEIPT_TYPE_DEFAULTS: Record<string, Partial<EmailConfig>> = {
  registration: {},
  addon: {
    subject: "Your receipt for your {{event_name}} add-ons",
    header_title: "Add-On Purchase Receipt",
    body_text:
      "Thank you for your add-on purchase for {{event_name}}. Here is your receipt for your records.\n\nReceipt #: {{receipt_number}}\nDate: {{receipt_date}}\nPaid by: {{payment_method}}\n\nItem: {{receipt_item}}\nAmount: {{receipt_subtotal}}\nService fee: {{service_fee}}\nProcessing / credit card fee: {{processing_fee}}\n\nTotal charged: {{receipt_total}}",
  },
  sponsorship: {
    subject: "Your sponsorship receipt for {{event_name}}",
    header_title: "Sponsorship Receipt",
    body_text:
      "Thank you for your generous sponsorship of {{event_name}}. Here is your receipt for your records.\n\nReceipt #: {{receipt_number}}\nDate: {{receipt_date}}\nPaid by: {{payment_method}}\n\nSponsorship: {{receipt_item}}\nAmount: {{receipt_subtotal}}\nService fee: {{service_fee}}\nProcessing / credit card fee: {{processing_fee}}\n\nTotal charged: {{receipt_total}}",
    closing_text:
      "Please keep this receipt for your records. If you need a tax donation receipt as well, just reply to this email and we'll send one over.",
  },
  // 501(c)(3) acknowledgement letter wording — organizers can edit every line.
  tax_deductible: {
    subject: "Your tax-deductible donation receipt for {{event_name}}",
    header_title: "Tax-Deductible Donation Receipt",
    greeting: "Dear {{payer_name}},",
    body_text:
      "Thank you for your generous contribution in support of {{event_name}}.\n\nOrganization: {{nonprofit_name}}\nEIN: {{ein}}\n{{org_address}}\n\nReceipt #: {{receipt_number}}\nDate of contribution: {{receipt_date}}\nDescription: {{receipt_item}}\n\nContribution amount: {{receipt_total}}\n\nNo goods or services were provided in exchange for this contribution.",
    closing_text:
      "{{nonprofit_name}} is a tax-exempt organization under Section 501(c)(3) of the Internal Revenue Code. This contribution is tax-deductible to the extent allowed by law. Please retain this receipt for your tax records.",
    footer_text: "Thank you for your generous support! ⛳",
    show_event_details: false,
  },
};

const TEMPLATE_LABELS: Record<TemplateKind, string> = {
  confirmation: "Player / Registrant Confirmation",
  sponsor: "Sponsor Confirmation",
  vendor: "Vendor Confirmation",
  post_event: "Post-Event Thank You",
  day_before: "Day Before Event Reminder",
  sponsor_day_of: "Sponsor Event Day Details",
  sponsorship_day_of: "Day of Event Sponsorship Email",
  pairings_update: "Updated Hole Assignments / Pairings",
  tee_times: "Tee Times & Pairings (individual players)",
  survey: "Post-Event Survey Invitation",
  receipt: "Payment Receipt",
};

const TEMPLATE_HEADERS: Record<TemplateKind, string> = {
  confirmation: "Registration Confirmed!",
  sponsor: "Thank You for Sponsoring!",
  vendor: "Vendor Registration Confirmed!",
  post_event: "Thanks for Playing!",
  day_before: "Your Tournament Is Almost Here!",
  sponsor_day_of: "Sponsor Event Day Details",
  sponsorship_day_of: "Thank You for Your Sponsorship!",
  pairings_update: "Updated Hole Assignments",
  tee_times: "Your Tee Time",
  survey: "We'd Love Your Feedback",
  receipt: "Payment Receipt",
};

const CONFIG_KEY: Record<TemplateKind, string> = {
  confirmation: "confirmation_email_config",
  sponsor: "sponsor_email_config",
  vendor: "vendor_email_config",
  post_event: "post_event_email_config",
  day_before: "day_before_email_config",
  sponsor_day_of: "sponsor_day_of_email_config",
  sponsorship_day_of: "sponsorship_day_of_email_config",
  pairings_update: "pairings_update_email_config",
  tee_times: "tee_times_email_config",
  survey: "survey_email_config",
  receipt: "receipt_email_config",
};



const FONT_OPTIONS = [
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Verdana", value: "Verdana, sans-serif" },
  { label: "Trebuchet MS", value: "'Trebuchet MS', sans-serif" },
  { label: "Courier New", value: "'Courier New', monospace" },
];

const VARIABLE_TAGS = [
  { label: "First Name", value: "{{first_name}}" },
  { label: "Last Name", value: "{{last_name}}" },
  { label: "Event Name", value: "{{event_name}}" },
  { label: "Event Date", value: "{{event_date}}" },
  { label: "Event Location", value: "{{event_location}}" },
  { label: "Course Name", value: "{{course_name}}" },
  { label: "Course Address", value: "{{course_address}}" },
  { label: "Event Schedule", value: "{{event_schedule}}" },
  { label: "Tee Time", value: "{{tee_time}}" },
  { label: "Starting Hole", value: "{{hole_number}}" },
  { label: "Scoring Code", value: "{{scoring_code}}" },
  { label: "Group Number", value: "{{group_number}}" },
  { label: "Team / Group Name", value: "{{team_name}}" },
  { label: "Scoring Link", value: "{{scoring_link}}" },
  { label: "Leaderboard Link", value: "{{leaderboard_link}}" },
  { label: "Event Homepage", value: "{{event_homepage}}" },
  { label: "Pairings / Tee Sheet Link", value: "{{pairings_link}}" },
  { label: "Survey Link", value: "{{survey_link}}" },
  { label: "Sponsor Name", value: "{{sponsor_name}}" },
  { label: "Sponsor Tier", value: "{{sponsor_tier}}" },
  { label: "Check-in Time", value: "{{checkin_time}}" },
  { label: "Parking Info", value: "{{parking_info}}" },
  { label: "Custom Notes", value: "{{custom_notes}}" },
  { label: "Contact Name", value: "{{contact_name}}" },
  { label: "Contact Phone", value: "{{contact_phone}}" },
  { label: "Contact Email", value: "{{contact_email}}" },
  { label: "Organization Name", value: "{{organization_name}}" },
  { label: "Receipt: Paid By", value: "{{payer_name}}" },
  { label: "Receipt: Number", value: "{{receipt_number}}" },
  { label: "Receipt: Date", value: "{{receipt_date}}" },
  { label: "Receipt: Item", value: "{{receipt_item}}" },
  { label: "Receipt: Amount", value: "{{receipt_subtotal}}" },
  { label: "Receipt: Service Fee", value: "{{service_fee}}" },
  { label: "Receipt: Processing Fee", value: "{{processing_fee}}" },
  { label: "Receipt: Total Charged", value: "{{receipt_total}}" },
  { label: "Receipt: Payment Method", value: "{{payment_method}}" },
  { label: "Receipt: Nonprofit Name", value: "{{nonprofit_name}}" },
  { label: "Receipt: EIN", value: "{{ein}}" },
  { label: "Receipt: Org Address", value: "{{org_address}}" },
];

export default function EmailTemplateEditor({ requirePreview = false }: { requirePreview?: boolean } = {}) {
  const { org } = useOrgContext();
  const { isDemoMode } = useDemoMode();
  // ?template=post_event deep link from the Setup Checklist opens the post-event editor.
  const initialTemplate: TemplateKind = (() => {
    if (typeof window === "undefined") return "confirmation";
    const q = new URLSearchParams(window.location.search).get("template");
    return q === "post_event" || q === "day_before" || q === "sponsor" || q === "vendor" || q === "sponsor_day_of" || q === "sponsorship_day_of" || q === "pairings_update" || q === "tee_times" || q === "survey" || q === "receipt"
      ? (q as TemplateKind)
      : "confirmation";
  })();
  const [templateKind, setTemplateKind] = useState<TemplateKind>(initialTemplate);
  const loadLibrary = useServerFn(loadEmailLibrary);
  const [libraryTemplates, setLibraryTemplates] = useState<any[]>([]);
  const [savedTemplateId, setSavedTemplateId] = useState("");
  const [libraryError, setLibraryError] = useState("");
  const savedTemplate = libraryTemplates.find(t => t.id === savedTemplateId);
  /** Which receipt the organizer is editing — each type keeps its own wording. */
  const [receiptType, setReceiptType] = useState<ReceiptType>(() => {
    if (typeof window === "undefined") return "registration";
    const q = new URLSearchParams(window.location.search).get("receipt_type");
    return q === "addon" || q === "sponsorship" || q === "tax_deductible" ? (q as ReceiptType) : "registration";
  });
  // Last rich-text field the organizer touched — variable chips insert there.
  const [lastRichField, setLastRichField] = useState<"body_text" | "closing_text" | "schedule_override">("body_text");
  const [config, setConfig] = useState<EmailConfig>(
    initialTemplate === "post_event"
      ? DEFAULT_POST_EVENT_CONFIG
      : initialTemplate === "day_before"
        ? DEFAULT_DAY_BEFORE_CONFIG
        : initialTemplate === "sponsor"
          ? DEFAULT_SPONSOR_CONFIG
          : initialTemplate === "vendor"
            ? DEFAULT_VENDOR_CONFIG
            : initialTemplate === "sponsor_day_of"
              ? DEFAULT_SPONSOR_DAY_OF_CONFIG
              : initialTemplate === "sponsorship_day_of"
              ? DEFAULT_SPONSORSHIP_DAY_OF_CONFIG
              : initialTemplate === "pairings_update"
              ? DEFAULT_PAIRINGS_UPDATE_CONFIG
              : initialTemplate === "tee_times"
              ? DEFAULT_TEE_TIMES_CONFIG
              : initialTemplate === "survey"
              ? DEFAULT_SURVEY_CONFIG
              : DEFAULT_CONFIG,

  );
  const [saving, setSaving] = useState(false);
  /** Template as last loaded or saved; the server sends the saved version. */
  const [savedSnapshot, setSavedSnapshot] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [tournaments, setTournaments] = useState<any[]>([]);
  // Follow the event chosen in the dashboard header (shared ?tournament_id=).
  const [selectedTournament, setSelectedTournament] = useTournamentIdParam();
  useEffect(() => {
    setLibraryTemplates([]); setSavedTemplateId(""); setLibraryError("");
    if (!org?.orgId || !selectedTournament) return;
    let live = true;
    const refresh = () => loadLibrary({ data: { organizationId: org.orgId, eventId: selectedTournament } })
      .then(data => { if (live) { setLibraryTemplates(data.templates); setLibraryError(""); } })
      .catch(() => { if (live) setLibraryError("My Templates could not be loaded. Please try again."); });
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { live = false; window.removeEventListener("focus", refresh); };
  }, [org?.orgId, selectedTournament]);
  /** Which round's tee times / hole assignments this send uses (0-based day index). */
  const [emailRound, setEmailRound] = useState<number>(0);
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [selectedRecipients, setSelectedRecipients] = useState<string[]>([]);
  const [paymentFilter, setPaymentFilter] = useState<"paid" | "pending" | "all">("paid");
  const [sending, setSending] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingReg, setEditingReg] = useState<any>(null);
  const [editEmail, setEditEmail] = useState("");
  const [resendingSingle, setResendingSingle] = useState(false);
  const [testEmail, setTestEmail] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [recipientSearch, setRecipientSearch] = useState("");
  /**
   * Which list the Send tab targets: the player roster, sponsor sign-ups or
   * vendor sign-ups. Sponsors and vendors live in their own tables, so the list
   * is loaded only while one of those is chosen.
   */
  const [audience, setAudience] = useState<"players" | "sponsors" | "vendors">("players");
  const [otherRows, setOtherRows] = useState<any[]>([]);
  const [otherLoading, setOtherLoading] = useState(false);

  useEffect(() => {
    setSelectedRecipients([]);
    setRecipientSearch("");
    if (audience === "players" || !selectedTournament) { setOtherRows([]); return; }
    let live = true;
    setOtherLoading(true);
    const table = audience === "sponsors" ? "sponsor_registrations" : "vendor_registrations";
    (supabase.from(table as any).select("*").eq("tournament_id", selectedTournament) as any)
      .then(({ data, error }: any) => {
        if (!live) return;
        if (error) { toast.error(`Could not load ${audience}.`); setOtherRows([]); return; }
        setOtherRows((data || []).map((x: any) => {
          const contact = String(x.contact_name || "").trim();
          const [first, ...rest] = contact.split(/\s+/);
          const company = String(x.company_name || x.vendor_name || contact || "Unnamed").trim();
          return {
            id: x.id,
            email: x.contact_email || "",
            company,
            contact_name: contact,
            payment_status: x.payment_status || "",
            first_name: first || company,
            last_name: rest.join(" "),
            sponsor_name: company,
            booth_location: x.booth_location || "",
            check_in_code: x.check_in_code || "",
          };
        }));
      })
      .finally(() => { if (live) setOtherLoading(false); });
    return () => { live = false; };
  }, [audience, selectedTournament]);
  // Day-before reminder scheduling + add-ons
  const [addons, setAddons] = useState<any[]>([]);
  const [sendAt, setSendAt] = useState<string>("");
  const [autoSend, setAutoSend] = useState(false);
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Prefill test email with the current user's email
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) setTestEmail(data.user.email);
    });
  }, []);

  const sendTestEmail = async () => {
    if (!testEmail.trim()) {
      toast.error("Enter an email address");
      return;
    }
    setSendingTest(true);
    try {
      if (templateKind === "day_before" && selectedTournament) {
        const { error: dbErr } = await supabase.functions.invoke("send-day-before-reminder", {
          body: { tournament_id: selectedTournament, test_email: testEmail.trim() },
        });
        if (dbErr) throw dbErr;
        toast.success(`Test reminder sent to ${testEmail.trim()}`);
        setSendingTest(false);
        return;
      }
      const { error } = await supabase.functions.invoke("send-confirmation-test", {
        body: {
          recipient_email: testEmail.trim(),
          config,
          tournament_id: selectedTournament || null,
          template_kind: templateKind,
        },
      });
      if (error) throw error;
      toast.success(`Test email sent to ${testEmail.trim()}`);
    } catch (e: any) {
      toast.error(e.message || "Failed to send test email");
    }
    setSendingTest(false);
  };

  const configKey = CONFIG_KEY[templateKind];
  const defaultsForKind = (k: TemplateKind): EmailConfig => {
    if (k === "post_event") return DEFAULT_POST_EVENT_CONFIG;
    if (k === "day_before") return DEFAULT_DAY_BEFORE_CONFIG;
    if (k === "sponsor") return DEFAULT_SPONSOR_CONFIG;
    if (k === "vendor") return DEFAULT_VENDOR_CONFIG;
    if (k === "sponsor_day_of") return DEFAULT_SPONSOR_DAY_OF_CONFIG;
    if (k === "sponsorship_day_of") return DEFAULT_SPONSORSHIP_DAY_OF_CONFIG;
    if (k === "pairings_update") return DEFAULT_PAIRINGS_UPDATE_CONFIG;
    if (k === "tee_times") return DEFAULT_TEE_TIMES_CONFIG;
    if (k === "survey") return DEFAULT_SURVEY_CONFIG;
    if (k === "receipt") return { ...DEFAULT_RECEIPT_CONFIG, ...(RECEIPT_TYPE_DEFAULTS[receiptType] || {}) };

    return DEFAULT_CONFIG;
  };

  const toLocalInput = (iso: string | null | undefined) => {
    if (!iso) return "";
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const loadScheduleFor = (t: any) => {
    setSendAt(toLocalInput(t?.day_before_send_at));
    setAutoSend(!!t?.day_before_approved);
    setSentAt(t?.day_before_sent_at || null);
  };

  const loadConfigFor = (t: any, kind: TemplateKind, rType: ReceiptType = receiptType) => {
    // Receipts keep one saved section per receipt type inside receipt_email_config.
    const stored = kind === "receipt"
      ? (t?.receipt_email_config as any)?.[rType]
      : t?.[CONFIG_KEY[kind]];
    const defaults = kind === "receipt"
      ? { ...DEFAULT_RECEIPT_CONFIG, ...(RECEIPT_TYPE_DEFAULTS[rType] || {}) }
      : defaultsForKind(kind);
    const next = stored
      ? (kind === "day_before" ? normalizeDayBefore({ ...defaults, ...(stored as any) }) : { ...defaults, ...(stored as any) })
      : defaults;
    setConfig(next);
    setSavedSnapshot(JSON.stringify(next));
  };

  const handleReceiptTypeChange = (rType: ReceiptType) => {
    setReceiptType(rType);
    const t = tournaments.find((x: any) => x.id === selectedTournament);
    loadConfigFor(t, "receipt", rType);
  };

  const moveSection = (id: string, dir: -1 | 1) => {
    setConfig((p) => {
      const order = (p.section_order?.length ? [...p.section_order] : [...DEFAULT_SECTION_ORDER]);
      const i = order.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= order.length) return p;
      [order[i], order[j]] = [order[j], order[i]];
      return { ...p, section_order: order };
    });
  };



  // Load tournaments
  useEffect(() => {
    if (!org) return;
    const load = async () => {
      const { data } = await supabase
        .from("tournaments")
        .select("id, is_enterprise, title, date, location, state, course_name, slug, schedule_info, schedule_info_html, confirmation_email_config, post_event_email_config, sponsor_email_config, vendor_email_config, day_before_email_config, sponsor_day_of_email_config, sponsorship_day_of_email_config, pairings_update_email_config, tee_times_email_config, receipt_email_config, contact_email, org_contact_email, contact_name, contact_phone, day_of_director_name, day_of_director_phone, day_before_send_at, day_before_approved, day_before_sent_at, site_logo_url, pairings_config")
        .eq("organization_id", org.orgId)
        .order("created_at", { ascending: false });
      setTournaments(data || []);
      const tid = pickTournamentId((data || []) as any[], getPreferredTournamentId());
      if (tid) {
        setSelectedTournament(tid);
        const t = (data || []).find((x: any) => x.id === tid);
        loadConfigFor(t, templateKind);
        loadScheduleFor(t);
      }
      setLoading(false);
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org]);

  // Load registrations when tournament changes
  useEffect(() => {
    if (!selectedTournament) return;
    const load = async () => {
      const { data } = await supabase
        .from("tournament_registrations")
        .select("id, first_name, last_name, email, payment_status, scoring_code, group_scoring_code, group_number, tee_time, survey_response_token")
        .eq("tournament_id", selectedTournament)
        .order("created_at", { ascending: false });
      setRegistrations(data || []);
    };
    load();
  }, [selectedTournament]);

  /**
   * Pairings setup for the selected event. Multi-round events keep one tee time
   * / start format snapshot per round, so emails must target a specific round.
   */
  const selectedPairings = useMemo(
    () => parsePairingsConfig((tournaments.find((x: any) => x.id === selectedTournament) as any)?.pairings_config),
    [tournaments, selectedTournament],
  );
  const roundCount = Math.max(1, selectedPairings.rounds || 1);
  const roundAware = templateKind === "tee_times" || templateKind === "pairings_update";

  // Default to the round the organizer currently has open in Players & Pairings.
  useEffect(() => {
    setEmailRound(Math.min(Math.max(0, selectedPairings.activeRound || 0), roundCount - 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTournament, selectedPairings.activeRound, roundCount]);


  // Course address for the selected tournament (used by the live preview)
  const [courseAddress, setCourseAddress] = useState<string>("");
  useEffect(() => {
    if (!selectedTournament) { setCourseAddress(""); return; }
    supabase
      .from("golf_courses")
      .select("course_address")
      .eq("tournament_id", selectedTournament)
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setCourseAddress((data as any)?.course_address || ""));
  }, [selectedTournament]);

  // Active add-ons for the day-before reminder "Mulligans" section
  useEffect(() => {
    if (!selectedTournament) { setAddons([]); return; }
    supabase
      .from("tournament_registration_addons")
      .select("id, name, description, price_cents, is_active")
      .eq("tournament_id", selectedTournament)
      .eq("is_active", true)
      .then(({ data }) => setAddons(data || []));
  }, [selectedTournament]);

  const saveSchedule = async () => {
    if (!selectedTournament) return;
    setSavingSchedule(true);
    const { error } = await (supabase.from("tournaments") as any)
      .update({
        day_before_send_at: sendAt ? new Date(sendAt).toISOString() : null,
        day_before_approved: autoSend,
      })
      .eq("id", selectedTournament);
    setSavingSchedule(false);
    if (error) toast.error("Could not save the schedule");
    else {
      toast.success(autoSend && sendAt ? "Reminder scheduled" : "Schedule saved");
      setTournaments(prev => prev.map(t => t.id === selectedTournament
        ? { ...t, day_before_send_at: sendAt ? new Date(sendAt).toISOString() : null, day_before_approved: autoSend }
        : t));
    }
  };

  const sendNow = async (previewed = false) => {
    if (!selectedTournament) return;
    const withEmail = registrations.filter(r => r.email);
    if (withEmail.length === 0) { toast.error("No registrants with an email address"); return; }
    if (!previewed && !confirm(`Send the Day Before Event Reminder to all ${withEmail.length} registrant(s) now?`)) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-day-before-reminder", {
        body: { tournament_id: selectedTournament },
      });
      if (error) throw error;
      toast.success(`Sent ${data?.sent ?? 0} reminder(s)${data?.failed ? `, ${data.failed} failed` : ""}`);
    } catch (e: any) {
      toast.error(e.message || "Failed to send reminders");
      setSending(false);
      return;
    }
    setSending(false);
    const now = new Date().toISOString();
    await (supabase.from("tournaments") as any).update({ day_before_sent_at: now }).eq("id", selectedTournament);
    setSentAt(now);
  };

  const [activeTab, setActiveTab] = useState("design");

  // Pull the latest event content (schedule/timeline, logo, etc.) so the live
  // preview always matches the most recent edits made in the Site Builder.
  const refreshSelectedTournament = async () => {
    if (!selectedTournament) return;
    const { data } = await (supabase.from("tournaments") as any)
      .select("id, is_enterprise, title, date, location, state, course_name, slug, schedule_info, schedule_info_html, site_logo_url")
      .eq("id", selectedTournament)
      .maybeSingle();
    if (!data) return;
    setTournaments((prev: any[]) => prev.map((t) => (t.id === data.id ? { ...t, ...data } : t)));
  };

  useEffect(() => {
    if (!selectedTournament) return;
    refreshSelectedTournament();
    const onFocus = () => refreshSelectedTournament();
    if (typeof window !== "undefined") window.addEventListener("focus", onFocus);
    return () => {
      if (typeof window !== "undefined") window.removeEventListener("focus", onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTournament]);

  // Preview variables built from the ACTUAL selected tournament.
  const varsFor = (sampleReg: any) => {
    const t = tournaments.find((x: any) => x.id === selectedTournament);
    const scheduleHtml = String(t?.schedule_info_html || "").trim();
    const schedulePlain = String(t?.schedule_info || "").trim();
    const homepage = t?.slug ? `https://www.teevents.golf/t/${t.slug}` : "https://www.teevents.golf";
    const location = [t?.location, t?.state].filter(Boolean).join(", ");
    const pairings = parsePairingsConfig(t?.pairings_config);
    const previewRound = roundAware ? emailRound : 0;
    const previewDayCfg = dayCfgOf(pairings, previewRound);
    // Group for the previewed round: a saved snapshot wins over the live column.
    const snapGroup = sampleReg
      ? pairings.assignmentsByDay[String(previewRound)]?.[sampleReg.id]?.g ?? null
      : null;
    const previewGroup = snapGroup ?? sampleReg?.group_number ?? null;
    const pairingTeeTime =
      teeTimeForGroup(pairings, previewGroup, previewRound)
      || (previewDayCfg.startFormat === "shotgun" ? previewDayCfg.shotgunTime : "");
    const pairingStartingHole = startingHoleLabelForGroup(pairings, previewGroup, previewRound);
    const previewRoundDate = roundDateFor(pairings, previewRound, t?.date ?? null);
    const vars: Record<string, string> = {
      first_name: sampleReg?.first_name || "John",
      last_name: sampleReg?.last_name || "Doe",
      event_name: t?.title || "Sample Tournament",
      event_date: previewRoundDate
        ? formatTournamentDate(previewRoundDate, { weekday: "long", year: "numeric", month: "long", day: "numeric" })
        : "Saturday, June 15, 2026",
      round_label: `Round ${previewRound + 1}`,
      round_number: String(previewRound + 1),
      total_rounds: String(Math.max(1, pairings.rounds || 1)),
      event_location: location || t?.location || "Your golf course",
      course_name: t?.course_name || t?.location || "Your golf course",
      scoring_code: sampleReg?.group_scoring_code || sampleReg?.scoring_code || "Assigned when pairings are finalized",
      group_number: previewGroup != null ? String(previewGroup) : "TBD",
      scoring_link: t?.slug ? `${homepage}/scoring` : "https://www.teevents.golf/score",
      leaderboard_link: t?.slug ? `https://www.teevents.golf/live/${t.slug}` : "https://www.teevents.golf",
      event_homepage: homepage,
      pairings_link: t?.slug
        ? `https://www.teevents.golf/pairings/${t.slug}${sampleReg?.group_scoring_code || sampleReg?.scoring_code ? `?code=${encodeURIComponent(sampleReg.group_scoring_code || sampleReg.scoring_code)}` : ""}`
        : "https://www.teevents.golf",
      tee_time: pairingTeeTime || sampleReg?.tee_time || "TBD",
      hole_number: pairingStartingHole || "TBD",
      team_name: sampleReg?.team_name || "To be assigned",
      contact_name: t?.day_of_director_name || t?.contact_name || "Tournament Organizer",
      contact_phone: t?.day_of_director_phone || t?.contact_phone || "",
      checkin_time: "TBD",
      parking_info: "",
      custom_notes: "",
      sponsor_name: "Your Sponsor",
      sponsor_tier: "Sponsor",
      organization_name: org?.orgName || "",
      contact_email: t?.contact_email || t?.org_contact_email || "",
      // Receipt placeholders — the Send tab replaces these with the real payment.
      payer_name: sampleReg ? `${sampleReg.first_name || ""} ${sampleReg.last_name || ""}`.trim() : "John Doe",
      receipt_type: RECEIPT_TYPE_LABELS[receiptType],
      receipt_number: "RCPT-2026-A1B2C3",
      receipt_date: "June 1, 2026",
      receipt_item: `${RECEIPT_TYPE_LABELS[receiptType]} — ${t?.title || "Sample Tournament"}`,
      receipt_subtotal: "$400.00",
      service_fee: "$20.00",
      processing_fee: "$12.30",
      receipt_total: "$432.30",
      payment_method: "Credit card (Stripe)",
      nonprofit_name: org?.orgName || "Your Organization",
      ein: "12-3456789",
      org_address: "123 Main St, Your City, ST 00000",
      survey_link: sampleReg?.survey_response_token
        ? `https://www.teevents.golf/survey/${sampleReg.survey_response_token}`
        : `${homepage}` ,
    };
    if (courseAddress) vars.course_address = courseAddress;
    else if (location) vars.course_address = location;
    const scheduleSource = (config.schedule_override || "").trim() || scheduleHtml;
    // Match the public event page: preserve the organizer's rich text exactly,
    // falling back to the same agenda formatter only for legacy plain text.
    vars.event_schedule = scheduleSource || autoFormatAgenda(schedulePlain) || "See the event homepage for the full schedule.";
    return vars;
  };
  const previewVars = varsFor(registrations[0]);

  // Day-before templates render each block independently and in the organizer's
  // chosen order, so the schedule / homepage link are no longer baked into the body.
  const previewConfig = templateKind === "day_before" ? normalizeDayBefore(config) : config;
  /** Saved Enterprise course branding replaces the TeeVents footer exactly as the real send does. */
  const whiteLabel = whiteLabelFrom(tournaments.find((x: any) => x.id === selectedTournament));
  const selectedTournamentTitle = (tournaments.find((x: any) => x.id === selectedTournament) as any)?.title || null;
  /** Course-branded events keep their own look; every other email shows the TeeVents header and footer it is sent with. */
  const brandHtml = (html: string) =>
    whiteLabel ? brandEmailHtml(html, whiteLabel) : teeventsEmailPreviewHtml(html, { tournament: selectedTournamentTitle });
  /** One player's filled-in subject and email, built the same way as the live preview. */
  const renderPreviewFor = (regId: string | null) => {
    const reg = registrations.find((r: any) => r.id === regId) || registrations[0];
    const vars = varsFor(reg);
    return {
      subject: replaceVariablesPlain(previewConfig.subject || "", vars),
      html: brandHtml(renderEmailHtml(previewConfig, vars, config.header_title || TEMPLATE_HEADERS[templateKind], {
        includePlayerHub: templateKind === "confirmation",
        addons: templateKind === "day_before" ? addons : [],
        addonBaseUrl: vars.event_homepage,
        showActionButtons: templateKind === "day_before",
        sectionOrder: templateKind === "day_before" ? (previewConfig.section_order || DEFAULT_SECTION_ORDER) : undefined,
      })),
    };
  };

  /**
   * Preview for the sponsor / vendor list: the contact person's name and the
   * company name fill the merge fields, and no player hub link is offered.
   */
  const renderPreviewForAudience = (id: string | null) => {
    if (audience === "players") return renderPreviewFor(id);
    const row = otherRows.find((r: any) => r.id === id) || otherRows[0] || null;
    const vars: Record<string, string> = {
      ...varsFor(row),
      sponsor_name: row?.sponsor_name || "Your Sponsor",
      company_name: row?.company || "",
      contact_name: row?.contact_name || "",
      booth_location: row?.booth_location || "",
      check_in_code: row?.check_in_code || "",
    };
    return {
      subject: replaceVariablesPlain(previewConfig.subject || "", vars),
      html: brandHtml(renderEmailHtml(previewConfig, vars, config.header_title || TEMPLATE_HEADERS[templateKind], {
        includePlayerHub: false,
        addons: templateKind === "day_before" ? addons : [],
        addonBaseUrl: vars.event_homepage,
        showActionButtons: templateKind === "day_before",
        sectionOrder: templateKind === "day_before" ? (previewConfig.section_order || DEFAULT_SECTION_ORDER) : undefined,
      })),
    };
  };




  const handleTournamentChange = (id: string) => {
    setSelectedTournament(id);
    const t = tournaments.find((x: any) => x.id === id);
    loadConfigFor(t, templateKind);
    loadScheduleFor(t);
    setSelectedRecipients([]);
  };

  const handleTemplateKindChange = (kind: TemplateKind) => {
    setSavedTemplateId("");
    setTemplateKind(kind);
    // Sponsor / vendor templates open the Send tab on that list.
    setAudience(kind === "vendor" ? "vendors" : kind === "sponsor" ? "sponsors" : "players");
    const t = tournaments.find((x: any) => x.id === selectedTournament);
    loadConfigFor(t, kind);
  };

  const saveTemplate = async () => {
    if (!selectedTournament) return;
    setSaving(true);
    const currentTournament: any = tournaments.find((x: any) => x.id === selectedTournament) || {};
    // Receipts are stored per receipt type inside the one receipt_email_config column.
    const update: Record<string, any> = templateKind === "receipt"
      ? { receipt_email_config: { ...(currentTournament.receipt_email_config || {}), [receiptType]: config } }
      : { [configKey]: config as any };
    const { error } = await supabase
      .from("tournaments")
      .update(update as any)
      .eq("id", selectedTournament);
    setSaving(false);
    if (error) {
      toast.error("Failed to save template");
    } else {
      toast.success(`${TEMPLATE_LABELS[templateKind]} saved`);
      setSavedSnapshot(JSON.stringify(config));
      setTournaments(prev => prev.map(t =>
        t.id === selectedTournament ? { ...t, ...update } : t
      ));
    }
  };

  const resetTemplate = () => {
    setConfig(defaultsForKind(templateKind));
    toast.info("Template reset to default");
  };


  const copyHtml = () => {
    const html = brandHtml(renderEmailHtml(previewConfig, previewVars, config.header_title || TEMPLATE_HEADERS[templateKind]));
    navigator.clipboard.writeText(html);
    toast.success("HTML copied to clipboard");
  };


  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  /** Per-recipient delivery status from the last send, keyed by registration id. */
  const [sendResults, setSendResults] = useState<Record<string, { status: string; error?: string }>>({});
  /**
   * Optional additional delivery address per registration id. Send-time only —
   * the email captured at registration is never modified.
   */
  const [altEmails, setAltEmails] = useState<Record<string, string>>({});
  /** "alt" = send only to the alternate address, "both" = alternate + registered address. */
  const [altMode, setAltMode] = useState<Record<string, "alt" | "both">>({});
  /** Which rows currently show the alternate-email input. */
  const [altOpen, setAltOpen] = useState<Record<string, boolean>>({});

  /** Records queued/sent/failed status per recipient so organizers see exactly who got the email. */
  const recordResults = (targets: string[], results?: any[]) => {
    setSendResults(prev => {
      const next = { ...prev };
      if (Array.isArray(results) && results.length > 0) {
        for (const r of results) {
          if (r?.registration_id) next[r.registration_id] = { status: r.status, error: r.error };
        }
      } else {
        for (const id of targets) next[id] = { status: "sent" };
      }
      return next;
    });
  };

  const sendEmails = async (ids?: string[]) => {
    const targets = ids && ids.length > 0 ? ids : selectedRecipients;
    if (targets.length === 0) {
      toast.error("Select at least one recipient");
      return;
    }
    setSending(true);
    setSendResults(prev => {
      const next = { ...prev };
      for (const id of targets) next[id] = { status: "pending" };
      return next;
    });
    try {
      console.log("[Email Templates] Sending template:", templateKind, "subject:", config.subject, "recipients:", targets.length);
      // Build send-time alternate addresses (never changes the registered email)
      const overrides: Record<string, string> = {};
      for (const id of targets) {
        const alt = (altEmails[id] || "").trim();
        if (alt) overrides[id] = alt;
      }
      // Players marked "both" also get a copy at their registered address
      const alsoRegistered = targets.filter(id => overrides[id] && (altMode[id] || "alt") === "both");
      const fnName = templateKind === "day_before" ? "send-day-before-reminder" : "resend-confirmation";
      const baseBody = templateKind === "day_before"
        ? { tournament_id: selectedTournament }
        // Round-aware templates resolve tee times / holes from the chosen round.
        : { use_custom_template: true, template_kind: templateKind, ...(roundAware ? { round: emailRound } : {}) };

      const { data, error } = await supabase.functions.invoke(fnName, {
        body: {
          ...baseBody,
          registration_ids: targets,
          ...(audience !== "players" ? { audience } : {}),
          ...(Object.keys(overrides).length ? { email_overrides: overrides } : {}),
        },
      });
      if (error) throw error;
      let sentCount = data?.sent ?? 0;
      let failedCount = data?.failed ?? 0;
      if (alsoRegistered.length > 0) {
        const second = await supabase.functions.invoke(fnName, {
          body: { ...baseBody, registration_ids: alsoRegistered },
        });
        if (!second.error) {
          sentCount += second.data?.sent ?? 0;
          failedCount += second.data?.failed ?? 0;
        }
      }
      recordResults(targets, data?.results);
      toast.success(`Sent ${sentCount} email(s)${failedCount ? `, ${failedCount} failed` : ""}`);
      if (!ids) setSelectedRecipients([]);
    } catch (e: any) {
      setSendResults(prev => {
        const next = { ...prev };
        for (const id of targets) next[id] = { status: "failed", error: e.message };
        return next;
      });
      toast.error(e.message || "Failed to send emails");
    }
    setSending(false);
  };

  /** Enterprise: every send opens the Preview first; only the Preview sends. */
  const [emailPreview, setEmailPreview] = useState<null | { kind: "registrants" | "day_before_all" | "day_before_schedule"; ids: string[] }>(null);
  const requestSend = (ids?: string[]) => {
    if (!requirePreview) { void sendEmails(ids); return; }
    const targets = ids && ids.length > 0 ? ids : selectedRecipients;
    if (targets.length === 0) { toast.error("Select at least one recipient"); return; }
    setEmailPreview({ kind: "registrants", ids: targets });
  };

  /** Small inline badge showing this recipient's delivery result from the last send. */
  const DeliveryStatus = ({ id }: { id: string }) => {
    const r = sendResults[id];
    if (!r) return null;
    if (r.status === "pending") return <Badge variant="outline" className="text-xs">Queued…</Badge>;
    if (r.status === "sent") return <Badge className="text-xs bg-emerald-100 text-emerald-900 hover:bg-emerald-100">Sent</Badge>;
    return (
      <Badge variant="destructive" className="text-xs" title={r.error || "Send failed"}>Failed</Badge>
    );
  };

  const toggleRecipient = (id: string) => {
    setSelectedRecipients(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const isPaidReg = (r: any) => (r.payment_status || "").toLowerCase() === "paid";
  const paymentMatches = (r: any) =>
    paymentFilter === "all" ? true : paymentFilter === "paid" ? isPaidReg(r) : !isPaidReg(r);

  // Registrations that pass the paid/pending filter (before the text search).
  const filteredRegistrations = registrations.filter(paymentMatches);
  // What the list actually renders (payment filter + search box).
  const visibleRegistrations = filteredRegistrations.filter((r) => {
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return true;
    return `${r.first_name || ""} ${r.last_name || ""} ${r.email || ""}`.toLowerCase().includes(q);
  });

  // Sponsor / vendor sign-ups get the same filter + search treatment.
  const filteredOthers = otherRows.filter(paymentMatches);
  const visibleOthers = filteredOthers.filter((r) => {
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return true;
    return `${r.company || ""} ${r.contact_name || ""} ${r.email || ""}`.toLowerCase().includes(q);
  });

  /** The list the Send tab currently targets. */
  const activeFiltered = audience === "players" ? filteredRegistrations : filteredOthers;
  const activeRows = audience === "players" ? registrations : otherRows;
  const activeLabel = audience === "players" ? "player" : audience === "sponsors" ? "sponsor" : "vendor";
  const activeCountOf = (n: number) => `${n} ${activeLabel}${n === 1 ? "" : "s"}`;

  // Never keep someone selected who is filtered out of view (e.g. pending players).
  useEffect(() => {
    setSelectedRecipients((prev) => {
      const allowed = new Set(activeFiltered.map((r) => r.id));
      const next = prev.filter((id) => allowed.has(id));
      return next.length === prev.length ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentFilter, registrations, otherRows, audience]);

  const selectAll = () => {
    if (selectedRecipients.length === activeFiltered.length && activeFiltered.length > 0) {
      setSelectedRecipients([]);
    } else {
      setSelectedRecipients(activeFiltered.map(r => r.id));
    }
  };

  const paidCount = activeRows.filter(isPaidReg).length;
  const pendingCount = activeRows.length - paidCount;

  const PaymentFilterToggle = () => (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground">Show:</span>
      {([
        { key: "paid" as const, label: `Paid (${paidCount})` },
        { key: "pending" as const, label: `Pending (${pendingCount})` },
        { key: "all" as const, label: `All (${activeRows.length})` },
      ]).map((opt) => (
        <Button
          key={opt.key}
          type="button"
          size="sm"
          variant={paymentFilter === opt.key ? "default" : "outline"}
          className="h-7 text-xs"
          onClick={() => setPaymentFilter(opt.key)}
        >
          {opt.label}
        </Button>
      ))}
    </div>
  );

  const insertVariable = (field: "greeting" | "body_text" | "closing_text" | "footer_text" | "subject" | "header_title" | "schedule_override", variable: string) => {
    setConfig(prev => ({ ...prev, [field]: ((prev as any)[field] || "") + " " + variable }));
  };

  const openEditModal = (reg: any) => {
    setEditingReg(reg);
    setEditEmail(reg.email);
    setEditModalOpen(true);
  };

  const handleEditAndResend = async () => {
    if (!editingReg || !editEmail.trim()) return;
    setResendingSingle(true);
    try {
      const needsUpdate = editEmail.trim().toLowerCase() !== editingReg.email.toLowerCase();
      const { data, error } = await supabase.functions.invoke("resend-confirmation", {
        body: {
          registration_ids: [editingReg.id],
          use_custom_template: true,
          template_kind: templateKind,
          ...(needsUpdate ? { update_email: { registration_id: editingReg.id, new_email: editEmail.trim() } } : {}),
        },
      });
      if (error) throw error;
      // Update local state
      if (needsUpdate) {
        setRegistrations(prev => prev.map(r =>
          r.id === editingReg.id ? { ...r, email: editEmail.trim() } : r
        ));
      }
      toast.success(`Confirmation email resent to ${editEmail.trim()}`);
      setEditModalOpen(false);
      setEditingReg(null);
    } catch (e: any) {
      toast.error(e.message || "Failed to resend email");
    }
    setResendingSingle(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Mail className="h-6 w-6 text-primary" /> Email Templates
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Design and send custom emails to your participants — pick which template to edit below.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={savedTemplateId ? `saved:${savedTemplateId}` : templateKind} onValueChange={(v) => {
            if (v.startsWith("saved:")) setSavedTemplateId(v.slice(6));
            else handleTemplateKindChange(v as TemplateKind);
          }}>
            <SelectTrigger aria-label="Choose email template" className="w-full sm:w-[260px] h-auto min-h-10 [&>span]:whitespace-normal [&>span]:text-left">
              <SelectValue placeholder="Choose template" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="confirmation">{TEMPLATE_LABELS.confirmation}</SelectItem>
              <SelectItem value="sponsor">{TEMPLATE_LABELS.sponsor}</SelectItem>
              <SelectItem value="vendor">{TEMPLATE_LABELS.vendor}</SelectItem>
              <SelectItem value="post_event">{TEMPLATE_LABELS.post_event}</SelectItem>
              <SelectItem value="day_before">{TEMPLATE_LABELS.day_before}</SelectItem>
              <SelectItem value="sponsor_day_of">{TEMPLATE_LABELS.sponsor_day_of}</SelectItem>
              <SelectItem value="sponsorship_day_of">{TEMPLATE_LABELS.sponsorship_day_of}</SelectItem>
              <SelectItem value="pairings_update">{TEMPLATE_LABELS.pairings_update}</SelectItem>
              <SelectItem value="tee_times">{TEMPLATE_LABELS.tee_times}</SelectItem>
              <SelectItem value="survey">{TEMPLATE_LABELS.survey}</SelectItem>
              <SelectItem value="receipt">{TEMPLATE_LABELS.receipt}</SelectItem>
              {libraryTemplates.map(t => <SelectItem key={t.id} value={`saved:${t.id}`}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {!savedTemplate && <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              if (!selectedTournament) return;
              if (!confirm(`Apply this ${TEMPLATE_LABELS[templateKind]} design (colors, fonts, logo) to all confirmation emails for this tournament?`)) return;
              const shared = {
                primary_color: config.primary_color,
                secondary_color: config.secondary_color,
                header_bg_color: config.header_bg_color,
                header_text_color: config.header_text_color,
                text_color: config.text_color,
                font_family: config.font_family,
                show_logo: config.show_logo,
                logo_url: config.logo_url,
                logo_max_height: config.logo_max_height,
              };
              const t: any = tournaments.find(x => x.id === selectedTournament) || {};
              const merge = (existing: any, fallback: EmailConfig) => ({ ...fallback, ...(existing || {}), ...shared });
              const update: any = {
                confirmation_email_config: merge(t.confirmation_email_config, DEFAULT_CONFIG),
                sponsor_email_config: merge(t.sponsor_email_config, DEFAULT_SPONSOR_CONFIG),
                vendor_email_config: merge(t.vendor_email_config, DEFAULT_VENDOR_CONFIG),
              };
              const { error } = await supabase.from("tournaments").update(update).eq("id", selectedTournament);
              if (error) toast.error("Failed to apply to all");
              else {
                toast.success("Design applied to all confirmation emails");
                setTournaments(prev => prev.map(x => x.id === selectedTournament ? { ...x, ...update } : x));
              }
            }}
          >
            <Copy className="h-4 w-4 mr-1" /> Apply design to all
          </Button>}
          <Select value={selectedTournament} onValueChange={handleTournamentChange}>
            <SelectTrigger className="w-[220px]">
              <SelectValue placeholder="Select tournament" />
            </SelectTrigger>
            <SelectContent>
              {tournaments.map(t => (
                <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {roundAware && roundCount > 1 && (
            <Select value={String(emailRound)} onValueChange={(v) => setEmailRound(Number(v))}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Round" />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: roundCount }, (_, i) => (
                  <SelectItem key={i} value={String(i)}>Round {i + 1}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {libraryError && <p role="alert" className="text-sm text-destructive">{libraryError}</p>}
      {savedTemplate && org ? <SavedTemplateSender key={`${org.orgId}:${selectedTournament}:${savedTemplate.id}`} organizationId={org.orgId} eventId={selectedTournament} template={savedTemplate} registrations={registrations}/> : <>
      {/* Banner explaining current template */}
      <div className={`rounded-lg border-l-4 p-3 text-sm ${
        templateKind === "post_event"
          ? "bg-secondary/10 border-l-secondary text-foreground"
          : "bg-primary/5 border-l-primary text-foreground"
      }`}>
        <strong>{TEMPLATE_LABELS[templateKind]}:</strong>{" "}
        {templateKind === "post_event"
          ? "Sent after the tournament to thank players and invite them to your next event. Use the call-to-action button to link a sign-up form, mailing list, or your next event's registration page."
          : templateKind === "sponsorship_day_of"
            ? "Recognize your hole sponsors on event day — their sign is on a tee box and their logo appears on the live scoring page. Optionally attach a tax donation receipt from the Send tab."
          : templateKind === "sponsor_day_of"
            ? "Send event-day details to your sponsors — pick sponsors, add parking info and custom notes, preview, then send from the Send tab."
            : templateKind === "day_before"
            ? "This reminder is NOT sent on registration. Choose a send date and time below, or send it now — nothing goes out until you schedule or send it."
            : templateKind === "receipt"
            ? "An itemized receipt you can send for a registration, an add-on purchase, or a sponsorship. Pick the payment on the Send tab and the amounts, fees, and total fill in automatically — then send it, copy it, or download it to use outside TeeVents."
            : "Sent automatically when a player registers for this tournament."}
      </div>

      {templateKind === "receipt" && (
        <div className="bg-card rounded-lg border p-4 flex flex-wrap items-center gap-3">
          <Label className="text-sm text-muted-foreground">Receipt for</Label>
          <Select value={receiptType} onValueChange={(v) => handleReceiptTypeChange(v as ReceiptType)}>
            <SelectTrigger className="w-[220px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="registration">{RECEIPT_TYPE_LABELS.registration}</SelectItem>
              <SelectItem value="addon">{RECEIPT_TYPE_LABELS.addon}</SelectItem>
              <SelectItem value="sponsorship">{RECEIPT_TYPE_LABELS.sponsorship}</SelectItem>
              <SelectItem value="tax_deductible">{RECEIPT_TYPE_LABELS.tax_deductible}</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">
            Each receipt type saves its own subject and wording.
          </span>
        </div>
      )}

      {templateKind === "day_before" && (
        <div className="bg-card rounded-lg border p-5 space-y-4">
          <h3 className="font-semibold text-foreground flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" /> Reminder Scheduling
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <Label className="text-xs text-muted-foreground">Send Date &amp; Time</Label>
              <Input type="datetime-local" value={sendAt} onChange={(e) => setSendAt(e.target.value)} className="mt-1" />
            </div>
            <div className="flex items-center gap-3">
              <Switch id="auto-send" checked={autoSend} onCheckedChange={setAutoSend} />
              <Label htmlFor="auto-send" className="text-sm cursor-pointer">Send automatically at that time</Label>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => (requirePreview && autoSend && sendAt ? setEmailPreview({ kind: "day_before_schedule", ids: [] }) : saveSchedule())} disabled={savingSchedule}>
                {savingSchedule ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
                {requirePreview && autoSend && sendAt ? "Preview schedule" : "Save Schedule"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => (requirePreview ? setEmailPreview({ kind: "day_before_all", ids: [] }) : sendNow())} disabled={sending}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Send className="h-4 w-4 mr-1" />}
                {requirePreview ? "Preview send to all" : "Send Now"}
              </Button>
              <Button size="sm" variant="outline" onClick={sendTestEmail} disabled={sendingTest || !testEmail.trim()}>
                {sendingTest ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Mail className="h-4 w-4 mr-1" />}
                Test Email
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {sentAt
              ? `Last sent ${new Date(sentAt).toLocaleString()}.`
              : autoSend && sendAt
                ? `Scheduled to send ${new Date(sendAt).toLocaleString()}.`
                : "Not scheduled yet — turn on automatic sending or use Send Now."}
            {" "}Test emails go to <span className="font-medium text-foreground">{testEmail || "your account email"}</span>.
          </p>

          <div className="border-t pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-sm font-semibold flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" /> Send this reminder to specific players
              </Label>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={selectAll}>
                  {selectedRecipients.length === filteredRegistrations.length && filteredRegistrations.length > 0 ? "Deselect All" : "Select All"}
                </Button>
                <Badge variant="secondary">{selectedRecipients.length} selected</Badge>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Pick one player or a hand-picked group from your registration list — only the people you check receive this reminder.
            </p>
            <PaymentFilterToggle />
            <Input
              placeholder="Search by name or email…"
              value={recipientSearch}
              onChange={(e) => setRecipientSearch(e.target.value)}
            />
            {visibleRegistrations.length === 0 ? (
              <p className="text-muted-foreground text-sm text-center py-4">
                {registrations.length === 0
                  ? "No registrations found for this tournament."
                  : `No ${paymentFilter === "all" ? "" : paymentFilter + " "}players match this filter.`}
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y border rounded">
                {visibleRegistrations
                  .map((r) => (
                    <div key={r.id} className="flex items-center gap-3 py-2 px-2 hover:bg-muted/50">
                      <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedRecipients.includes(r.id)}
                          onChange={() => toggleRecipient(r.id)}
                          className="rounded"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{r.first_name} {r.last_name}</p>
                          <p className="text-xs text-muted-foreground truncate">{r.email || "No email on file"}</p>
                        </div>
                      </label>
                      <DeliveryStatus id={r.id} />
                      <Badge variant={r.payment_status === "paid" ? "default" : "secondary"} className="text-xs">
                        {r.payment_status}
                      </Badge>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1 h-8"
                        disabled={sending || !r.email}
                        onClick={() => requestSend([r.id])}
                      >
                        <Send className="h-3.5 w-3.5" /> {requirePreview ? "Preview" : "Send"}
                      </Button>
                    </div>
                  ))}
              </div>
            )}
            <div className="flex justify-end">
              <Button
                onClick={() => requestSend()}
                disabled={sending || selectedRecipients.length === 0}
                className="gap-2"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {requirePreview ? "Preview" : "Send Reminder to"} {selectedRecipients.length} player{selectedRecipients.length === 1 ? "" : "s"}
              </Button>
            </div>
          </div>

          <div className="border-t pt-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <Label className="text-sm flex items-center gap-2 cursor-pointer" htmlFor="show-addons">
                <ShoppingBag className="h-4 w-4 text-secondary" /> Include the &ldquo;Don&rsquo;t Forget Your Mulligans!&rdquo; add-on section
              </Label>
              <Switch id="show-addons" checked={config.show_addons !== false} onCheckedChange={(v) => setConfig(p => ({ ...p, show_addons: v }))} />
            </div>
            {config.show_addons !== false && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs text-muted-foreground">Section Heading</Label>
                  <Input
                    value={config.addons_heading ?? "⛳ Don't Forget Your Mulligans!"}
                    onChange={(e) => setConfig(p => ({ ...p, addons_heading: e.target.value }))}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Intro Text</Label>
                  <Input
                    value={config.addons_intro ?? ""}
                    onChange={(e) => setConfig(p => ({ ...p, addons_intro: e.target.value }))}
                    className="mt-1"
                  />
                </div>
                <p className="text-xs text-muted-foreground md:col-span-2">
                  {addons.length === 0
                    ? "No active add-ons yet — create them in Registration Management → Add-Ons and they will appear here automatically."
                    : `${addons.length} active add-on(s) will be listed with a “Purchase Now” link: ${addons.map(a => a.name).join(", ")}.`}
                </p>
              </div>
            )}
          </div>

          <div className="border-t pt-4 space-y-3">
            <p className="text-sm font-medium text-foreground flex items-center gap-2">
              <Layout className="h-4 w-4 text-primary" /> Email Layout &amp; Section Order
            </p>
            <p className="text-xs text-muted-foreground">
              This is everything that appears in the reminder, top to bottom. Use the arrows to move a section, and the
              switch to remove it entirely. The colored header band, greeting, and the &ldquo;Sent by TeeVents&rdquo; footer stay fixed.
            </p>
            <div className="rounded-md border divide-y">
              {(config.section_order?.length ? config.section_order : DEFAULT_SECTION_ORDER).map((id, idx, arr) => {
                const meta = DAY_BEFORE_SECTIONS.find((s) => s.id === id);
                if (!meta) return null;
                const toggles: Record<string, { on: boolean; set: (v: boolean) => void } | null> = {
                  body: null,
                  closing: null,
                  footer: null,
                  schedule: { on: config.show_schedule !== false, set: (v) => setConfig(p => ({ ...p, show_schedule: v })) },
                  action_buttons: {
                    on: config.show_scoring_button !== false || config.show_leaderboard_button !== false,
                    set: (v) => setConfig(p => ({ ...p, show_scoring_button: v, show_leaderboard_button: v })),
                  },
                  homepage_button: { on: config.show_button !== false, set: (v) => setConfig(p => ({ ...p, show_button: v })) },
                  homepage_link: { on: !!config.show_homepage_link, set: (v) => setConfig(p => ({ ...p, show_homepage_link: v })) },
                  addons: { on: config.show_addons !== false, set: (v) => setConfig(p => ({ ...p, show_addons: v })) },
                };
                const t = toggles[id];
                return (
                  <div key={id} className="flex items-center gap-3 p-2.5">
                    <span className="text-xs text-muted-foreground w-5 text-center">{idx + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{meta.label}</p>
                      <p className="text-xs text-muted-foreground truncate">{meta.hint}</p>
                    </div>
                    {t ? (
                      <Switch checked={t.on} onCheckedChange={t.set} aria-label={`Show ${meta.label}`} />
                    ) : (
                      <span className="text-xs text-muted-foreground">Always</span>
                    )}
                    <div className="flex flex-col">
                      <Button size="icon" variant="ghost" className="h-6 w-6" disabled={idx === 0} onClick={() => moveSection(id, -1)}>
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-6 w-6" disabled={idx === arr.length - 1} onClick={() => moveSection(id, 1)}>
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Schedule Heading (blank to hide)</Label>
                <Input
                  value={config.schedule_heading ?? "🗓 Event Schedule"}
                  onChange={(e) => setConfig(p => ({ ...p, schedule_heading: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Homepage Link Label</Label>
                <Input
                  value={config.homepage_link_label ?? "🔗 Event Homepage"}
                  onChange={(e) => setConfig(p => ({ ...p, homepage_link_label: e.target.value }))}
                  className="mt-1"
                />
              </div>
            </div>
          </div>


          <div className="border-t pt-4 space-y-3">
            <p className="text-sm font-medium text-foreground">Scoring &amp; Leaderboard Buttons</p>
            <p className="text-xs text-muted-foreground">
              Adds tap-friendly buttons to the reminder so players can jump straight into live scoring or the leaderboard.
              Links are generated automatically for this tournament.
            </p>
            <div className="flex items-center justify-between gap-3">
              <Label className="text-sm cursor-pointer" htmlFor="show-scoring-btn">Include &ldquo;Enter My Scores&rdquo; button</Label>
              <Switch id="show-scoring-btn" checked={config.show_scoring_button !== false} onCheckedChange={(v) => setConfig(p => ({ ...p, show_scoring_button: v }))} />
            </div>
            {config.show_scoring_button !== false && (
              <Input
                value={config.scoring_button_text ?? "Enter My Scores"}
                onChange={(e) => setConfig(p => ({ ...p, scoring_button_text: e.target.value }))}
                placeholder="Enter My Scores"
              />
            )}
            <div className="flex items-center justify-between gap-3">
              <Label className="text-sm cursor-pointer" htmlFor="show-lb-btn">Include &ldquo;View Live Leaderboard&rdquo; button</Label>
              <Switch id="show-lb-btn" checked={config.show_leaderboard_button !== false} onCheckedChange={(v) => setConfig(p => ({ ...p, show_leaderboard_button: v }))} />
            </div>
            {config.show_leaderboard_button !== false && (
              <Input
                value={config.leaderboard_button_text ?? "View Live Leaderboard"}
                onChange={(e) => setConfig(p => ({ ...p, leaderboard_button_text: e.target.value }))}
                placeholder="View Live Leaderboard"
              />
            )}
          </div>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); if (v === "preview") refreshSelectedTournament(); }} className="space-y-4">
        <TabsList>
          <TabsTrigger value="design" className="gap-1"><Palette className="h-4 w-4" /> Design</TabsTrigger>
          <TabsTrigger value="content" className="gap-1"><Type className="h-4 w-4" /> Content</TabsTrigger>
          <TabsTrigger value="preview" className="gap-1"><Eye className="h-4 w-4" /> Preview</TabsTrigger>
          <TabsTrigger value="send" className="gap-1"><Send className="h-4 w-4" /> Send</TabsTrigger>
          <TabsTrigger value="schedule" className="gap-1"><CalendarClock className="h-4 w-4" /> Schedule</TabsTrigger>

        </TabsList>

        {/* Design Tab */}
        <TabsContent value="design" className="space-y-6">
          <div className="space-y-4 bg-card rounded-lg border p-5">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <Layout className="h-4 w-4 text-primary" /> Header Band
            </h3>
            <p className="text-xs text-muted-foreground -mt-2">
              The colored bar at the top of the email that holds your logo and headline.
            </p>
            <div>
              <Label className="text-xs text-muted-foreground">Header Headline</Label>
              <Input
                data-field="header_title"
                value={config.header_title ?? TEMPLATE_HEADERS[templateKind]}
                onChange={e => setConfig(p => ({ ...p, header_title: e.target.value }))}
                placeholder={TEMPLATE_HEADERS[templateKind]}
                className="mt-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground">Header Band Color</Label>
                <div className="flex items-center gap-2 mt-1">
                  <input type="color" value={config.header_bg_color} onChange={e => setConfig(p => ({ ...p, header_bg_color: e.target.value }))} className="w-10 h-8 rounded cursor-pointer border-0" />
                  <Input value={config.header_bg_color} onChange={e => setConfig(p => ({ ...p, header_bg_color: e.target.value }))} className="text-xs h-8" />
                </div>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Headline Text Color</Label>
                <div className="flex items-center gap-2 mt-1">
                  <input type="color" value={config.header_text_color || "#ffffff"} onChange={e => setConfig(p => ({ ...p, header_text_color: e.target.value }))} className="w-10 h-8 rounded cursor-pointer border-0" />
                  <Input value={config.header_text_color || "#ffffff"} onChange={e => setConfig(p => ({ ...p, header_text_color: e.target.value }))} className="text-xs h-8" />
                </div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4 bg-card rounded-lg border p-5">
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <Palette className="h-4 w-4 text-primary" /> Colors
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs text-muted-foreground">Header Background</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <input type="color" value={config.header_bg_color} onChange={e => setConfig(p => ({ ...p, header_bg_color: e.target.value }))} className="w-10 h-8 rounded cursor-pointer border-0" />
                    <Input value={config.header_bg_color} onChange={e => setConfig(p => ({ ...p, header_bg_color: e.target.value }))} className="text-xs h-8" />
                  </div>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Primary Color</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <input type="color" value={config.primary_color} onChange={e => setConfig(p => ({ ...p, primary_color: e.target.value }))} className="w-10 h-8 rounded cursor-pointer border-0" />
                    <Input value={config.primary_color} onChange={e => setConfig(p => ({ ...p, primary_color: e.target.value }))} className="text-xs h-8" />
                  </div>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Text Color</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <input type="color" value={config.text_color} onChange={e => setConfig(p => ({ ...p, text_color: e.target.value }))} className="w-10 h-8 rounded cursor-pointer border-0" />
                    <Input value={config.text_color} onChange={e => setConfig(p => ({ ...p, text_color: e.target.value }))} className="text-xs h-8" />
                  </div>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Background Color</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <input type="color" value={config.secondary_color} onChange={e => setConfig(p => ({ ...p, secondary_color: e.target.value }))} className="w-10 h-8 rounded cursor-pointer border-0" />
                    <Input value={config.secondary_color} onChange={e => setConfig(p => ({ ...p, secondary_color: e.target.value }))} className="text-xs h-8" />
                  </div>
                </div>
              </div>

              <div>
                <Label className="text-xs text-muted-foreground">Font Family</Label>
                <Select value={config.font_family} onValueChange={v => setConfig(p => ({ ...p, font_family: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FONT_OPTIONS.map(f => (
                      <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-4 bg-card rounded-lg border p-5">
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <Layout className="h-4 w-4 text-primary" /> Layout Options
              </h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm">Show Event Details (Date & Location)</Label>
                  <Switch checked={config.show_event_details} onCheckedChange={v => setConfig(p => ({ ...p, show_event_details: v }))} />
                </div>
                <div className="flex items-center justify-between">
                  <Label className="text-sm">Show Logo</Label>
                  <Switch checked={config.show_logo} onCheckedChange={v => setConfig(p => ({ ...p, show_logo: v }))} />
                </div>
                {config.show_logo && (
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Logo</Label>
                    <div className="flex items-center gap-3">
                      {config.logo_url && (
                        <img src={config.logo_url} alt="Logo preview" className="h-12 w-12 object-contain border rounded bg-white" />
                      )}
                      <Input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file || !selectedTournament) return;
                          const ext = file.name.split(".").pop();
                          const path = `${selectedTournament}/email-logo-${Date.now()}.${ext}`;
                          const { error: upErr } = await supabase.storage.from("tournament-assets").upload(path, file, { upsert: true });
                          if (upErr) { toast.error(upErr.message); return; }
                          const { data } = supabase.storage.from("tournament-assets").getPublicUrl(path);
                          setConfig((p) => ({ ...p, logo_url: data.publicUrl }));
                          toast.success("Logo uploaded");
                        }}
                      />
                    </div>
                    {(() => {
                      const t = tournaments.find((x: any) => x.id === selectedTournament);
                      return t?.site_logo_url && t.site_logo_url !== config.logo_url ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setConfig((p) => ({ ...p, logo_url: t.site_logo_url }))}
                        >
                          Use my organization logo
                        </Button>
                      ) : null;
                    })()}
                    <div>
                      <Label className="text-xs text-muted-foreground">
                        Logo Size — {config.logo_max_height || 60}px tall
                      </Label>
                      <input
                        type="range"
                        min={30}
                        max={200}
                        step={5}
                        value={config.logo_max_height || 60}
                        onChange={(e) => setConfig((p) => ({ ...p, logo_max_height: Number(e.target.value) }))}
                        className="w-full mt-2 accent-primary"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Logo Alignment</Label>
                      <Select value={config.logo_alignment || "center"} onValueChange={(v) => setConfig(p => ({ ...p, logo_alignment: v as "left" | "center" | "right" }))}>
                        <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="left">Left</SelectItem>
                          <SelectItem value="center">Center</SelectItem>
                          <SelectItem value="right">Right</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <Label className="text-sm">Show Call-to-Action Button</Label>
                  <Switch checked={config.show_button} onCheckedChange={v => setConfig(p => ({ ...p, show_button: v }))} />
                </div>
                {config.show_button && (
                  <div className="space-y-2">
                    <div>
                      <Label className="text-xs text-muted-foreground">Button Text</Label>
                      <Input value={config.button_text} onChange={e => setConfig(p => ({ ...p, button_text: e.target.value }))} className="mt-1" />
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Button URL</Label>
                      <Input value={config.button_url} onChange={e => setConfig(p => ({ ...p, button_url: e.target.value }))} placeholder="https://..." className="mt-1" />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* Content Tab */}
        <TabsContent value="content" className="space-y-6">
          <div className="bg-card rounded-lg border p-5 space-y-5">
            <div className="flex flex-wrap gap-1.5 mb-2">
              <span className="text-xs text-muted-foreground mr-1 self-center">Insert variable:</span>
              {VARIABLE_TAGS.map(v => (
                <Badge key={v.value} variant="outline" className="cursor-pointer hover:bg-primary/10 text-xs" onClick={() => {
                  const active = document.activeElement as HTMLElement;
                  const field = (active?.dataset?.field || active?.closest?.("[data-field]")?.getAttribute("data-field")) as any;
                  if (field) insertVariable(field, v.value);
                  else insertVariable(lastRichField, v.value);
                }}>
                  {v.label}
                </Badge>
              ))}
            </div>

            <div>
              <Label>Email Subject</Label>
              <Input data-field="subject" value={config.subject} onChange={e => setConfig(p => ({ ...p, subject: e.target.value }))} className="mt-1" />
            </div>
            <div>
              <Label>Header Headline</Label>
              <Input
                data-field="header_title"
                value={config.header_title ?? TEMPLATE_HEADERS[templateKind]}
                onChange={e => setConfig(p => ({ ...p, header_title: e.target.value }))}
                placeholder={TEMPLATE_HEADERS[templateKind]}
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">
                The large text inside the colored header band next to your logo. Reminders often go out several days
                early, so avoid wording like &ldquo;tomorrow&rdquo; unless that&rsquo;s exactly when you send.
              </p>
            </div>
            <div>
              <Label>Greeting</Label>
              <Input data-field="greeting" value={config.greeting} onChange={e => setConfig(p => ({ ...p, greeting: e.target.value }))} className="mt-1" />
            </div>
            <div data-field="body_text" onFocusCapture={() => setLastRichField("body_text")}>
              <Label>Body Text</Label>
              <RichTextEditor
                value={config.body_text}
                onChange={(html) => setConfig(p => ({ ...p, body_text: html }))}
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Use the toolbar to bold, add lists, links, colors and sizes. Variables above insert at the end of the
                focused field.
              </p>
            </div>

            {/* Auto-inserted Date & Location block — editable here so it matches your setup */}
            <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label className="text-sm">Date &amp; Location Block</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    An automatic block inserted right after your body text. Turn it off if you already list the date and
                    location in your body or closing text.
                  </p>
                </div>
                <Switch
                  checked={config.show_event_details}
                  onCheckedChange={(v) => setConfig(p => ({ ...p, show_event_details: v }))}
                  aria-label="Show Date & Location block"
                />
              </div>
              {config.show_event_details && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs text-muted-foreground">Date Label</Label>
                    <Input
                      value={config.event_details_date_label ?? "Date:"}
                      onChange={e => setConfig(p => ({ ...p, event_details_date_label: e.target.value }))}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Date Text (blank = event date from setup)</Label>
                    <Input
                      value={config.event_details_date_override ?? ""}
                      onChange={e => setConfig(p => ({ ...p, event_details_date_override: e.target.value }))}
                      placeholder={previewVars.event_date || "{{event_date}}"}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Location Label</Label>
                    <Input
                      value={config.event_details_location_label ?? "Location:"}
                      onChange={e => setConfig(p => ({ ...p, event_details_location_label: e.target.value }))}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Location Text (blank = location from setup)</Label>
                    <Input
                      value={config.event_details_location_override ?? ""}
                      onChange={e => setConfig(p => ({ ...p, event_details_location_override: e.target.value }))}
                      placeholder={previewVars.event_location || "{{event_location}}"}
                      className="mt-1"
                    />
                  </div>
                </div>
              )}
            </div>

            {templateKind === "day_before" && (
              <div data-field="schedule_override" onFocusCapture={() => setLastRichField("schedule_override")}>
                <Label>Event Schedule (used for {"{{event_schedule}}"})</Label>
                <RichTextEditor
                  value={config.schedule_override ?? ""}
                  onChange={(html) => setConfig(p => ({ ...p, schedule_override: html }))}
                  className="mt-1"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  One item per line — each line stays short and readable on phones. Leave blank to use the schedule
                  from your event page.
                </p>
              </div>
            )}
            <div data-field="closing_text" onFocusCapture={() => setLastRichField("closing_text")}>
              <Label>Closing Text</Label>
              <RichTextEditor
                value={config.closing_text}
                onChange={(html) => setConfig(p => ({ ...p, closing_text: html }))}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Footer / Sign-off</Label>
              <Input data-field="footer_text" value={config.footer_text} onChange={e => setConfig(p => ({ ...p, footer_text: e.target.value }))} className="mt-1" />
            </div>
          </div>
        </TabsContent>

        {/* Preview Tab */}
        <TabsContent value="preview" className="space-y-4">
          <div className="bg-card rounded-lg border p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
            <div className="flex-1">
              <Label className="text-sm font-medium flex items-center gap-2">
                <Send className="h-4 w-4 text-primary" /> Send a test email to yourself
              </Label>
              <p className="text-xs text-muted-foreground mt-1">
                See exactly how this confirmation email will look in your inbox — no participants are contacted.
              </p>
              <Input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-2"
              />
            </div>
            <Button variant="outline" onClick={sendTestEmail} disabled={sendingTest || !testEmail.trim()} className="gap-2">
              {sendingTest ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send Test Email
            </Button>
          </div>
          <div className="bg-muted rounded-lg p-4">
            <div className="text-xs text-muted-foreground text-center mb-3">
              Live preview — updates as you edit design and content
            </div>
            <div className="max-w-[600px] mx-auto shadow-lg rounded-lg overflow-hidden border" dangerouslySetInnerHTML={{
              __html: sanitizePreviewHtml(brandHtml(renderEmailHtml(previewConfig, previewVars, config.header_title || TEMPLATE_HEADERS[templateKind], {
                includePlayerHub: templateKind === "confirmation",
                addons: templateKind === "day_before" ? addons : [],
                addonBaseUrl: previewVars.event_homepage,
                showActionButtons: templateKind === "day_before",
                sectionOrder: templateKind === "day_before" ? (previewConfig.section_order || DEFAULT_SECTION_ORDER) : undefined,

              })))
            }} />

          </div>
        </TabsContent>


        {/* Send Tab */}
        <TabsContent value="send" className="space-y-4">
          {(templateKind === "sponsor_day_of" || templateKind === "sponsorship_day_of") && selectedTournament && org && (
            <SponsorDayOfSender
              tournamentId={selectedTournament}
              organizationId={org.orgId}
              subjectTemplate={config.subject}
              baseVars={previewVars}
              allowTaxReceipt={templateKind === "sponsorship_day_of"}
              renderHtml={(vars) =>
                brandHtml(renderEmailHtml(
                  config,
                  { ...previewVars, ...vars },
                  config.header_title || TEMPLATE_HEADERS[templateKind],
                ))
              }
            />
          )}
          {(templateKind === "sponsor" || templateKind === "vendor") && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-4 text-sm">
              <strong>Heads up:</strong> The {TEMPLATE_LABELS[templateKind]} template is saved and applies automatically to future {templateKind} confirmations. You can also send it now to the {templateKind === "sponsor" ? "sponsors" : "vendors"} listed below.
            </div>
          )}
          {templateKind === "receipt" && selectedTournament && (
            <ReceiptEmailSender
              tournamentId={selectedTournament}
              receiptType={receiptType}
              onReceiptTypeChange={handleReceiptTypeChange}
              subjectTemplate={config.subject}
              baseVars={previewVars}
              renderHtml={(vars) =>
                brandHtml(renderEmailHtml(
                  config,
                  { ...previewVars, ...vars },
                  config.header_title || TEMPLATE_HEADERS[templateKind],
                ))
              }
            />
          )}
          {templateKind !== "receipt" && templateKind !== "sponsor_day_of" && templateKind !== "sponsorship_day_of" && (
          <>
          {templateKind !== "day_before" && (
            <div className="flex flex-wrap items-center gap-2">
              <Label className="text-sm font-medium">Send to</Label>
              <Select value={audience} onValueChange={(v) => setAudience(v as "players" | "sponsors" | "vendors")}>
                <SelectTrigger className="w-[200px]" aria-label="Send to">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="players">Players</SelectItem>
                  <SelectItem value="sponsors">Sponsors</SelectItem>
                  <SelectItem value="vendors">Vendors</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {audience === "players"
                  ? "The player roster from registrations."
                  : audience === "sponsors"
                    ? "Companies that signed up as sponsors for this event."
                    : "Companies that signed up as vendors for this event."}
              </p>
            </div>
          )}
          {audience === "players" && (
          <div className="bg-card rounded-lg border p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" /> Players ({filteredRegistrations.length})
              </h3>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={selectAll}>
                  {selectedRecipients.length === filteredRegistrations.length && filteredRegistrations.length > 0 ? "Deselect All" : "Select All"}
                </Button>
                <Badge variant="secondary">{selectedRecipients.length} selected</Badge>
              </div>
            </div>
            <div className="mb-3"><PaymentFilterToggle /></div>
            <Input
              placeholder="Search by name or email…"
              value={recipientSearch}
              onChange={(e) => setRecipientSearch(e.target.value)}
              className="mb-3"
            />
            {visibleRegistrations.length === 0 ? (
              <p className="text-muted-foreground text-sm text-center py-6">
                {registrations.length === 0
                  ? "No registrations found for this tournament."
                  : `No ${paymentFilter === "all" ? "" : paymentFilter + " "}players match this filter.`}
              </p>
            ) : (
              <div className="max-h-[400px] overflow-y-auto divide-y">
                {visibleRegistrations
                  .map(r => (
                  <div key={r.id} className="py-1">
                  <div className="flex items-center gap-3 py-2.5 px-2 hover:bg-muted/50 rounded">
                    <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                      <input type="checkbox" checked={selectedRecipients.includes(r.id)} onChange={() => toggleRecipient(r.id)} className="rounded" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{r.first_name} {r.last_name}</p>
                        <p className="text-xs text-muted-foreground truncate">{r.email || "No email on file"}</p>
                        {(altEmails[r.id] || "").trim() && (
                          <p className="text-xs text-primary truncate">
                            Also/alt: <span className="font-medium">{altEmails[r.id]}</span>{" "}
                            ({(altMode[r.id] || "alt") === "both" ? "both addresses" : "alternate only"})
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground truncate">
                          Scoring Code:{" "}
                          <span className="font-mono font-semibold text-foreground">
                            {r.group_scoring_code || r.scoring_code || "Not assigned yet"}
                          </span>
                          
                        </p>
                      </div>
                    </label>
                    <DeliveryStatus id={r.id} />
                    <Badge variant={r.payment_status === "paid" ? "default" : "secondary"} className="text-xs">
                      {r.payment_status}
                    </Badge>

                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1 h-8"
                      disabled={sending || (!r.email && !(altEmails[r.id] || "").trim())}
                      title={`Send ${TEMPLATE_LABELS[templateKind]} to ${(altEmails[r.id] || "").trim() || r.email || "this player"}`}
                      onClick={() => requestSend([r.id])}
                    >
                      <Send className="h-3.5 w-3.5" /> {requirePreview ? "Preview" : "Send"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs"
                      title="Add an additional email address for this player (does not change their registration email)"
                      onClick={() => setAltOpen(prev => ({ ...prev, [r.id]: !prev[r.id] }))}
                    >
                      <Mail className="h-3.5 w-3.5 mr-1 text-muted-foreground" />
                      {altOpen[r.id] ? "Hide" : "Alt email"}
                    </Button>
                    <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title="Edit email & resend" onClick={() => openEditModal(r)}>
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                  {altOpen[r.id] && (
                    <div className="ml-8 mr-2 mb-2 rounded-md border bg-muted/30 p-3 space-y-2">
                      <Label className="text-xs">Additional email address (send-time only)</Label>
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          type="email"
                          className="h-8 flex-1 min-w-[220px]"
                          placeholder="second.address@example.com"
                          value={altEmails[r.id] || ""}
                          onChange={e => setAltEmails(prev => ({ ...prev, [r.id]: e.target.value }))}
                        />
                        <Select
                          value={altMode[r.id] || "alt"}
                          onValueChange={(v) => setAltMode(prev => ({ ...prev, [r.id]: v as "alt" | "both" }))}
                        >
                          <SelectTrigger className="h-8 w-[200px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="alt">Send to alternate only</SelectItem>
                            <SelectItem value="both">Send to both addresses</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8"
                          disabled={sending || !(altEmails[r.id] || "").trim()}
                          onClick={() => requestSend([r.id])}
                        >
                          <Send className="h-3.5 w-3.5 mr-1" /> {requirePreview ? "Preview" : "Send now"}
                        </Button>
                        {(altEmails[r.id] || "").trim() && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() => setAltEmails(prev => { const n = { ...prev }; delete n[r.id]; return n; })}
                          >
                            Clear
                          </Button>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        This does not change the email submitted at registration — it only controls where this send is delivered.
                      </p>
                    </div>
                  )}
                  </div>
                ))}
              </div>
            )}
          </div>
          )}

          {audience !== "players" && (
            <div className="bg-card rounded-lg border p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="font-semibold text-foreground flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  {audience === "sponsors" ? "Sponsors" : "Vendors"} ({filteredOthers.length})
                </h3>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={selectAll} disabled={otherLoading || filteredOthers.length === 0}>
                    {selectedRecipients.length === filteredOthers.length && filteredOthers.length > 0 ? "Deselect All" : "Select All"}
                  </Button>
                  <Badge variant="secondary">{selectedRecipients.length} selected</Badge>
                </div>
              </div>
              <div className="mb-3"><PaymentFilterToggle /></div>
              <Input
                placeholder="Search by company or email…"
                value={recipientSearch}
                onChange={(e) => setRecipientSearch(e.target.value)}
                className="mb-3"
              />
              {otherLoading ? (
                <p className="text-muted-foreground text-sm text-center py-6">Loading {audience}…</p>
              ) : visibleOthers.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-6">
                  {otherRows.length === 0
                    ? `No ${audience} have signed up for this event yet.`
                    : `No ${paymentFilter === "all" ? "" : paymentFilter + " "}${audience} match this filter.`}
                </p>
              ) : (
                <div className="max-h-[400px] overflow-y-auto divide-y">
                  {visibleOthers.map(r => (
                    <div key={r.id} className="flex items-center gap-3 py-2.5 px-2 hover:bg-muted/50 rounded">
                      <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                        <input type="checkbox" checked={selectedRecipients.includes(r.id)} onChange={() => toggleRecipient(r.id)} className="rounded" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{r.company}</p>
                          <p className="text-xs text-muted-foreground truncate">{r.email || "No email on file"}</p>
                          {r.contact_name && (
                            <p className="text-xs text-muted-foreground truncate">Contact: {r.contact_name}</p>
                          )}
                        </div>
                      </label>
                      <DeliveryStatus id={r.id} />
                      <Badge variant={r.payment_status === "paid" ? "default" : "secondary"} className="text-xs">
                        {r.payment_status || "—"}
                      </Badge>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1 h-8"
                        disabled={sending || !r.email}
                        title={`Send ${TEMPLATE_LABELS[templateKind]} to ${r.email || r.company}`}
                        onClick={() => requestSend([r.id])}
                      >
                        <Send className="h-3.5 w-3.5" /> {requirePreview ? "Preview" : "Send"}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button onClick={() => (requirePreview ? requestSend() : setConfirmSendOpen(true))} disabled={sending || selectedRecipients.length === 0} className="gap-2 bg-secondary text-primary hover:bg-secondary/80">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {requirePreview ? "Preview" : "Send"} {TEMPLATE_LABELS[templateKind]} to {activeCountOf(selectedRecipients.length)}
            </Button>
          </div>

          {selectedTournament && audience === "players" && (
            <ScheduledEmailCard
              tournamentId={selectedTournament}
              templateKind={templateKind}
              templateLabel={TEMPLATE_LABELS[templateKind]}
              selectedRecipients={selectedRecipients}
              totalRecipients={registrations.filter((r: any) => r.email).length}
              requirePreview={requirePreview}
              registrations={registrations}
              renderPreview={renderPreviewFor}
            />
          )}
          </>
          )}
        </TabsContent>

        {/* Schedule Tab */}
        <TabsContent value="schedule" className="space-y-4">
          {!selectedTournament ? (
            <div className="bg-card rounded-lg border p-5 text-sm text-muted-foreground">
              Pick a tournament above to schedule this email.
            </div>
          ) : (
            <>
              <div className="bg-card rounded-lg border p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                <div className="flex-1">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <Send className="h-4 w-4 text-primary" /> Send a test email first
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Delivers this exact template to one address so you can check the rendered content before scheduling. No participants are contacted.
                  </p>
                  <Input
                    type="email"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-2"
                  />
                </div>
                <Button variant="outline" onClick={sendTestEmail} disabled={sendingTest || !testEmail.trim()} className="gap-2">
                  {sendingTest ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Send Test Email
                </Button>
              </div>
              <ScheduledEmailCard
                tournamentId={selectedTournament}
                templateKind={templateKind}
                templateLabel={TEMPLATE_LABELS[templateKind]}
                selectedRecipients={selectedRecipients}
                totalRecipients={registrations.filter((r: any) => r.email).length}
                requirePreview={requirePreview}
                registrations={registrations}
                renderPreview={renderPreviewFor}
              />
            </>
          )}
        </TabsContent>
      </Tabs>


      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-2 bg-card rounded-lg border p-4">
        <Button onClick={saveTemplate} disabled={saving} variant={activeTab === "send" ? "outline" : undefined} className={activeTab === "send" ? "gap-2" : "gap-2 bg-secondary text-primary hover:bg-secondary/80"}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Template
        </Button>
        <Button variant="outline" onClick={resetTemplate} className="gap-2">
          <RotateCcw className="h-4 w-4" /> Reset to Default
        </Button>
        <Button variant="outline" onClick={copyHtml} className="gap-2">
          <Copy className="h-4 w-4" /> Copy HTML
        </Button>
      </div>

      </>}
      {requirePreview && !savedTemplate && emailPreview && (() => {
        const unsaved = !!savedSnapshot && savedSnapshot !== JSON.stringify(config);
        const sponsorPreview = emailPreview.kind === "registrants" && audience !== "players";
        const recips = emailPreview.kind === "registrants"
          ? templateEmailRecipients(sponsorPreview ? otherRows : registrations, emailPreview.ids, altEmails, altMode)
          : dayBeforeAllRecipients(registrations);
        const sampleIds = emailPreview.kind === "registrants"
          ? emailPreview.ids
          : registrations.filter((r: any) => (r.payment_status || "").toLowerCase() === "paid").map((r: any) => r.id);
        const sampleOptions = sampleIds.map((id) => {
          const r: any = (sponsorPreview ? otherRows : registrations).find((x: any) => x.id === id);
          return sponsorPreview
            ? { id, label: r?.company || "Recipient" }
            : { id, label: `${r?.first_name || ""} ${r?.last_name || ""}`.trim() || "Player" };
        });
        const scheduledFor = emailPreview.kind === "day_before_schedule" && sendAt ? new Date(sendAt).toLocaleString() : undefined;
        return (
          <SendPreviewDialog
            open
            title={TEMPLATE_LABELS[templateKind]}
            recipients={recips}
            sampleOptions={sampleOptions}
            scheduledFor={emailPreview.kind === "day_before_schedule" ? (scheduledFor ?? null) : undefined}
            notices={unsaved ? ["You have unsaved changes. The email that goes out uses your saved template, so Save Template first if you want these edits included."] : []}
            action={emailPreview.kind === "day_before_schedule" ? "schedule" : "send"}
            busy={sending || savingSchedule}
            onBack={() => setEmailPreview(null)}
            onConfirm={async () => {
              const k = emailPreview;
              setEmailPreview(null);
              if (k.kind === "registrants") await sendEmails(k.ids);
              else if (k.kind === "day_before_all") await sendNow(true);
              else await saveSchedule();
            }}
            renderContent={(id) => {
              const out = renderPreviewForAudience(id);
              return (
                <div className="space-y-2">
                  <p><span className="font-medium text-foreground">Subject:</span> {out.subject}</p>
                  <div className="mx-auto max-w-[600px] overflow-hidden rounded-lg border" dangerouslySetInnerHTML={{ __html: sanitizePreviewHtml(out.html) }} />
                </div>
              );
            }}
          />
        );
      })()}

      {/* Send Confirmation Modal */}
      <Dialog open={confirmSendOpen} onOpenChange={setConfirmSendOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="h-5 w-5 text-primary" /> Send Email
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2 text-sm">
            <p className="text-muted-foreground">You are about to send the following email:</p>
            <div className="rounded-lg border bg-muted/40 p-3 space-y-1">
              <p><strong>Template:</strong> {TEMPLATE_LABELS[templateKind]}</p>
              <p><strong>Subject:</strong> {replaceVariablesPlain(config.subject, previewVars)}</p>
              <p><strong>Recipients:</strong> {activeCountOf(selectedRecipients.length)}</p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setConfirmSendOpen(false)}>Cancel</Button>
              <Button
                 className="gap-2 bg-secondary text-primary hover:bg-secondary/80"
                disabled={sending}
                onClick={async () => { setConfirmSendOpen(false); await sendEmails(); }}
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Confirm Send
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Email & Resend Modal */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-5 w-5 text-primary" /> Edit Email & Resend
            </DialogTitle>
          </DialogHeader>
          {editingReg && (
            <div className="space-y-4 pt-2">
              <p className="text-sm text-muted-foreground">
                Editing email for <strong>{editingReg.first_name} {editingReg.last_name}</strong>
              </p>
              <div>
                <Label>Email Address</Label>
                <Input
                  value={editEmail}
                  onChange={e => setEditEmail(e.target.value)}
                  placeholder="Enter corrected email"
                  className="mt-1"
                  type="email"
                />
              </div>
              {editEmail.trim().toLowerCase() !== editingReg.email.toLowerCase() && (
                <p className="text-xs text-amber-600 flex items-center gap-1">
                  ⚠️ This will update the registrant's email from <strong>{editingReg.email}</strong> to <strong>{editEmail.trim()}</strong>
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setEditModalOpen(false)}>Cancel</Button>
                <Button onClick={handleEditAndResend} disabled={resendingSingle || !editEmail.trim()} className="gap-2">
                  {resendingSingle ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {editEmail.trim().toLowerCase() !== editingReg.email.toLowerCase() ? "Update & Send" : "Resend"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

const SAMPLE_VARS: Record<string, string> = {
  course_name: "Pine Valley Golf Club",
  course_address: "1 Clubhouse Dr, Pine Valley, NJ 08021",
  event_schedule: "7:30 AM — Check-in & breakfast\n9:00 AM — Shotgun start\n2:00 PM — Lunch & awards",
  tee_time: "8:30 AM",
  hole_number: "5",
  team_name: "Team Birdie",
  scoring_code: "ABC123",
  scoring_link: "https://www.teevents.golf/t/sample/scoring",
  leaderboard_link: "https://www.teevents.golf/live/sample",
  event_homepage: "https://www.teevents.golf/t/sample",
  pairings_link: "https://www.teevents.golf/pairings/sample",
};

function replaceVariablesPlain(text: string, vars: Record<string, string>): string {
  const merged = { ...SAMPLE_VARS, ...vars };
  return (text || "").replace(/\{\{(\w+)\}\}/g, (_m, k: string) => merged[k] ?? "");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** True when organizer content was authored with the rich-text toolbar. */
function isHtmlContent(s?: string): boolean {
  return /<(p|br|div|ul|ol|li|strong|em|u|s|h[1-3]|a|span|img|blockquote)\b/i.test(s || "");
}

// Variable values (player names etc.) are escaped; only the organizer-built schedule is HTML.
function varHtml(k: string, merged: Record<string, string>): string {
  const v = merged[k] ?? "";
  if (k === "event_schedule") return v;
  return escapeHtml(String(v)).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function replaceVariables(text: string, vars: Record<string, string>): string {
  const merged = { ...SAMPLE_VARS, ...vars };
  if (isHtmlContent(text)) {
    // A block schedule cannot legally sit inside a paragraph. Rich-text editors
    // commonly wrap the variable in <p>, so unwrap it before inserting headings/lists.
    return (text || "")
      .replace(/<p(?:\s[^>]*)?>\s*\{\{event_schedule\}\}\s*<\/p>/gi, merged.event_schedule || "")
      .replace(/\{\{(\w+)\}\}/g, (_m, k: string) => varHtml(k, merged));
  }
  return escapeHtml(text || "")
    .replace(/\{\{(\w+)\}\}/g, (_m, k: string) => varHtml(k, merged))
    .replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" style="color:#1a5c38;font-weight:600;">${u}</a>`)
    .replace(/\n/g, "<br/>");
}

function removeDuplicateLeaderboardText(text: string): string {
  return (text || "")
    .replace(/<p[^>]*>\s*View the live leaderboard:\s*<\/p>\s*<p[^>]*>\s*👉\s*\{\{leaderboard_link\}\}\s*<\/p>/gi, "")
    .replace(/(?:<p[^>]*>)?\s*View the live leaderboard:\s*(?:<br\s*\/?>(?:\s|&nbsp;)*)?👉\s*\{\{leaderboard_link\}\}\s*(?:<\/p>)?/gi, "")
    .replace(/\n*View the live leaderboard:\s*\n\s*👉\s*\{\{leaderboard_link\}\}/gi, "")
    .trim();
}

/** Pull the legacy schedule / homepage lines out of the body so they become their own movable blocks. */
function stripLegacyDayBeforeBlocks(bt: string): string {
  return (bt || "")
    .replace(/<p[^>]*>\s*(?:🗓\s*)?Event Schedule:?\s*<\/p>/gi, "")
    .replace(/<p[^>]*>\s*\{\{event_schedule\}\}\s*<\/p>/gi, "")
    .replace(/<p[^>]*>\s*🔗?\s*Event Homepage:?\s*\{\{event_homepage\}\}\s*<\/p>/gi, "")
    .replace(/(?:🗓\s*)?Event Schedule:?\s*\n?/gi, "")
    .replace(/🔗?\s*Event Homepage:?\s*\{\{event_homepage\}\}/gi, "")
    .replace(/\{\{event_schedule\}\}/g, "")
    .replace(/\{\{event_homepage\}\}/g, "")
    .replace(/(?:<p[^>]*>\s*(?:<br\s*\/?>)?\s*<\/p>\s*)+$/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Normalizes a Day Before reminder config: every block (body, schedule, closing,
 * buttons, homepage link, add-ons, footer) is independent and ordered by
 * `section_order`, so organizers can move or remove any of them.
 */
function normalizeDayBefore(cfg: EmailConfig): EmailConfig {
  const hadHomepage = /\{\{event_homepage\}\}/i.test(String(cfg.body_text || ""));
  const stored = Array.isArray(cfg.section_order) ? cfg.section_order.filter((s) => DEFAULT_SECTION_ORDER.includes(s)) : [];
  const order = stored.length
    ? [...stored, ...DEFAULT_SECTION_ORDER.filter((s) => !stored.includes(s))]
    : [...DEFAULT_SECTION_ORDER];
  return {
    ...cfg,
    body_text: stripLegacyDayBeforeBlocks(String(cfg.body_text || "")),
    closing_text: removeDuplicateLeaderboardText(
      String(cfg.closing_text ?? "").replace(/\{\{scoring_link\}\}\./g, "{{scoring_link}}"),
    ),
    show_schedule: cfg.show_schedule ?? true,
    schedule_heading: cfg.schedule_heading ?? "🗓 Event Schedule",
    show_homepage_link: cfg.show_homepage_link ?? (cfg.section_order ? false : hadHomepage),
    homepage_link_label: cfg.homepage_link_label ?? "🔗 Event Homepage",
    section_order: order,
  };
}



function renderActionButtons(opts: {
  primary: string;
  scoring: { url: string; text: string } | null;
  leaderboard: { url: string; text: string } | null;
}): string {
  const cells: string[] = [];
  if (opts.scoring) {
    cells.push(`<a href="${opts.scoring.url}" style="display:inline-block;margin:6px;padding:13px 26px;background-color:#F5A623;color:#1a5c38;font-size:15px;font-weight:700;text-decoration:none;border-radius:6px;">⛳ ${escapeHtml(opts.scoring.text)}</a>`);
  }
  if (opts.leaderboard) {
    cells.push(`<a href="${opts.leaderboard.url}" style="display:inline-block;margin:6px;padding:13px 26px;background-color:${opts.primary};color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;border-radius:6px;">📊 ${escapeHtml(opts.leaderboard.text)}</a>`);
  }
  if (!cells.length) return "";
  return `<div style="text-align:center;margin:22px 0;padding:18px 12px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;">${cells.join("")}</div>`;
}

function renderEmailHtml(
  config: EmailConfig,
  vars: Record<string, string>,
  headerText: string = "Registration Confirmed!",
  opts?: { includePlayerHub?: boolean; hubUrl?: string; qrImg?: string; addons?: any[]; addonBaseUrl?: string; showActionButtons?: boolean; sectionOrder?: string[] },
): string {
  const greeting = replaceVariables(config.greeting, vars);
  const body = replaceVariables(config.body_text, vars);
  const closing = replaceVariables(config.closing_text, vars);
  const footer = replaceVariables(config.footer_text, vars);


  const detailsDate = (config.event_details_date_override ?? "").trim() || vars.event_date;
  const detailsLocation = (config.event_details_location_override ?? "").trim() || vars.event_location;
  const detailsDateLabel = config.event_details_date_label ?? "Date:";
  const detailsLocationLabel = config.event_details_location_label ?? "Location:";
  const eventDetailsHtml = config.show_event_details && (detailsDate || detailsLocation)
    ? `<div style="margin:16px 0;">
        ${detailsDate ? `<p style="margin:0 0 6px;color:${config.text_color};font-size:15px;">📅 <strong>${escapeHtml(detailsDateLabel)}</strong> ${detailsDate}</p>` : ""}
        ${detailsLocation ? `<p style="margin:0;color:${config.text_color};font-size:15px;">📍 <strong>${escapeHtml(detailsLocationLabel)}</strong> ${detailsLocation}</p>` : ""}
       </div>`
    : "";

  const align = config.logo_alignment || "center";
  const logoHtml = config.show_logo && config.logo_url
    ? `<div style="text-align:${align};margin-bottom:12px;"><img src="${config.logo_url}" alt="Logo" height="${config.logo_max_height || 60}" style="max-height:${config.logo_max_height || 60}px;max-width:100%;height:auto;display:inline-block;" /></div>`
    : "";

  const buttonHtml = config.show_button && config.button_text
    ? `<div style="text-align:center;margin:24px 0;">
        <a href="${config.button_url || '#'}" style="display:inline-block;padding:12px 28px;background:${config.primary_color};color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;border-radius:6px;">${config.button_text}</a>
       </div>`
    : "";

  const scoringUrl = vars.scoring_link || SAMPLE_VARS.scoring_link;
  const leaderboardUrl = vars.leaderboard_link || SAMPLE_VARS.leaderboard_link;
  const actionButtonsHtml = opts?.showActionButtons
    ? renderActionButtons({
        primary: config.primary_color,
        scoring: config.show_scoring_button !== false ? { url: scoringUrl, text: config.scoring_button_text || "Enter My Scores" } : null,
        leaderboard: config.show_leaderboard_button !== false ? { url: leaderboardUrl, text: config.leaderboard_button_text || "View Live Leaderboard" } : null,
      })
    : "";

  const hubUrl = opts?.hubUrl || "https://www.teevents.golf/player/sample/preview";
  const qrImg = opts?.qrImg || `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(hubUrl)}`;
  const hubBlock = opts?.includePlayerHub
    ? `<tr><td style="padding:24px 32px;text-align:center;border-top:1px solid #e5e7eb;background:#f9fafb;">
        <p style="margin:0 0 6px;color:${config.primary_color};font-size:16px;font-weight:700;">📱 Your Personal Player Hub</p>
        <p style="margin:0 0 14px;color:#6b7280;font-size:13px;line-height:1.5;">Scan or tap on event day for live scoring, leaderboard, schedule &amp; more — no login needed.</p>
        <a href="${hubUrl}" style="text-decoration:none;"><img src="${qrImg}" width="180" height="180" alt="Player Hub QR Code" style="display:block;margin:0 auto 12px;border:6px solid #ffffff;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,0.08);"/></a>
        <a href="${hubUrl}" style="display:inline-block;padding:10px 22px;background-color:#F5A623;color:#1a5c38;text-decoration:none;border-radius:6px;font-size:14px;font-weight:700;">Open My Player Hub</a>
        <p style="margin:12px 0 0;color:#9ca3af;font-size:11px;">Bookmark this link on your phone — it's your personal pass for the entire tournament.</p>
       </td></tr>`
    : "";

  const addonList = opts?.addons || [];
  const addonBase = opts?.addonBaseUrl || vars.event_homepage || "https://www.teevents.golf";
  const money = (c: number) => `$${((c || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const addonsInner = `
        <p style="margin:0 0 6px;color:${config.primary_color};font-size:17px;font-weight:700;">${escapeHtml(config.addons_heading || "⛳ Don't Forget Your Mulligans!")}</p>
        ${config.addons_intro ? `<p style="margin:0 0 14px;color:#6b7280;font-size:13px;line-height:1.5;">${escapeHtml(config.addons_intro)}</p>` : ""}
        ${addonList.map((a: any) => `
          <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;background:#ffffff;border:1px solid #e5e7eb;border-radius:6px;">
            <tr>
              <td style="padding:12px 14px;font-size:14px;color:${config.text_color};">
                <strong>${escapeHtml(a.name || "")}</strong> — ${money(a.price_cents)}
                ${a.description ? `<br/><span style="color:#6b7280;font-size:12px;">${escapeHtml(a.description)}</span>` : ""}
              </td>
              <td align="right" style="padding:12px 14px;">
                <a href="${addonBase}/add-ons?addon=${a.id}" style="display:inline-block;padding:9px 16px;background-color:#F5A623;color:#1a5c38;text-decoration:none;border-radius:6px;font-size:13px;font-weight:700;white-space:nowrap;">Purchase Now</a>
              </td>
            </tr>
          </table>`).join("")}`;
  const showAddons = config.show_addons !== false && addonList.length > 0;
  const addonsHtml = showAddons && !opts?.sectionOrder
    ? `<tr><td style="padding:24px 32px;border-top:1px solid #e5e7eb;background:#fffdf5;">${addonsInner}</td></tr>`
    : "";

  const richBlock = (html: string) =>
    `<div class="tv-rich" style="margin:0 0 14px;color:${config.text_color};font-size:15px;line-height:1.7;overflow-wrap:anywhere;word-break:normal;">${html}</div>`;
  const footerBlock = `<p style="margin:0 0 14px;color:${config.text_color};font-size:15px;line-height:1.7;">${footer}</p>`;

  // Day-before reminders render every block independently, in the organizer's order.
  const homepageUrl = config.button_url || vars.event_homepage || "https://www.teevents.golf";
  const orderedBlocks = (opts?.sectionOrder || [])
    .map((id) => {
      switch (id) {
        case "body":
          return body?.trim() ? richBlock(body) : "";
        case "schedule":
          return config.show_schedule !== false && vars.event_schedule
            ? `${config.schedule_heading ? `<p style="margin:18px 0 8px;color:${config.text_color};font-size:15px;font-weight:700;">${escapeHtml(config.schedule_heading)}</p>` : ""}${richBlock(vars.event_schedule)}`
            : "";
        case "closing":
          return closing?.trim() ? richBlock(closing) : "";
        case "action_buttons":
          return actionButtonsHtml;
        case "homepage_button":
          return config.show_button !== false && config.button_text
            ? `<div style="text-align:center;margin:24px 0;"><a href="${homepageUrl}" style="display:inline-block;padding:12px 28px;background:#F5A623;color:#1a5c38;font-size:15px;font-weight:700;text-decoration:none;border-radius:6px;">${escapeHtml(config.button_text)}</a></div>`
            : "";
        case "homepage_link":
          return config.show_homepage_link
            ? `<p style="margin:0 0 14px;color:${config.text_color};font-size:15px;line-height:1.7;">${escapeHtml(config.homepage_link_label || "🔗 Event Homepage")}: <a href="${homepageUrl}" style="color:${config.primary_color};font-weight:600;">${homepageUrl}</a></p>`
            : "";
        case "addons":
          return showAddons
            ? `<div style="margin:22px 0;padding:20px;border:1px solid #e5e7eb;border-radius:8px;background:#fffdf5;">${addonsInner}</div>`
            : "";
        case "footer":
          return footerBlock;
        default:
          return "";
      }
    })
    .filter(Boolean)
    .join("");

  const contentHtml = opts?.sectionOrder
    ? orderedBlocks
    : `${richBlock(body)}${eventDetailsHtml}${richBlock(closing)}${actionButtonsHtml}${buttonHtml}<p style="margin:0;color:${config.text_color};font-size:15px;line-height:1.7;">${footer}</p>`;

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  .tv-rich h1, .tv-rich h2 { margin:0 0 10px;font-size:17px;line-height:1.35;font-weight:700; }
  .tv-rich h3 { margin:20px 0 8px;font-size:15px;line-height:1.4;font-weight:700; }
  .tv-rich h3:first-child { margin-top:0; }
  .tv-rich p { margin:0;line-height:1.55; }
  .tv-rich p + p { margin-top:14px; }
  .tv-rich ul, .tv-rich ol { margin:6px 0 16px;padding-left:22px; }
  .tv-rich li { margin:0 0 6px;line-height:1.5; }
  .tv-rich section { margin:0 0 18px;padding:0 0 18px;border-bottom:1px solid #e5e7eb; }
  .tv-rich section:last-child { margin-bottom:0;padding-bottom:0;border-bottom:0; }
  @media only screen and (max-width:600px) {
    .tv-wrap { padding:16px 10px !important; }
    .tv-card { width:100% !important; }
    .tv-pad { padding:20px 18px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:${config.font_family};">
  <table width="100%" cellpadding="0" cellspacing="0" class="tv-wrap" style="background:#f4f4f5;padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" class="tv-card" style="max-width:100%;background:${config.secondary_color};border-radius:8px;overflow:hidden;">
        <tr><td class="tv-pad" style="background:${config.header_bg_color};padding:28px 32px;text-align:center;">
          ${logoHtml}
          <h1 style="margin:0;color:${config.header_text_color || "#ffffff"};font-size:22px;font-weight:700;">${headerText}</h1>
        </td></tr>
        <tr><td class="tv-pad" style="padding:32px;">
          <p style="margin:0 0 14px;color:${config.text_color};font-size:15px;line-height:1.7;"><strong>${greeting}</strong></p>
          ${contentHtml}
        </td></tr>${addonsHtml}${hubBlock}

        <tr><td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
          <p style="margin:0;color:#9ca3af;font-size:12px;text-align:center;">Sent by TeeVents • <a href="https://teevents.golf" style="color:${config.primary_color};">teevents.golf</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

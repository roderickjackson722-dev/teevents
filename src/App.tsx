import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import CustomDomainRouter from "./components/CustomDomainRouter";
import About from "./pages/About";
import SalesSheet from "./pages/SalesSheet";
import Services from "./pages/Services";
import { ForGolfersPage } from "./pages/PublicAudience";
import ForOrganizersPage from "./pages/ForOrganizers";
import ForGolfCourses from "./pages/ForGolfCourses";
import Events from "./pages/Events";
import EventDetail from "./pages/EventDetail";
import ManageEvents from "./pages/admin/ManageEvents";
import Reviews from "./pages/Reviews";
import Contact from "./pages/Contact";
import SampleEvent from "./pages/SampleEvent";
import Login from "./pages/Login";
import AdminLogin from "./pages/AdminLogin";
import TeamLogin from "./pages/TeamLogin";

import AdminDashboard from "./pages/AdminDashboard";
import SetupAdmin from "./pages/SetupAdmin";
import CustomerAuth from "./pages/CustomerAuth";
import Onboarding from "./pages/Onboarding";
import DashboardLayout from "./components/DashboardLayout";
import PaymentSuccess from "./pages/PaymentSuccess";
import DashboardHome from "./pages/dashboard/DashboardHome";
import EnterpriseOverview from "./pages/EnterpriseOverview";
import EnterpriseHome from "./pages/enterprise/EnterpriseHome";
import EnterpriseCreate from "./pages/enterprise/EnterpriseCreate";
import EnterpriseRoster from "./pages/enterprise/EnterpriseRoster";
import EnterpriseCourses from "./pages/enterprise/EnterpriseCourses";
import EnterpriseLeagues from "./pages/enterprise/EnterpriseLeagues";
import EnterprisePrintables from "./pages/enterprise/EnterprisePrintables";
import EnterpriseRegistration from "./pages/enterprise/EnterpriseRegistration";
import EnterpriseLeaderboardSettings from "./pages/enterprise/EnterpriseLeaderboardSettings";
import EnterpriseSkins from "./pages/enterprise/EnterpriseSkins";
import EnterpriseCommunications from "./pages/enterprise/EnterpriseCommunications";
import EnterpriseAutomations from "./pages/enterprise/EnterpriseAutomations";
import EnterpriseResources from "./pages/enterprise/EnterpriseResources";
import EnterpriseAdmin from "./pages/enterprise/EnterpriseAdmin";
import EnterpriseHandicaps from "./pages/enterprise/EnterpriseHandicaps";
import EnterpriseOperations from "./pages/enterprise/EnterpriseOperations";
import EnterpriseCommsTool from "./pages/enterprise/EnterpriseCommsTool";
import EnterpriseScores from "./pages/enterprise/EnterpriseScores";
import EnterpriseLeaderboard from "./pages/enterprise/EnterpriseLeaderboard";
import EnterpriseLeaderboardView from "./pages/enterprise/EnterpriseLeaderboardView";
import EnterpriseSkinsPayouts from "./pages/enterprise/EnterpriseSkinsPayouts";
import EnterprisePayments from "./pages/enterprise/EnterprisePayments";
import EnterpriseSettings from "./pages/enterprise/EnterpriseSettings";
import EnterpriseLeagueManage from "./pages/enterprise/EnterpriseLeagueManage";
import TeeSheet from "./pages/dashboard/TeeSheet";
import Tournaments from "./pages/dashboard/Tournaments";
import MyEvents from "./pages/dashboard/MyEvents";
import QuickActionsPage from "./pages/dashboard/QuickActions";
import Leagues from "./pages/dashboard/Leagues";
import LeagueManage from "./pages/dashboard/LeagueManage";
import PublicLeague from "./pages/PublicLeague";
import LeagueMemberLogin from "./pages/LeagueMemberLogin";
import LeagueMemberPortal from "./pages/LeagueMemberPortal";
import LeagueEventRegister from "./pages/LeagueEventRegister";
import LeagueEventRegisterCode from "./pages/LeagueEventRegisterCode";
import LeagueRegisterPublic from "./pages/LeagueRegisterPublic";

import SelectWorkspace from "./pages/SelectWorkspace";
import Signup from "./pages/Signup";
import Intake from "./pages/Intake";
import AdminIntakes from "./pages/admin/Intakes";
import CreateWorkspace from "./pages/CreateWorkspace";
import PlanningGuide from "./pages/dashboard/PlanningGuide";
import SetupChecklistPage from "./pages/dashboard/SetupChecklistPage";
import OrganizerNotes from "./pages/dashboard/OrganizerNotes";
import Printables from "./pages/dashboard/Printables";
import ComingSoon from "./pages/dashboard/ComingSoon";
import SiteBuilder from "./pages/dashboard/SiteBuilder";
import PublicPageEditor from "./pages/dashboard/PublicPageEditor";
import WebpageLayout from "./pages/dashboard/WebpageLayout";
import Players from "./pages/dashboard/Players";
import Budget from "./pages/dashboard/Budget";
import Sponsors from "./pages/dashboard/Sponsors";
import SponsorshipTools from "./pages/dashboard/SponsorshipTools";
import TournamentPayment from "./pages/dashboard/TournamentPayment";
import Store from "./pages/dashboard/Store";
import LeaderboardScoring from "./pages/dashboard/LeaderboardScoring";
import CRM from "./pages/dashboard/CRM";
import CourseDetails from "./pages/dashboard/CourseDetails";
import WaitlistPage from "./pages/dashboard/Waitlist";
import CheckIn from "./pages/dashboard/CheckIn";
import Auction from "./pages/dashboard/Auction";
import Auctions from "./pages/dashboard/Auctions";
import Raffles from "./pages/dashboard/Raffles";
import MediaClips from "./pages/dashboard/MediaClips";
import DayOfSettings from "./pages/dashboard/DayOfSettings";
import TeamHQ from "./pages/dashboard/TeamHQ";
import StarterAnnouncements from "./pages/StarterAnnouncements";

import DayOf from "./pages/DayOf";
import Gallery from "./pages/dashboard/Gallery";
import Volunteers from "./pages/dashboard/Volunteers";
import Surveys from "./pages/dashboard/Surveys";
import Donations from "./pages/dashboard/Donations";
import PostEventReport from "./pages/dashboard/PostEventReport";
import Finances from "./pages/dashboard/Finances";
import Transactions from "./pages/dashboard/Transactions";
import EmailTemplateEditor from "./pages/dashboard/EmailTemplateEditor";
import EmailLibraryScreen from "./components/email-library/EmailLibraryScreen";
import MissingAges from "./pages/dashboard/MissingAges";
import UpdateAge from "./pages/UpdateAge";

import EmailLog from "./pages/dashboard/EmailLog";
import Registration from "./pages/dashboard/Registration";
import ScoringPayouts from "./pages/dashboard/ScoringPayouts";
import Settings from "./pages/dashboard/Settings";
import ActivityLog from "./pages/dashboard/ActivityLog";
import OrganizationInfo from "./pages/dashboard/OrganizationInfo";
import Lodging from "./pages/dashboard/Lodging";
import DirectorShop from "./pages/dashboard/DirectorShop";
import SharePromote from "./pages/dashboard/SharePromote";
import FlyerStudio from "./pages/dashboard/FlyerStudio";
import Contests from "./pages/dashboard/Contests";
import UpgradePlan from "./pages/dashboard/UpgradePlan";
import ManualEntryGrantsAdmin from "./pages/admin/ManualEntryGrants";
import AdminSecurity from "./pages/admin/Security";
import AdminPlatformHealth from "./pages/admin/PlatformHealth";
import AdminEmailNotifications from "./pages/admin/EmailNotifications";
import AdminScheduledEmails from "./pages/admin/ScheduledEmails";
import AdminSmsSettings from "./pages/admin/SmsSettings";
import AdminCollegeHub from "./pages/admin/CollegeHub";
import RfpClippdIntegration from "./pages/admin/rfp/ClippdIntegration";
import DashboardMessages from "./pages/dashboard/Messages";

import AdminUsersEvents from "./pages/admin/UsersEvents";
import PayoutSettings from "./pages/dashboard/PayoutSettings";
import FlatRateOverride from "./pages/admin/FlatRateOverride";
import TeamManagementPage from "./pages/dashboard/TeamManagementPage";
import PublicSearch from "./pages/dashboard/PublicSearch";
import PublicTournament from "./pages/PublicTournament";
import RefundRequest from "./pages/RefundRequest";
import Survey from "./pages/Survey";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import RefundPolicy from "./pages/RefundPolicy";
import CancellationPolicy from "./pages/CancellationPolicy";
import Hybrid from "./pages/Hybrid";
import Presentation from "./pages/Presentation";
import { Navigate } from "react-router-dom";
import NotFound from "./pages/NotFound";
import SlugResolver from "./pages/SlugResolver";
import PlanGate from "./components/PlanGate";
import LiveScoring from "./pages/LiveScoring";
import ScanCheckIn from "./pages/ScanCheckIn";
import SalesDeck from "./pages/SalesDeck";
import Flyer from "./pages/Flyer";
import RetiredPage from "./components/marketing/RetiredPage";
import AcceptInvitation from "./pages/AcceptInvitation";
import AcceptTeamInvitation from "./pages/AcceptTeamInvitation";
import ForcePasswordChange from "./pages/ForcePasswordChange";
import Nonprofits from "./pages/Nonprofits";
import Plans from "./pages/Plans";
import Checkout from "./pages/Checkout";
import GolfLeagues from "./pages/GolfLeagues";
import EnterprisePricing from "./pages/EnterprisePricing";
import EnterpriseDemoPage from "./pages/EnterpriseDemoPage";
import SampleOrganizer from "./pages/SampleOrganizer";
import SampleDashboard from "./pages/SampleDashboard";
import InteractiveDemo from "./pages/InteractiveDemo";
import VisitTracker from "./components/VisitTracker";
import CollegeTournament from "./pages/CollegeTournament";
import ResetPassword from "./pages/ResetPassword";
import FAQ from "./pages/FAQ";
import Tips from "./pages/Tips";
import Features from "./pages/Features";
// SalesHub moved into AdminDashboard
import DemoTalkTrack from "./pages/DemoTalkTrack";
import DemoAgenda from "./pages/sales/DemoAgenda";
import StudySheet from "./pages/admin/StudySheet";
import AdminStepByStepInstructions from "./pages/admin/StepByStepInstructions";
import AdminPayouts from "./pages/admin/Payouts";
import DemoAgendaEditor from "./pages/admin/DemoAgendaEditor";
import DemoTournamentSite from "./pages/demo/DemoTournamentSite";
import DemoDashboardPreview from "./pages/demo/DemoDashboardPreview";
import DemoLiveLeaderboard from "./pages/demo/DemoLiveLeaderboard";
import DemoDayOfPage from "./pages/demo/DemoDayOfPage";
import Claim from "./pages/Claim";
import ClaimDemo from "./pages/ClaimDemo";
import DemoPreparation from "./pages/admin/DemoPreparation";
import AdminStripeConnections from "./pages/admin/StripeConnections";
import AdminCourseDatabase from "./pages/admin/CourseDatabase";
import AdminOutreach from "./pages/admin/Outreach";
import Unsubscribe from "./pages/Unsubscribe";
import FlyerToDemo from "./pages/admin/FlyerToDemo";
import SalesProspecting from "./pages/admin/SalesProspecting";
import DemoLeads from "./pages/admin/DemoLeads";
import AdminCompetitors from "./pages/admin/Competitors";
import AdminBrandingFooter from "./pages/admin/BrandingFooter";
import AdminPostEventEmail from "./pages/admin/PostEventEmail";
import CollegeHubBookings from "./pages/admin/CollegeHubBookings";
import PlatformTournaments from "./pages/admin/PlatformTournaments";
import LeagueInvoices from "./pages/admin/LeagueInvoices";
import LeagueReconciliation from "./pages/admin/LeagueReconciliation";
import AdminLeagues from "./pages/admin/Leagues";


import AdminScoring from "./pages/admin/AdminScoring";
import LeaguePromoCodes from "./pages/admin/LeaguePromoCodes";
import AiSalesAgent from "./pages/admin/AiSalesAgent";
import AdminHelpChats from "./pages/admin/HelpChats";
import AdminOrganizerToolboxes from "./pages/admin/OrganizerToolboxes";
import OrganizerToolbox from "./pages/dashboard/OrganizerToolbox";
import GettingStarted from "./pages/dashboard/GettingStarted";
import CollegeHubBookingsPublic from "./pages/CollegeHubBookings";
import CollegeHubSurveys from "./pages/admin/CollegeHubSurveys";
import CollegeSurvey from "./pages/CollegeSurvey";
import DemoPrepShare from "./pages/DemoPrepShare";
import HelpCenter from "./pages/help/HelpCenter";
import StepByStep from "./pages/help/StepByStep";
import ConnectStripe from "./pages/help/ConnectStripe";
import FeesAndHold from "./pages/help/FeesAndHold";
import PayoutSchedule from "./pages/help/PayoutSchedule";
import TaxInformation from "./pages/help/TaxInformation";
import PaymentSettings from "./pages/help/PaymentSettings";
import RefundsChargebacks from "./pages/help/RefundsChargebacks";
import CustomDomain from "./pages/help/CustomDomain";
import HowPaymentsWork from "./pages/help/HowPaymentsWork";
import UnderstandingPayoutTiming from "./pages/help/UnderstandingPayoutTiming";
import FindingStripePayouts from "./pages/help/FindingStripePayouts";
import UploadingImages from "./pages/help/UploadingImages";
import CompareEventbrite from "./pages/CompareEventbrite";
import CompareTeeventsVsEventbrite from "./pages/CompareTeeventsVsEventbrite";
import CompareTeeventsVsPlatform from "./pages/CompareTeeventsVsPlatform";
import CompareGolfGenius from "./pages/CompareGolfGenius";
import PinSheets from "./pages/dashboard/PinSheets";
import Compare from "./pages/Compare";
import WhyTeeVents from "./pages/WhyTeeVents";
import CompareEventbritePdf from "./pages/CompareEventbritePdf";
import SalesFlyer from "./pages/SalesFlyer";
import SponsorRegistration from "./pages/SponsorRegistration";
import VendorRegistration from "./pages/VendorRegistration";
import PublicAddons from "./pages/PublicAddons";
import Vendors from "./pages/dashboard/Vendors";
import SideEvents from "./pages/dashboard/SideEvents";
import TeamPerformance from "./pages/dashboard/TeamPerformance";
import TournamentSearch from "./pages/TournamentSearch";
import FindYourEvent from "./pages/FindYourEvent";
import LiveLeaderboard from "./pages/LiveLeaderboard";
import TeamHomepage from "./pages/TeamHomepage";
import ScoreLogin from "./pages/ScoreLogin";
import GroupScoring from "./pages/GroupScoring";
import LeagueTeamScoring from "./pages/LeagueTeamScoring";
import LeagueEventLeaderboard from "./pages/LeagueEventLeaderboard";

import SponsorLandingPage from "./pages/SponsorLandingPage";
import Book from "./pages/Book";
import RequestSample from "./pages/RequestSample";
import LeadMagnet, { LeadMagnetRead } from "./pages/LeadMagnet";
import ConfirmPayoutChange from "./pages/ConfirmPayoutChange";
import ConfirmBankChange from "./pages/ConfirmBankChange";
import TripsList from "./pages/trips/TripsList";
import TripNew from "./pages/trips/TripNew";
import TripDetail from "./pages/trips/TripDetail";
import PublicTrip from "./pages/trips/PublicTrip";
import PlayerHub from "./pages/PlayerHub";
import SeoArticle from "./pages/seo/guides/SeoArticle";
import { guides, guideBySlug } from "./pages/seo/guides";
import GolfTournamentSoftware from "./pages/seo/GolfTournamentSoftware";
import CharityGolfTournamentPlanning from "./pages/seo/CharityGolfTournamentPlanning";
import GolfFundraiserManagement from "./pages/seo/GolfFundraiserManagement";
import SampleTournament from "./pages/sample/SampleTournament";
import SampleDashboardPreview from "./pages/sample/SampleDashboardPreview";
import SampleLive from "./pages/sample/SampleLive";
import SampleTournamentDashboard from "./pages/sample/SampleTournamentDashboard";
import DemoAccess from "./pages/sample/DemoAccess";

import EventDaySales from "./pages/dashboard/EventDaySales";
import StressTest from "./pages/dashboard/StressTest";
import { installSampleSafeClient } from "./lib/sampleSafeClient";

const queryClient = new QueryClient();

if (typeof window !== "undefined") installSampleSafeClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <VisitTracker />
        <Routes>
          <Route path="/" element={<CustomDomainRouter />} />
          <Route path="/about" element={<About />} />
          <Route path="/sales-sheet" element={<SalesSheet />} />
          <Route path="/services" element={<Services />} />
          <Route path="/for-golfers" element={<ForGolfersPage />} />
          <Route path="/for-organizers" element={<ForOrganizersPage />} />
          <Route path="/for-golf-courses" element={<ForGolfCourses />} />
          <Route path="/platform" element={<Navigate to="/plans" replace />} />
          <Route path="/events" element={<Events />} />
          <Route path="/events/:slug" element={<EventDetail />} />
          <Route path="/reviews" element={<Reviews />} />
          <Route path="/why-teevents" element={<WhyTeeVents />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/sample-event" element={<SampleEvent />} />
          <Route path="/login" element={<Login />} />
          <Route path="/admin-login" element={<AdminLogin />} />
          <Route path="/team-login" element={<TeamLogin />} />

          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/prospect-samples" element={<AdminDashboard />} />
          <Route path="/setup-admin" element={<SetupAdmin />} />
          <Route path="/get-started" element={<CustomerAuth />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/payment-success" element={<PaymentSuccess />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/intake" element={<Intake />} />
          <Route path="/admin/intakes" element={<AdminIntakes />} />
          <Route path="/create-workspace" element={<CreateWorkspace />} />
          <Route path="/dashboard" element={<DashboardLayout><DashboardHome /></DashboardLayout>} />
          <Route path="/select-workspace" element={<SelectWorkspace />} />
          <Route path="/dashboard/tournaments" element={<DashboardLayout><Tournaments /></DashboardLayout>} />
          <Route path="/dashboard/my-events" element={<DashboardLayout><MyEvents /></DashboardLayout>} />
          <Route path="/dashboard/public-page-editor" element={<DashboardLayout><PublicPageEditor /></DashboardLayout>} />
          <Route path="/dashboard/tournaments/:id/site-builder" element={<DashboardLayout><SiteBuilder /></DashboardLayout>} />
          <Route path="/dashboard/webpage-layout" element={<DashboardLayout><WebpageLayout /></DashboardLayout>} />
          <Route path="/dashboard/leagues" element={<DashboardLayout><Leagues /></DashboardLayout>} />
          <Route path="/dashboard/tee-sheet" element={<DashboardLayout><TeeSheet /></DashboardLayout>} />
          <Route path="/enterprise" element={<EnterpriseHome />} />
          <Route path="/enterprise/tournaments" element={<EnterpriseHome tournamentsOnly />} />
          <Route path="/enterprise/create" element={<EnterpriseCreate />} />
          <Route path="/enterprise/roster" element={<EnterpriseRoster />} />
          <Route path="/enterprise/handicaps" element={<EnterpriseHandicaps />} />
          <Route path="/enterprise/operations" element={<EnterpriseOperations />} />
          <Route path="/enterprise/courses" element={<EnterpriseCourses />} />
          <Route path="/enterprise/leagues" element={<EnterpriseLeagues />} />
          <Route path="/enterprise/leagues/:leagueId/manage" element={<EnterpriseLeagueManage />} />
          <Route path="/enterprise/printables" element={<EnterprisePrintables />} />
          <Route path="/enterprise/registration" element={<EnterpriseRegistration />} />
          <Route path="/enterprise/leaderboard-settings" element={<EnterpriseLeaderboardSettings />} />
          <Route path="/enterprise/scores" element={<EnterpriseScores />} />
          <Route path="/enterprise/leaderboard" element={<EnterpriseLeaderboard />} />
          <Route path="/enterprise/leaderboard/view" element={<EnterpriseLeaderboardView />} />
          <Route path="/enterprise/skins-payouts" element={<EnterpriseSkinsPayouts />} />
          <Route path="/enterprise/payments" element={<EnterprisePayments />} />
          <Route path="/enterprise/settings/organization" element={<EnterpriseSettings view="organization" />} />
          <Route path="/enterprise/settings/web-address" element={<EnterpriseSettings view="web-address" />} />
          <Route path="/enterprise/skins" element={<EnterpriseSkins />} />
          <Route path="/enterprise/communications" element={<EnterpriseCommunications />} />
          <Route path="/enterprise/communications/messages" element={<EnterpriseCommsTool tool="messages" />} />
          <Route path="/enterprise/communications/email-templates" element={<EnterpriseCommsTool tool="email-templates" />} />
          <Route path="/enterprise/automations" element={<EnterpriseAutomations />} />
          <Route path="/enterprise/resources/:section" element={<EnterpriseResources />} />
          <Route path="/enterprise/admin" element={<EnterpriseAdmin />} />
          <Route path="/dashboard/leagues/:leagueId" element={<DashboardLayout><LeagueManage /></DashboardLayout>} />
          <Route path="/dashboard/leagues/:leagueId/manage" element={<DashboardLayout><LeagueManage /></DashboardLayout>} />
          <Route path="/league/:slug" element={<PublicLeague />} />
          <Route path="/league/:slug/score" element={<LeagueMemberLogin />} />
          <Route path="/league/:slug/me/:code" element={<LeagueMemberPortal />} />
          <Route path="/league/:slug/register" element={<LeagueRegisterPublic />} />
          <Route path="/league/:slug/register-code" element={<LeagueEventRegisterCode />} />
          <Route path="/league/:slug/register/:code" element={<LeagueEventRegister />} />



          <Route path="/dashboard/checklist" element={<DashboardLayout><PlanningGuide /></DashboardLayout>} />
          <Route path="/dashboard/setup-checklist" element={<DashboardLayout><SetupChecklistPage /></DashboardLayout>} />
          <Route path="/dashboard/notes" element={<DashboardLayout><OrganizerNotes /></DashboardLayout>} />
          <Route path="/dashboard/printables" element={<DashboardLayout><Printables /></DashboardLayout>} />
          <Route path="/dashboard/scoring-payouts" element={<DashboardLayout><ScoringPayouts /></DashboardLayout>} />
          <Route path="/dashboard/registration" element={<DashboardLayout><Registration /></DashboardLayout>} />
          <Route path="/dashboard/contests" element={<DashboardLayout><Contests /></DashboardLayout>} />
          <Route path="/dashboard/players" element={<DashboardLayout><Players /></DashboardLayout>} />
          <Route path="/dashboard/budget" element={<DashboardLayout><PlanGate feature="budget"><Budget /></PlanGate></DashboardLayout>} />
          <Route path="/dashboard/sponsors" element={<DashboardLayout><Sponsors /></DashboardLayout>} />
          <Route path="/dashboard/sponsorship-tools" element={<DashboardLayout><SponsorshipTools /></DashboardLayout>} />
          <Route path="/dashboard/tournament-payment" element={<DashboardLayout><TournamentPayment /></DashboardLayout>} />
          <Route path="/dashboard/store" element={<DashboardLayout><PlanGate feature="store"><Store /></PlanGate></DashboardLayout>} />
          <Route path="/dashboard/leaderboard" element={<DashboardLayout><LeaderboardScoring /></DashboardLayout>} />
          <Route path="/dashboard/scoring" element={<DashboardLayout><LeaderboardScoring /></DashboardLayout>} />
          <Route path="/dashboard/crm" element={<DashboardLayout><CRM /></DashboardLayout>} />
          <Route path="/dashboard/course-details" element={<DashboardLayout><CourseDetails /></DashboardLayout>} />
          <Route path="/dashboard/quick-actions" element={<DashboardLayout><QuickActionsPage /></DashboardLayout>} />
          <Route path="/dashboard/pin-sheets" element={<DashboardLayout><PinSheets /></DashboardLayout>} />
          <Route path="/dashboard/waitlist" element={<DashboardLayout><WaitlistPage /></DashboardLayout>} />
          <Route path="/dashboard/check-in" element={<DashboardLayout><CheckIn /></DashboardLayout>} />
          <Route path="/dashboard/auction" element={<DashboardLayout><PlanGate feature="auction"><Auction /></PlanGate></DashboardLayout>} />
          <Route path="/dashboard/auctions" element={<DashboardLayout><PlanGate feature="auction"><Auctions /></PlanGate></DashboardLayout>} />
          <Route path="/dashboard/raffles" element={<DashboardLayout><PlanGate feature="auction"><Raffles /></PlanGate></DashboardLayout>} />
          <Route path="/dashboard/media" element={<DashboardLayout><MediaClips /></DashboardLayout>} />
          <Route path="/dashboard/day-of" element={<DashboardLayout><DayOfSettings /></DashboardLayout>} />
          <Route path="/dashboard/team-hq" element={<DashboardLayout><TeamHQ /></DashboardLayout>} />

          <Route path="/dashboard/stress-test" element={<DashboardLayout><StressTest /></DashboardLayout>} />
          <Route path="/dashboard/event-day-sales" element={<DashboardLayout><EventDaySales /></DashboardLayout>} />
          <Route path="/day-of/:slug/:code" element={<DayOf />} />
          <Route path="/day-of/:slug" element={<DayOf />} />
          <Route path="/dashboard/gallery" element={<DashboardLayout><PlanGate feature="gallery"><Gallery /></PlanGate></DashboardLayout>} />
          <Route path="/dashboard/volunteers" element={<DashboardLayout><PlanGate feature="volunteers"><Volunteers /></PlanGate></DashboardLayout>} />
          <Route path="/dashboard/surveys" element={<DashboardLayout><PlanGate feature="surveys"><Surveys /></PlanGate></DashboardLayout>} />
          <Route path="/dashboard/donations" element={<DashboardLayout><PlanGate feature="donations"><Donations /></PlanGate></DashboardLayout>} />
          <Route path="/dashboard/post-event-report" element={<DashboardLayout><PostEventReport /></DashboardLayout>} />
          <Route path="/dashboard/finances" element={<DashboardLayout><Finances /></DashboardLayout>} />
          <Route path="/dashboard/transactions" element={<DashboardLayout><Transactions /></DashboardLayout>} />
          <Route path="/dashboard/email-templates" element={<DashboardLayout><EmailLibraryScreen /></DashboardLayout>} />
          <Route path="/dashboard/email-send" element={<DashboardLayout><EmailTemplateEditor /></DashboardLayout>} />
          <Route path="/dashboard/missing-ages" element={<DashboardLayout><MissingAges /></DashboardLayout>} />

          <Route path="/dashboard/email-log" element={<DashboardLayout><EmailLog /></DashboardLayout>} />
          <Route path="/dashboard/messages" element={<DashboardLayout><DashboardMessages /></DashboardLayout>} />
          <Route path="/dashboard/settings" element={<DashboardLayout><Settings /></DashboardLayout>} />
          <Route path="/dashboard/toolbox" element={<DashboardLayout><OrganizerToolbox /></DashboardLayout>} />
          <Route path="/dashboard/getting-started" element={<DashboardLayout><GettingStarted /></DashboardLayout>} />
          <Route path="/dashboard/activity-log" element={<DashboardLayout><ActivityLog /></DashboardLayout>} />
          <Route path="/dashboard/team" element={<DashboardLayout><TeamManagementPage /></DashboardLayout>} />
          <Route path="/dashboard/organization-info" element={<DashboardLayout><OrganizationInfo /></DashboardLayout>} />
          <Route path="/dashboard/lodging" element={<DashboardLayout><Lodging /></DashboardLayout>} />
          <Route path="/dashboard/public-search" element={<DashboardLayout><PublicSearch /></DashboardLayout>} />
          <Route path="/dashboard/director-shop" element={<DashboardLayout><DirectorShop /></DashboardLayout>} />
          <Route path="/dashboard/upgrade" element={<DashboardLayout><UpgradePlan /></DashboardLayout>} />
          <Route path="/dashboard/payout-settings" element={<DashboardLayout><PayoutSettings /></DashboardLayout>} />
          <Route path="/dashboard/share-promote" element={<DashboardLayout><SharePromote /></DashboardLayout>} />
          <Route path="/dashboard/flyer-studio" element={<DashboardLayout><PlanGate feature="flyer-studio"><FlyerStudio /></PlanGate></DashboardLayout>} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/refund-policy" element={<RefundPolicy />} />
          <Route path="/cancellation" element={<CancellationPolicy />} />
          <Route path="/hybrid" element={<Hybrid />} />
          <Route path="/presentation" element={<Presentation />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms-of-service" element={<TermsOfService />} />
          <Route path="/request-sample" element={<RequestSample />} />
          <Route path="/book" element={<Navigate to="/request-sample" replace />} />
          <Route path="/demo" element={<Navigate to="/request-sample" replace />} />
          <Route path="/lead-magnet/:slug" element={<LeadMagnet />} />
          <Route path="/lead-magnet/:slug/read" element={<LeadMagnetRead />} />
          <Route path="/resources" element={<Navigate to="/lead-magnet/tournament-planning-checklist" replace />} />

          <Route path="/t/:slug" element={<PublicTournament />} />
          <Route path="/tournament/:slug" element={<PublicTournament />} />
          <Route path="/tournaments/search" element={<TournamentSearch />} />
          <Route path="/t/:slug/scoring" element={<LiveScoring />} />
          <Route path="/player/:slug/:token" element={<PlayerHub />} />
          <Route path="/live/:slug" element={<LiveLeaderboard />} />
          <Route path="/team/:slug" element={<TeamHomepage />} />
          <Route path="/team/:slug/starter" element={<StarterAnnouncements />} />
          <Route path="/league-score" element={<LeagueTeamScoring />} />
          <Route path="/league-score/:code" element={<LeagueTeamScoring />} />
          <Route path="/league-leaderboard/:eventId" element={<LeagueEventLeaderboard />} />

          <Route path="/score/:slug" element={<ScoreLogin />} />
          <Route path="/score/:slug/:code" element={<GroupScoring />} />
          <Route path="/sample/dashboard/:token" element={<SampleTournamentDashboard />} />
          <Route path="/sample/access/:token" element={<DemoAccess />} />

          <Route path="/sample/:slug" element={<SampleTournament />} />
          <Route path="/sample/:slug/dashboard" element={<SampleDashboardPreview />} />
          <Route path="/sample/:slug/live" element={<SampleLive />} />
           <Route path="/refund/:tournamentId" element={<RefundRequest />} />
           <Route path="/update-age/:slug/:token" element={<UpdateAge />} />

           <Route path="/survey/:token" element={<Survey />} />
           <Route path="/checkin/:tournamentId" element={<ScanCheckIn />} />
          <Route path="/deck" element={<SalesDeck />} />
          <Route path="/sales-deck" element={<SalesDeck />} />
          <Route path="/flyer" element={<RetiredPage note="Archived flyer with old Starter/Premium plans and fees. Do not share."><Flyer /></RetiredPage>} />
          <Route path="/accept-invitation" element={<AcceptInvitation />} />
          <Route path="/accept-team-invitation" element={<AcceptTeamInvitation />} />
          <Route path="/invite/:token" element={<AcceptTeamInvitation />} />
          <Route path="/force-password-change" element={<ForcePasswordChange />} />
           <Route path="/nonprofits" element={<Nonprofits />} />
          <Route path="/plans" element={<Plans />} />
          <Route path="/checkout/:item" element={<Checkout />} />
          <Route path="/golf-leagues" element={<GolfLeagues />} />
           <Route path="/how-it-works" element={<Navigate to="/#how-it-works" replace />} />
           <Route path="/find-your-event" element={<FindYourEvent />} />
           <Route path="/pricing" element={<Plans />} />
           <Route path="/enterprise-pricing" element={<EnterprisePricing />} />
           <Route path="/enterprise-overview" element={<EnterpriseOverview />} />
           <Route path="/enterprise-demo" element={<EnterpriseDemoPage />} />
           <Route path="/enterprise-demo/:slug" element={<EnterpriseDemoPage />} />
           <Route path="/sample-organizer" element={<SampleDashboard />} />
           <Route path="/sample-organizer-public" element={<SampleOrganizer />} />
            <Route path="/sample-dashboard" element={<SampleDashboard />} />
            <Route path="/interactive-demo" element={<InteractiveDemo />} />
           <Route path="/college/:slug" element={<CollegeTournament />} />
           <Route path="/reset-password" element={<ResetPassword />} />
           <Route path="/faq" element={<FAQ />} />
          <Route path="/tips" element={<Tips />} />
           <Route path="/features" element={<Features />} />
           <Route path="/sales-hub" element={<Navigate to="/admin" replace />} />
           <Route path="/sales-hub/demo-talk-track" element={<DemoTalkTrack />} />
           <Route path="/sales/demo-agenda" element={<DemoAgenda />} />
           <Route path="/admin/study-sheet" element={<Navigate to="/admin" replace />} />
            <Route path="/admin/payouts" element={<AdminPayouts />} />
            <Route path="/admin/step-by-step" element={<AdminStepByStepInstructions />} />
           <Route path="/admin/demo-converter" element={<Navigate to="/admin/platform-tournaments" replace />} />
            <Route path="/admin/demo-converter/:id" element={<DemoPreparation />} />
            <Route path="/admin/sales-hub/demo-agenda" element={<DemoAgendaEditor />} />
            <Route path="/demo/:token" element={<DemoTournamentSite />} />
            <Route path="/demo/:token/dashboard" element={<DemoDashboardPreview />} />
            <Route path="/demo/:token/live" element={<DemoLiveLeaderboard />} />
            <Route path="/demo/:token/day-of" element={<DemoDayOfPage />} />
            <Route path="/claim/:token" element={<Claim />} />
             <Route path="/claim-demo/:token" element={<ClaimDemo />} />
             <Route path="/demo-prep/:token" element={<DemoPrepShare />} />
             <Route path="/admin/competitors" element={<AdminCompetitors />} />
             <Route path="/admin/branding-footer" element={<AdminBrandingFooter />} />
             <Route path="/admin/post-event-email" element={<AdminPostEventEmail />} />
             <Route path="/admin/college-hub" element={<AdminCollegeHub />} />
             <Route path="/admin/college-hub/bookings" element={<CollegeHubBookings />} />

            <Route path="/admin/college-hub/surveys" element={<CollegeHubSurveys />} />
            <Route path="/s/:slug" element={<CollegeSurvey />} />
            <Route path="/admin/platform-tournaments" element={<PlatformTournaments />} />
            <Route path="/admin/league-invoices" element={<LeagueInvoices />} />
            <Route path="/admin/league-reconciliation" element={<LeagueReconciliation />} />
            <Route path="/admin/leagues" element={<AdminLeagues />} />


            <Route path="/admin/scoring/:tournamentId" element={<AdminScoring />} />
            <Route path="/admin/manage-events" element={<ManageEvents />} />
            <Route path="/admin/ai-sales-agent" element={<AiSalesAgent />} />
            <Route path="/admin/help-chats" element={<AdminHelpChats />} />
            <Route path="/admin/organizer-toolboxes" element={<AdminOrganizerToolboxes />} />
             <Route path="/college-hub/bookings" element={<CollegeHubBookingsPublic />} />
          <Route path="/admin/stripe-connections" element={<AdminStripeConnections />} />
          <Route path="/admin/course-database" element={<AdminCourseDatabase />} />
           <Route path="/admin/outreach" element={<AdminOutreach />} />
           <Route path="/unsubscribe" element={<Unsubscribe />} />
           <Route path="/admin/sales/flyer-to-demo" element={<FlyerToDemo />} />
           <Route path="/admin/sales/prospecting" element={<SalesProspecting />} />
           <Route path="/admin/demo-leads" element={<DemoLeads />} />
          <Route path="/admin/manual-entry-grants" element={<ManualEntryGrantsAdmin />} />
          <Route path="/admin/flat-rate" element={<FlatRateOverride />} />
           <Route path="/admin/security" element={<AdminSecurity />} />
           <Route path="/admin/platform-health" element={<AdminPlatformHealth />} />
           <Route path="/admin/email-notifications" element={<AdminEmailNotifications />} />
           <Route path="/admin/scheduled-emails" element={<AdminScheduledEmails />} />
           <Route path="/admin/sms-settings" element={<AdminSmsSettings />} />

           {/* RFP features archived to archive/rfp/ (bid not won) — Clippd stays for College Hub */}
           <Route path="/admin/clippd" element={<RfpClippdIntegration />} />

           <Route path="/admin/users-events" element={<AdminUsersEvents />} />
           <Route path="/admin/league-promo-codes" element={<LeaguePromoCodes />} />
           <Route path="/help" element={<HelpCenter />} />
           <Route path="/help/step-by-step" element={<StepByStep />} />
           <Route path="/help/connect-stripe" element={<ConnectStripe />} />
           <Route path="/help/fees-and-hold" element={<FeesAndHold />} />
           <Route path="/help/payout-schedule" element={<PayoutSchedule />} />
           <Route path="/help/tax-information" element={<TaxInformation />} />
           <Route path="/help/payment-settings" element={<PaymentSettings />} />
           <Route path="/help/refunds-chargebacks" element={<RefundsChargebacks />} />
           <Route path="/help/custom-domain" element={<CustomDomain />} />
          <Route path="/help/how-payments-work" element={<HowPaymentsWork />} />
           <Route path="/help/understanding-payout-timing" element={<UnderstandingPayoutTiming />} />
           <Route path="/help/finding-stripe-payouts" element={<FindingStripePayouts />} />
          <Route path="/help/uploading-images" element={<UploadingImages />} />
           <Route path="/compare" element={<Compare />} />
            <Route path="/compare/eventbrite-vs-teevents" element={<Navigate to="/compare?v=eventbrite" replace />} />
            <Route path="/compare/teevents-vs-eventbrite" element={<Navigate to="/compare?v=eventbrite" replace />} />
            <Route path="/compare/teevents-vs-zeffy" element={<Navigate to="/compare?v=zeffy" replace />} />
            <Route path="/compare/teevents-vs-givebutter" element={<Navigate to="/compare?v=givebutter" replace />} />
            <Route path="/compare/teevents-vs-google-forms" element={<Navigate to="/compare?v=google-forms" replace />} />
           <Route path="/compare/golf-genius-vs-teevents" element={<Navigate to="/compare?v=golf-genius" replace />} />
           <Route path="/admin/sales-hub/compare-golf-genius" element={<CompareGolfGenius />} />
            <Route path="/compare/eventbrite-vs-teevents/pdf" element={<CompareEventbritePdf />} />
             <Route path="/sales-flyer" element={<SalesFlyer />} />
              <Route path="/t/:slug/sponsor" element={<SponsorRegistration />} />
              <Route path="/tournament/:slug/sponsor" element={<SponsorRegistration />} />
              <Route path="/t/:slug/vendors" element={<VendorRegistration />} />
              <Route path="/tournament/:slug/vendors" element={<VendorRegistration />} />
              <Route path="/t/:slug/add-ons" element={<PublicAddons />} />
              <Route path="/tournament/:slug/add-ons" element={<PublicAddons />} />
            <Route path="/dashboard/vendors" element={<DashboardLayout><Vendors /></DashboardLayout>} />
            <Route path="/dashboard/side-events" element={<DashboardLayout><SideEvents /></DashboardLayout>} />
            <Route path="/dashboard/team-performance" element={<DashboardLayout><TeamPerformance /></DashboardLayout>} />
             <Route path="/sponsor/:slug" element={<SponsorLandingPage />} />
            <Route path="/confirm-payout-change" element={<ConfirmPayoutChange />} />
            <Route path="/confirm-bank-change" element={<ConfirmBankChange />} />
             <Route path="/trips" element={<TripsList />} />
             <Route path="/trips/new" element={<TripNew />} />
             <Route path="/trips/public/:token" element={<PublicTrip />} />
             <Route path="/trips/:id" element={<TripDetail />} />
             <Route path="/golf-tournament-software" element={<GolfTournamentSoftware />} />
             <Route path="/charity-golf-tournament-planning" element={<CharityGolfTournamentPlanning />} />
             <Route path="/what-is-a-scramble" element={<SeoArticle content={guides[0]} />} />
             <Route path="/charity-golf-tournament-guide" element={<SeoArticle content={guides[1]} />} />
             <Route path="/golf-tournament-formats" element={<SeoArticle content={guides[2]} />} />
             <Route path="/custom-golf-tournament-website" element={<SeoArticle content={guides[3]} />} />
             <Route path="/golf-tournament-sponsor-management" element={<SeoArticle content={guides[4]} />} />
             <Route path="/live-scoring-golf-tournaments" element={<SeoArticle content={guides[5]} />} />
             <Route path="/eventbrite-vs-golf-tournament-software" element={<SeoArticle content={guides[6]} />} />
             <Route path="/golfstatus-vs-golf-genius" element={<SeoArticle content={guides[7]} />} />
             <Route path="/what-is-a-shotgun-start" element={<SeoArticle content={guides[8]} />} />
             <Route path="/golf-tournament-software-pricing" element={<SeoArticle content={guides[9]} />} />
             <Route path="/eventbrite-for-golf-tournaments" element={<SeoArticle content={guideBySlug["eventbrite-for-golf-tournaments"]} />} />
             <Route path="/golf-tournament-registration-platform" element={<SeoArticle content={guideBySlug["golf-tournament-registration-platform"]} />} />
             <Route path="/best-golf-tournament-management-software" element={<SeoArticle content={guideBySlug["best-golf-tournament-management-software"]} />} />
             <Route path="/online-golf-tournament-registration" element={<SeoArticle content={guideBySlug["online-golf-tournament-registration"]} />} />
             <Route path="/golfstatus-alternatives" element={<SeoArticle content={guideBySlug["golfstatus-alternatives"]} />} />
             <Route path="/golf-genius-alternatives" element={<SeoArticle content={guideBySlug["golf-genius-alternatives"]} />} />
             <Route path="/perfect-golf-event-reviews" element={<SeoArticle content={guideBySlug["perfect-golf-event-reviews"]} />} />
             <Route path="/rsvpify-for-golf-tournaments" element={<SeoArticle content={guideBySlug["rsvpify-for-golf-tournaments"]} />} />
             <Route path="/golf-tournament-pairings-management" element={<SeoArticle content={guideBySlug["golf-tournament-pairings-management"]} />} />
             <Route path="/golf-tournament-handicap-system" element={<SeoArticle content={guideBySlug["golf-tournament-handicap-system"]} />} />
             <Route path="/golf-tournament-sponsor-packages" element={<SeoArticle content={guideBySlug["golf-tournament-sponsor-packages"]} />} />
             <Route path="/golf-tournament-live-scoring" element={<SeoArticle content={guideBySlug["golf-tournament-live-scoring"]} />} />
             <Route path="/golf-tournament-website-builder" element={<SeoArticle content={guideBySlug["golf-tournament-website-builder"]} />} />
             <Route path="/golf-tournament-website-design" element={<SeoArticle content={guideBySlug["golf-tournament-website-design"]} />} />
             <Route path="/branded-golf-event-page" element={<SeoArticle content={guideBySlug["branded-golf-event-page"]} />} />
             <Route path="/golf-tournament-page-customization" element={<SeoArticle content={guideBySlug["golf-tournament-page-customization"]} />} />
              <Route path="/golf-fundraiser-management" element={<GolfFundraiserManagement />} />
            <Route path="/:slug" element={<SlugResolver />} />
            <Route path="*" element={<NotFound />} />

        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

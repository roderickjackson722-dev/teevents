import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
const App = lazy(() => import("@/App"));
const title = "For Golf Courses | TeeVents Enterprise";
const description =
  "TeeVents Enterprise for golf courses: one account for outings, leagues, member events, and championships. A dedicated rep builds every event, live scoring runs on your golfers' phones, and registration money goes straight to your Stripe account. $2,999 a year with 0% platform fee.";
export const Route = createFileRoute("/for-golf-courses")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://www.teevents.golf/for-golf-courses" }],
  }),
  component: () => (
    <ClientOnly fallback={<div className="min-h-screen bg-background" />}>
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <App />
      </Suspense>
    </ClientOnly>
  ),
});

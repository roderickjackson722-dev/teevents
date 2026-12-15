import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EventDetailsForm from "./EventDetailsForm";
const state = vi.hoisted(() => ({ updates: {} as Record<string, unknown>, row: {} as Record<string, unknown> }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({
  select() { return this; }, eq() { return this; },
  maybeSingle: () => Promise.resolve({ data: state.row }),
  update(value: Record<string, unknown>) { state.updates = value; return { eq: () => Promise.resolve({ error: null }) }; },
}) } }));
vi.mock("@/hooks/useDemoMode", () => ({ useDemoMode: () => ({ demoGuard: () => false }) }));
vi.mock("@/components/dashboard/CustomScoringRulesEditor", () => ({ default: () => null }));
vi.mock("@/components/ui/rich-text-editor", () => ({
  sanitizeHtml: (html: string) => html,
  RichTextEditor: ({ value, onChange, placeholder }: { value: string; onChange: (html: string) => void; placeholder: string }) => <textarea aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />,
}));
afterEach(cleanup);
beforeEach(() => { state.updates = {}; state.row = { title: "Club Outing", scoring_format: "stroke_play", description: "Legacy <text>", description_html: null, schedule_info: "8 AM start", schedule_info_html: null }; });
describe("Event Details content saves", () => {
  it("loads legacy content safely and preserves untouched content on other saves", async () => {
    render(<EventDetailsForm tournamentId="event" />);
    await screen.findByRole("button", { name: "Save Event Details" });
    expect(screen.getByRole("textbox", { name: "Event Description" })).toHaveValue("<p>Legacy &lt;text&gt;</p>");
    fireEvent.click(screen.getByRole("button", { name: "Save Event Details" }));
    await waitFor(() => expect(state.updates.title).toBe("Club Outing"));
    expect(state.updates).not.toHaveProperty("description_html");
    expect(state.updates).not.toHaveProperty("schedule_info");
  });
  it("saves edited description and tee times to existing HTML and plain-text columns", async () => {
    render(<EventDetailsForm tournamentId="event" />);
    await screen.findByRole("button", { name: "Save Event Details" });
    fireEvent.change(screen.getByRole("textbox", { name: "Event Description" }), { target: { value: "<p>Corrected event description</p>" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Schedule / Timeline" }), { target: { value: "<p>9 AM tee time</p><p>Noon lunch</p>" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Event Details" }));
    await waitFor(() => expect(state.updates.schedule_info).toBe("9 AM tee time\nNoon lunch"));
    expect(state.updates.description_html).toBe("<p>Corrected event description</p>");
    expect(state.updates.description).toBe("Corrected event description");
  });
  it("never saves an empty minimum-drives value when the requirement is off", async () => {
    state.row = { ...state.row, scoring_format: "scramble_4", min_drives_enabled: false, min_drives_per_player: 0 };
    render(<EventDetailsForm tournamentId="event" />);
    await screen.findByRole("button", { name: "Save Event Details" });
    fireEvent.change(screen.getByRole("textbox", { name: "Schedule / Timeline" }), { target: { value: "<p>7:30 AM warm up</p>" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Event Details" }));
    await waitFor(() => expect(state.updates.schedule_info).toBe("7:30 AM warm up"));
    expect(state.updates.min_drives_per_player).toBe(0);
    expect(state.updates.min_drives_enabled).toBe(false);
  });
});

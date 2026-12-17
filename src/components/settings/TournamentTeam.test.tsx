import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TournamentTeam } from "./TournamentTeam";

const mocks = vi.hoisted(() => ({
  listTeam: vi.fn(),
  updateRole: vi.fn(),
  removeMember: vi.fn(),
  resend: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  useServerFn: (fn: string) => ({
    loadTournaments: async () => ({ tournaments: [{ id: "event-1", title: "Charity Classic" }] }),
    listTeam: mocks.listTeam,
    updateRole: mocks.updateRole,
    removeMember: mocks.removeMember,
    resend: mocks.resend,
    invite: vi.fn(),
  })[fn] || vi.fn(),
}));

vi.mock("@/lib/tournamentTeam.functions", () => ({
  getUserTournaments: "loadTournaments",
  listTournamentTeam: "listTeam",
  inviteTournamentTeamMember: "invite",
  updateTournamentTeamRole: "updateRole",
  removeTournamentTeamMember: "removeMember",
  resendTournamentInvitation: "resend",
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

// Radix Select uses pointer capture, which jsdom does not implement.
Object.assign(window.HTMLElement.prototype, {
  hasPointerCapture: () => false,
  setPointerCapture: () => undefined,
  releasePointerCapture: () => undefined,
  scrollIntoView: () => undefined,
});

describe("TournamentTeam pending invitations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listTeam.mockResolvedValue({
      canManage: true,
      members: [],
      invitations: [{ id: "invite-1", email: "finance@example.com", name: "Finance User", role: "finance", status: "pending" }],
    });
    mocks.updateRole.mockResolvedValue({});
    mocks.removeMember.mockResolvedValue({});
    mocks.resend.mockResolvedValue({ emailSent: false, emailError: "Delivery unavailable" });
  });

  it("edits a pending role, refreshes its secure link, and revokes it", async () => {
    const user = userEvent.setup();
    render(<TournamentTeam initialTournamentId="event-1" />);

    expect(await screen.findByText("Pending invitations")).toBeInTheDocument();
    expect(screen.getByText("Finance", { exact: true })).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: "Role for finance@example.com" }));
    await user.click(await screen.findByRole("option", { name: "Admin" }));
    await waitFor(() => expect(mocks.updateRole).toHaveBeenCalledWith({
      data: { tournamentId: "event-1", kind: "invitation", id: "invite-1", role: "admin", name: "Finance User" },
    }));

    await user.click(screen.getByRole("button", { name: "Resend invitation to finance@example.com" }));
    await waitFor(() => expect(mocks.resend).toHaveBeenCalledWith({ data: { tournamentId: "event-1", invitationId: "invite-1" } }));

    await user.click(screen.getByRole("button", { name: "Cancel invitation to finance@example.com" }));
    await waitFor(() => expect(mocks.removeMember).toHaveBeenCalledWith({
      data: { tournamentId: "event-1", kind: "invitation", id: "invite-1" },
    }));
  });
});

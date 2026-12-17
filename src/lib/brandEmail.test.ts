import { describe, expect, it } from "vitest";
import { BRAND_SENDER_NAME, brandResendPayload, brandSenderName, teeventsEmailHtml } from "./brandEmail";
import { organizerInviteEmailHtml, organizerInviteSubject } from "./tournamentTeam.server";

const ADDRESS = "info@notifications.teevents.golf";
const OLD = `<!DOCTYPE html><html><body style="background:#f4f4f5;padding:40px 20px;"><table width="560"><tr><td style="background:#1a5c38;padding:24px;"><h1 style="margin:0;color:#ffffff;">You're Registered!</h1></td></tr><tr><td style="padding:32px;"><p>Total paid: $400.00</p><a href="https://www.teevents.golf/t/abc?ref=mail" style="display:inline-block;background:#F5A623;color:#1a5c38;padding:12px 28px;">View Tournament Page</a></td></tr></table></body></html>`;

describe("TeeVents email brand styling", () => {
  it("uses the TeeVents Golf Tournament Management sender name and keeps the address", () => {
    expect(brandSenderName(`TeeVents Golf Management <${ADDRESS}>`)).toBe(`${BRAND_SENDER_NAME} <${ADDRESS}>`);
    expect(brandSenderName(`TeeVents Raffle <${ADDRESS}>`)).toBe(`TeeVents Golf Tournament Management <${ADDRESS}>`);
  });

  it("adds the header, footer and tournament name without changing copy, subject or links", () => {
    const sent = brandResendPayload({ from: `TeeVents <${ADDRESS}>`, to: ["a@example.com"], subject: "You're Registered — Spring Classic", html: OLD, brand: { tournament: "Spring Classic" } });
    expect(sent.subject).toBe("You're Registered — Spring Classic");
    expect(sent.to).toEqual(["a@example.com"]);
    expect("brand" in sent).toBe(false);
    expect(sent.html).toContain("You're Registered!");
    expect(sent.html).toContain("Total paid: $400.00");
    expect(sent.html).toContain('href="https://www.teevents.golf/t/abc?ref=mail"');
    expect(sent.html).toContain("Spring Classic");
    expect(sent.html).toContain("TeeVents Golf Tournament Management");
    expect(sent.html).toContain("We build your event site for you and we're with you on event day.");
    expect(sent.html).toContain('href="https://www.teevents.golf"');
  });

  it("turns the primary button TeeVents green with white text", () => {
    const html = teeventsEmailHtml(OLD);
    const button = html.match(/<a[^>]*>View Tournament Page<\/a>/)![0];
    expect(button).toContain("background:#1a5c38");
    expect(button).toContain("color:#ffffff");
    expect(button).toContain("tv-btn");
  });

  it("is applied once, even when an email is branded twice", () => {
    const once = teeventsEmailHtml(OLD);
    expect(teeventsEmailHtml(once)).toBe(once);
  });

  it("leaves course-branded and personal emails exactly as built", () => {
    const course = { from: `"Pine Hills Golf Club" <${ADDRESS}>`, subject: "s", html: OLD };
    expect(brandResendPayload(course)).toEqual(course);
    const personal = { from: `Rod Jackson <${ADDRESS}>`, subject: "s", html: OLD };
    expect(brandResendPayload(personal)).toEqual(personal);
  });

  it("uses the redesigned organizer invite wording", () => {
    expect(organizerInviteSubject("Spring Classic")).toBe("Your Spring Classic dashboard is ready");
    const html = organizerInviteEmailHtml({ name: "Dana Brooks", tournamentTitle: "Spring Classic", buttonUrl: "https://www.teevents.golf/invite/t" });
    expect(html).toContain("Hi Dana,");
    expect(html).toContain("Use the secure link below to create your login and open your organizer dashboard.");
    expect(html).toContain("TeeVents never holds your funds.");
    expect(html).toContain(">Open my dashboard</a>");
    expect(html).toContain('href="https://www.teevents.golf/invite/t"');
    const existing = organizerInviteEmailHtml({ name: "Dana Brooks", tournamentTitle: "Spring Classic", buttonUrl: "https://www.teevents.golf/invite/t", hasAccount: true });
    expect(existing).toContain("Use the secure link below to sign in and open your organizer dashboard.");
    expect(html).toContain("This secure link expires in 7 days and only works for this email address. If you were not expecting this invitation, you can ignore this email.");
  });
});

// Default handover message supplied by TeeVents. The secure login invitation
// remains a separate email so this wording can also be copied into another mail app.

export function organizerHandoverContent({ name, eventName }: { name?: string | null; eventName: string }) {
  const recipient = name?.trim() || "there";
  return {
    subject: `Your ${eventName} page is ready, one final step`,
    message: `Hi ${recipient}, your tournament registration page is built and ready. You will receive a separate email with a secure link to create your dashboard login.

Inside, the only step left is connecting your Stripe account under Money, Payouts. That happens on Stripe's secure website, and your registration money goes directly into your account. TeeVents never holds your funds and never sees your bank information.

If someone else on your team handles payments, tell me their email and I will send them their own secure invite for just the money section.

Questions, call me at 404-781-7140 or email at info@teevents.golf.

Roderick Jackson, TeeVents`,
  };
}

export function organizerHandoverCopyText(subject: string, message: string) {
  return `Subject: ${subject}\n\n${message}`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

export function organizerHandoverEmailHtml(message: string) {
  const paragraphs = message
    .split(/\n{2,}/)
    .map((paragraph) => `<p style="margin:0 0 18px;line-height:1.65;">${escapeHtml(paragraph).replace(/\n/g, "<br/>")}</p>`)
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#f4f4f5;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#374151;"><div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;"><div style="background:#1a5c38;padding:20px 24px;color:#ffffff;font-size:20px;font-weight:700;">Your tournament page is ready</div><div style="padding:24px;font-size:15px;">${paragraphs}</div></div></body></html>`;
}

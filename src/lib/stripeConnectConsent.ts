export const stripeConnectionAcknowledgments = [
  "I understand my bank and card details are entered on Stripe's secure pages, not on TeeVents.",
  "I understand TeeVents never sees or stores my full bank account or card numbers.",
  "I understand TeeVents cannot withdraw money from my account or move my funds.",
  "I understand registration payments go directly into my Stripe account, and Stripe deposits them to my bank.",
  "I understand TeeVents never holds my event's money.",
] as const;

export function hasStripeConnectionConsent(acknowledgments: readonly boolean[]) {
  return acknowledgments.length === 5 && acknowledgments.every(value => value === true);
}

/**
 * Payout history gets a "Stripe account verified" entry when the organizer
 * returns from Stripe, or when a background re-check finds the account newly
 * active. A background re-check of an account already known active (or not
 * loaded yet) records nothing, so real history is never crowded out.
 */
export function shouldRecordStripeVerified(announce: boolean, knownStatus: string | null) {
  if (announce) return true;
  return knownStatus !== null && knownStatus !== "active";
}

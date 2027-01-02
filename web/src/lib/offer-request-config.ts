/**
 * CONFIG: notification email for new Pro / Quiz Night requests.
 *
 * Leave this empty until a public inbox exists.
 * Set OFFER_REQUEST_NOTIFY_EMAIL on the server when Dan is ready to receive mail.
 * The site stores requests either way. It does not send email until a mail
 * provider is connected in `notifyOfferRequest` below.
 */
export const OFFER_REQUEST_NOTIFY_EMAIL = (process.env.OFFER_REQUEST_NOTIFY_EMAIL ?? "").trim();

export function offerRequestNotifyEmail(): string | null {
  return OFFER_REQUEST_NOTIFY_EMAIL || null;
}

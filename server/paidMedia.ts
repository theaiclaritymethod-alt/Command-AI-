/**
 * Paid image and video models stay off until ALLOW_PAID_MEDIA=true is set in
 * the server's secrets. This keeps testing on free services only.
 */
export function paidMediaBlockReason(): string | null {
  if (process.env.ALLOW_PAID_MEDIA?.trim().toLowerCase() === 'true') return null;
  return 'This needs a billing-enabled (paid) Google model, and paid media is switched off. Add ALLOW_PAID_MEDIA=true to your secrets when you want to use it.';
}

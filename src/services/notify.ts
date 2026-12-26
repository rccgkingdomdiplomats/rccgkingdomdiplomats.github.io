/**
 * Sends a public form to the church's inboxes through FormSubmit (https://formsubmit.co).
 * FormSubmit forwards the message to the church mailbox and copies the backup admin.
 * No secret is involved; both addresses are public inboxes that already receive these messages.
 * The first submission to a new address triggers a one-time FormSubmit activation email.
 */
export const CHURCH_INBOX = 'rccgkingdomdiplomats@gmail.com';
export const BACKUP_INBOX = 'babatundeawoyemi91@gmail.com';

export async function emailChurch(subject: string, fields: Record<string, unknown>, replyTo?: string): Promise<void> {
  const body: Record<string, string> = { _subject: subject, _cc: BACKUP_INBOX, _template: 'table', _captcha: 'false' };
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined || v === null || v === '') continue;
    body[k] = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
  }
  if (replyTo) body._replyto = replyTo;
  const res = await fetch(`https://formsubmit.co/ajax/${CHURCH_INBOX}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { success?: string | boolean; message?: string };
  if (!res.ok || String(data.success) === 'false') throw new Error(data.message || 'The message could not be sent. Please try again or call the church office.');
}

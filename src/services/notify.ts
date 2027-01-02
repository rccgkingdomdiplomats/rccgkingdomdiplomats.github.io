/**
 * Sends a public form to the church mailbox through Web3Forms (https://web3forms.com).
 * The access key decides which inbox receives it and is public by design.
 */
const WEB3FORMS_KEY = '9433d282-a84d-4f71-9c51-5403131e996a';

export async function emailChurch(subject: string, fields: Record<string, unknown>, replyTo?: string): Promise<void> {
  const body: Record<string, string> = { access_key: WEB3FORMS_KEY, subject };
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined || v === null || v === '') continue;
    body[k] = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
  }
  if (replyTo) body.replyto = replyTo;
  const res = await fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { success?: boolean };
  if (!res.ok || data.success !== true) throw new Error('The message could not be sent. Please try again or call the church office.');
}

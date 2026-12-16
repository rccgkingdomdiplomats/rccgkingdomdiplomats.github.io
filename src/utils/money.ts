/** Money is stored as integer kobo. Parsing works on the text so no floating-point rounding occurs. */
export function parseMoney(input: string): number | null {
  const s = input.replace(/[,\s₦]/g, '');
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(s);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function formatMoney(minor: number, currency = 'NGN'): string {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(minor / 100);
}

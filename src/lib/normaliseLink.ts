// Accepts "instagram.com/name" as well as full links. Returns '' for blank,
// null for anything that is not an ordinary web address.
export function normaliseLink(value: string): string | null {
  if (!value) return '';
  if (value.length > 300 || /\s/.test(value)) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.username || url.password || !url.hostname.includes('.')) return null;
    return url.href;
  } catch {
    return null;
  }
}

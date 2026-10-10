const SUBDOMAIN_REGEX = /^(?:https?:\/\/)?(?:[^\/]+\.)?([^.\/\s]+\.[^\/\s]+)/i;

export function getCookieUrlFromDomain(url: string): string {
  const match = url.match(SUBDOMAIN_REGEX);
  if (!match) return url;
  return `.${match[1]}`;
}

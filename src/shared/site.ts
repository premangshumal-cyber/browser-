export const containers = ['Default', 'Personal', 'Work', 'Study'] as const;
export type Container = (typeof containers)[number];
export function isContainer(name: unknown): name is Container {
  return containers.some((c) => c === name);
}
export function cleanLink(raw: string): string {
  const u = new URL(raw);
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password)
    throw new Error('Select a web address.');
  const hash = raw.indexOf('#'),
    end = hash < 0 ? raw.length : hash,
    start = raw.indexOf('?');
  if (start < 0 || start >= end) return raw;
  const pairs = raw.slice(start + 1, end).split('&');
  const keys = pairs.map((part) => {
    try {
      return decodeURIComponent(part.split('=', 1)[0]).toLowerCase();
    } catch {
      return '';
    }
  });
  if (
    keys.some((k) =>
      /^(?:x-amz-|x-goog-|oauth_|signature$|sig$|token$|access_token$|samlrequest$|samlresponse$)/.test(
        k,
      ),
    )
  )
    return raw;
  const kept = pairs.filter(
    (_, i) => !/^(?:utm_[a-z0-9_]+|gclid|dclid|msclkid|fbclid|mc_cid|mc_eid)$/.test(keys[i]),
  );
  return kept.length === pairs.length
    ? raw
    : raw.slice(0, start) + (kept.length ? '?' + kept.join('&') : '') + raw.slice(end);
}

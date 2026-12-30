import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const BLOCKED_HOST_SUFFIXES = [
  '.localhost',
  '.local',
  '.localdomain',
  '.internal',
  '.home.arpa',
];

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
]);

function parseIPv4(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((part) => {
    if (!/^\d{1,3}$/.test(part)) return NaN;
    return Number(part);
  });
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums as [number, number, number, number];
}

function isPrivateIPv4(ip: string): boolean {
  const parsed = parseIPv4(ip);
  if (!parsed) return true;
  const [a, b, c] = parsed;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // private
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / docs
  if (a === 192 && b === 88 && c === 99) return true; // 6to4 relay
  if (a === 192 && b === 168) return true; // private
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // docs
  if (a === 203 && b === 0 && c === 113) return true; // docs
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

function parseIPv6(ip: string): number[] | null {
  let address = ip.toLowerCase();
  const zone = address.indexOf('%');
  if (zone >= 0) address = address.slice(0, zone);

  // Convert embedded dotted IPv4 (for example ::ffff:127.0.0.1) to two groups.
  if (address.includes('.')) {
    const lastColon = address.lastIndexOf(':');
    if (lastColon < 0) return null;
    const v4 = parseIPv4(address.slice(lastColon + 1));
    if (!v4) return null;
    const high = ((v4[0] << 8) | v4[1]).toString(16);
    const low = ((v4[2] << 8) | v4[3]).toString(16);
    address = `${address.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const halves = address.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 && missing !== 0) return null;
  if (halves.length === 2 && missing < 0) return null;

  const rawGroups = [
    ...head,
    ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => '0'),
    ...tail,
  ];
  if (rawGroups.length !== 8) return null;

  const groups: number[] = [];
  for (const group of rawGroups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    groups.push(parseInt(group, 16));
  }
  return groups;
}

function isPrivateIPv6(ip: string): boolean {
  const groups = parseIPv6(ip);
  if (!groups) return true;
  const zeroPrefix = groups.slice(0, 5).every((g) => g === 0);
  if (groups.every((g) => g === 0)) return true; // ::
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true; // ::1
  if ((groups[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((groups[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((groups[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return true; // docs
  // IPv4-mapped (::ffff:a.b.c.d) or IPv4-compatible (::a.b.c.d)
  if (zeroPrefix && (groups[5] === 0xffff || groups[5] === 0)) {
    const a = groups[6] >> 8;
    const b = groups[6] & 0xff;
    const c = groups[7] >> 8;
    const d = groups[7] & 0xff;
    if (isPrivateIPv4(`${a}.${b}.${c}.${d}`)) return true;
  }
  return false;
}

export function isPrivateAddress(address: string): boolean {
  const ip = address.trim().replace(/^\[|\]$/g, '');
  const family = isIP(ip);
  if (family === 4) return isPrivateIPv4(ip);
  if (family === 6) return isPrivateIPv6(ip);
  return true;
}

export function normalizeArticleUrl(input: string): URL {
  let raw = String(input ?? '').trim();
  if (!raw) throw new Error('Enter a URL to clip.');
  if (raw.startsWith('<') && raw.endsWith('>')) raw = raw.slice(1, -1).trim();

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    if (/^(mailto|javascript|data|file|ftp|tel|blob):/i.test(raw)) {
      throw new Error('Only http:// and https:// links can be clipped.');
    }
    raw = `https://${raw}`;
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('That does not look like a valid URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http:// and https:// links can be clipped.');
  }
  if (url.username || url.password) {
    throw new Error('Links containing embedded credentials are not supported.');
  }
  url.hash = '';
  return url;
}

/**
 * Reject localhost, private networks, link-local and other non-public targets.
 * The runtime must not become a proxy for private services or cloud metadata.
 */
export async function assertPublicArticleUrl(url: URL): Promise<void> {
  const hostname = url.hostname
    .replace(/^\[|\]$/g, '')
    .toLowerCase()
    .replace(/\.$/, '');
  if (!hostname) throw new Error('The URL has no hostname.');

  if (
    BLOCKED_HOSTS.has(hostname) ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new Error('Only public web links can be clipped.');
  }

  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new Error('Only public web links can be clipped (private addresses are blocked).');
    }
    return;
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error(`Could not resolve host: ${hostname}`);
  }
  if (!addresses.length) {
    throw new Error(`Could not resolve host: ${hostname}`);
  }
  if (addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new Error('Only public web links can be clipped (private addresses are blocked).');
  }
}

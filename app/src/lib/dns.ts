// Domain-control check for company verification: the company publishes a DNS
// TXT record that binds its domain to its dvdnd registration and wallet, and
// the server looks it up over DNS-over-HTTPS.

const RESOLVERS = ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"];
const TXT = 16;

/** The TXT record value a company must publish. */
export function expectedRecord(companyId: number, owner: string) {
  return `dvdnd-verify=${companyId}:${owner}`;
}

/** Hostname from whatever the company typed as its website, or null if it isn't a public domain. */
export function normalizeDomain(input: string | undefined | null): string | null {
  if (!input) return null;
  let host = input.trim().toLowerCase();
  host = host.replace(/^[a-z]+:\/\//, "").replace(/[/?#].*$/, "").replace(/:\d+$/, "").replace(/\.$/, "");
  host = host.replace(/^www\./, "");
  const label = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
  if (!new RegExp(`^(?:${label}\\.)+[a-z]{2,63}$`).test(host)) return null;
  return host;
}

/** Names checked, most specific first. */
export function recordNames(domain: string) {
  return [`_dvdnd.${domain}`, domain];
}

/** TXT strings for `name`. A record split into several quoted chunks is joined. */
export async function lookupTxt(name: string, fetchFn: typeof fetch = fetch): Promise<string[]> {
  let lastError: unknown;
  for (const resolver of RESOLVERS) {
    try {
      const res = await fetchFn(`${resolver}?name=${encodeURIComponent(name)}&type=TXT`, {
        headers: { accept: "application/dns-json" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`${resolver} answered ${res.status}`);
      const body = (await res.json()) as { Status: number; Answer?: { type: number; data: string }[] };
      // Status 3 is NXDOMAIN: the name doesn't exist, so there are no records.
      if (body.Status !== 0 && body.Status !== 3) throw new Error(`DNS status ${body.Status}`);
      return (body.Answer ?? []).filter((a) => a.type === TXT).map((a) => joinTxt(a.data));
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error(`Couldn't look up DNS records for ${name}: ${String(lastError)}`);
}

function joinTxt(data: string) {
  const chunks = data.match(/"((?:[^"\\]|\\.)*)"/g);
  return chunks ? chunks.map((c) => c.slice(1, -1).replace(/\\(.)/g, "$1")).join("") : data;
}

export type DomainCheck = {
  domain: string;
  expected: string;
  verified: boolean;
  /** Where the record was found, when verified. */
  foundAt?: string;
  /** dvdnd-verify records seen, to help debug a typo. */
  seen: string[];
  /** All observed TXT values grouped by queried hostname, to surface typos/propagation state. */
  observedByName?: Record<string, string[]>;
};

export type DnsProviderId = "cloudflare" | "ovh" | "namecheap" | "route53" | "generic";

export type DnsProviderTemplate = {
  id: DnsProviderId;
  label: string;
  hostFieldLabel: string;
  hostValue: string;
  apexHostValue: string;
  type: "TXT";
  value: string;
  note: string;
};

/** Copy-paste DNS TXT templates tailored to common European and global DNS providers. */
export function dnsProviderTemplates(domain: string, value: string): DnsProviderTemplate[] {
  return [
    {
      id: "cloudflare",
      label: "Cloudflare",
      hostFieldLabel: "Name",
      hostValue: "_dvdnd",
      apexHostValue: "@",
      type: "TXT",
      value,
      note: `Cloudflare appends .${domain} automatically. Paste the value without surrounding quotes.`,
    },
    {
      id: "ovh",
      label: "OVH",
      hostFieldLabel: "Sub-domain",
      hostValue: "_dvdnd",
      apexHostValue: "(leave blank)",
      type: "TXT",
      value,
      note: `In OVHcloud DNS Zone, set Sub-domain to _dvdnd (or leave blank for ${domain}) and paste the value unquoted.`,
    },
    {
      id: "namecheap",
      label: "Namecheap",
      hostFieldLabel: "Host",
      hostValue: "_dvdnd",
      apexHostValue: "@",
      type: "TXT",
      value,
      note: "In Advanced DNS, add a TXT Record with Host _dvdnd (or @ for the root domain) and TTL Automatic.",
    },
    {
      id: "route53",
      label: "Route53",
      hostFieldLabel: "Record name",
      hostValue: `_dvdnd.${domain}`,
      apexHostValue: domain,
      type: "TXT",
      value: `"${value}"`,
      note: "Amazon Route53 requires double quotes around TXT record values (included above).",
    },
    {
      id: "generic",
      label: "Generic",
      hostFieldLabel: "Host / Name",
      hostValue: "_dvdnd",
      apexHostValue: `@ (${domain})`,
      type: "TXT",
      value,
      note: `If your provider expects a fully qualified name, use _dvdnd.${domain} (or ${domain} at the apex).`,
    },
  ];
}

export type DnsDiagnosticSummary = {
  status: "verified" | "mismatch" | "missing";
  headline: string;
  observed: string[];
  hint: string | null;
};

/** Formats live observed-vs-expected TXT diagnostics so typos and propagation delays are obvious. */
export function formatDnsDiagnostics(
  check: Pick<DomainCheck, "domain" | "expected" | "verified" | "foundAt" | "seen" | "observedByName">,
): DnsDiagnosticSummary {
  const observedEntries: string[] = [];
  if (check.observedByName) {
    for (const [name, records] of Object.entries(check.observedByName)) {
      for (const rec of records) {
        observedEntries.push(`${name}: ${rec}`);
      }
    }
  }
  const observed = observedEntries.length > 0 ? observedEntries : [...check.seen];

  if (check.verified) {
    return {
      status: "verified",
      headline: `Verified on ${check.foundAt ?? `_dvdnd.${check.domain}`}`,
      observed,
      hint: null,
    };
  }

  const normalizedExpected = check.expected.trim();
  const hasQuotedMatch = observed.some((entry) => {
    const idx = entry.indexOf(": ");
    const val = (idx >= 0 ? entry.slice(idx + 2) : entry).trim();
    return val.replace(/^["']+|["']+$/g, "") === normalizedExpected && val !== normalizedExpected;
  });

  if (hasQuotedMatch) {
    return {
      status: "mismatch",
      headline: "Record found with extra quotes",
      observed,
      hint: "Remove literal quotation marks from the TXT value in your DNS provider.",
    };
  }

  const dvdndEntries = observed.filter((entry) => /dvdnd-verify=/i.test(entry));
  if (dvdndEntries.length > 0) {
    return {
      status: "mismatch",
      headline: "Found a different dvdnd-verify TXT record",
      observed: dvdndEntries,
      hint: "Update or replace the stale TXT record so it matches the exact expected value below.",
    };
  }

  if (observed.length > 0) {
    return {
      status: "missing",
      headline: `No dvdnd-verify record found yet (${observed.length} other TXT record${observed.length === 1 ? "" : "s"} observed)`,
      observed,
      hint: `Confirm the record is published on _dvdnd.${check.domain} (or ${check.domain}) and wait a few minutes for DNS propagation.`,
    };
  }

  return {
    status: "missing",
    headline: `No TXT records observed yet on _dvdnd.${check.domain} or ${check.domain}`,
    observed: [],
    hint: "New DNS records typically propagate within 1–5 minutes (occasionally longer depending on TTL).",
  };
}

export async function checkDomain(
  domain: string,
  companyId: number,
  owner: string,
  fetchFn: typeof fetch = fetch,
): Promise<DomainCheck> {
  const expected = expectedRecord(companyId, owner);
  const seen: string[] = [];
  const observedByName: Record<string, string[]> = {};
  for (const name of recordNames(domain)) {
    const records = await lookupTxt(name, fetchFn);
    observedByName[name] = records;
    if (records.some((r) => r.trim() === expected)) {
      return { domain, expected, verified: true, foundAt: name, seen, observedByName };
    }
    seen.push(...records.filter((r) => r.startsWith("dvdnd-verify=")).map((r) => `${name}: ${r}`));
  }
  return { domain, expected, verified: false, seen, observedByName };
}

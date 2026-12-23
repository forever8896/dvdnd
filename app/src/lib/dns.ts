// Domain-control check for company verification: the company publishes a DNS
// TXT record that binds its domain to its dvdnd registration and wallet, and
// the server looks it up over DNS-over-HTTPS.

const RESOLVERS = ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"];
const TXT = 16;

/** DNS provider configurations for copy-paste helpers */
export type DNSProvider = "cloudflare" | "ovh" | "namecheap" | "route53" | "generic";

export interface DNSProviderConfig {
  name: string;
  hostFormat: "apex" | "subdomain" | "fqdn";
  hostExample: (_domain: string) => string;
  valueFormat: "plain" | "quoted";
  notes?: string;
}

export const DNS_PROVIDERS: Record<DNSProvider, DNSProviderConfig> = {
  cloudflare: {
    name: "Cloudflare",
    hostFormat: "subdomain",
    hostExample: (_domain) => "_dvdnd",
    valueFormat: "plain",
    notes: "In DNS > Records, use _dvdnd as Name (or @ for apex)",
  },
  ovh: {
    name: "OVH",
    hostFormat: "subdomain",
    hostExample: (_domain) => "_dvdnd",
    valueFormat: "plain",
    notes: "In DNS Zone, use _dvdnd as Subdomain (leave empty for apex)",
  },
  namecheap: {
    name: "Namecheap",
    hostFormat: "subdomain",
    hostExample: (_domain) => "_dvdnd",
    valueFormat: "plain",
    notes: "In Advanced DNS, use _dvdnd as Host (or @ for apex)",
  },
  route53: {
    name: "AWS Route 53",
    hostFormat: "fqdn",
    hostExample: (domain) => `_dvdnd.${domain}.`,
    valueFormat: "quoted",
    notes: "Use FQDN with trailing dot. Value should be in quotes.",
  },
  generic: {
    name: "Other Provider",
    hostFormat: "subdomain",
    hostExample: (_domain) => "_dvdnd",
    valueFormat: "plain",
    notes: "Most providers: use _dvdnd or @ for apex. Some require FQDN with trailing dot.",
  },
};

export interface DNSInstructions {
  provider: DNSProvider;
  host: string;
  type: "TXT";
  value: string;
  config: DNSProviderConfig;
}

/** Generate DNS instructions for a specific provider */
export function getDNSInstructions(
  domain: string,
  companyId: number,
  owner: string,
  provider: DNSProvider = "generic"
): DNSInstructions {
  const config = DNS_PROVIDERS[provider];
  const value = expectedRecord(companyId, owner);
  
  let host: string;
  if (config.hostFormat === "fqdn") {
    host = `_dvdnd.${domain}.`;
  } else {
    host = "_dvdnd";
  }
  
  const formattedValue = config.valueFormat === "quoted" ? `"${value}"` : value;
  
  return {
    provider,
    host,
    type: "TXT",
    value: formattedValue,
    config,
  };
}

/** Format observed records for comparison display */
export function formatObservedRecords(check: { verified: boolean; foundAt?: string; seen: string[] }): {
  status: "verified" | "wrong-record" | "not-found";
  message: string;
  details?: string[];
} {
  if (check.verified) {
    return {
      status: "verified",
      message: `Record found on ${check.foundAt}`,
    };
  }
  
  if (check.seen.length > 0) {
    return {
      status: "wrong-record",
      message: "Found different dvdnd-verify record(s)",
      details: check.seen,
    };
  }
  
  return {
    status: "not-found",
    message: "No dvdnd-verify record found yet",
  };
}

/** Parse and normalize TXT record for comparison (strips quotes, trims whitespace) */
export function normalizeTxtRecord(record: string): string {
  return record.trim().replace(/^["']|["']$/g, "");
}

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
};

export async function checkDomain(
  domain: string,
  companyId: number,
  owner: string,
  fetchFn: typeof fetch = fetch,
): Promise<DomainCheck> {
  const expected = expectedRecord(companyId, owner);
  const seen: string[] = [];
  for (const name of recordNames(domain)) {
    const records = await lookupTxt(name, fetchFn);
    if (records.some((r) => r.trim() === expected)) return { domain, expected, verified: true, foundAt: name, seen };
    seen.push(...records.filter((r) => r.startsWith("dvdnd-verify=")).map((r) => `${name}: ${r}`));
  }
  return { domain, expected, verified: false, seen };
}

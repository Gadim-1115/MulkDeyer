import "server-only";
import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";

export type SafeFetchStatus =
  | "OK"
  | "BLOCKED"
  | "TIMEOUT"
  | "SSRF_BLOCKED"
  | "INVALID";

export interface SafeFetchHtmlResult {
  status: SafeFetchStatus;
  html?: string;
  finalUrl?: string;
  httpStatus?: number;
  errorAz?: string;
}

export interface SafeFetchImageResult {
  ok: boolean;
  buffer?: Buffer;
  mimeType?: string;
  errorAz?: string;
}

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 8_000;
const MAX_HTML_BYTES = 3 * 1024 * 1024; // 3 MB
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;

const ALLOWED_HTML_MIMES = new Set(["text/html", "application/xhtml+xml"]);
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "0.0.0.0",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
  "169.254.169.254",
]);

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".");
  if (parts.length !== 4) return true;
  const octets = parts.map((p) => Number(p));
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
    return true;
  }

  const [a, b, c] = octets;

  // 0.0.0.0/8 ("this" network)
  if (a === 0) return true;
  // 10.0.0.0/8 (private)
  if (a === 10) return true;
  // 100.64.0.0/10 (CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 0) return true;
  // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0 && c === 2) return true;
  // 192.88.99.0/24 (6to4 relay anycast)
  if (a === 192 && b === 88 && c === 99) return true;
  // 192.168.0.0/16 (private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 198.51.100.0/24 (TEST-NET-2)
  if (a === 198 && b === 51 && c === 100) return true;
  // 203.0.113.0/24 (TEST-NET-3)
  if (a === 203 && b === 0 && c === 113) return true;
  // 224.0.0.0/4 (multicast) and 240.0.0.0/4 (reserved / broadcast)
  if (a >= 224) return true;

  return false;
}

function parseIpv6Words(ip: string): number[] | null {
  let addr = ip.toLowerCase();

  // Handle embedded IPv4 dotted-quad suffix (e.g. ::ffff:127.0.0.1)
  const lastColon = addr.lastIndexOf(":");
  if (lastColon !== -1 && addr.slice(lastColon + 1).includes(".")) {
    const ipv4Part = addr.slice(lastColon + 1);
    if (net.isIP(ipv4Part) !== 4) return null;
    const octets = ipv4Part.split(".").map(Number);
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    addr = `${addr.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const dblParts = addr.split("::");
  if (dblParts.length > 2) return null;

  const left = dblParts[0] ? dblParts[0].split(":").filter(Boolean) : [];
  const right =
    dblParts.length === 2 && dblParts[1]
      ? dblParts[1].split(":").filter(Boolean)
      : [];

  if (dblParts.length === 1 && left.length !== 8) return null;
  const missing = 8 - (left.length + right.length);
  if (dblParts.length === 2 && missing < 1) return null;

  const fullHex =
    dblParts.length === 2
      ? [...left, ...Array<string>(missing).fill("0"), ...right]
      : left;

  if (fullHex.length !== 8) return null;

  const words: number[] = [];
  for (const h of fullHex) {
    if (!/^[0-9a-f]{1,4}$/i.test(h)) return null;
    words.push(parseInt(h, 16));
  }
  return words;
}

function wordsToIpv4(hi: number, lo: number): string {
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

function isBlockedIpv6(ip: string): boolean {
  const words = parseIpv6Words(ip);
  if (!words) return true; // Fail closed

  const allZeroPrefix6 =
    words[0] === 0 &&
    words[1] === 0 &&
    words[2] === 0 &&
    words[3] === 0 &&
    words[4] === 0;

  // ::/128 (unspecified) and ::1/128 (loopback)
  if (allZeroPrefix6 && words[5] === 0 && words[6] === 0 && (words[7] === 0 || words[7] === 1)) {
    return true;
  }

  // ::ffff:0:0/96 (IPv4-mapped IPv6)
  if (allZeroPrefix6 && words[5] === 0xffff) {
    return isBlockedIpv4(wordsToIpv4(words[6], words[7]));
  }

  // ::/96 (IPv4-compatible IPv6)
  if (allZeroPrefix6 && words[5] === 0) {
    return isBlockedIpv4(wordsToIpv4(words[6], words[7]));
  }

  // 64:ff9b::/96 (NAT64 well-known)
  if (
    words[0] === 0x0064 &&
    words[1] === 0xff9b &&
    words[2] === 0 &&
    words[3] === 0 &&
    words[4] === 0 &&
    words[5] === 0
  ) {
    return isBlockedIpv4(wordsToIpv4(words[6], words[7]));
  }

  // 64:ff9b:1::/48 (NAT64 local-use)
  if (words[0] === 0x0064 && words[1] === 0xff9b && words[2] === 0x0001) {
    return true;
  }

  // 100::/64 (discard prefix)
  if (
    words[0] === 0x0100 &&
    words[1] === 0 &&
    words[2] === 0 &&
    words[3] === 0
  ) {
    return true;
  }

  // 2001::/32 (Teredo) & 2001:db8::/32 (documentation)
  if (words[0] === 0x2001 && (words[1] === 0x0000 || words[1] === 0x0db8)) {
    return true;
  }

  // 2002::/16 (6to4 — check embedded IPv4)
  if (words[0] === 0x2002) {
    if (isBlockedIpv4(wordsToIpv4(words[1], words[2]))) {
      return true;
    }
  }

  // fc00::/7 (Unique Local Address)
  if ((words[0] & 0xfe00) === 0xfc00) return true;
  // fe80::/10 (Link-local)
  if ((words[0] & 0xffc0) === 0xfe80) return true;
  // fec0::/10 (Deprecated site-local)
  if ((words[0] & 0xffc0) === 0xfec0) return true;
  // ff00::/8 (Multicast)
  if ((words[0] & 0xff00) === 0xff00) return true;

  return false;
}

export function isBlockedIp(rawIp: string): boolean {
  if (typeof rawIp !== "string") return true;
  const trimmed = rawIp.trim().replace(/^\[|\]$/g, "").toLowerCase();
  if (!trimmed || trimmed.includes("%")) return true;

  const version = net.isIP(trimmed);
  if (version === 4) return isBlockedIpv4(trimmed);
  if (version === 6) return isBlockedIpv6(trimmed);
  return true;
}

function getAllowedE2eFixturePort(url: URL, rawTrimmed: string): number | null {
  if (process.env.NODE_ENV === "production") return null;
  const rawPort = process.env.E2E_FIXTURE_PORT?.trim() ?? "";
  if (!/^\d+$/.test(rawPort)) return null;

  const port = Number(rawPort);
  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    port === 80 ||
    port === 443 ||
    port === 3000 ||
    port === 8080
  ) {
    return null;
  }

  if (
    url.protocol === "http:" &&
    url.hostname === "127.0.0.1" &&
    Number(url.port) === port
  ) {
    const literalAuthorityRegex = new RegExp(`^http://127\\.0\\.0\\.1:${port}(?:[/?#]|$)`, "i");
    if (literalAuthorityRegex.test(rawTrimmed)) {
      return port;
    }
  }

  return null;
}

interface PinnedTarget {
  url: URL;
  address: string;
  family: 4 | 6;
  servername?: string;
}

type ValidateTargetResult =
  | { ok: true; target: PinnedTarget }
  | { ok: false; status: SafeFetchStatus; errorAz: string };

async function validateAndPinTarget(
  rawUrl: string,
  deadlineAt: number,
): Promise<ValidateTargetResult> {
  if (typeof rawUrl !== "string") {
    return { ok: false, status: "INVALID", errorAz: "Düzgün URL daxil edin" };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || CONTROL_CHARS_REGEX.test(trimmed)) {
    return { ok: false, status: "INVALID", errorAz: "Düzgün URL daxil edin" };
  }

  if (/^https?:\/\/[^/?#]*@/i.test(trimmed)) {
    return {
      ok: false,
      status: "SSRF_BLOCKED",
      errorAz: "Təhlükəsizlik səbəbindən istifadəçi adı/parol olan keçidlərə icazə verilmir",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, status: "INVALID", errorAz: "Düzgün URL formatı daxil edin" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      ok: false,
      status: "SSRF_BLOCKED",
      errorAz: "Yalnız HTTP və HTTPS keçidlərinə icazə verilir",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      status: "SSRF_BLOCKED",
      errorAz: "Təhlükəsizlik səbəbindən istifadəçi adı/parol olan keçidlərə icazə verilmir",
    };
  }

  if (!parsed.hostname) {
    return { ok: false, status: "INVALID", errorAz: "Düzgün URL formatı daxil edin" };
  }

  const e2ePort = getAllowedE2eFixturePort(parsed, trimmed);
  if (e2ePort !== null) {
    return {
      ok: true,
      target: {
        url: parsed,
        address: "127.0.0.1",
        family: 4,
      },
    };
  }

  const effectivePort = parsed.port
    ? Number(parsed.port)
    : parsed.protocol === "https:"
      ? 443
      : 80;

  if (
    !(
      (parsed.protocol === "http:" && effectivePort === 80) ||
      (parsed.protocol === "https:" && effectivePort === 443)
    )
  ) {
    return {
      ok: false,
      status: "SSRF_BLOCKED",
      errorAz: "Təhlükəsizlik səbəbindən yalnız standart 80 və 443 portlarına icazə verilir",
    };
  }

  const cleanHost = parsed.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "")
    .toLowerCase();

  if (!cleanHost) {
    return { ok: false, status: "INVALID", errorAz: "Düzgün domen adı daxil edin" };
  }

  if (cleanHost.includes("%")) {
    return {
      ok: false,
      status: "SSRF_BLOCKED",
      errorAz: "Təhlükəsizlik səbəbindən bu ünvana müraciət bloklandı",
    };
  }

  if (
    BLOCKED_HOSTNAMES.has(cleanHost) ||
    cleanHost.endsWith(".localhost") ||
    cleanHost.endsWith(".local") ||
    cleanHost.endsWith(".internal") ||
    cleanHost.endsWith(".arpa")
  ) {
    return {
      ok: false,
      status: "SSRF_BLOCKED",
      errorAz: "Daxili şəbəkə və ya məhdudlaşdırılmış ünvana müraciət təhlükəsizlik səbəbindən bloklandı",
    };
  }

  const directIpVersion = net.isIP(cleanHost);
  if (directIpVersion !== 0) {
    if (isBlockedIp(cleanHost)) {
      return {
        ok: false,
        status: "SSRF_BLOCKED",
        errorAz: "Daxili və ya qadağan edilmiş IP ünvanına müraciət təhlükəsizlik səbəbindən bloklandı",
      };
    }
    return {
      ok: true,
      target: {
        url: parsed,
        address: cleanHost,
        family: directIpVersion as 4 | 6,
      },
    };
  }

  const remainingMs = deadlineAt - Date.now();
  if (remainingMs <= 0) {
    return {
      ok: false,
      status: "TIMEOUT",
      errorAz: "Elan səhifəsinə qoşulma vaxtı bitdi (maksimum 8 saniyə).",
    };
  }

  let timer: NodeJS.Timeout | null = null;
  try {
    const records = await Promise.race([
      dns.lookup(cleanHost, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("DNS_TIMEOUT")), remainingMs);
      }),
    ]);

    if (!Array.isArray(records) || records.length === 0) {
      return {
        ok: false,
        status: "INVALID",
        errorAz: "Domen üzrə IP ünvanı tapılmadı",
      };
    }

    if (records.some((r) => isBlockedIp(r.address))) {
      return {
        ok: false,
        status: "SSRF_BLOCKED",
        errorAz: "Domen daxili və ya qadağan edilmiş IP ünvanına yönləndiyi üçün bloklandı",
      };
    }

    const chosen = records.find((r) => r.family === 4) ?? records[0];
    return {
      ok: true,
      target: {
        url: parsed,
        address: chosen.address,
        family: chosen.family === 6 ? 6 : 4,
        servername: cleanHost,
      },
    };
  } catch (err) {
    if (err instanceof Error && err.message === "DNS_TIMEOUT") {
      return {
        ok: false,
        status: "TIMEOUT",
        errorAz: "Elan səhifəsinə qoşulma vaxtı bitdi (maksimum 8 saniyə).",
      };
    }
    return {
      ok: false,
      status: "INVALID",
      errorAz: "Domen ünvanı həll edilə bilmədi. Zəhmət olmasa linki yoxlayın.",
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

interface RawResponseOutcome {
  kind: "response" | "redirect" | "error";
  httpStatus?: number;
  contentType?: string;
  body?: Buffer;
  location?: string;
  headers?: http.IncomingHttpHeaders;
  errorStatus?: SafeFetchStatus;
  errorAz?: string;
}

function executePinnedRequest(
  target: PinnedTarget,
  acceptHeader: string,
  allowedMimes: Set<string>,
  maxBytes: number,
  deadlineAt: number,
  mode: "html" | "image",
): Promise<RawResponseOutcome> {
  return new Promise((resolve) => {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs <= 0) {
      resolve({
        kind: "error",
        errorStatus: "TIMEOUT",
        errorAz: "Elan səhifəsindən cavab gözləmə müddəti bitdi (8 saniyə).",
      });
      return;
    }

    const controller = new AbortController();
    let settled = false;
    let abortReason: "TIMEOUT" | "SIZE_LIMIT" | null = null;

    const finish = (outcome: RawResponseOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      resolve(outcome);
    };

    const timeoutTimer = setTimeout(() => {
      abortReason = "TIMEOUT";
      controller.abort(new Error("TIMEOUT"));
    }, remainingMs);

    const isHttps = target.url.protocol === "https:";
    const transport = isHttps ? https : http;

    const pinnedLookup: NonNullable<http.RequestOptions["lookup"]> = (
      _hostname,
      opts,
      cb,
    ) => {
      const wantsAll =
        typeof opts === "object" && opts !== null && opts.all === true;
      if (wantsAll) {
        (
          cb as (
            err: NodeJS.ErrnoException | null,
            addresses: Array<{ address: string; family: number }>,
          ) => void
        )(null, [{ address: target.address, family: target.family }]);
      } else {
        (
          cb as (
            err: NodeJS.ErrnoException | null,
            address: string,
            family: number,
          ) => void
        )(null, target.address, target.family);
      }
    };

    const reqOptions: https.RequestOptions = {
      method: "GET",
      agent: false,
      signal: controller.signal,
      lookup: pinnedLookup,
      ...(isHttps && target.servername ? { servername: target.servername } : {}),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: acceptHeader,
        "Accept-Language": "az,en;q=0.8",
        "Accept-Encoding": "identity",
        Connection: "close",
      },
    };

    const req = transport.request(target.url, reqOptions, (res) => {
      const statusCode = res.statusCode ?? 0;

      if (REDIRECT_STATUSES.has(statusCode)) {
        const location = res.headers.location;
        res.destroy();
        if (!location) {
          finish({
            kind: "error",
            httpStatus: statusCode,
            errorStatus: "INVALID",
            errorAz: "Yönləndirmə ünvanı etibarsızdır",
          });
          return;
        }
        finish({
          kind: "redirect",
          httpStatus: statusCode,
          location,
        });
        return;
      }

      const isCfChallenge =
        statusCode === 503 &&
        (String(res.headers["cf-mitigated"] ?? "").toLowerCase() === "challenge" ||
          String(res.headers.server ?? "").toLowerCase().includes("cloudflare"));

      if (statusCode === 403 || statusCode === 429 || isCfChallenge) {
        res.destroy();
        finish({
          kind: "error",
          httpStatus: statusCode,
          errorStatus: "BLOCKED",
          errorAz:
            "Elan saytı avtomatik sorğunu blokladı (HTTP 403/429). Zəhmət olmasa elanın mətnini və ya HTML kodunu yapışdıraraq davam edin.",
        });
        return;
      }

      if (statusCode < 200 || statusCode >= 300) {
        res.destroy();
        finish({
          kind: "error",
          httpStatus: statusCode,
          errorStatus: "INVALID",
          errorAz: `Elan səhifəsi açılmadı (HTTP ${statusCode}). Məlumatı əl ilə daxil edə və ya yapışdıra bilərsiniz.`,
        });
        return;
      }

      const rawCt = String(res.headers["content-type"] ?? "");
      const mime = rawCt.split(";")[0]?.trim().toLowerCase() ?? "";
      if (!mime || !allowedMimes.has(mime)) {
        res.destroy();
        finish({
          kind: "error",
          httpStatus: statusCode,
          errorStatus: "INVALID",
          errorAz:
            mode === "html"
              ? "Yalnız HTML formatında elan səhifələri dəstəklənir"
              : "Yalnız JPEG, PNG və ya WebP şəkilləri dəstəklənir",
        });
        return;
      }

      const contentLengthHeader = res.headers["content-length"];
      if (contentLengthHeader) {
        const declaredLength = Number(contentLengthHeader);
        if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
          abortReason = "SIZE_LIMIT";
          res.destroy();
          req.destroy();
          finish({
            kind: "error",
            httpStatus: statusCode,
            errorStatus: "INVALID",
            errorAz:
              mode === "html"
                ? "Səhifənin ölçüsü icazə verilən 3 MB limitini aşır"
                : "Şəklin ölçüsü icazə verilən 5 MB limitini aşır",
          });
          return;
        }
      }

      const chunks: Buffer[] = [];
      let totalBytes = 0;

      res.on("data", (chunk: Buffer | string) => {
        const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
        totalBytes += buf.length;
        if (totalBytes > maxBytes) {
          abortReason = "SIZE_LIMIT";
          res.destroy();
          req.destroy();
          finish({
            kind: "error",
            httpStatus: statusCode,
            errorStatus: "INVALID",
            errorAz:
              mode === "html"
                ? "Səhifənin ölçüsü icazə verilən 3 MB limitini aşır"
                : "Şəklin ölçüsü icazə verilən 5 MB limitini aşır",
          });
          return;
        }
        chunks.push(buf);
      });

      res.on("end", () => {
        if (settled) return;
        finish({
          kind: "response",
          httpStatus: statusCode,
          contentType: mime,
          headers: res.headers,
          body: Buffer.concat(chunks),
        });
      });

      res.on("error", () => {
        if (settled) return;
        if (abortReason === "TIMEOUT") {
          finish({
            kind: "error",
            errorStatus: "TIMEOUT",
            errorAz: "Elan səhifəsindən cavab gözləmə müddəti bitdi (8 saniyə).",
          });
        } else if (abortReason === "SIZE_LIMIT") {
          finish({
            kind: "error",
            errorStatus: "INVALID",
            errorAz:
              mode === "html"
                ? "Səhifənin ölçüsü icazə verilən 3 MB limitini aşır"
                : "Şəklin ölçüsü icazə verilən 5 MB limitini aşır",
          });
        } else {
          finish({
            kind: "error",
            errorStatus: "INVALID",
            errorAz: "Məlumat oxunarkən şəbəkə xətası baş verdi",
          });
        }
      });
    });

    req.on("error", () => {
      if (settled) return;
      if (abortReason === "TIMEOUT" || controller.signal.aborted) {
        finish({
          kind: "error",
          errorStatus: "TIMEOUT",
          errorAz: "Elan səhifəsinə qoşulma vaxtı bitdi (maksimum 8 saniyə).",
        });
      } else if (abortReason === "SIZE_LIMIT") {
        finish({
          kind: "error",
          errorStatus: "INVALID",
          errorAz:
            mode === "html"
              ? "Səhifənin ölçüsü icazə verilən 3 MB limitini aşır"
              : "Şəklin ölçüsü icazə verilən 5 MB limitini aşır",
        });
      } else {
        finish({
          kind: "error",
          errorStatus: "INVALID",
          errorAz: "Elan səhifəsinə qoşulmaq mümkün olmadı",
        });
      }
    });

    req.end();
  });
}

async function performSafeFetch(
  rawUrl: string,
  acceptHeader: string,
  allowedMimes: Set<string>,
  maxBytes: number,
  mode: "html" | "image",
): Promise<{
  status: SafeFetchStatus;
  body?: Buffer;
  mimeType?: string;
  finalUrl?: string;
  httpStatus?: number;
  errorAz?: string;
}> {
  const deadlineAt = Date.now() + FETCH_TIMEOUT_MS;
  let currentUrl = rawUrl;
  let redirectCount = 0;

  while (true) {
    const validated = await validateAndPinTarget(currentUrl, deadlineAt);
    if (!validated.ok) {
      return {
        status: validated.status,
        errorAz: validated.errorAz,
      };
    }

    const outcome = await executePinnedRequest(
      validated.target,
      acceptHeader,
      allowedMimes,
      maxBytes,
      deadlineAt,
      mode,
    );

    if (outcome.kind === "redirect") {
      redirectCount += 1;
      if (redirectCount > MAX_REDIRECTS) {
        return {
          status: "BLOCKED",
          httpStatus: outcome.httpStatus,
          errorAz: "Çox sayda yönləndirmə (maksimum 3 keçid) aşkarlandı",
        };
      }
      try {
        currentUrl = new URL(outcome.location!, validated.target.url).toString();
      } catch {
        return {
          status: "INVALID",
          httpStatus: outcome.httpStatus,
          errorAz: "Yönləndirmə ünvanı etibarsızdır",
        };
      }
      continue;
    }

    if (outcome.kind === "error") {
      return {
        status: outcome.errorStatus ?? "INVALID",
        httpStatus: outcome.httpStatus,
        errorAz: outcome.errorAz,
      };
    }

    return {
      status: "OK",
      body: outcome.body,
      mimeType: outcome.contentType,
      finalUrl: validated.target.url.toString(),
      httpStatus: outcome.httpStatus,
    };
  }
}

export async function safeFetchHtml(
  rawUrl: string,
): Promise<SafeFetchHtmlResult> {
  const res = await performSafeFetch(
    rawUrl,
    "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
    ALLOWED_HTML_MIMES,
    MAX_HTML_BYTES,
    "html",
  );

  if (res.status !== "OK" || !res.body) {
    return {
      status: res.status,
      httpStatus: res.httpStatus,
      errorAz: res.errorAz,
    };
  }

  return {
    status: "OK",
    html: res.body.toString("utf8"),
    finalUrl: res.finalUrl,
    httpStatus: res.httpStatus,
  };
}

export async function safeFetchImage(
  rawUrl: string,
): Promise<SafeFetchImageResult> {
  const res = await performSafeFetch(
    rawUrl,
    "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8",
    ALLOWED_IMAGE_MIMES,
    MAX_IMAGE_BYTES,
    "image",
  );

  if (res.status !== "OK" || !res.body) {
    return {
      ok: false,
      errorAz: res.errorAz ?? "Şəkil yüklənə bilmədi",
    };
  }

  return {
    ok: true,
    buffer: res.body,
    mimeType: res.mimeType,
  };
}

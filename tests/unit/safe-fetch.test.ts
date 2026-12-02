import dns from "node:dns/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  isBlockedIp,
  safeFetchHtml,
  safeFetchImage,
} from "@/lib/scraper/safeFetch";

let fixtureServer: http.Server;
let fixturePort: number;
const origEnv = { ...process.env };

beforeAll(async () => {
  fixtureServer = http.createServer((req, res) => {
    const url = req.url ?? "/";

    if (url === "/ok-html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<html><body><h1>Satılır 3 otaqlı, 100 m²</h1></body></html>");
      return;
    }

    if (url === "/status-403") {
      res.writeHead(403, { "Content-Type": "text/html" });
      res.end("Forbidden");
      return;
    }

    if (url === "/status-429") {
      res.writeHead(429, { "Content-Type": "text/html" });
      res.end("Too Many Requests");
      return;
    }

    if (url === "/redirect-ssrf") {
      res.writeHead(302, {
        Location: "http://169.254.169.254/latest/meta-data/",
      });
      res.end();
      return;
    }

    if (url.startsWith("/redirect-hop-")) {
      const hop = Number(url.replace("/redirect-hop-", ""));
      if (hop < 5) {
        res.writeHead(302, { Location: `/redirect-hop-${hop + 1}` });
        res.end();
      } else {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end("<html><body>Done</body></html>");
      }
      return;
    }

    if (url === "/redirect-ok-1") {
      res.writeHead(302, { Location: "/ok-html" });
      res.end();
      return;
    }

    if (url === "/oversized-html") {
      res.writeHead(200, { "Content-Type": "text/html" });
      const chunk = Buffer.alloc(512 * 1024, "A");
      for (let i = 0; i < 8; i++) {
        res.write(chunk);
      }
      res.end();
      return;
    }

    if (url === "/binary-exe") {
      res.writeHead(200, { "Content-Type": "application/octet-stream" });
      res.end(Buffer.from("MZ\x90\x00"));
      return;
    }

    if (url === "/slow-timeout") {
      const timer = setTimeout(() => {
        if (!res.destroyed) {
          res.writeHead(200, { "Content-Type": "text/html" });
          res.end("<html><body>Too late</body></html>");
        }
      }, 10_000);
      req.on("close", () => clearTimeout(timer));
      return;
    }

    if (url === "/ok-image.png") {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      return;
    }

    res.writeHead(404, { "Content-Type": "text/html" });
    res.end("Not found");
  });

  await new Promise<void>((resolve) => {
    fixtureServer.listen(0, "127.0.0.1", () => {
      fixturePort = (fixtureServer.address() as AddressInfo).port;
      resolve();
    });
  });

  process.env.E2E_FIXTURE_PORT = String(fixturePort);
});

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...origEnv, E2E_FIXTURE_PORT: String(fixturePort) };
});

afterAll(async () => {
  process.env = origEnv;
  await new Promise<void>((resolve) => fixtureServer.close(() => resolve()));
});

describe("safeFetch SSRF protection (F8 & Security Check #10)", () => {
  it("isBlockedIp blocks private, loopback, link-local, metadata, CGNAT, multicast, and IPv4-mapped IPv6 addresses", () => {
    const blocked = [
      "127.0.0.1",
      "127.10.20.30",
      "0.0.0.0",
      "10.0.0.1",
      "100.64.0.1",
      "100.127.255.254",
      "169.254.169.254",
      "172.16.0.1",
      "172.31.255.254",
      "192.168.0.1",
      "192.0.2.1",
      "198.18.0.1",
      "224.0.0.1",
      "255.255.255.255",
      "::1",
      "::",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "::ffff:169.254.169.254",
      "::ffff:10.0.0.1",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "fe80::1%eth0",
      "ff02::1",
      "64:ff9b::127.0.0.1",
      "2001:db8::1",
      "not-an-ip",
    ];

    for (const ip of blocked) {
      expect(isBlockedIp(ip), `Expected ${ip} to be blocked`).toBe(true);
    }

    const allowed = [
      "8.8.8.8",
      "93.184.216.34",
      "172.15.255.254",
      "172.32.0.1",
      "192.167.1.1",
      "2606:4700:4700::1111",
    ];

    for (const ip of allowed) {
      expect(isBlockedIp(ip), `Expected ${ip} to be allowed`).toBe(false);
    }
  });

  it("blocks non-HTTP schemes, embedded credentials, non-standard ports, and private/metadata hosts", async () => {
    const blockedUrls = [
      "file:///etc/passwd",
      "javascript:alert(1)",
      "ftp://bina.az/items/1",
      "https://user:pass@bina.az/items/1",
      "http://localhost/api/health",
      "http://sub.localhost/test",
      "http://service.internal/secret",
      "http://printer.local/",
      "http://metadata.google.internal/computeMetadata/v1/",
      "http://127.0.0.1/admin",
      "http://127.0.0.1:3000/api/health",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.5/",
      "http://172.16.0.5/",
      "http://192.168.1.1/",
      "http://[::1]/",
      "https://bina.az:8443/items/1",
      `http://0177.0.0.1:${fixturePort}/ok-html`,
      `http://localhost:${fixturePort}/ok-html`,
    ];

    for (const url of blockedUrls) {
      const res = await safeFetchHtml(url);
      expect(res.status, `URL ${url} should be SSRF_BLOCKED`).toBe(
        "SSRF_BLOCKED",
      );
      expect(res.errorAz).toBeTruthy();
    }
  });

  it("rejects domains whose DNS resolution returns a private IP (DNS rebinding guard)", async () => {
    vi.spyOn(dns, "lookup").mockResolvedValue([
      { address: "10.0.0.42", family: 4 },
    ] as never);

    const res = await safeFetchHtml("https://rebind-test.example.az/elan");
    expect(res.status).toBe("SSRF_BLOCKED");
  });

  it("allows E2E_FIXTURE_PORT in non-prod and blocks it when NODE_ENV=production", async () => {
    const okRes = await safeFetchHtml(`http://127.0.0.1:${fixturePort}/ok-html`);
    expect(okRes.status).toBe("OK");
    expect(okRes.html).toContain("Satılır 3 otaqlı");

    vi.stubEnv("NODE_ENV", "production");
    const prodRes = await safeFetchHtml(
      `http://127.0.0.1:${fixturePort}/ok-html`,
    );
    expect(prodRes.status).toBe("SSRF_BLOCKED");
    vi.unstubAllEnvs();
  });

  it("handles 403/429 as BLOCKED, redirect SSRF hop as SSRF_BLOCKED, and >3 redirect hops as BLOCKED", async () => {
    const r403 = await safeFetchHtml(
      `http://127.0.0.1:${fixturePort}/status-403`,
    );
    expect(r403.status).toBe("BLOCKED");
    expect(r403.httpStatus).toBe(403);

    const r429 = await safeFetchHtml(
      `http://127.0.0.1:${fixturePort}/status-429`,
    );
    expect(r429.status).toBe("BLOCKED");

    const rSsrf = await safeFetchHtml(
      `http://127.0.0.1:${fixturePort}/redirect-ssrf`,
    );
    expect(rSsrf.status).toBe("SSRF_BLOCKED");

    const rOkRedirect = await safeFetchHtml(
      `http://127.0.0.1:${fixturePort}/redirect-ok-1`,
    );
    expect(rOkRedirect.status).toBe("OK");

    const rTooMany = await safeFetchHtml(
      `http://127.0.0.1:${fixturePort}/redirect-hop-1`,
    );
    expect(rTooMany.status).toBe("BLOCKED");
    expect(rTooMany.errorAz).toContain("3");
  });

  it("enforces 3 MB HTML byte cap and rejects non-HTML Content-Type", async () => {
    const oversize = await safeFetchHtml(
      `http://127.0.0.1:${fixturePort}/oversized-html`,
    );
    expect(oversize.status).toBe("INVALID");
    expect(oversize.errorAz).toContain("3 MB");

    const binary = await safeFetchHtml(
      `http://127.0.0.1:${fixturePort}/binary-exe`,
    );
    expect(binary.status).toBe("INVALID");
    expect(binary.errorAz).toBeTruthy();
  });

  it("enforces 8 second timeout cleanly", async () => {
    const timedOut = await safeFetchHtml(
      `http://127.0.0.1:${fixturePort}/slow-timeout`,
    );
    expect(timedOut.status).toBe("TIMEOUT");
    expect(timedOut.errorAz).toBeTruthy();
  }, 15_000);

  it("fetches valid images with safeFetchImage and rejects non-image MIME types", async () => {
    const imgOk = await safeFetchImage(
      `http://127.0.0.1:${fixturePort}/ok-image.png`,
    );
    expect(imgOk.ok).toBe(true);
    expect(imgOk.mimeType).toBe("image/png");
    expect(imgOk.buffer?.length).toBeGreaterThan(4);

    const imgBad = await safeFetchImage(
      `http://127.0.0.1:${fixturePort}/ok-html`,
    );
    expect(imgBad.ok).toBe(false);
  });
});

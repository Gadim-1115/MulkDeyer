import http from "node:http";
import type { AddressInfo } from "node:net";
import { BINA_AZ_SALE_HTML } from "./listings";

export interface MockPortalServer {
  url: string;
  port: number;
  close: () => Promise<void>;
}

export async function startMockPortalServer(
  port?: number,
): Promise<MockPortalServer> {
  const openTimers = new Set<ReturnType<typeof setTimeout>>();

  const server = http.createServer((req, res) => {
    const reqUrl = req.url ?? "/";

    if (reqUrl.startsWith("/bina-sale")) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(BINA_AZ_SALE_HTML);
      return;
    }

    if (reqUrl.startsWith("/status-403")) {
      res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        "<!doctype html><html><body><h1>403 Forbidden - Bot Protection</h1></body></html>",
      );
      return;
    }

    if (reqUrl.startsWith("/redirect-metadata")) {
      res.writeHead(302, {
        Location: "http://169.254.169.254/latest/meta-data/",
      });
      res.end();
      return;
    }

    if (reqUrl.startsWith("/redirect-app")) {
      res.writeHead(302, {
        Location: "http://127.0.0.1:3000/api/health",
      });
      res.end();
      return;
    }

    if (reqUrl.startsWith("/redirect-chain-5")) {
      res.writeHead(302, { Location: "/redirect-hop-1" });
      res.end();
      return;
    }
    if (reqUrl.startsWith("/redirect-hop-1")) {
      res.writeHead(302, { Location: "/redirect-hop-2" });
      res.end();
      return;
    }
    if (reqUrl.startsWith("/redirect-hop-2")) {
      res.writeHead(302, { Location: "/redirect-hop-3" });
      res.end();
      return;
    }
    if (reqUrl.startsWith("/redirect-hop-3")) {
      res.writeHead(302, { Location: "/redirect-hop-4" });
      res.end();
      return;
    }
    if (reqUrl.startsWith("/redirect-hop-4")) {
      res.writeHead(302, { Location: "/bina-sale" });
      res.end();
      return;
    }

    if (reqUrl.startsWith("/slow-timeout")) {
      const timer = setTimeout(() => {
        openTimers.delete(timer);
        if (!res.writableEnded) {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end("<html><body>Too late</body></html>");
        }
      }, 15_000);
      openTimers.add(timer);
      req.on("close", () => {
        clearTimeout(timer);
        openTimers.delete(timer);
      });
      return;
    }

    if (reqUrl.startsWith("/oversized-html")) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      const chunk = "<html><body>" + "A".repeat(256 * 1024);
      for (let i = 0; i < 16; i++) {
        res.write(chunk);
      }
      res.end("</body></html>");
      return;
    }

    if (reqUrl.startsWith("/binary-exe")) {
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
      });
      res.end(Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]));
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  });

  const listenPort = port ?? (Number(process.env.E2E_FIXTURE_PORT) || 0);

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(listenPort, "127.0.0.1", () => resolve());
  });

  const addr = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${addr.port}`,
    port: addr.port,
    close: async () => {
      for (const timer of openTimers) clearTimeout(timer);
      openTimers.clear();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

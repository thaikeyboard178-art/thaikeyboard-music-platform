import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const lab = fileURLToPath(new URL("./", import.meta.url));
const arranger = fileURLToPath(new URL("../", import.meta.url));
const dependencies = realpathSync(new URL("../../../../../node_modules", import.meta.url));
const analyzer = resolve(arranger, "tools/sff-lab-import.py");
const voiceCatalog = resolve(arranger, "style-authoring/import-plans/funk-pop-rock-reference.json");
const manifests = ["sampled", "synthesized", "expansion", "expansion-synth"].map(name => JSON.parse(readFileSync(resolve(arranger,
  `style-authoring/core-sound-library/${name}.json`), "utf8")) as { provenance: Record<string, { sha256: string }> });
const provenance = Object.assign({}, ...manifests.map(manifest => manifest.provenance)) as Record<string, { sha256: string }>;
const assetRoot = process.env.ARRANGER_CORE_SOUND_ASSETS;
const previewHost = process.env.ARRANGER_LAB_ALLOWED_HOST;
const maxUpload = 4 * 1024 * 1024;
const prefix = "/__style-import-lab/";
const fixtures = new Map([
  ["sff1", resolve(arranger, "style-lab/fixtures/lab-original-sff1.sty")],
  ["sff2", resolve(arranger, "style-lab/fixtures/lab-original-sff2.sty")],
  ["lantern-waltz", resolve(arranger, "style-lab/fixtures/lab-original-lantern-waltz.sty")],
]);

const audioContentType = (name: string) => name.endsWith(".mp3") ? "audio/mpeg"
  : name.endsWith(".flac") ? "audio/flac" : name.endsWith(".ogg") ? "audio/ogg" : "audio/wav";

class LabError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function sameOrigin(request: IncomingMessage): boolean {
  const site = request.headers["sec-fetch-site"];
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return (url.protocol === "http:" || url.protocol === "https:") &&
      (url.host === request.headers.host || (url.protocol === "https:" && url.host === previewHost));
  } catch {
    return false;
  }
}

function readUpload(request: IncomingMessage): Promise<Buffer> {
  return new Promise((accept, reject) => {
    if (Number(request.headers["content-length"]) > maxUpload) {
      reject(new LabError(413, "File nhập vượt giới hạn 4 MiB."));
      return;
    }
    const pieces: Buffer[] = [];
    let size = 0;
    const expired = setTimeout(() => {
      request.pause();
      reject(new LabError(408, "Hết thời gian nhận file."));
    }, 12_000);
    const fail = (error: Error) => {
      clearTimeout(expired);
      reject(error);
    };
    request.on("data", (piece: Buffer) => {
      size += piece.length;
      if (size > maxUpload) {
        request.pause();
        fail(new LabError(413, "File nhập vượt giới hạn 4 MiB."));
        return;
      }
      pieces.push(piece);
    });
    request.once("end", () => {
      clearTimeout(expired);
      if (size === 0) reject(new LabError(400, "File style trống."));
      else accept(Buffer.concat(pieces, size));
    });
    request.once("aborted", () => fail(new LabError(400, "Quá trình nhận file bị gián đoạn.")));
    request.once("error", fail);
  });
}

function analyze(data: Buffer, authorized: boolean): Promise<string> {
  return new Promise((accept, reject) => {
    const args = ["-B", analyzer, "--voice-catalog", voiceCatalog];
    if (authorized) args.push("--playback-authorized");
    const child = execFile("python3", args, { timeout: 8_000, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) reject(error.code === 2 ? new LabError(422, stderr.trim().slice(0, 400)) : new LabError(422, "Không thể đọc file bằng trình phân tích SFF."));
      else accept(stdout);
    });
    child.stdin?.once("error", reject);
    child.stdin?.end(data);
  });
}

function json(response: ServerResponse, status: number, body: string): void {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  response.end(body);
}

function method(request: IncomingMessage, response: ServerResponse, allowed: "GET" | "POST"): void {
  if (request.method === allowed) return;
  response.setHeader("Allow", allowed);
  throw new LabError(405, "Phương thức không được hỗ trợ.");
}

export function styleImportLabServer(): Plugin {
  let jobs = 0;
  const fixtureReports = new Map<string, Promise<string>>();
  return {
    name: "arranger-style-import-lab",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!request.url?.startsWith(prefix)) return next();
        const url = new URL(request.url, "http://localhost");
        const route = url.pathname.slice(prefix.length);
        const handle = async () => {
          if (!sameOrigin(request)) throw new LabError(403, "Chỉ nhận yêu cầu từ trang Style Import Lab.");
          if (route === "analyze") {
            method(request, response, "POST");
            if (request.headers["content-type"] !== "application/octet-stream") throw new LabError(415, "Vui lòng gửi file style dạng nhị phân.");
            if (jobs >= 3) throw new LabError(429, "Style Import Lab đang xử lý các file khác.");
            jobs++;
            try {
              json(response, 200, await analyze(await readUpload(request), url.searchParams.get("authorized") === "1"));
            } finally { jobs--; }
            return;
          }
          if (route === "fixture") {
            method(request, response, "GET");
            const file = fixtures.get(url.searchParams.get("format") ?? "sff2");
            if (!file) throw new LabError(404, "Không tìm thấy fixture.");
            if (!fixtureReports.has(file)) {
              fixtureReports.set(file, readFile(file).then(bytes => analyze(bytes, true)).catch(error => {
                fixtureReports.delete(file);
                throw error;
              }));
            }
            json(response, 200, await fixtureReports.get(file)!);
            return;
          }
          if (route.startsWith("assets/")) {
            method(request, response, "GET");
            const filename = decodeURIComponent(route.slice("assets/".length));
            if (!Object.hasOwn(provenance, filename)) throw new LabError(404, "Không tìm thấy mẫu.");
            if (!assetRoot) throw new LabError(503, "Chưa cấu hình thư mục ARRANGER_CORE_SOUND_ASSETS.");
            const bytes = await readFile(resolve(assetRoot, filename)).catch(() => {
              throw new LabError(503, `Thiếu mẫu ${filename} trong thư mục Core Sound Library.`);
            });
            if (createHash("sha256").update(bytes).digest("hex") !== provenance[filename].sha256) {
              throw new LabError(503, "Checksum mẫu không khớp Core Sound Library.");
            }
            response.writeHead(200, { "Content-Type": audioContentType(filename),
              "Content-Length": bytes.length, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" });
            response.end(bytes);
            return;
          }
          throw new LabError(404, "Không tìm thấy tài nguyên Lab.");
        };
        void handle().catch((error: unknown) => {
          if (response.destroyed || response.headersSent) return;
          const status = error instanceof LabError ? error.status : 500;
          if (request.method === "POST" && !request.complete) response.setHeader("Connection", "close");
          json(response, status, JSON.stringify({ error: error instanceof LabError ? error.message : "Không thể đọc tài nguyên của Lab." }));
        });
      });
    },
  };
}

export default defineConfig({
  root: lab,
  base: "./",
  publicDir: false,
  plugins: [react(), styleImportLabServer()],
  server: {
    host: process.env.ARRANGER_LAB_HOST || "127.0.0.1",
    port: 4186,
    strictPort: true,
    allowedHosts: previewHost ? [previewHost] : [],
    cors: false,
    fs: { allow: [arranger, dependencies] },
  },
});

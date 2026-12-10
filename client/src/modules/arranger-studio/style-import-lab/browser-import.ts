import type { SffSource } from "../sff-style";

export type Fixture = "sff1" | "sff2" | "lantern-waltz";
type Reply = { id: number; source: SffSource } | { id: number; error: string };

const files: Record<Fixture, string> = {
  sff1: "fixtures/lab-original-sff1.sty",
  sff2: "fixtures/lab-original-sff2.sty",
  "lantern-waltz": "fixtures/lab-original-lantern-waltz.sty",
};
const assetBase = new URL(import.meta.env.BASE_URL, document.baseURI);
let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (result: Reply) => void>();

function closeWorker(parser: Worker, error: string) {
  if (worker !== parser) return;
  worker = undefined;
  parser.terminate();
  for (const [id, finish] of pending) finish({ id, error });
}

function getWorker(): Worker {
  if (worker) return worker;
  const parser = new Worker(new URL("./browser-parser.worker.ts", import.meta.url), { type: "module" });
  parser.addEventListener("message", ({ data }: MessageEvent<Reply>) => pending.get(data.id)?.(data));
  parser.addEventListener("error", () => closeWorker(parser, "Không thể khởi động trình đọc SFF trong trình duyệt."));
  parser.addEventListener("messageerror", () => closeWorker(parser, "Không thể đọc báo cáo phân tích SFF."));
  worker = parser;
  return parser;
}

export async function requestImport(bytes: ArrayBuffer, authorized: boolean, signal: AbortSignal): Promise<SffSource> {
  signal.throwIfAborted();
  if (bytes.byteLength === 0 || bytes.byteLength > 4 * 1024 * 1024) {
    throw new Error("Chọn file có dung lượng từ 1 byte đến 4 MiB.");
  }
  const parser = getWorker();
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const dispose = () => {
      pending.delete(id);
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      dispose();
      reject(signal.reason);
      if (pending.size === 0) closeWorker(parser, "Đã hủy đọc file SFF.");
    };
    const timeout = window.setTimeout(() => closeWorker(parser, "Trình đọc SFF đã hết thời gian xử lý."), 45_000);
    signal.addEventListener("abort", abort, { once: true });
    pending.set(id, reply => {
      dispose();
      if ("error" in reply) reject(new Error(reply.error));
      else resolve(reply.source);
    });
    try {
      parser.postMessage({ id, bytes, authorized, base: assetBase.href }, [bytes]);
    } catch {
      closeWorker(parser, "Không thể đưa file vào trình đọc SFF.");
    }
  });
}

export async function requestFixture(format: Fixture, signal: AbortSignal): Promise<SffSource> {
  const response = await fetch(new URL(files[format], assetBase), { signal });
  if (!response.ok) throw new Error("Không đọc được fixture SFF của dự án.");
  return requestImport(await response.arrayBuffer(), true, signal);
}

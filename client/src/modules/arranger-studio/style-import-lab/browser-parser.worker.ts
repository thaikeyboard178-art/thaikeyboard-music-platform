import type { SffSource } from "../sff-style";

interface Request {
  readonly id: number;
  readonly bytes: ArrayBuffer;
  readonly authorized: boolean;
  readonly base: string;
}

interface PythonRuntime {
  readonly FS: { mkdir(path: string): void; writeFile(path: string, text: string): void };
  readonly globals: { set(name: string, value: unknown): void; delete(name: string): void };
  runPython(code: string): unknown;
}

type ParserResponse = { id: number; source: SffSource } | { id: number; error: string };
const scope = self as unknown as {
  onmessage: (event: MessageEvent<Request>) => void;
  postMessage(message: ParserResponse): void;
};

const parserFiles = ["style_midi.py", "style_source.py", "sff-lab-import.py", "voice-catalog.json"] as const;
let ready: Promise<PythonRuntime> | undefined;

async function initialize(base: string): Promise<PythonRuntime> {
  const indexURL = new URL("pyodide/", base).href;
  const loader = new URL("pyodide.mjs", indexURL).href;
  const [{ loadPyodide }, contents] = await Promise.all([
    import(/* @vite-ignore */ loader) as Promise<{ loadPyodide(options: { indexURL: string }): Promise<PythonRuntime> }>,
    Promise.all(parserFiles.map(async filename => {
      const response = await fetch(new URL(`parser/${filename}`, base));
      if (!response.ok) throw new Error("Không tìm thấy trình đọc SFF đã đóng gói.");
      return response.text();
    })),
  ]);
  const runtime = await loadPyodide({ indexURL });
  runtime.FS.mkdir("/style-import-lab");
  for (const [index, filename] of parserFiles.entries()) {
    runtime.FS.writeFile(`/style-import-lab/${filename}`, contents[index]);
  }
  runtime.runPython(`
from importlib import import_module
import json
from pathlib import Path
import sys

sys.path.insert(0, '/style-import-lab')
lab_document = import_module('sff-lab-import').lab_document
lab_catalog = json.loads(Path('/style-import-lab/voice-catalog.json').read_text())

def parse_lab_upload(data, authorized):
    try:
        return json.dumps({'source': lab_document(bytes(data.to_py()), authorized, lab_catalog)})
    except (KeyError, OverflowError, TypeError, ValueError) as error:
        return json.dumps({'error': str(error)})
`);
  return runtime;
}

scope.onmessage = async ({ data }: MessageEvent<Request>) => {
  const { id, bytes, authorized, base } = data;
  try {
    const runtime = await (ready ??= initialize(base).catch(error => { ready = undefined; throw error; }));
    runtime.globals.set("lab_bytes", new Uint8Array(bytes));
    runtime.globals.set("lab_authorized", authorized);
    try {
      const result = runtime.runPython("parse_lab_upload(lab_bytes, lab_authorized)");
      scope.postMessage({ id, ...JSON.parse(String(result)) });
    } finally {
      runtime.globals.delete("lab_bytes");
      runtime.globals.delete("lab_authorized");
    }
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message.slice(0, 400) : "Không thể đọc file SFF." });
  }
};

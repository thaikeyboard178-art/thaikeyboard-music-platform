import { CatalogError } from "../model";

/**
 * Stored form of a document: canonical JSON → gzip → base64 text. A TEXT column avoids the BLOB read quirks of D1 clients,
 * and 40–50× compression keeps even a 4 MiB document far below the 2 MB row limit.
 */

const chunk = 0x8000;

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += chunk) binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  return btoa(binary);
}

export function base64ToBytes(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function pump(input: Uint8Array, transform: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array> {
  const writer = transform.writable.getWriter();
  // Do not await the write before reading: both ends are bounded streams and would deadlock on large input.
  const writing = writer.write(input as BufferSource).then(() => writer.close());
  const reader = transform.readable.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    size += next.value.length;
    if (size > limit) {
      await reader.cancel();
      writing.catch(() => undefined);
      throw new CatalogError("too-large", "Dữ liệu giải nén vượt giới hạn cho phép.");
    }
    parts.push(next.value);
  }
  await writing;
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

export interface EncodedDocument {
  readonly b64: string;
  readonly rawBytes: number;
  readonly gzipBytes: number;
}

export async function encodeDocument(canonical: string): Promise<EncodedDocument> {
  const raw = new TextEncoder().encode(canonical);
  const gzip = await pump(raw, new CompressionStream("gzip"), raw.length + 1024);
  return { b64: bytesToBase64(gzip), rawBytes: raw.length, gzipBytes: gzip.length };
}

/** `limit` bounds the decompressed size, so a corrupt or hostile row cannot exhaust the isolate's memory. */
export async function decodeDocument(b64: string, limit: number): Promise<string> {
  const raw = await pump(base64ToBytes(b64), new DecompressionStream("gzip"), limit);
  return new TextDecoder().decode(raw);
}

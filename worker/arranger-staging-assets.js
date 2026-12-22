import manifest from "./arranger-staging-assets.json";

export async function arrangerStagingAsset(request, bucket, path) {
  if (!Object.hasOwn(manifest, path)) return;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  if (!bucket) return new Response(null, { status: 404 });
  const [digest, size, type] = manifest[path];
  const etag = `"${digest}"`;
  const headers = new Headers({
    "Content-Type": type,
    "Content-Length": String(size),
    "Cache-Control": "private, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
    ETag: etag,
  });
  if (request.headers.get("If-None-Match") === etag) {
    if (!await bucket.head(digest)) return new Response(null, { status: 404 });
    headers.delete("Content-Length");
    return new Response(null, { status: 304, headers });
  }
  if (request.method === "HEAD") {
    return await bucket.head(digest)
      ? new Response(null, { headers })
      : new Response(null, { status: 404 });
  }

  const value = request.headers.get("Range");
  const ifRange = request.headers.get("If-Range");
  if (value && (!ifRange || ifRange === etag)) {
    const range = /^bytes=(\d*)-(\d*)$/.exec(value);
    const start = range?.[1] ? Number(range[1]) : Math.max(0, size - Number(range?.[2]));
    const end = range?.[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (!range || !(start <= end)) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const length = end - start + 1;
    const obj = await bucket.get(digest, { range: { offset: start, length } });
    if (!obj) return new Response(null, { status: 404 });
    headers.set("Content-Length", String(length));
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    return new Response(obj.body, { status: 206, headers });
  }
  const obj = await bucket.get(digest);
  return obj ? new Response(obj.body, { headers }) : new Response(null, { status: 404 });
}

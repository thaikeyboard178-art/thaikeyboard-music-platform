// R22B. Independent operator credential. Never include input or D1 diagnostics in the response.
const enc = new TextEncoder();
const digest = async s => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const hash = async value => Array.from(await digest(JSON.stringify(value)), b => b.toString(16).padStart(2,"0")).join("");
const quote = s => '"' + s.replaceAll('"','""') + '"';
const internal = name => /^(sqlite_|_cf_)/i.test(name);
const empty = status => new Response(null,{status,headers:{"Cache-Control":"no-store"}});
async function same(a,b) {
  const [x,y] = await Promise.all([digest(a),digest(b)]);
  let diff=0;
  for(let i=0;i<32;i++) diff |= x[i]^y[i];
  return diff === 0;
}

async function inventory(db) {
  const {results} = await db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY type,name").all();
  const tables=results.filter(x=>x.type==="table");
  const included=tables.filter(x=>!internal(x.name));
  const queries=included.flatMap(({name})=>[
    db.prepare("PRAGMA table_info("+quote(name)+")"),
    db.prepare("SELECT count(*) AS n,CAST(max(rowid) AS TEXT) AS last FROM "+quote(name))
  ]);
  const meta=queries.length ? await db.batch(queries) : [];
  return {version:1,excluded:tables.filter(x=>internal(x.name)).map(x=>x.name),
    schema:results.filter(x=>x.sql && !internal(x.tbl_name) && !internal(x.name)),
    tables:included.map(({name},i)=>({name,columns:meta[i*2].results,...meta[i*2+1].results[0]}))};
}

// SQLite values cross the JS bridge only after integer conversion. Raw columns avoid name collisions.
async function page(db, name, cursor, previous) {
  if (typeof name!=="string" || internal(name) || !await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(name).first()) return empty(400);
  const columns=(await db.prepare("PRAGMA table_info("+quote(name)+")").all()).results;
  if (columns.some(c=>c.name.toLowerCase()==="rowid")) return empty(422);
  const start=cursor==null;
  if (!start && (!/^-?\d{1,20}$/.test(cursor)|| !/^[a-f0-9]{64}$/.test(previous))) return empty(400);
  const fields=columns.map(({name})=>{
    const c=quote(name);
    return `typeof(${c}),CASE typeof(${c}) WHEN 'integer' THEN CAST(${c} AS TEXT) WHEN 'blob' THEN hex(${c}) ELSE ${c} END`;
  });
  // One row for large documents. Only small tables are paged in groups.
  const limit=["style_versions","style_revisions"].includes(name)?1:8;
  const sql="SELECT CAST(rowid AS TEXT),"+fields.join(",")+" FROM "+quote(name)+(start?"":" WHERE rowid>CAST(? AS INTEGER)")+" ORDER BY rowid LIMIT "+limit;
  const stmt=db.prepare(sql);
  const rows=await (start?stmt:stmt.bind(cursor)).raw();
  let sha=start?await hash(columns):previous;
  const lines=[];
  for(const [id,...values] of rows){
    const cells=columns.map((_,i)=>[values[i*2],values[i*2+1]]);
    const record={id,cells};
    sha=await hash([sha,record]);
    lines.push(record);
  }
  lines.push({sha,next:rows.length===limit?rows.at(-1)[0]:null});
  return stream(lines);
}
function stream(lines){
  return new Response(new ReadableStream({pull(controller){
    if(!lines.length) return controller.close();
    controller.enqueue(enc.encode(JSON.stringify(lines.shift())+"\n"));
  }}),{headers:{"Content-Type":"application/x-ndjson","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
export async function opsBackup(req, env){
  const token=env.OPS_BACKUP_TOKEN;
  if(env.OPS_BACKUP_ENABLED!=="1" || typeof token!=="string" || enc.encode(token).length<32 || req.method!=="POST")return empty(404);
  if(req.headers.has("Origin"))return empty(403);
  if(!await same(req.headers.get("Authorization")??"","Bearer "+token))return empty(404);
  try {
    const input=await req.json();
    if(input.table!==undefined)return await page(env.DB,input.table,input.cursor,input.sha);
    const manifest=await inventory(env.DB);
    const signature=await hash(manifest);
    return stream([{...manifest,signature,inconsistent:input.initial!==undefined && input.initial!==signature}]);
  } catch { return empty(503); }
}

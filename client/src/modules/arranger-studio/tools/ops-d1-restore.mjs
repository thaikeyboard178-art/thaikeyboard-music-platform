// Restore only a trusted, authenticated local archive into a new isolated database.
import {DatabaseSync} from "node:sqlite";
import {openSync,closeSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import {createInterface} from "node:readline";
import {createReadStream} from "node:fs";
import {outside,verify,sha,hash,payloadLength} from "./ops-d1-export.mjs";
const path=process.argv[2];
const read=name=>readFileSync(resolve(path,name));
const quote=s=>'"'+s.replaceAll('"','""')+'"';
const value=([kind,v])=>kind==="integer"?BigInt(v):kind==="blob"?Buffer.from(v,"hex"):v;
async function restore(){
  const sums=new Set(read("SHA256SUMS").toString().trimEnd().split("\n"));
  const check=name=>verify(sums.has(sha(read(name))+"  "+name));
  check("manifest.json");
  const m=JSON.parse(read("manifest.json"));
  verify(!m.inconsistent && m.version===1);
  const target=outside(process.argv[3]);
  closeSync(openSync(target,"wx",0o600));
  const db=new DatabaseSync(target);
  try{
    db.exec("PRAGMA foreign_keys=OFF; BEGIN");
    for(const item of m.schema)if(item.type==="table")db.exec(item.sql);
    for(const [index,t] of m.tables.entries()){
      const name=index+".ndjson";
      check(name);
      const statement=db.prepare("INSERT INTO "+quote(t.name)+"(rowid,"+t.columns.map(c=>quote(c.name)).join(",")+") VALUES(?"+",?".repeat(t.columns.length)+")");
      for await(const line of createInterface({input:createReadStream(resolve(path,name))})){
        const row=JSON.parse(line);
        statement.run(BigInt(row.id),...row.cells.map(value));
      }
    }
    for(const item of m.schema)if(item.type!=="table")db.exec(item.sql);
    const schema=db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY type,name").all().filter(x=>!/^(_cf_|sqlite_)/i.test(x.name));
    verify(hash(schema)===hash(m.schema));
    for(const t of m.tables){
      const table=quote(t.name);
      const cols=db.prepare("PRAGMA table_info("+table+")").all();
      verify(hash(cols)===hash(t.columns));
      const q=db.prepare("SELECT rowid,"+cols.map(c=>"typeof("+quote(c.name)+"),"+quote(c.name)).join(",")+" FROM "+table+" ORDER BY rowid");
      q.setReturnArrays(true); q.setReadBigInts(true);
      let n=0,last=null,sum=hash(cols);
      const lengths=[];
      for(const [id,...fields] of q.iterate()){
        const cells=cols.map((_,i)=>{
          const k=fields[2*i],v=fields[2*i+1];
          return [k,k==="integer"?String(v):k==="blob"?Buffer.from(v).toString("hex").toUpperCase():v];
        });
        last=String(id);n++;
        const record={id:last,cells};
        sum=hash([sum,record]);
        const bytes=payloadLength(t,record);
        if(bytes!==undefined)lengths.push(bytes);
      }
      verify(t.n===n && t.last===last && t.sum===sum && hash(t.lengths)===hash(lengths));
      console.log(t.name,n,"SHA MATCH",lengths.length?"lengths matched "+lengths.length:"");
    }
    verify(!db.prepare("PRAGMA foreign_key_check").get()&&db.prepare("PRAGMA integrity_check").get().integrity_check==="ok");
    db.exec("COMMIT");
    console.log("Schema, FK and integrity OK");
  } finally {db.close();}
}
restore().catch(()=>{console.error("Restore failed or inconsistent. Discard destination.");process.exitCode=1;});

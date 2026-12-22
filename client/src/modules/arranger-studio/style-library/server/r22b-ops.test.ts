import {expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {TestD1} from "./test-d1";
// @ts-expect-error Worker JavaScript outside the TS project
import {opsBackup} from "../../../../../../worker/ops-backup.js";
// @ts-expect-error Worker JavaScript outside the TS project
import {arrangerStagingAsset} from "../../../../../../worker/arranger-staging-assets.js";
const token="0123456789abcdef".repeat(3);
const env={OPS_BACKUP_ENABLED:"1",OPS_BACKUP_TOKEN:token};
const auth={Authorization:"Bearer "+token};
const req=(headers:Record<string,string>,body={})=>new Request("https://example.test/__ops/d1-export",{method:"POST",headers,body:JSON.stringify(body)});
it("operator route is read only and refuses ambient identity, weak secrets, Origin and missing switches",async()=>{
  expect(readFileSync("worker/ops-backup.js","utf8")).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|ATTACH|VACUUM)\b/i);
  for(const config of [{},{...env,OPS_BACKUP_ENABLED:"0"},{...env,OPS_BACKUP_TOKEN:"short"}])expect((await opsBackup(req(auth),config)).status).toBe(404);
  for(const headers of [{Cookie:"member=admin","oai-authenticated-user-id":"admin"},{Authorization:"Bearer wrong"}])expect((await opsBackup(req(headers as Record<string,string>),env)).status).toBe(404);
  const denied=await opsBackup(req({...auth,Origin:"null"}),env);
  expect(denied.status).toBe(403);expect(denied.headers.has("Access-Control-Allow-Origin")).toBe(false);
});
it("operator pages keep typed 64-bit integers, real, text, null, blob and duplicates, and catch a changed inventory",async()=>{
 const db=new TestD1().sqlite;
 db.exec("CREATE TABLE qa(i,r,s,n,b); CREATE TABLE _cf_hidden(id);");
 for(let i=0;i<10;i++)db.exec("INSERT INTO qa VALUES(9223372036854775807,1.5,'đàn',NULL,X'FF00')");
 const DB={
   prepare(sql:string){
     const stmt=db.prepare(sql);
     let args:string[]=[];
     return {bind(...a:string[]){args=a;return this},first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),raw(){(stmt as unknown as {setReturnArrays(v:boolean):void}).setReturnArrays(true);return stmt.all(...args)}};
   },
   batch:(qs:{all():unknown}[])=>qs.map(q=>q.all())
 };
 const call=async(body={})=>{
   const res=await opsBackup(req(auth,body),{...env,DB});
   expect(res.status).toBe(200);
   return (await res.text()).trim().split("\n").map((s:string)=>JSON.parse(s));
 };
 const [m]=await call();
 expect(m.excluded).toContain("_cf_hidden");
 const hash=(x:unknown)=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
 let sum=hash(m.tables[0].columns);
 const rows=await call({table:"qa"});
 const first=rows.pop();expect(first.next).toBe("8");
 const rest=await call({table:"qa",cursor:first.next,sha:first.sha});
 const end=rest.pop();expect(end.next).toBe(null);
 expect([...rows,...rest]).toHaveLength(10);
 for(const row of [...rows,...rest]){
   expect(row.cells).toEqual([["integer","9223372036854775807"],["real",1.5],["text","đàn"],["null",null],["blob","FF00"]]);
   sum=hash([sum,row]);
 }
 expect(sum).toBe(end.sha);
 db.exec("DELETE FROM qa WHERE rowid=1");
 expect((await call({initial:m.signature}))[0].inconsistent).toBe(true);
 db.close();
});
it("R2 manifest streams only known files, supports conditional ranges and missing bindings",async()=>{
 const [path,[digest,size]]=Object.entries(JSON.parse(readFileSync("worker/arranger-staging-assets.json","utf8")) as Record<string,[string,number,string]>)[0];
 const bucket={head:()=>true,get:(key:string,opts?:{range:unknown})=>{expect(key).toBe(digest);return {body:opts?"AB":"full"}}};
 const run=(headers={},method="GET",r:unknown=bucket)=>arrangerStagingAsset(new Request("https://example.test"+path,{headers,method}),r,path);
 expect((await run({},"GET",null)).status).toBe(404);
 expect((await run({},"HEAD")).headers.get("Content-Length")).toBe(String(size));
 const part=await run({Range:"bytes=0-1"});
 expect(part.status).toBe(206);expect(await part.text()).toBe("AB");
 expect((await run({"If-None-Match":part.headers.get("ETag")})).status).toBe(304);
 expect((await run({Range:"bytes=0-1","If-Range":"old"})).status).toBe(200);
 expect((await run({Range:"bytes="+size+"-"})).status).toBe(416);
});

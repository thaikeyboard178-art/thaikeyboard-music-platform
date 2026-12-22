// Operator-only tool. Never put a credential on the command line.
import {createHash} from 'node:crypto';
import {openSync, closeSync, writeSync, readFileSync, realpathSync, mkdirSync, writeFileSync} from 'node:fs';
import {resolve, dirname, basename, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

export function outside(path){
  const root=realpathSync(fileURLToPath(new URL('../../../../../',import.meta.url)));
  const target=resolve(realpathSync(dirname(resolve(path))),basename(path));
  if(target===root || target.startsWith(root+sep)) throw Error("Destination inside repository");
  return target;
}
export const sha=data=>createHash('sha256').update(data).digest('hex');
export const hash=data=>sha(JSON.stringify(data));
export function verify(ok){if(!ok)throw Error("Incomplete or inconsistent backup. Retry during a quiet period.");}
export function payloadLength(table,row){
  const i=table.columns.findIndex(c=>c.name===({style_versions:"payload",style_revisions:"document_gzip_b64"})[table.name]);
  return i<0?undefined:Buffer.byteLength(row.cells[i][1]);
}
export async function exportDatabase(url,path,send=fetch){
  const origin=new URL(url);
  if(origin.protocol!=="https:"&&!["localhost","127.0.0.1"].includes(origin.hostname))throw Error("HTTPS required");
  const token=process.env.OPS_BACKUP_TOKEN;
  verify(token && Buffer.byteLength(token)>=32);
  const dir=outside(path);
  mkdirSync(dir,{mode:0o700});
  const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"};
  if(process.env.SITES_GATEWAY_TOKEN)headers["OAI-Sites-Authorization"]="Bearer "+process.env.SITES_GATEWAY_TOKEN;
  async function post(input){
    const res=await send(origin.origin+"/__ops/d1-export",{method:"POST",headers,redirect:"error",body:JSON.stringify(input)});
    if(res.status!==200) throw Error("Ops HTTP "+res.status);
    verify(res.headers.get("content-type")?.startsWith("application/x-ndjson"));
    return (await res.text()).trimEnd().split("\n").map(s=>JSON.parse(s));
  }
  const [manifest]=await post({});
  const {signature,inconsistent,...body}=manifest;
  verify(!inconsistent && signature===hash(body) && manifest.version===1);
  const checks=[];
  function checksum(name,expected){
    verify(sha(readFileSync(resolve(dir,name)))===expected);
    checks.push(expected+"  "+name);
  }
  for(const [index,t] of manifest.tables.entries()){
    const name=index+".ndjson",fd=openSync(resolve(dir,name),"wx",0o600);
    const fileHash=createHash("sha256");
    let cursor=null,last=null,n=0,sum=hash(t.columns);
    const lengths=[];
    try{
      do{
        const rows=await post({table:t.name,cursor,sha:sum});
        const marker=rows.pop();
        for(const row of rows){
          verify(row.cells.length===t.columns.length && (last===null||BigInt(row.id)>BigInt(last)));
          last=row.id; n++;
          const bytes=payloadLength(t,row);
          if(bytes!==undefined)lengths.push(bytes);
          sum=hash([sum,row]);
          const line=JSON.stringify(row)+"\n";
          writeSync(fd,line); fileHash.update(line);
        }
        verify(marker.sha===sum && (marker.next===null||rows.length&&marker.next===last));
        cursor=marker.next;
      }while(cursor!==null);
    }finally{closeSync(fd);}
    verify(n===t.n && last===t.last);
    checksum(name,fileHash.digest("hex"));
    Object.assign(t,{sum,lengths});
  }
  const [end]=await post({initial:signature});
  verify(!end.inconsistent && end.signature===signature);
  const data=JSON.stringify(manifest);
  writeFileSync(resolve(dir,"manifest.json"),data,{mode:0o600});
  checksum("manifest.json",sha(data));
  writeFileSync(resolve(dir,"SHA256SUMS"),checks.join("\n")+"\n",{mode:0o600});
  console.log("Verified tables",manifest.tables.length);
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await exportDatabase(process.argv[2],process.argv[3]);}
  catch(e){console.error(/^Ops HTTP \d+$/.test(e.message)?e.message:"Export failed. Discard incomplete files and retry in a quiet window.");process.exitCode=1;}
}

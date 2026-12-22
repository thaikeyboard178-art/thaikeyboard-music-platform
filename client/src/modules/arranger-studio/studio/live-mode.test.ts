import {it,expect} from "vitest";
import {checkProjectSize, checkPcmSize,maxPcmBytes,showMenuAction} from "./live-mode";
it("R22B live permissions default to closed",()=>{
  for(const id of ["save","open","loadstyle","mixer","studio"])expect(showMenuAction(true,id)).toBe(true);
  for(const id of ["import","exportaudio","exportmidi","exportproject","ai","savepersonal","view-editor","inspector","unknown"]){
    expect(showMenuAction(true,id)).toBe(false);expect(showMenuAction(false,id)).toBe(true);
  }
});
it("R22B import caps before PCM decoding",()=>{
 checkProjectSize(200000000); expect(()=>checkProjectSize(200000001)).toThrow("project-size");
 const a={pcm16:"A".repeat(maxPcmBytes/3*4)};
 checkPcmSize({a});expect(()=>checkPcmSize({a,b:{pcm16:"AA=="}})).toThrow("pcm-size");
});

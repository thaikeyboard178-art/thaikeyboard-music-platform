import {testBindings} from "./testBindings";
// @ts-expect-error Worker JavaScript handler
import {handleScored} from "../worker/scored.js";
import { expect, it } from "vitest";
// @ts-expect-error Production Worker module is JavaScript.
import { examDeck, standardExamConfiguration } from "../worker/examDeck.js";
import { exams } from "../shared/scoring/v1.js";
import {
  QUIZ_QUESTION_BANK,
  scoredQuizCoverage,
} from "../client/src/modules/rhythm-training/quiz/questionBank";
import {
  generateScoredTap,
  scoredTapConfiguration,
} from "../client/src/modules/rhythm-training/exercises/scoredTap";
import { patternMetrics } from "../client/src/modules/rhythm-training/generation/generator";
import type { RhythmTrack } from "../client/src/modules/rhythm-training/types";

const cases = Object.entries(exams).flatMap(([exam, { levels }]) =>
  Array.from({ length: levels }, (_, i) => [exam, i + 1] as const)
);
const chordGroups = [
  ["major","minor"], ["diminished","augmented"], ["sus2","sus4"],
  ["dominant7","major7","minor7"], ["halfDiminished7","diminished7","minorMajor7"],
  ["dominant9","major9","minor9","dominant11","major11","minor11","dominant13","major13","minor13"],
];
const pitchGroups = [
  ["m2","M2","m3","M3"], ["P4","A4","d5","P5"], ["m6","M6","m7","M7","P8"],
  ["P1","P8"], ["M9","m10","P11","P12"],
];
const quizGroupCounts = [4, 3, 2, 4, 3, 3];

it.each(cases)("issues valid %s L%i assessment material", (exam, level) => {
  for (let sample = 0; sample < 32; sample++) {
    if (exam === "tap-rhythm") {
      const track = level as RhythmTrack;
      const config = scoredTapConfiguration(track);
      const exercise = generateScoredTap(track, `assessment-${sample}`);
      expect(exercise.assessmentVersion).toBe(2);
      expect(exercise.pattern.measures).toHaveLength(2);
      expect(exercise.pattern.meter).toEqual(config.meter);
      expect(exercise.pattern.tempo.pulseBpm).toBe(config.pulseBpm);
      const metrics = patternMetrics(exercise.pattern);
      if (level === 1) expect(metrics.restsPerBar.reduce((a,b)=>a+b,0)).toBeGreaterThan(0);
      if (level === 2) {
        const segments = exercise.pattern.measures.flatMap(bar => bar.segments);
        for (const kind of ["note", "rest"])
          expect(segments.some(s => s.duration.denominator === 8 && s.kind === kind)).toBe(true);
      }
      if (level === 3) expect(metrics).toMatchObject({hasDot: true, hasTie: true});
      if (level === 4) expect(metrics).toMatchObject({hasFine: true, hasSnap: true, hasSandwich: true});
      if (level === 6) expect(metrics).toMatchObject({hasQuarterTriplets: true, hasEighthTriplets: true});
      continue;
    }
    const config = standardExamConfiguration(exam, level);
    const deck = examDeck(exam, level, config);
    expect(deck).toHaveLength(10);
    for (const question of deck) {
      const choices = question.choices as {id: string; label: string}[];
      expect(choices.filter(c => c.id === question.correct)).toHaveLength(1);
      expect(new Set(choices.map(c => c.label)).size).toBe(choices.length);
    }
    if (exam.startsWith("chord-")) {
      const groups = new Set(deck.map((q: { correct: string }) => q.correct));
      expect([...groups]).toEqual(expect.arrayContaining(chordGroups[level-1]));
      if (exam === "chord-ear") {
        expect(deck.every((q: {choices: unknown[]; playback: unknown}) =>
          q.choices.length === 3 && JSON.stringify(q.playback) === JSON.stringify(config.playback))).toBe(true);
      }
    }
    if (exam === "note-reading") {
      expect(config.speedLimitSeconds).toBe(level === 6 ? 3 : null);
      if (level === 3) expect(deck.filter((q: {note: {clef: string}}) => q.note.clef === "treble")).toHaveLength(5);
    }
    if (exam === "rhythm-quiz") {
      const bank = QUIZ_QUESTION_BANK[level];
      const byPrompt = new Map(bank.map(q => [q.prompt, q]));
      const skills = new Set(deck.map((q: {prompt: string}) => scoredQuizCoverage(byPrompt.get(q.prompt)!)).filter(Boolean));
      expect(skills.size).toBeGreaterThanOrEqual(quizGroupCounts[level-1]);
    }
    if (exam.startsWith("pitch-")) {
      const expected = exam === "pitch-visual" ? pitchGroups[level-1]
        : level === 1 ? ["Cao hơn","Thấp hơn","Bằng nhau"]
          : level === 3 ? ["P4","Tritone","P5"] : pitchGroups[level-2];
      const answers = deck.map((q: {correct: string}) => q.correct.split(" · ")[0]);
      expect(answers).toEqual(expect.arrayContaining(expected));
      if (exam === "pitch-ear") expect(deck.every((q: {spacing: number}) => q.spacing === 800)).toBe(true);
    }
  }
});

it("has genuinely interchangeable meter-dependent tasks for each L5 quota",()=>{
  const bank=QUIZ_QUESTION_BANK[5];
  expect(bank.length).toBeGreaterThanOrEqual(100);
  for (const meter of [3,6,9]){
    const eligible=bank.filter(q=>scoredQuizCoverage(q)===`l6-${meter}-8-grouping`);
    expect(eligible.length).toBeGreaterThan(1);
    expect(eligible.some(q=>q.id.startsWith("rq-5-4-"))).toBe(true);
  }
});

it("distinguishes every permitted root-position Ear quality from same-size foils",async()=>{
  const {eligibleQualities}=await import("../client/src/modules/chord-recognition/curriculum/levels");
  const {createChord}=await import("../client/src/modules/chord-recognition/theory/chords");
  for(const root of ["C","D","E","F","G","A","B"]){
    const shapes=eligibleQualities(6).map(q=>createChord(root,q.id,{octave:4}).pitches.map(p=>p.midi).join(","));
    expect(new Set(shapes).size).toBe(shapes.length);
  }
});

it.each(["chord-ear","pitch-ear"])("persists two official grants per question for %s",async exam=>{
  const {env,sqlite}=testBindings();const id=crypto.randomUUID();
  const send=(path:string,body:object)=>handleScored(new Request("https://site.test/api/scored/"+path,{method:"POST",headers:{"Content-Type":"application/json","X-Member-Account":"guest"},body:JSON.stringify({id,...body})}),env);
  try{
    const issued=await (await send("start",{exam,level:2})).json();
    expect(issued.question.listening).toBe(true);expect(issued.question.audio).toBeUndefined();
    const cmd={revision:0,requestId:crypto.randomUUID()};
    expect(await (await send("listen",cmd)).json()).toMatchObject({plays:1,audio:expect.any(Array)});
    expect(await (await send("listen",cmd)).json()).toMatchObject({plays:1});
    expect(await (await send("resume",{})).json()).toMatchObject({question:{plays:1}});
    const tabs=await Promise.all([1,2].map(()=>send("listen",{revision:0,requestId:crypto.randomUUID()})));
    expect(tabs.map(r=>r.status).sort()).toEqual([200,409]);
    expect((await send("submit",{action:"answer",choice:0,revision:0})).status).toBe(200);
    await send("submit",{action:"next",revision:1});
    expect((await send("listen",cmd)).status).toBe(409);
    expect(await (await send("listen",{revision:1,requestId:crypto.randomUUID()})).json()).toMatchObject({plays:1});
  }finally{sqlite.close();}
});

it.each([12,-12,0,1])("grades piano by natural pitch class with offset %i",async offset=>{
  const {env,sqlite}=testBindings();const id=crypto.randomUUID();
  const send=(path:string,body:object)=>handleScored(new Request("https://site.test/api/scored/"+path,{method:"POST",headers:{"Content-Type":"application/json","X-Member-Account":"guest"},body:JSON.stringify({id,...body})}),env);
  try{
    const start=await(await send("start",{exam:"note-reading",level:1,configuration:{answerMethod:"piano",autoAdvance:false}})).json();
    const {noteAtDiatonicPosition}=await import("../client/src/modules/note-reading/notation/musicTheory");
    const pitch=noteAtDiatonicPosition(start.question.note.clef,start.question.note.position).pitchValue;
    const reply=await(await send("submit",{revision:0,action:"answer",choice:0,pitch:pitch+offset})).json();
    expect(reply.feedback.status).toBe(offset===1?"incorrect":"correct");
  }finally{sqlite.close();}
});

it("cycles the fourth comparison slot on successive issued Pitch Ear L1 decks",async()=>{
  const {sqlite,env}=testBindings();
  try{
    for(const expected of ["Cao hơn","Thấp hơn","Bằng nhau","Cao hơn"]){
      const id=crypto.randomUUID();
      const response=await handleScored(new Request("https://site.test/api/scored/start",{method:"POST",headers:{"Content-Type":"application/json","X-Member-Account":"guest"},body:JSON.stringify({id,exam:"pitch-ear",level:1})}),env);
      expect(response.status).toBe(200);
      const deck=JSON.parse(String(sqlite.prepare("SELECT deck FROM scored_sessions WHERE id=?").get(id)?.deck));
      expect(deck.filter((q:{correct:string})=>q.correct===expected)).toHaveLength(4);
    }
  }finally{sqlite.close();}
});

it.each(cases.filter(([exam]) => exam !== "tap-rhythm"))(
  "keeps issued %s L%i questions and settings through resume and advance",
  async (exam, level) => {
    const {env,sqlite} = testBindings();
    const id = crypto.randomUUID();
    async function request(path: string, body: object = {}) {
      const res = await handleScored(new Request("https://site.test/api/scored/" + path, {
        method: "POST", headers: {"Content-Type":"application/json","X-Member-Account":"guest"},
        body: JSON.stringify({id,...body}),
      }),env);
      expect(res.status).toBe(200);
      return res.json();
    }
    try {
      const issued = await request("start",{exam,level});
      const saved = () => sqlite.prepare("SELECT configuration, deck FROM scored_sessions WHERE id=?").get(id);
      const original = saved();
      const resumed = await request("resume");
      expect(resumed.question).toEqual(issued.question);
      await request("submit",{revision:0,action:"answer",choice:0});
      const next = await request("submit",{revision:1,action:"next"});
      expect(next.configuration).toEqual(issued.configuration);
      expect(next.revision).toBe(1);
      expect((await request("resume")).question).toEqual(next.question);
      expect(saved()).toEqual(original);
    } finally {sqlite.close();}
  }
);

it("keeps official listening grants across resume for a later assessment version",async()=>{
  const {env,sqlite} = testBindings();
  const id = crypto.randomUUID();
  const call = (path:string,body:object={}) => handleScored(new Request("https://site.test/api/scored/"+path,{
    method:"POST",headers:{"Content-Type":"application/json","X-Member-Account":"guest"},
    body:JSON.stringify({id,...body}),
  }),env);
  try {
    await call("start",{exam:"pitch-ear",level:2});
    sqlite.prepare("UPDATE scored_sessions SET configuration=json_set(configuration,'$.assessmentVersion',3) WHERE id=?").run(id);
    for (let i=0;i<2;i++) {
      const resumed=await (await call("resume")).json();
      expect(resumed.question.listening).toBe(true);
      expect(resumed.question.audio).toBeUndefined();
      expect((await call("listen",{revision:0,requestId:crypto.randomUUID()})).status).toBe(200);
    }
    expect((await call("listen",{revision:0,requestId:crypto.randomUUID()})).status).toBe(409);
  } finally {sqlite.close();}
});

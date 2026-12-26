// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, expect, it } from "vitest";

const read = (file: string) => readFileSync(`client/src/${file}`, "utf8");
const practiceView = read("features/training/practice-view.css");
const trainingModule = read("app/training-module.css");

afterEach(() => { document.head.innerHTML = ""; document.body.innerHTML = ""; });

it.each([
  ["shared buttons last", [practiceView, trainingModule]],
  ["practice view last", [trainingModule, practiceView]],
])("hides the lookup table only while a Scored exam is open (%s)", (_, sheets) => {
  for (const css of sheets) document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
  document.body.innerHTML = `<div class="training-app training-module">
    <button class="training-secondary reference-open"></button><main></main></div>`;
  const display = () => getComputedStyle(document.querySelector(".reference-open")!).display;
  expect(display()).toBe("inline-flex");
  document.querySelector("main")!.innerHTML = '<section class="learning-exam"></section>';
  expect(display()).toBe("none");
});

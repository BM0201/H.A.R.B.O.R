import { test } from "node:test";
import assert from "node:assert/strict";
import { stageState } from "./queries";

test("la etapa actual gana aunque tenga su propio registro", () => {
  assert.equal(stageState(5, 5, true), "current");
});

test("lo anterior queda cumplido, con registro o sin él", () => {
  assert.equal(stageState(1, 5, true), "done");
  assert.equal(stageState(2, 5, false), "done");
});

test("lo que falta queda futuro", () => {
  assert.equal(stageState(6, 5, false), "future");
});

test("una etapa alcanzada fuera de orden cuenta como cumplida", () => {
  assert.equal(stageState(7, 5, true), "done");
});

import assert from "node:assert/strict";
import test from "node:test";
import { nextStepFor } from "@/contexts/receiving/application/find-received";

// La recepción son dos momentos: confirmar en Doral y pesar acá. Lo que la
// pantalla hace al reescanear depende solo de en cuál está el paquete.

test("confirmado en Doral y sin peso → toca pesarlo", () => {
  assert.equal(nextStepFor({ status: "RECEIVED_ORIGIN", weightOriginLb: null }), "weigh");
});

test("ya pesado → no se vuelve a pesar", () => {
  assert.equal(nextStepFor({ status: "RECEIVED_ORIGIN", weightOriginLb: 4.2 }), "done");
});

test("sin dueño → primero el casillero, aunque no tenga peso", () => {
  assert.equal(nextStepFor({ status: "ORPHAN", weightOriginLb: null }), "assign-owner");
  assert.equal(nextStepFor({ status: "ORPHAN", weightOriginLb: 4.2 }), "assign-owner");
});

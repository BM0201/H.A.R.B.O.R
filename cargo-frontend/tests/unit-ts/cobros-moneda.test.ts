import { strict as assert } from "node:assert";
import test from "node:test";

import { formatMoneyByCurrency as money } from "@/lib/money";

test("solo dólares: no inventa córdobas", () => {
  assert.equal(money({ NIO: 0, USD: 33 }), "$33.00");
});

test("solo córdobas", () => {
  assert.equal(money({ NIO: 150, USD: 0 }), "C$150.00");
});

test("las dos monedas se muestran aparte, nunca sumadas", () => {
  assert.equal(money({ NIO: 150, USD: 33 }), "C$150.00 · $33.00");
});

test("sin cobros del día", () => {
  assert.equal(money({ NIO: 0, USD: 0 }), "C$0.00");
});

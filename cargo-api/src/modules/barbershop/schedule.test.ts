import assert from "node:assert/strict";
import test from "node:test";
import { appointmentEnd, overlaps } from "@/modules/barbershop/schedule";

const at = (hhmm: string) => new Date(`2026-12-11T${hhmm}:00Z`);

test("appointmentEnd suma la duración del servicio", () => {
  assert.equal(appointmentEnd(at("10:00"), 45).toISOString(), at("10:45").toISOString());
});

test("overlaps: citas que se pisan chocan; consecutivas no", () => {
  assert.equal(overlaps(at("10:00"), at("10:30"), at("10:15"), at("10:45")), true);
  assert.equal(overlaps(at("10:00"), at("11:00"), at("10:15"), at("10:30")), true); // una dentro de otra
  assert.equal(overlaps(at("10:00"), at("10:30"), at("10:30"), at("11:00")), false); // consecutivas
  assert.equal(overlaps(at("10:00"), at("10:30"), at("12:00"), at("12:30")), false);
});

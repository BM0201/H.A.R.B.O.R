import assert from "node:assert/strict";
import test from "node:test";
import { suggestRoute, distanceKm } from "@/contexts/delivery/domain/route";

const A = { id: "a", location: { lat: 12.0, lng: -86.0 } };
const B = { id: "b", location: { lat: 12.1, lng: -86.0 } };
const C = { id: "c", location: { lat: 12.3, lng: -86.0 } };
const N = { id: "n", location: null };

test("distancia: 0.1° de latitud ≈ 11 km", () => {
  assert.ok(Math.abs(distanceKm(A.location, B.location) - 11.1) < 0.2);
});

test("ruta: vecino más cercano desde el GPS del repartidor, sin pin al final", () => {
  const r = suggestRoute([C, N, A, B], { lat: 11.95, lng: -86.0 });
  assert.deepEqual(r.map((s) => s.id), ["a", "b", "c", "n"]);
  assert.equal(r[3].legKm, null);
  assert.ok((r[1].legKm ?? 0) > 10);
});

test("ruta sin GPS: arranca por la primera parada (la que más espera)", () => {
  assert.deepEqual(suggestRoute([C, A, B], null).map((s) => s.id), ["c", "b", "a"]);
});

test("ruta vacía o solo sin pin no revienta", () => {
  assert.deepEqual(suggestRoute([], null), []);
  assert.deepEqual(suggestRoute([N], null).map((s) => s.id), ["n"]);
});

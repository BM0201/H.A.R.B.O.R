import assert from "node:assert/strict";
import test from "node:test";
import { lookupCarrierTracking, clearCarrierTrackingCache } from "@/contexts/receiving/infrastructure/easypost-tracker";
import { easyPostStatusLabel, toCarrierTracking } from "@/contexts/receiving/domain/carrier-tracking";

const SAMPLE = {
  status: "in_transit",
  carrier: "USPS",
  public_url: "https://track.easypost.com/x",
  tracking_details: [
    { message: "Pre-Shipment Info Sent", status: "pre_transit", datetime: "2026-10-01T10:00:00Z", tracking_location: null },
    { message: "Arrived at Facility", status: "in_transit", datetime: "2026-10-02T08:00:00Z", tracking_location: { city: "MIAMI", state: "FL", country: "US" } },
  ],
};

test("estados de EasyPost en español; desconocido cae en 'sin datos'", () => {
  assert.equal(easyPostStatusLabel("delivered"), "Entregado en la bodega de Miami");
  assert.equal(easyPostStatusLabel("algo_nuevo"), "Sin datos del transportista todavía");
});

test("respuesta → eventos más recientes primero, con lugar", () => {
  const t = toCarrierTracking(SAMPLE);
  assert.equal(t.statusLabel, "En camino a Miami");
  assert.equal(t.events[0].message, "Arrived at Facility");
  assert.equal(t.events[0].place, "MIAMI, FL, US");
});

test("sin API key no llama a nadie", async () => {
  let called = false;
  const r = await lookupCarrierTracking("EZ1000000001", "USPS", {
    apiKey: "",
    fetchImpl: (async () => ((called = true), new Response("{}"))) as typeof fetch,
  });
  assert.deepEqual(r, { configured: false });
  assert.equal(called, false);
});

test("con key: Basic auth, form-urlencoded, carrier opcional, y caché", async () => {
  clearCarrierTrackingCache();
  const calls: { headers: Record<string, string>; body: string }[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    calls.push({ headers: init.headers as Record<string, string>, body: String(init.body) });
    return new Response(JSON.stringify(SAMPLE), { status: 200 });
  }) as unknown as typeof fetch;
  const r1 = await lookupCarrierTracking("EZ1000000001", "USPS", { apiKey: "EZTKabc", fetchImpl, now: () => 0 });
  const r2 = await lookupCarrierTracking("ez1000000001", "USPS", { apiKey: "EZTKabc", fetchImpl, now: () => 1000 });
  assert.ok(r1.configured && r1.ok && r2.configured && r2.ok);
  assert.equal(calls.length, 1, "la segunda consulta sale de la caché");
  assert.equal(calls[0].headers.Authorization, `Basic ${Buffer.from("EZTKabc:").toString("base64")}`);
  assert.match(calls[0].body, /tracker%5Btracking_code%5D=EZ1000000001/);
  assert.match(calls[0].body, /tracker%5Bcarrier%5D=USPS/);
});

test("error de EasyPost o caída de red → mensaje, nunca excepción", async () => {
  clearCarrierTrackingCache();
  const bad = (async () => new Response(JSON.stringify({ error: { message: "Invalid tracking code" } }), { status: 422 })) as unknown as typeof fetch;
  assert.deepEqual(await lookupCarrierTracking("X1", null, { apiKey: "k", fetchImpl: bad }), {
    configured: true,
    ok: false,
    message: "Invalid tracking code",
  });
  const down = (async () => {
    throw new Error("ECONNRESET");
  }) as unknown as typeof fetch;
  const r = await lookupCarrierTracking("X2", null, { apiKey: "k", fetchImpl: down });
  assert.equal(r.configured && !r.ok, true);
});

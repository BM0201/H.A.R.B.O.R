import { test } from "node:test";
import assert from "node:assert/strict";
import { nextCasilleroCode } from "@/contexts/customers/domain/casillero-code";
import { parseOriginAddress, shippingAddressFor, compactName } from "@/contexts/customers/domain/mailbox-address";
import { whatsappUrl } from "@/contexts/customers/domain/phone";
import { parseLocation } from "@/contexts/customers/domain/location";

test("casillero: primer código y correlativo con relleno", () => {
  assert.equal(nextCasilleroCode(null), "NIC-00001");
  assert.equal(nextCasilleroCode(41), "NIC-00042");
});

test("casillero: pasado 99999 crece, no se trunca", () => {
  assert.equal(nextCasilleroCode(99999), "NIC-100000");
});

test("casillero: correlativo inválido es error, no un código raro", () => {
  assert.throws(() => nextCasilleroCode(-1));
  assert.throws(() => nextCasilleroCode(1.5));
});

test("dirección origen: sin configurar o incompleta -> null (nunca inventar)", () => {
  assert.equal(parseOriginAddress(null), null);
  assert.equal(parseOriginAddress("no-json"), null);
  assert.equal(parseOriginAddress(JSON.stringify({ line1: "x", city: "Doral", state: "FL" })), null);
  assert.equal(parseOriginAddress(JSON.stringify({ line1: " ", city: "Doral", state: "FL", zip: "33172" })), null);
});

test("nombre compacto como se rotula: sin tildes ni espacios", () => {
  assert.equal(compactName("  bayardo  MENDOZA "), "BayardoMendoza");
  assert.equal(compactName("José Álvarez-Ñuñez"), "JoseAlvarezNunez");
});

test("dirección de envío: misma calle para todos, destinatario por modalidad", () => {
  const origin = parseOriginAddress(JSON.stringify({ line1: "8000 NW 25th St", city: "Doral", state: "FL", zip: "33122" }));
  assert.ok(origin);
  const a = shippingAddressFor(origin, "Bayardo Mendoza");
  assert.equal(a.recipientAir, "AereoBMcargo BayardoMendoza");
  assert.equal(a.recipientSea, "MaritimoBMcargo BayardoMendoza");
  assert.equal(a.line1, "8000 NW 25th St");
  assert.equal(shippingAddressFor(origin, "Otra Persona").line1, a.line1);
});

test("WhatsApp: 8 dígitos = Nicaragua, con código de país se respeta, corto = sin enlace", () => {
  assert.equal(whatsappUrl("8888-1234"), "https://wa.me/50588881234");
  assert.equal(whatsappUrl("+505 8888 1234"), "https://wa.me/50588881234");
  assert.equal(whatsappUrl("+1 (305) 555-0100"), "https://wa.me/13055550100");
  assert.equal(whatsappUrl("123"), null);
  assert.equal(whatsappUrl(null), null);
});

test("ubicación: coordenadas sueltas y enlaces de Google Maps / WhatsApp", () => {
  assert.deepEqual(parseLocation("12.136389, -86.251389"), { ok: true, value: { lat: 12.136389, lng: -86.251389 } });
  assert.deepEqual(parseLocation("https://maps.google.com/?q=12.13,-86.25"), { ok: true, value: { lat: 12.13, lng: -86.25 } });
  assert.deepEqual(parseLocation("https://www.google.com/maps/@12.1,-86.2,17z"), { ok: true, value: { lat: 12.1, lng: -86.2 } });
  // El pin del lugar (!3d!4d) gana sobre el centro del mapa (@).
  assert.deepEqual(
    parseLocation("https://www.google.com/maps/place/X/@12.0,-86.0,17z/data=!3d12.5!4d-86.5"),
    { ok: true, value: { lat: 12.5, lng: -86.5 } },
  );
});

test("ubicación: enlace corto, texto suelto y fuera de rango se rechazan con motivo", () => {
  assert.deepEqual(parseLocation("https://maps.app.goo.gl/abc123"), { ok: false, reason: "SHORT_LINK" });
  assert.deepEqual(parseLocation("de la rotonda 2c al lago"), { ok: false, reason: "UNREADABLE" });
  assert.deepEqual(parseLocation("120, -86"), { ok: false, reason: "OUT_OF_RANGE" });
});

test("código del portal: 6 dígitos, tolera espacios, se arma con dígitos aleatorios", async () => {
  const { buildAccessCode, isWellFormedAccessCode, normalizeAccessCode } = await import("@/contexts/customers/domain/access-code");
  let i = 0;
  assert.equal(buildAccessCode(() => [4, 8, 2, 9, 1, 3][i++]), "482913");
  assert.equal(normalizeAccessCode(" 482 913 "), "482913");
  assert.equal(isWellFormedAccessCode("482-913"), true);
  assert.equal(isWellFormedAccessCode("48291"), false);
  assert.equal(isWellFormedAccessCode("48a913"), false);
  assert.throws(() => buildAccessCode(() => 10));
});

test("código del portal: al 5º intento fallido se bloquea 15 min y reinicia el contador", async () => {
  const { afterFailedAttempt } = await import("@/contexts/customers/domain/access-code");
  const now = new Date("2026-10-26T12:00:00Z");
  assert.deepEqual(afterFailedAttempt(0, now), { failedAttempts: 1, lockedUntil: null });
  const locked = afterFailedAttempt(4, now);
  assert.equal(locked.failedAttempts, 0);
  assert.equal(locked.lockedUntil?.toISOString(), "2026-10-26T12:15:00.000Z");
});

test("código del casillero: son los últimos 4 dígitos del teléfono, en cualquier formato", async () => {
  const { phoneLast4 } = await import("@/contexts/customers/domain/phone");
  assert.equal(phoneLast4("+505 8777 0001"), "0001");
  assert.equal(phoneLast4("8111-2233"), "2233");
  assert.equal(phoneLast4("22-33"), "2233"); // los separadores no cuentan
  assert.equal(phoneLast4("123"), null);
  assert.equal(phoneLast4(null), null);
});

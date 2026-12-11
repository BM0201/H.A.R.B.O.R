/**
 * Casilleros (Prisma + auditoría). El guard de capacidad (`customer.create` /
 * `customer.edit`) lo aplica el route handler.
 */
import { randomInt } from "node:crypto";
import { Prisma, type PackageStatus } from "@prisma/client";
import { hashPassword } from "@/modules/auth/password";
import { buildAccessCode } from "@/contexts/customers/domain/access-code";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/modules/audit/service";
import { carrierTrackingUrl } from "@/contexts/receiving";
import { nextCasilleroCode } from "@/contexts/customers/domain/casillero-code";
import {
  ORIGIN_ADDRESS_SETTING_KEY,
  parseOriginAddress,
  shippingAddressFor,
} from "@/contexts/customers/domain/mailbox-address";
import { phoneDigits, whatsappUrl } from "@/contexts/customers/domain/phone";
import { LOCATION_ERROR, parseLocation } from "@/contexts/customers/domain/location";
import type { CreateCustomerDTO, UpdateCustomerDTO } from "@/contexts/customers/interfaces/dto";

const CODE_RETRIES = 5;

/** "Esperando": el cliente ya compró y el paquete viene en camino. */
export const WAITING_STATUSES: PackageStatus[] = ["PRE_ALERTED", "RECEIVED_ORIGIN", "CONSOLIDATED", "IN_TRANSIT", "IN_CUSTOMS"];
/** "Listo": llegó a Nicaragua — para retirar o para que salga el repartidor. */
export const READY_STATUSES: PackageStatus[] = ["AVAILABLE"];

export async function readOriginAddress() {
  const row = await prisma.systemSetting.findUnique({ where: { key: ORIGIN_ADDRESS_SETTING_KEY } });
  return parseOriginAddress(row?.value);
}

async function maxCasilleroNumber(): Promise<number | null> {
  // Numérico, no por orden de texto: NIC-100000 < NIC-99999 como string.
  const rows = await prisma.$queryRaw<{ max: number | null }[]>`
    SELECT MAX(CAST(SUBSTRING("code" FROM 5) AS INTEGER)) AS max
    FROM "Customer" WHERE "code" ~ '^NIC-[0-9]+$'`;
  return rows[0]?.max ?? null;
}

const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

export class DeliveryAddressRequiredError extends Error {
  constructor() {
    super("DELIVERY_ADDRESS_REQUIRED");
  }
}

export class InvalidLocationError extends Error {
  constructor(public readonly userMessage: string) {
    super("INVALID_DELIVERY_LOCATION");
  }
}

/** undefined = no tocar el pin; null/"" = quitarlo; texto = leer coordenadas (o error con qué pegar). */
function locationData(input: string | null | undefined) {
  if (input === undefined) return {};
  if (!input) return { deliveryLat: null, deliveryLng: null };
  const parsed = parseLocation(input);
  if (!parsed.ok) throw new InvalidLocationError(LOCATION_ERROR[parsed.reason]);
  return { deliveryLat: parsed.value.lat, deliveryLng: parsed.value.lng };
}

type Counts = { total: number; waiting: number; ready: number };

async function packageCounts(customerIds: string[]): Promise<Map<string, Counts>> {
  const rows = customerIds.length
    ? await prisma.package.groupBy({
        by: ["customerId", "status"],
        where: { customerId: { in: customerIds } },
        _count: { _all: true },
      })
    : [];
  const out = new Map<string, Counts>();
  for (const r of rows) {
    if (!r.customerId) continue;
    const c = out.get(r.customerId) ?? { total: 0, waiting: 0, ready: 0 };
    c.total += r._count._all;
    if (WAITING_STATUSES.includes(r.status)) c.waiting += r._count._all;
    if (READY_STATUSES.includes(r.status)) c.ready += r._count._all;
    out.set(r.customerId, c);
  }
  return out;
}

export async function listCustomers(filters: { q?: string; includeInactive?: boolean }) {
  const q = filters.q?.trim() ?? "";
  const contains = (v: string) => ({ contains: v, mode: "insensitive" as const });
  // Teléfono: se guarda como lo tecleó cada quien ("8888-1234", "+505 8888 1234"),
  // así que una búsqueda numérica compara dígitos contra dígitos, no texto.
  const digits = /[a-z]/i.test(q) ? "" : phoneDigits(q);
  const customers = await prisma.customer.findMany({
    where: {
      ...(filters.includeInactive ? {} : { isActive: true }),
      ...(q && digits.length < 4
        ? { OR: [{ code: contains(q) }, { displayName: contains(q) }, { legalName: contains(q) }, { phone: contains(q) }] }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    // shortcut: la búsqueda por dígitos filtra en memoria; con miles de casilleros, pasar a una columna de dígitos indexada.
    take: q && digits.length >= 4 ? 5000 : 100,
    select: { id: true, code: true, displayName: true, phone: true, isActive: true, deliveryMode: true, createdAt: true },
  });
  const filtered = (
    q && digits.length >= 4
      ? customers.filter((c) => phoneDigits(c.phone).includes(digits) || phoneDigits(c.code).includes(digits))
      : customers
  ).slice(0, 100);
  const [counts, origin] = await Promise.all([packageCounts(filtered.map((c) => c.id)), readOriginAddress()]);
  return {
    // La dirección de Doral es la misma para todos: viaja una vez con la lista.
    origin,
    items: filtered.map((c) => ({
      ...c,
      whatsappUrl: whatsappUrl(c.phone),
      packages: counts.get(c.id) ?? { total: 0, waiting: 0, ready: 0 },
    })),
  };
}

export async function getCustomer(id: string) {
  const [customer, origin, counts] = await Promise.all([
    prisma.customer.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        code: true,
        displayName: true,
        legalName: true,
        taxId: true,
        phone: true,
        email: true,
        isActive: true,
        deliveryMode: true,
        deliveryAddress: true,
        deliveryLat: true,
        deliveryLng: true,
        portalCodeSetAt: true,
        createdAt: true,
        packages: {
          orderBy: { updatedAt: "desc" },
          take: 50,
          select: {
            id: true,
            trackingCode: true,
            status: true,
            mode: true,
            originCarrier: true,
            originTrackingNumber: true,
            weightOriginLb: true,
            quoteSubtotal: true,
            updatedAt: true,
          },
        },
      },
    }),
    readOriginAddress(),
    packageCounts([id]),
  ]);
  const { portalCodeSetAt, ...rest } = customer;
  return {
    ...rest,
    // Solo si tiene código y desde cuándo: el código en sí no existe en ningún lado (solo su hash).
    accessCodeSetAt: portalCodeSetAt,
    deliveryLat: customer.deliveryLat == null ? null : Number(customer.deliveryLat),
    deliveryLng: customer.deliveryLng == null ? null : Number(customer.deliveryLng),
    whatsappUrl: whatsappUrl(customer.phone),
    shippingAddress: origin ? shippingAddressFor(origin, customer.displayName) : null,
    counts: counts.get(id) ?? { total: 0, waiting: 0, ready: 0 },
    packages: customer.packages.map((p) => ({
      ...p,
      weightOriginLb: p.weightOriginLb == null ? null : Number(p.weightOriginLb),
      quoteSubtotal: p.quoteSubtotal == null ? null : Number(p.quoteSubtotal),
      carrierUrl: p.originTrackingNumber ? carrierTrackingUrl(p.originCarrier, p.originTrackingNumber) : null,
    })),
  };
}

/**
 * Genera (o reemplaza) el código personal del portal. Devuelve el código UNA vez
 * para que el admin de sucursal se lo dé al cliente; se guarda solo el hash.
 * El guard (`customer.access_code.manage`) lo aplica el route handler.
 */
export async function issueAccessCode(customerId: string, actorUserId: string): Promise<{ code: string }> {
  const code = buildAccessCode(() => randomInt(10));
  await prisma.customer.update({
    where: { id: customerId },
    data: { portalCodeHash: hashPassword(code), portalCodeSetAt: new Date(), portalFailedAttempts: 0, portalLockedUntil: null },
  });
  await logAuditEvent({
    actorUserId,
    module: "customers",
    action: "CUSTOMER_PORTAL_CODE_ISSUED",
    entityType: "Customer",
    entityId: customerId,
    metadataJson: {}, // nunca el código
  });
  return { code };
}

export async function createCustomer(input: CreateCustomerDTO, actorUserId: string) {
  const location = locationData(input.deliveryLocation);
  for (let attempt = 1; ; attempt++) {
    const code = nextCasilleroCode(await maxCasilleroNumber());
    try {
      const customer = await prisma.customer.create({
        data: {
          code,
          legalName: input.name,
          displayName: input.name,
          phone: input.phone,
          email: input.email ?? null,
          taxId: input.taxId ?? null,
          deliveryMode: input.deliveryMode,
          deliveryAddress: input.deliveryAddress ?? null,
          ...location,
        },
      });
      await logAuditEvent({
        actorUserId,
        module: "customers",
        action: "CUSTOMER_CREATED",
        entityType: "Customer",
        entityId: customer.id,
        metadataJson: { code, deliveryMode: input.deliveryMode },
      });
      return getCustomer(customer.id);
    } catch (error) {
      // Dos altas simultáneas leyeron el mismo máximo: la base rechaza el código repetido, se recalcula.
      if (isUniqueViolation(error) && attempt < CODE_RETRIES) continue;
      throw error;
    }
  }
}

export async function updateCustomer(id: string, patch: UpdateCustomerDTO, actorUserId: string) {
  const before = await prisma.customer.findUniqueOrThrow({ where: { id } });
  const mode = patch.deliveryMode ?? before.deliveryMode;
  const address = patch.deliveryAddress !== undefined ? patch.deliveryAddress : before.deliveryAddress;
  if (mode === "HOME_DELIVERY" && !address) throw new DeliveryAddressRequiredError();

  const { name, deliveryLocation, ...rest } = patch;
  await prisma.customer.update({
    where: { id },
    data: {
      ...rest,
      ...locationData(deliveryLocation),
      ...(name !== undefined ? { legalName: name, displayName: name } : {}),
    },
  });
  await logAuditEvent({
    actorUserId,
    module: "customers",
    action: "CUSTOMER_UPDATED",
    entityType: "Customer",
    entityId: id,
    metadataJson: {
      before: {
        name: before.displayName,
        phone: before.phone,
        deliveryMode: before.deliveryMode,
        deliveryAddress: before.deliveryAddress,
        isActive: before.isActive,
      },
      after: patch,
    },
  });
  return getCustomer(id);
}

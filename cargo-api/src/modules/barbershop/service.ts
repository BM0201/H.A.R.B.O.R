/**
 * Barbería v1 — catálogo de servicios, agenda de citas y cobro.
 *
 * Reutiliza lo que ya existe: el cliente es un `Customer` (nombre + teléfono),
 * la venta es una `SaleOrder` con una línea sin paquete, y el cobro entra por
 * la misma caja que el flete (`collectFreightPayment`).
 */
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/modules/audit/service";
import { collectFreightPayment } from "@/contexts/billing";
import { createCustomer, createCustomerSchema } from "@/contexts/customers";
import { appointmentEnd, overlaps } from "@/modules/barbershop/schedule";

export const serviceSchema = z.object({
  branchId: z.string().cuid().optional(),
  name: z.string().trim().min(2).max(80),
  price: z.number().positive().max(1_000_000),
  currency: z.enum(["NIO", "USD"]).default("NIO"),
  durationMin: z.number().int().min(5).max(480).default(30),
});

export const serviceUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    price: z.number().positive().max(1_000_000),
    durationMin: z.number().int().min(5).max(480),
    isActive: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Nada que actualizar" });

export const bookSchema = z
  .object({
    branchId: z.string().cuid().optional(),
    serviceItemId: z.string().cuid(),
    barberUserId: z.string().cuid().nullable().optional(),
    startsAt: z.string().datetime(),
    customerId: z.string().cuid().optional(),
    newCustomer: z.object({ name: z.string(), phone: z.string() }).optional(),
    notes: z.string().trim().max(300).nullable().optional(),
  })
  .refine((v) => Boolean(v.customerId) !== Boolean(v.newCustomer), { message: "Elegí un cliente o creá uno nuevo" });

export class BarbershopError extends Error {
  constructor(public readonly code: "NOT_FOUND" | "CONFLICT" | "VALIDATION_ERROR", message: string) {
    super(message);
    this.name = "BarbershopError";
  }
}

const money = (n: unknown) => Number(n);

export async function listServices(branchId: string, includeInactive: boolean) {
  const rows = await prisma.serviceItem.findMany({
    where: { branchId, ...(includeInactive ? {} : { isActive: true }) },
    orderBy: { name: "asc" },
    select: { id: true, name: true, price: true, currency: true, durationMin: true, isActive: true },
  });
  return rows.map((r) => ({ ...r, price: money(r.price) }));
}

export async function createService(branchId: string, input: z.infer<typeof serviceSchema>, actorUserId: string) {
  const exists = await prisma.serviceItem.findUnique({ where: { branchId_name: { branchId, name: input.name } }, select: { id: true } });
  if (exists) throw new BarbershopError("CONFLICT", "Ya existe un servicio con ese nombre");
  const row = await prisma.serviceItem.create({
    data: { branchId, name: input.name, price: input.price, currency: input.currency, durationMin: input.durationMin },
  });
  await logAuditEvent({ actorUserId, branchId, module: "barbershop", action: "SERVICE_CREATED", entityType: "ServiceItem", entityId: row.id, metadataJson: { name: row.name, price: input.price } });
  return row.id;
}

export async function updateService(id: string, branchId: string, patch: z.infer<typeof serviceUpdateSchema>, actorUserId: string) {
  const { count } = await prisma.serviceItem.updateMany({ where: { id, branchId }, data: patch });
  if (count === 0) throw new BarbershopError("NOT_FOUND", "Servicio no encontrado");
  await logAuditEvent({ actorUserId, branchId, module: "barbershop", action: "SERVICE_UPDATED", entityType: "ServiceItem", entityId: id, metadataJson: patch });
}

/** Miembros activos de la sucursal: cualquiera puede figurar como quien atiende. */
export async function listBarbers(branchId: string) {
  const rows = await prisma.userBranchRole.findMany({
    where: { branchId, isActive: true, user: { isActive: true } },
    select: { user: { select: { id: true, fullName: true } } },
    distinct: ["userId"],
    orderBy: { user: { fullName: "asc" } },
  });
  return rows.map((r) => r.user);
}

export async function listAppointments(branchId: string, from: Date, to: Date) {
  const rows = await prisma.appointment.findMany({
    where: { branchId, startsAt: { gte: from, lt: to } },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      status: true,
      notes: true,
      customer: { select: { id: true, displayName: true, phone: true } },
      serviceItem: { select: { name: true, price: true, currency: true } },
      barber: { select: { id: true, fullName: true } },
    },
  });
  return rows.map((r) => ({ ...r, serviceItem: { ...r.serviceItem, price: money(r.serviceItem.price) } }));
}

async function assertBarberFree(db: Pick<typeof prisma, "appointment">, barberUserId: string, startsAt: Date, endsAt: Date) {
  // Ventana acotada por la duración máxima (8 h); el choque exacto lo decide `overlaps`.
  const near = await db.appointment.findMany({
    where: { barberUserId, status: "BOOKED", startsAt: { gte: new Date(startsAt.getTime() - 8 * 3_600_000), lt: endsAt } },
    select: { startsAt: true, endsAt: true },
  });
  if (near.some((a) => overlaps(startsAt, endsAt, a.startsAt, a.endsAt))) {
    throw new BarbershopError("CONFLICT", "Ese barbero ya tiene una cita a esa hora");
  }
}

export async function bookAppointment(branchId: string, input: z.infer<typeof bookSchema>, actorUserId: string) {
  const service = await prisma.serviceItem.findFirst({ where: { id: input.serviceItemId, branchId, isActive: true } });
  if (!service) throw new BarbershopError("NOT_FOUND", "Servicio no disponible en esta barbería");

  const startsAt = new Date(input.startsAt);
  const endsAt = appointmentEnd(startsAt, service.durationMin);

  if (input.barberUserId) {
    const member = await prisma.userBranchRole.findFirst({ where: { branchId, userId: input.barberUserId, isActive: true }, select: { id: true } });
    if (!member) throw new BarbershopError("VALIDATION_ERROR", "Esa persona no trabaja en esta barbería");
  }

  // Antes de crear un cliente nuevo: si el horario ya choca, no dejamos un cliente huérfano.
  if (input.barberUserId) await assertBarberFree(prisma, input.barberUserId, startsAt, endsAt);

  let customerId = input.customerId;
  if (customerId) {
    const c = await prisma.customer.findFirst({ where: { id: customerId, isActive: true }, select: { id: true } });
    if (!c) throw new BarbershopError("NOT_FOUND", "Cliente no encontrado");
  } else {
    const parsed = createCustomerSchema.safeParse(input.newCustomer);
    if (!parsed.success) throw new BarbershopError("VALIDATION_ERROR", "Nombre (3+ letras) y teléfono válido del cliente");
    customerId = (await createCustomer(parsed.data, actorUserId)).id;
  }

  const id = await prisma.$transaction(
    async (tx) => {
      if (input.barberUserId) await assertBarberFree(tx, input.barberUserId, startsAt, endsAt);
      const row = await tx.appointment.create({
        data: {
          branchId,
          customerId: customerId as string,
          serviceItemId: service.id,
          barberUserId: input.barberUserId ?? null,
          startsAt,
          endsAt,
          notes: input.notes ?? null,
          createdByUserId: actorUserId,
        },
      });
      return row.id;
    },
    // Serializable: dos reservas simultáneas del mismo barbero no pueden pasar ambas el chequeo.
    { isolationLevel: "Serializable" },
  );

  await logAuditEvent({ actorUserId, branchId, module: "barbershop", action: "APPOINTMENT_BOOKED", entityType: "Appointment", entityId: id, metadataJson: { customerId, serviceItemId: service.id, startsAt: input.startsAt } });
  return id;
}

/** Cancelar o marcar "no vino". Sólo una cita todavía pendiente. */
export async function closeAppointment(id: string, branchId: string, status: "CANCELLED" | "NO_SHOW", actorUserId: string) {
  const { count } = await prisma.appointment.updateMany({ where: { id, branchId, status: "BOOKED", saleOrderId: null }, data: { status } });
  if (count === 0) throw new BarbershopError("CONFLICT", "La cita ya no está pendiente");
  await logAuditEvent({ actorUserId, branchId, module: "barbershop", action: `APPOINTMENT_${status}`, entityType: "Appointment", entityId: id });
}

/**
 * Cobra la cita: crea la venta (una línea = el servicio, precio congelado),
 * registra el pago en la caja abierta y la marca atendida. Reintentable: si el
 * pago falló después de crear la venta, el reintento reusa esa misma venta.
 */
export async function chargeAppointment(input: {
  appointmentId: string;
  branchId: string;
  actorUserId: string;
  cashSessionId: string;
  method: "CASH" | "CARD" | "TRANSFER";
}) {
  const { saleOrderId, currency } = await prisma.$transaction(async (tx) => {
    const appt = await tx.appointment.findFirst({
      where: { id: input.appointmentId, branchId: input.branchId },
      select: { id: true, status: true, saleOrderId: true, customerId: true, serviceItem: { select: { name: true, price: true, currency: true } } },
    });
    if (!appt) throw new BarbershopError("NOT_FOUND", "Cita no encontrada");
    if (appt.status !== "BOOKED") throw new BarbershopError("CONFLICT", "La cita ya no está pendiente");
    if (appt.saleOrderId) return { saleOrderId: appt.saleOrderId, currency: appt.serviceItem.currency };

    const price = appt.serviceItem.price;
    const order = await tx.saleOrder.create({
      data: {
        orderNumber: `BRB-${randomBytes(5).toString("hex").toUpperCase()}`,
        branchId: input.branchId,
        customerId: appt.customerId,
        createdByUserId: input.actorUserId,
        status: "PENDING_PAYMENT",
        subtotal: price,
        grandTotal: price,
        currencyCode: appt.serviceItem.currency,
        requiresTransport: false,
        saleOccurredAt: new Date(),
        lines: { create: [{ description: appt.serviceItem.name, quantity: 1, unitPrice: price, lineSubtotal: price }] },
      },
    });
    await tx.appointment.update({ where: { id: appt.id }, data: { saleOrderId: order.id } });
    return { saleOrderId: order.id, currency: appt.serviceItem.currency };
  });

  try {
    await collectFreightPayment({
      saleOrderId,
      cashSessionId: input.cashSessionId,
      actorUserId: input.actorUserId,
      branchId: input.branchId,
      method: input.method,
      currencyCode: currency,
    });
  } catch (error) {
    // Ya cobrada en un intento anterior: sólo falta cerrar la cita.
    if (!(error instanceof Error && error.message === "ALREADY_PAID")) throw error;
  }

  await prisma.appointment.update({ where: { id: input.appointmentId }, data: { status: "DONE" } });
  return { saleOrderId };
}

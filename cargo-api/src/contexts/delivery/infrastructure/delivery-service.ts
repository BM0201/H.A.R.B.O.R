/**
 * Reparto a domicilio. Un paquete DISPONIBLE de un cliente con
 * `deliveryMode = HOME_DELIVERY` no espera en el mostrador: entra a la cola del
 * repartidor (rol COURIER). Los de `PICKUP` siguen en el mostrador.
 *
 * shortcut: "Entregado" no cobra ni pide evidencia (firma/foto) — el cobro
 * contra entrega exige caja abierta del repartidor (PASO R.3); se agrega cuando
 * el dueño defina si el repartidor cobra o el cliente paga antes.
 */
import { prisma } from "@/lib/prisma";
import { advancePackage } from "@/contexts/cargo";
import { whatsappUrl } from "@/contexts/customers";
import { suggestRoute, type Point } from "@/contexts/delivery/domain/route";

/**
 * `branchIds` null = acceso global (master/owner). `start` = dónde está el
 * repartidor (GPS del teléfono): ordena las paradas por cercanía desde ahí.
 */
export async function listDeliveryQueue(branchIds: string[] | null, start: Point | null = null) {
  const branchScope = branchIds ? { currentBranchId: { in: branchIds } } : {};
  const [ready, upcoming] = await Promise.all([
    prisma.package.findMany({
      where: { status: "AVAILABLE", customer: { deliveryMode: "HOME_DELIVERY" }, ...branchScope },
      orderBy: { availableAt: "asc" },
      select: {
        id: true,
        trackingCode: true,
        mode: true,
        weightOriginLb: true,
        quoteSubtotal: true,
        availableAt: true,
        customer: {
          select: { id: true, code: true, displayName: true, phone: true, deliveryAddress: true, deliveryLat: true, deliveryLng: true },
        },
      },
    }),
    prisma.package.count({
      where: { status: { in: ["IN_TRANSIT", "IN_CUSTOMS"] }, customer: { deliveryMode: "HOME_DELIVERY" } },
    }),
  ]);

  // Una parada por cliente: el repartidor lleva todos sus paquetes en un viaje.
  const stops = new Map<
    string,
    {
      customerId: string;
      code: string;
      name: string;
      phone: string | null;
      whatsappUrl: string | null;
      address: string | null;
      location: Point | null;
      packages: { id: string; trackingCode: string; mode: string; weightLb: number | null; amount: number | null; availableAt: Date | null }[];
    }
  >();
  for (const p of ready) {
    if (!p.customer) continue;
    const stop = stops.get(p.customer.id) ?? {
      customerId: p.customer.id,
      code: p.customer.code,
      name: p.customer.displayName,
      phone: p.customer.phone,
      whatsappUrl: whatsappUrl(p.customer.phone),
      address: p.customer.deliveryAddress,
      location:
        p.customer.deliveryLat != null && p.customer.deliveryLng != null
          ? { lat: Number(p.customer.deliveryLat), lng: Number(p.customer.deliveryLng) }
          : null,
      packages: [],
    };
    stop.packages.push({
      id: p.id,
      trackingCode: p.trackingCode,
      mode: p.mode,
      weightLb: p.weightOriginLb == null ? null : Number(p.weightOriginLb),
      amount: p.quoteSubtotal == null ? null : Number(p.quoteSubtotal),
      availableAt: p.availableAt,
    });
    stops.set(p.customer.id, stop);
  }
  const route = suggestRoute([...stops.values()].map((st) => ({ ...st, id: st.customerId })), start);
  return {
    stops: route,
    totalKm: Math.round(route.reduce((km, st) => km + (st.legKm ?? 0), 0) * 10) / 10,
    withoutPin: route.filter((st) => !st.location).length,
    upcomingCount: upcoming,
  };
}

export class NotInDeliveryQueueError extends Error {
  constructor() {
    super("NOT_IN_DELIVERY_QUEUE");
  }
}

/** Marca entregado un paquete de la cola. Fuera de la cola (o de su sucursal) → error, no se toca. */
export async function markDeliveredAtHome(packageId: string, actorUserId: string, branchIds: string[] | null) {
  const pkg = await prisma.package.findUnique({
    where: { id: packageId },
    select: { status: true, currentBranchId: true, customer: { select: { deliveryMode: true } } },
  });
  const inScope = !branchIds || (pkg?.currentBranchId != null && branchIds.includes(pkg.currentBranchId));
  if (!pkg || pkg.status !== "AVAILABLE" || pkg.customer?.deliveryMode !== "HOME_DELIVERY" || !inScope) {
    throw new NotInDeliveryQueueError();
  }
  return advancePackage({ packageId, to: "DELIVERED", actorUserId, note: "Entregado a domicilio" });
}

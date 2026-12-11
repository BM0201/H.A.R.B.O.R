/**
 * Casilleros — DTOs / validación de entrada del contexto `customers`.
 * Un casillero = un cliente con nombre y teléfono (la vía rápida para buscarlo
 * y escribirle por WhatsApp) + cómo recibe: retira en bodega o a domicilio.
 */
import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

const phone = z
  .string()
  .trim()
  .max(40)
  .refine((v) => v.replace(/\D+/g, "").length >= 8, "Teléfono incompleto: al menos 8 dígitos");

const email = z.string().trim().email().max(160).nullable().optional().or(z.literal("").transform(() => null));

export const deliveryModeSchema = z.enum(["PICKUP", "HOME_DELIVERY"]);

export const createCustomerSchema = z
  .object({
    name: z.string().trim().min(3).max(160),
    phone,
    email,
    taxId: optionalText(40),
    deliveryMode: deliveryModeSchema.default("PICKUP"),
    deliveryAddress: optionalText(300),
    /** Enlace de Google Maps o "lat, lng" (lo que manda el cliente por WhatsApp). Vacío = sin pin. */
    deliveryLocation: optionalText(600),
  })
  .refine((v) => v.deliveryMode !== "HOME_DELIVERY" || !!v.deliveryAddress, {
    message: "La entrega a domicilio necesita una dirección",
    path: ["deliveryAddress"],
  });

export const updateCustomerSchema = z
  .object({
    name: z.string().trim().min(3).max(160),
    phone,
    email,
    taxId: optionalText(40),
    deliveryMode: deliveryModeSchema,
    deliveryAddress: optionalText(300),
    /** Enlace de Google Maps o "lat, lng" (lo que manda el cliente por WhatsApp). Vacío = sin pin. */
    deliveryLocation: optionalText(600),
    isActive: z.boolean(),
  })
  .partial();

export const listCustomersQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  includeInactive: z.enum(["true", "false"]).optional().transform((v) => v === "true"),
});

export type CreateCustomerDTO = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerDTO = z.infer<typeof updateCustomerSchema>;

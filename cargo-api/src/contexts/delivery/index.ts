/**
 * Contexto: delivery — API pública. Reparto a domicilio: la cola del repartidor
 * (paquetes disponibles de clientes con entrega a domicilio) y "entregado".
 *
 * Nada de src/contexts/delivery/{domain,application,infrastructure,interfaces}
 * se importa directamente desde afuera (enforced en CI).
 */
export {
  listDeliveryQueue,
  markDeliveredAtHome,
  NotInDeliveryQueueError,
} from "@/contexts/delivery/infrastructure/delivery-service";

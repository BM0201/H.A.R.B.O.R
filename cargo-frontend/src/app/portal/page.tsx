import { redirect } from "next/navigation";

/** El ingreso del cliente vive en la pantalla única de acceso (/login): casillero → código. */
export default function PortalIngresoPage() {
  redirect("/login");
}

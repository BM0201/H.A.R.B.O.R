/**
 * Ruta sugerida del repartidor: vecino más cercano desde donde está (GPS del
 * teléfono) o, sin GPS, desde la parada que lleva más tiempo esperando. Las
 * paradas sin pin en el mapa van al final, en su orden original.
 *
 * shortcut: vecino más cercano en línea recta (no calles ni tráfico) — basta
 * para 5–20 paradas; para más, pasar a la API de rutas de Google/OSRM.
 */
export type Point = { lat: number; lng: number };
export type RoutableStop = { id: string; location: Point | null };
export type RouteLeg<T> = T & { legKm: number | null };

const R_KM = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceKm(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.sqrt(h));
}

export function suggestRoute<T extends RoutableStop>(stops: readonly T[], start: Point | null): RouteLeg<T>[] {
  const pending = stops.filter((s) => s.location);
  const noPin = stops.filter((s) => !s.location);
  const out: RouteLeg<T>[] = [];
  let here = start;
  if (!here && pending.length) {
    const first = pending.shift()!;
    out.push({ ...first, legKm: null });
    here = first.location;
  }
  while (pending.length) {
    let best = 0;
    for (let i = 1; i < pending.length; i++) {
      if (distanceKm(here!, pending[i].location!) < distanceKm(here!, pending[best].location!)) best = i;
    }
    const [next] = pending.splice(best, 1);
    out.push({ ...next, legKm: Math.round(distanceKm(here!, next.location!) * 10) / 10 });
    here = next.location;
  }
  return [...out, ...noPin.map((s) => ({ ...s, legKm: null }))];
}

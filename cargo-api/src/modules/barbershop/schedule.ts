/** Barbería — reglas puras de horario. Sin base de datos. */

export function appointmentEnd(startsAt: Date, durationMin: number): Date {
  return new Date(startsAt.getTime() + durationMin * 60_000);
}

/** Dos intervalos [inicio, fin) chocan. Que uno termine cuando empieza el otro NO es choque. */
export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && bStart < aEnd;
}

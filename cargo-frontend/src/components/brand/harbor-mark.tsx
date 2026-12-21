/**
 * Marca de HARBOR: una avioneta anfibia posada en el agua — de perfil, que es
 * la única vista donde se reconocen los flotadores. Aire y mar en un objeto,
 * que es lo que mueve BM Cargo.
 *
 * Silueta llena, no contorno: a 16 px (pestaña, menú plegado) un trazo fino se
 * deshace, y la marca tiene que leerse igual de chica que a 160 px.
 */

/** Casco: nariz, cabina escalonada, cola con deriva. */
const HULL =
  "M7.2 21.6C5.9 21.2 5.2 20.4 5.2 19.4C5.2 18.4 6 17.6 7.6 17.2" +
  "L13.4 15.9C14.2 15.7 14.9 15.2 15.4 14.6L16.4 13.3C16.8 12.8 17.4 12.5 18 12.5" +
  "H22.4C23.2 12.5 23.7 13.3 23.4 14L22.3 16.4L27.8 16.8L32.6 11.6" +
  "C33 11.2 33.7 11.4 33.8 12L34.4 17.8L36.4 18.2C37 18.3 37 19.2 36.4 19.3" +
  "L34.4 19.7L33.8 22.2C33.6 22.8 32.9 22.9 32.5 22.4L29.4 18.9L25.6 20.4" +
  "C22.8 21.5 19.9 22.2 16.9 22.4L10.6 22.8C9.4 22.9 8.2 22.5 7.2 21.6Z";
/** Ala alta, por encima de la cabina. */
const WING = "M7.4 12.4H27.4C28 12.4 28.4 12.8 28.4 13.4C28.4 14 28 14.4 27.4 14.4H7.4C6.8 14.4 6.4 14 6.4 13.4C6.4 12.8 6.8 12.4 7.4 12.4Z";
/** Hélice. */
const PROP = "M4.6 14.6C4.6 13.9 5.8 13.9 5.8 14.6V24.4C5.8 25.1 4.6 25.1 4.6 24.4Z";
/** Montantes del tren de flotadores. */
const STRUTS = "M12.8 22.7L11 26.4M21.6 22.1L23.2 26.2";
/** Flotador de este lado y el del otro, apenas corrido: por eso son dos. */
const FLOAT_FAR =
  "M10.2 26.2C10.8 25.8 11.6 25.6 12.4 25.6H28.6C29.6 25.6 30.2 26.7 29.6 27.5" +
  "L28.8 28.6C28.4 29.1 27.8 29.4 27.2 29.4H12C10.8 29.4 10 28.7 9.9 27.8C9.85 27.1 9.8 26.5 10.2 26.2Z";
const FLOAT_NEAR =
  "M6.6 28.6C7.2 28.1 8 27.8 8.8 27.8H25.8C26.8 27.8 27.4 29 26.7 29.8" +
  "L25.8 30.8C25.4 31.3 24.8 31.6 24.2 31.6H9C7.6 31.6 6.5 30.7 6.4 29.8C6.35 29.3 6.3 28.9 6.6 28.6Z";
/** El agua: ancha, de lado a lado, por debajo de los flotadores. */
const SEA_FAR =
  "M2 33.6C5.4 31.6 8.8 35.6 12.2 33.6S19 31.6 22.4 33.6 29.2 35.6 32.6 33.6 36.2 32.6 38 33.6";
const SEA_NEAR = "M5 37.2C8.2 35.4 11.4 39 14.6 37.2S21 35.4 24.2 37.2 30.6 39 33.8 37.2";

export function HarborMark({
  size = 40,
  ink = "currentColor",
  wave,
  accent,
  plate,
  title,
}: {
  size?: number;
  /** Color de la avioneta. */
  ink?: string;
  /** Color del agua; por defecto el acento, y si no, el de la avioneta con menos presencia. */
  wave?: string;
  /** Acento de la marca: hoy es el color del agua. */
  accent?: string;
  /** Con un color, la marca va dentro de una placa redondeada de ese color. */
  plate?: string;
  /** Texto para lectores de pantalla; sin él la marca es decorativa. */
  title?: string;
}) {
  const sea = wave ?? accent;
  // El dibujo va de y=11.6 a y=38; subirlo centra la marca ópticamente junto a
  // un wordmark, que es como se usa en todas partes.
  const glyph = (
    <g transform="translate(0 -3.4)">
      <path d={HULL} fill={ink} />
      <path d={WING} fill={ink} />
      <path d={PROP} fill={ink} />
      <path d={STRUTS} stroke={ink} strokeWidth="1.25" strokeLinecap="round" />
      <path d={FLOAT_FAR} fill={ink} />
      <path d={FLOAT_NEAR} fill={ink} />
      <g
        stroke={sea ?? ink}
        strokeOpacity={sea ? 1 : 0.5}
        strokeLinecap="round"
        fill="none"
      >
        <path d={SEA_FAR} strokeWidth="2" />
        <path d={SEA_NEAR} strokeWidth="1.7" />
      </g>
    </g>
  );
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {plate ? (
        <>
          <rect width="40" height="40" rx="11" fill={plate} />
          <g transform="translate(4.4 5.6) scale(0.78)">{glyph}</g>
        </>
      ) : (
        glyph
      )}
    </svg>
  );
}

# Design

<!-- impeccable:design-schema 1 -->

## El mundo visual: papel cálido y curvas

HARBOR se ve y se siente como **papel de trabajo bien hecho**, no como una
pantalla de sistema. Decisión del dueño, 2026-12-12: *"debe verse orgánica y
bien hecha"*, dirección elegida entre tres opciones.

Qué significa, en concreto:

- **El fondo es papel, no gris de pantalla.** Neutros cálidos (`#F2EEE6` fondo,
  `#FFFDF9` superficie) y tinta cálida (`#1E1B16`). Nada de grafito azulado.
- **Grano, no retícula.** Una capa fija de ruido muy fino (`body::before`)
  reemplazó la trama de puntos y la cuadrícula de plano técnico.
- **Curvas.** La escala de radios subió un paso entero: tarjetas 1.375rem,
  controles 1rem, pastillas redondas. Tailwind 4 lee estos tokens, así que
  `rounded-lg` y compañía heredan la curva sin tocar cada pantalla.
- **La profundidad viene de la luz.** Sombras cálidas (`rgb(74 58 38)`) con
  contacto corto y caída larga y difusa. Se eliminaron los degradados a 135°
  de botones, cabeceras y barras de acento: color plano y una sombra real.
- **Titulares en serif.** Fraunces (humanista, de trazo modulado) para `h1`/`h2`
  y para la palabra HARBOR. Inter para todo lo demás: datos, etiquetas,
  controles, cifras tabulares.
- **Las etiquetas se leen como palabras.** Se quitaron ~135 `uppercase` de
  etiquetas de tarjeta y sección. Las mayúsculas quedan solo en cabeceras de
  tabla, donde ayudan a barrer datos densos.
- **El acento es uno solo:** petróleo `#0E7490` para la acción primaria, el
  foco, la selección y el enlace. Los colores de rol siguen siendo del sistema
  de roles, no decoración.

## La marca

Un **avión de alas en flecha sobre olas** — aire y mar, lo que mueve BM Cargo.
Fuente única: `src/components/brand/harbor-mark.tsx`. En la pantalla de
bienvenida el mismo dibujo lleva el punto de acento viajando por el morro y las
dos alas.

## Modo

**Operate.** La gente está haciendo una tarea: pesar un paquete, cobrar,
entregar, cuadrar caja. La familiaridad es una función, no una falta de
ambición; la marca vive en el detalle preciso, no en la sorpresa.

Excepción: `/portal` (el casillero del cliente) es público, de uso poco
frecuente, en teléfono y con gente no entrenada — una columna, objetivos
grandes, cada línea de la dirección de Doral con su botón de copiar.

## Lo que no se hace

- Degradados como relleno, barridos de luz, vidrio esmerilado de adorno.
- Mono como disfraz de "técnico". El monoespaciado es para identificadores que
  se dictan y se teclean: casilleros, trackings, AWB.
- Mayúsculas y jerga de telemetría en lugar de frases ("SISTEMA OPERATIVO").
- Plurales de máquina: `día(s) anterior(es)`. Se escribe singular o plural.
- Color solo para marcar estado: siempre color + icono + texto (WCAG, bodega
  con reflejos, personal daltónico).

## Contraste verificado

Sobre papel (`#FFFDF9`) y sobre fondo (`#F2EEE6`): texto 16.9:1 / 14.8:1,
secundario 11.8 / 10.3, apagado 7.6 / 6.7, suave 5.5 / 4.9, acento 5.3 / 4.6.
En oscuro, sobre `#191714`: texto 15.9:1, secundario 12.2, apagado 7.2.

/**
 * Lo que el colegio paga y cuándo, y lo que NO tiene que leer en el documento.
 *
 * Javier, 04/12/2026: en el documento salían las condiciones de pago del hotel
 * (lo que el hotel nos cobra a nosotros). Al cliente se le dan las de Oravia:
 *   · Si el proveedor nos pide un depósito del 30 % o menos: 30 % al confirmar
 *     y el 70 % restante 30 días antes de la llegada.
 *   · Si nos pide más del 30 %: 50 % al confirmar y 50 % 30 días antes.
 *
 * Ricard, 07/12/2026: en «Remarks» salían líneas como «Special dates:
 * NO_DISPONIBLE…», «UNKNOWN…», «closed…» (las fechas en que el proveedor no
 * trabaja, que son para quien cotiza, no para el colegio) y los suplementos con
 * el importe pelado, «(38)», sin el €.
 */

export interface CondicionDelProveedor {
  etiqueta: string;
  texto: string;
}

/** Lo que el colegio paga al confirmar, en %. El resto, 30 días antes de llegar. */
export type PagoInicial = 30 | 50;

/** Las etiquetas que son el pago al proveedor (no la fianza, que sí le toca al colegio). */
const ETIQUETA_DE_PAGO =
  /^(?:pagos?|forma\s+de\s+pago|condiciones\s+de\s+pago|dep[oó]sito|prepago|anticipo|pagament|dip[oò]sit|payment|payments|deposit|prepayment|acompte|paiement)$/i;

/** La fianza (por daños) no es un pago: el colegio tiene que saberla. */
const ES_FIANZA = /fian[zç]a|garant[ií]a|security\s+deposit|damage/i;

export function esCondicionDePago(c: CondicionDelProveedor): boolean {
  return ETIQUETA_DE_PAGO.test(c.etiqueta.trim()) && !ES_FIANZA.test(c.texto);
}

/**
 * El depósito que pide el proveedor al confirmar, en %, o null si no lo dice.
 * Se toma el primer porcentaje de sus condiciones de pago: es el de la reserva
 * («50 % a la confirmación, resto 15 días antes»).
 */
export function depositoDelProveedor(condiciones: CondicionDelProveedor[]): number | null {
  for (const c of condiciones.filter(esCondicionDePago)) {
    const m = /(\d{1,3}(?:[.,]\d+)?)\s*%/.exec(c.texto);
    if (m) {
      const n = Number(m[1].replace(",", "."));
      if (n > 0 && n <= 100) return n;
    }
  }
  return null;
}

/** 30 % si el proveedor pide 30 % o menos (o no dice nada); 50 % si pide más. */
export function pagoInicialAlCliente(depositoProveedor: number | null): PagoInicial {
  return depositoProveedor != null && depositoProveedor > 30 ? 50 : 30;
}

/**
 * Los estados con que el importador marca las fechas especiales. En mayúsculas
 * y sin /i a propósito: «Disponible bajo petición» escrito por el proveedor es
 * una observación de verdad; «NO_DISPONIBLE» es el código del importador.
 */
const ESTADO_DE_FECHA =
  /^(?:NO_?DISPONIBLE|NOT_?AVAILABLE|UNAVAILABLE|UNKNOWN|CLOSED|CERRADO|BLACKOUT|BLOQUEADO|COMPLETO|FULL|AVAILABLE|DISPONIBLE|ON_REQUEST|BAJO_PETICION)\b/;

const SECCION = /^(proveedor|provincia|pa[ií]s|suplementos|fechas\s+especiales)\s*:/i;

/**
 * Las observaciones, sin las fechas especiales y con el € en los suplementos.
 *
 * El texto viene como «Proveedor: X | Suplementos: Llits fets (38) | Neteja (6) |
 * Fechas especiales: NO_DISPONIBLE: Nadal | CLOSED». Al partir por « | », lo que
 * sigue a «Fechas especiales:» ya no lleva el rótulo delante: se arrastra la
 * sección para saber de qué es cada trozo.
 */
export function observacionesParaElColegio(texto?: string | null): string {
  if (!texto) return "";
  let seccion = "";
  const quedan: string[] = [];
  for (const crudo of texto.split(/\s*\|\s*/)) {
    const trozo = crudo.trim();
    if (!trozo) continue;
    const rotulo = SECCION.exec(trozo);
    if (rotulo) seccion = rotulo[1].toLowerCase().replace(/\s+/g, " ");
    if (seccion === "fechas especiales") continue;
    if (ESTADO_DE_FECHA.test(trozo.replace(/^\[[^\]]*\]\s*/, ""))) continue;
    quedan.push(seccion === "suplementos" ? conEuro(trozo) : trozo);
  }
  return quedan.join(" | ");
}

/** «Llits fets (38)» → «Llits fets (38 €)». Si ya lleva moneda, no se toca. */
function conEuro(trozo: string): string {
  if (/€|eur\b/i.test(trozo)) return trozo;
  return trozo.replace(/\((\d+(?:[.,]\d{1,2})?)\)/g, "($1 €)");
}

/**
 * La comisión que se le descuenta al colegio en las entradas con PVP (PortAventura).
 *
 * Javier, 26/11/2026: «El neto de Ruth es la venta y tú estás indicando el coste.
 * Normalmente, los clientes tienen el 14 % de comisión (a nosotros PortAventura nos da
 * el 20 %). […] cliente normal 14 % y cliente especial 17 %. Tendría que aparecer PVP 50
 * euros − 14 % o 17 %, nunca el coste que es lo que pagamos a PortAventura.»
 *
 * Y Ruth, 24/11/2026: «el cliente debe ver el PVP y la comisión que se le aplica en cada
 * reserva y después el precio neto final, que suma con el resto de netos de la oportunidad».
 *
 * Así que, en una actividad cuyo proveedor da comisión sobre el PVP (la tarifa lleva
 * `commissionPercent`, hoy PortAventura):
 *   · lo que paga el colegio es el PVP menos la comisión del CLIENTE (14 % o 17 %);
 *   · eso es lo que suma en la oportunidad y lo que sale en el documento, con el PVP y
 *     la comisión al lado;
 *   · el coste (PVP menos el 20 % del proveedor) no cambia y no se enseña.
 *
 * «Cliente especial» es cotizar para un cliente con tarifas propias (el canal de
 * «Cotizamos para»). La comisión se puede cambiar en cada actividad.
 */
import type { LineaDeActividad } from "./lineasDeActividad";

export const COMISION_CLIENTE_NORMAL = 14;
export const COMISION_CLIENTE_ESPECIAL = 17;

const redondear = (n: number) => Math.round(n * 100) / 100;

/** 14 % para un cliente normal (canal genérico); 17 % para un cliente especial. */
export function comisionPorDefecto(canal: string | null | undefined): number {
  const c = (canal ?? "").trim().toUpperCase();
  return !c || c === "GENERIC" ? COMISION_CLIENTE_NORMAL : COMISION_CLIENTE_ESPECIAL;
}

/** ¿El proveedor de esta tarifa da comisión sobre el PVP? Entonces al colegio se le descuenta la suya. */
export function llevaComisionDelCliente(rate: { commissionPercent?: number | string | null } | null | undefined): boolean {
  return Number(rate?.commissionPercent ?? 0) > 0;
}

/** Una comisión que se puede aplicar: de 0 a 100. El 0 vale: es no descontar nada. */
export function comisionValida(p: number | null | undefined): p is number {
  return typeof p === "number" && Number.isFinite(p) && p >= 0 && p < 100;
}

/** El neto: el PVP menos la comisión. Lo que no tiene precio se queda igual. */
export function precioConComision(pvp: number, porcentaje: number | null | undefined): number {
  if (!comisionValida(porcentaje) || !(pvp > 0)) return pvp;
  return redondear(pvp * (1 - porcentaje / 100));
}

/** Las entradas con la comisión descontada: a cada una de pago. Gratuidad y descuento, igual. */
export function lineasConComision(lineas: LineaDeActividad[], porcentaje: number | null | undefined): LineaDeActividad[] {
  if (!comisionValida(porcentaje) || porcentaje === 0) return lineas;
  return lineas.map((l) => (l.precio > 0 ? { ...l, precio: precioConComision(l.precio, porcentaje) } : l));
}

const euros = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2 })
    .format(n)
    .replace(/[  ]/g, " ");

const pct = (p: number) => `${String(p).replace(".", ",")} %`;

/** «PVP 50,00 € − 14 % de comisión (−7,00 €) = neto 43,00 € por alumno». Para el documento del colegio. */
export function textoDeLaComision(pvp: number, porcentaje: number, porAlumno = true): string {
  const neto = precioConComision(pvp, porcentaje);
  return `PVP ${euros(pvp)} − ${pct(porcentaje)} de comisión (−${euros(redondear(pvp - neto))}) = neto ${euros(neto)}${porAlumno ? " por alumno" : ""}`;
}

/** La comisión de cada actividad guardada en el estado de la propuesta (`stayJson`). */
export function comisionGuardada(stayJson: string | null | undefined, id: string | null | undefined): number | null {
  if (!stayJson || !id) return null;
  try {
    const g = JSON.parse(stayJson) as Record<string, unknown> | null;
    const p = (g?.comisionesCliente as Record<string, unknown> | undefined)?.[id];
    return typeof p === "number" && comisionValida(p) ? p : null;
  } catch {
    return null;
  }
}

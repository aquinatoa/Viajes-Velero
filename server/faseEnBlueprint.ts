/**
 * Mover la fase de un trato que está dentro de un proceso guiado (blueprint).
 *
 * En el CRM de Oravia los tratos de Grupos están en el blueprint «Gestión
 * comercial» sobre la fase (Stage). Con un trato dentro, Zoho rechaza cualquier
 * escritura directa de la fase: `400 RECORD_IN_BLUEPRINT`. Es lo que vio Javier
 * el 04/12/2026: el colegio aceptó, el trato se quedó en «Preparando
 * Presupuesto» y «Mover de fase» daba ese error.
 *
 * La única forma de moverlo es ejecutar las transiciones del proceso, una a una,
 * como haría una persona en el CRM:
 *
 *   Preparando Presupuesto ─«Presupuesto Enviado» (casilla «¿Ha adjuntado y
 *     enviado el presupuesto?»)→ Presupuesto Enviado ─«Seguimiento al
 *     Presupuesto»→ Seguimiento al Presupuesto ─«Pendiente de Depósito» (nota
 *     obligatoria)→ Pendiente de deposito ─«Oportunidad Ganada»→ …
 *
 * Desde «Presupuesto Enviado» no hay salto directo a «Pendiente de deposito»:
 * Javier lo confirmó (26/11/2026), ellos pasan siempre por «Seguimiento». Por eso
 * aquí se avanza por pasos: en cada fase se toma la transición que lleva más
 * lejos sin pasarse.
 *
 * Aquí solo está la decisión (qué transición y con qué datos), sin red: así se
 * prueba sin tocar el CRM del cliente. La llamada a Zoho vive en `zoho.ts`.
 */

export interface CampoDeTransicion {
  api_name?: string;
  data_type?: string;
  mandatory?: boolean;
  content?: unknown;
}

export interface TransicionDeBlueprint {
  id: string;
  nombre: string;
  /** La fase a la que lleva (`next_field_value`). */
  destino: string;
  /** Lo que Zoho trae ya relleno para la transición (incluida la lista de comprobación). */
  data: Record<string, unknown>;
  campos: CampoDeTransicion[];
}

export interface BlueprintDelTrato {
  proceso: string;
  actual: string;
  transiciones: TransicionDeBlueprint[];
}

/** El embudo de Oravia, en orden. Se puede sustituir con `ZOHO_FASES` (separado por «|»). */
const ORDEN_POR_DEFECTO = [
  "Preparando Presupuesto",
  "Presupuesto Enviado",
  "Seguimiento al Presupuesto",
  "Pendiente de deposito",
  "Oportunidad Ganada",
  "Pendiente de pago resto",
  "Cierre Administrativo",
  "Expediente cerrado",
];

export function ordenDeFases(): string[] {
  const crudo = (process.env.ZOHO_FASES ?? "").trim();
  if (!crudo) return ORDEN_POR_DEFECTO;
  const partes = crudo.split("|").map((t) => t.trim()).filter(Boolean);
  return partes.length > 0 ? partes : ORDEN_POR_DEFECTO;
}

export function mismaFase(a: string | null | undefined, b: string | null | undefined): boolean {
  const n = (v: string | null | undefined) =>
    (v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  return n(a) === n(b);
}

function posicion(fase: string, orden: string[]): number {
  return orden.findIndex((f) => mismaFase(f, fase));
}

/** Lee la respuesta de `GET Deals/{id}/actions/blueprint`. Null si no trae proceso. */
export function leerRespuestaDeBlueprint(respuesta: unknown): BlueprintDelTrato | null {
  const bp = (respuesta as { blueprint?: Record<string, unknown> } | null)?.blueprint;
  if (!bp) return null;
  const proc = (bp.process_info ?? {}) as Record<string, unknown>;
  const transiciones = ((bp.transitions as Record<string, unknown>[]) ?? []).map((t) => ({
    id: String(t.id ?? ""),
    nombre: String(t.name ?? ""),
    destino: String(t.next_field_value ?? ""),
    data: (t.data ?? {}) as Record<string, unknown>,
    campos: ((t.fields as CampoDeTransicion[]) ?? []).map((f) => ({
      api_name: f.api_name,
      data_type: f.data_type,
      mandatory: f.mandatory,
      content: f.content,
    })),
  }));
  return { proceso: String(proc.name ?? ""), actual: String(proc.field_value ?? ""), transiciones };
}

/**
 * La transición que hay que ejecutar ahora para acercarse a `destino`.
 *
 *   1. La que lleva justo a `destino`, si existe.
 *   2. Si se avanza en el embudo, la que lleva más lejos sin pasarse.
 *   3. Si no hay ninguna, null: el proceso no deja ir hasta allí desde aquí.
 */
export function elegirTransicion(
  actual: string,
  destino: string,
  transiciones: TransicionDeBlueprint[],
  orden: string[] = ordenDeFases(),
): TransicionDeBlueprint | null {
  const directas = transiciones.filter((t) => mismaFase(t.destino, destino));
  if (directas.length > 0) {
    // «Actualizar fase» también dice que lleva a «Preparando Presupuesto»; la que
    // se llama como la fase es la de verdad.
    return directas.find((t) => mismaFase(t.nombre, destino)) ?? directas[0];
  }

  const aqui = posicion(actual, orden);
  const alli = posicion(destino, orden);
  if (aqui < 0 || alli < 0 || alli <= aqui) return null;

  let mejor: TransicionDeBlueprint | null = null;
  let mejorPos = aqui;
  for (const t of transiciones) {
    const p = posicion(t.destino, orden);
    if (p > mejorPos && p < alli) {
      mejor = t;
      mejorPos = p;
    }
  }
  return mejor;
}

/**
 * Los datos con que se ejecuta una transición.
 *
 * Probado contra su CRM el 07/12/2026: Zoho exige que vayan en la llamada TODOS
 * los campos que la transición enseña (contacto, cuenta, proveedores, nº de
 * personas, importe, forma de cobro…), aunque el trato ya los tenga. Mandando
 * solo la casilla respondía «Contact_Name no puede estar vacío». Así que se
 * devuelve lo que el trato ya trae (`data`), tal cual, más:
 *   · las casillas de su lista de comprobación, marcadas;
 *   · la nota, obligatoria en «Pendiente de Depósito» y «Lista de Espera»;
 *   · los proveedores, si la transición los pide y el trato no tiene ninguno
 *     (se sacan de las filas de Servicios Contratados).
 *
 * Formato de Zoho (Update Blueprint, v8): `CheckLists` es una lista de
 * `{ "texto de la casilla": true }`, `Notes` texto y un campo de selección
 * múltiple de registros, `[{ "<campo enlazado>": { id } }]`.
 */
export function datosDeLaTransicion(
  t: TransicionDeBlueprint,
  nota: string,
  proveedores: string[] = [],
): Record<string, unknown> {
  const datos: Record<string, unknown> = {};

  // Lo que el trato ya tiene, sin lo que se monta aparte ni lo vacío.
  for (const [clave, valor] of Object.entries(t.data)) {
    if (clave === "CheckLists" || clave === "Notes" || clave === "Attachments" || clave.startsWith("$")) continue;
    if (valor === null || valor === undefined || valor === "") continue;
    if (Array.isArray(valor) && valor.length === 0) continue;
    datos[clave] = valor;
  }

  const lista = t.data.CheckLists;
  const listas = Array.isArray(lista) ? lista : lista ? [lista] : [];
  const casillas: Record<string, boolean>[] = [];
  for (const l of listas as Record<string, unknown>[]) {
    const items = Array.isArray(l.items) ? (l.items as Record<string, unknown>[]) : [l];
    for (const item of items) {
      for (const clave of Object.keys(item)) {
        if (clave.startsWith("$") || clave === "title") continue;
        casillas.push({ [clave]: true });
      }
    }
  }
  if (casillas.length > 0) datos.CheckLists = casillas;

  const pideNota = t.campos.some((c) => c.data_type === "notes");
  if (pideNota) datos.Notes = nota.trim() || "Movido desde la app de Oravia.";

  const pideProveedores = t.campos.some((c) => c.api_name === "Proveedores" && c.data_type === "multiselectlookup");
  if (pideProveedores && !datos.Proveedores && proveedores.length > 0) {
    datos.Proveedores = [...new Set(proveedores)].map((id) => ({ Proveedores: { id } }));
  }

  return datos;
}

/** Lo que sí deja hacer el proceso desde aquí, para decírselo a una persona. */
export function transicionesPosibles(bp: BlueprintDelTrato): string {
  const nombres = bp.transiciones.map((t) => `«${t.nombre}»`);
  return nombres.length > 0 ? nombres.join(", ") : "ninguna";
}

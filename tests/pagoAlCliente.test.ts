/**
 * Condiciones de pago al colegio (Javier, 04/12/2026), observaciones sin fechas
 * especiales y con € (Ricard, 07/12/2026) y «Extras» en Sports.
 *
 * Cómo correrla:  npm run test:pago-cliente
 */
import assert from "node:assert/strict";

import {
  depositoDelProveedor,
  esCondicionDePago,
  observacionesParaElColegio,
  pagoInicialAlCliente,
} from "../src/domain/pagoAlCliente";
import { conExtras } from "../src/domain/vocabularioDelGrupo";
import { documentoParaElCliente, opcionParaElCliente, type PdfInput, type PdfOption } from "../server/proposalPdf";

let pasadas = 0;
let fallidas = 0;
function prueba(nombre: string, cuerpo: () => void) {
  try {
    cuerpo();
    pasadas += 1;
    console.log(`  ok  ${nombre}`);
  } catch (error) {
    fallidas += 1;
    console.error(`  FALLA  ${nombre}`);
    console.error(`        ${(error as Error).message.split("\n")[0]}`);
  }
}

console.log("\nEl pago al colegio");

prueba("proveedor pide el 25 %: 30 / 70", () => {
  const p = depositoDelProveedor([{ etiqueta: "Pago", texto: "25% a la confirmación y el resto 15 días antes." }]);
  assert.equal(p, 25);
  assert.equal(pagoInicialAlCliente(p), 30);
});

prueba("proveedor pide justo el 30 %: 30 / 70", () => {
  assert.equal(pagoInicialAlCliente(30), 30);
});

prueba("proveedor pide el 50 %: 50 / 50", () => {
  const p = depositoDelProveedor([{ etiqueta: "Depósito", texto: "Depósito del 50 % al reservar" }]);
  assert.equal(pagoInicialAlCliente(p), 50);
});

prueba("sin porcentaje del proveedor: 30 / 70", () => {
  assert.equal(pagoInicialAlCliente(depositoDelProveedor([{ etiqueta: "Pago", texto: "Transferencia bancaria" }])), 30);
});

prueba("la fianza no es un pago: se queda en las condiciones", () => {
  assert.equal(esCondicionDePago({ etiqueta: "Depósito", texto: "Fiança de 100 € per danys" }), false);
  assert.equal(esCondicionDePago({ etiqueta: "Pago", texto: "50% a la reserva" }), true);
});

console.log("\nLas observaciones");

prueba("fuera las fechas especiales, todas sus líneas", () => {
  const t = observacionesParaElColegio(
    "Proveedor: Taiga | Suplementos: Llits fets (38) | Neteja (6) | Fechas especiales: NO_DISPONIBLE: Nadal | UNKNOWN | CLOSED: agost",
  );
  assert.equal(t, "Proveedor: Taiga | Suplementos: Llits fets (38 €) | Neteja (6 €)");
});

prueba("un estado suelto en mayúsculas también se va", () => {
  assert.equal(observacionesParaElColegio("NO_DISPONIBLE: 24/12 | Piscina climatizada"), "Piscina climatizada");
});

prueba("«Disponible bajo petición» del proveedor se queda", () => {
  assert.equal(observacionesParaElColegio("Disponible bajo petición"), "Disponible bajo petición");
});

prueba("con la unidad ya puesta no se repite", () => {
  assert.equal(observacionesParaElColegio("Suplementos: Llits fets (38 €)"), "Suplementos: Llits fets (38 €)");
});

console.log("\nEn el documento");

const OPCION: PdfOption = {
  optionNumber: 1,
  accommodationName: "Hotel Prueba",
  conditionsText: "[PAYMENT] 40% a la confirmación | [CANCELLATION] Sin gastos hasta 30 días antes",
  observationsText: "Suplementos: Toallas (4) | Fechas especiales: CLOSED: enero",
} as unknown as PdfOption;

prueba("la opción lleva 50 / 50 y no enseña el pago del hotel", () => {
  const o = opcionParaElCliente(OPCION);
  assert.equal(o.pagoInicial, 50);
  assert.ok(!o.condiciones.some((c) => /40%/.test(c.texto)));
  assert.ok(o.condiciones.some((c) => /Sin gastos/.test(c.texto)));
  assert.deepEqual(
    o.observaciones.map((c) => `${c.etiqueta}|${c.texto}`),
    ["|Suplementos: Toallas (4 €)"],
  );
});

prueba("Sports: «extras» en lo que escribe la app", () => {
  assert.equal(conExtras("El programa de actividades, sin alojamiento."), "Los extras, sin alojamiento.");
  assert.equal(conExtras("Alojamiento 100 € + actividades 50 €"), "Alojamiento 100 € + extras 50 €");
});

prueba("Sports: el documento lo marca y no dice «por persona» con un bus por unidad", () => {
  const entrada = {
    reference: "ORV-TEST",
    department: "SPORTS",
    participants: 26,
    teachers: 2,
    options: [],
    activities: [{ name: "Bus 55 plazas", priceText: "450 € por bus", amount: 450, groupAmount: 450 }],
  } as unknown as PdfInput;
  const d = documentoParaElCliente(entrada);
  assert.equal(d.extras, true);
  assert.ok(d.actividades && !/por persona/.test(d.actividades.intro), d.actividades?.intro);
  assert.ok(d.actividades && /extras/i.test(d.actividades.intro), d.actividades?.intro);
});

prueba("Grupos: sigue diciendo actividades", () => {
  const d = documentoParaElCliente({
    reference: "ORV-TEST",
    department: "GROUPS",
    options: [],
    activities: [{ name: "Kayak", amount: 20 }],
  } as unknown as PdfInput);
  assert.equal(d.extras, undefined);
  assert.ok(d.actividades && /actividades/.test(d.actividades.intro) && /por persona/.test(d.actividades.intro));
});

console.log(`\n${pasadas} pasadas, ${fallidas} fallidas`);
if (fallidas > 0) process.exit(1);

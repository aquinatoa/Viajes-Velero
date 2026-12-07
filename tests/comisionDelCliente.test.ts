/**
 * La comisión del cliente en las entradas con PVP (Javier, 26/11/2026): 14 % cliente
 * normal, 17 % cliente especial; lo que paga el colegio es el PVP menos esa comisión.
 *
 * Cómo correrla:  npm run test:comision
 */
import assert from "node:assert/strict";

import {
  comisionGuardada,
  comisionPorDefecto,
  comisionValida,
  lineasConComision,
  llevaComisionDelCliente,
  precioConComision,
  textoDeLaComision,
} from "../src/domain/comisionDelCliente";
import { lineasConDescuento } from "../src/domain/descuentoDeActividad";
import { porAlumno, type LineaDeActividad } from "../src/domain/lineasDeActividad";
import { lineasConSuplemento } from "../src/domain/suplementoB2C";

let pasadas = 0;
let fallidas = 0;

function prueba(nombre: string, cuerpo: () => void) {
  try {
    cuerpo();
    pasadas += 1;
    console.log(`  ok  ${nombre}`);
  } catch (error) {
    fallidas += 1;
    console.log(`  FALLA  ${nombre}`);
    console.log(`         ${error instanceof Error ? error.message : String(error)}`);
  }
}

prueba("14 % cliente normal, 17 % cliente especial", () => {
  assert.equal(comisionPorDefecto("GENERIC"), 14);
  assert.equal(comisionPorDefecto(null), 14);
  assert.equal(comisionPorDefecto(""), 14);
  assert.equal(comisionPorDefecto("SUIZOS"), 17);
});

prueba("solo en las tarifas cuyo proveedor da comisión (PortAventura)", () => {
  assert.equal(llevaComisionDelCliente({ commissionPercent: 20 }), true);
  assert.equal(llevaComisionDelCliente({ commissionPercent: "20" }), true);
  assert.equal(llevaComisionDelCliente({ commissionPercent: 0 }), false);
  assert.equal(llevaComisionDelCliente({ commissionPercent: null }), false);
  assert.equal(llevaComisionDelCliente(null), false);
});

prueba("el neto es el PVP menos la comisión del cliente, no el coste", () => {
  assert.equal(precioConComision(50, 14), 43);
  assert.equal(precioConComision(50, 17), 41.5);
  // El coste (PVP − 20 %) sería 40: nunca sale de aquí.
  assert.notEqual(precioConComision(50, 14), 40);
  assert.equal(precioConComision(50, 0), 50);
  assert.equal(precioConComision(0, 14), 0);
});

prueba("una comisión válida va de 0 a menos de 100", () => {
  assert.equal(comisionValida(14), true);
  assert.equal(comisionValida(0), true);
  assert.equal(comisionValida(100), false);
  assert.equal(comisionValida(-1), false);
  assert.equal(comisionValida(Number.NaN), false);
  assert.equal(comisionValida(null), false);
});

prueba("a cada entrada de pago; la gratuidad y el descuento, igual", () => {
  const lineas: LineaDeActividad[] = [
    { rateId: "joven", etiqueta: "Joven", precio: 50, cantidad: 30 },
    { rateId: "adulto", etiqueta: "Adulto", precio: 60, cantidad: 2 },
    { rateId: "adulto#gratis", etiqueta: "Adulto · gratuidad", precio: 0, cantidad: 1 },
  ];
  assert.deepEqual(lineasConComision(lineas, 14).map((l) => l.precio), [43, 51.6, 0]);
  assert.deepEqual(lineasConComision(lineas, 0), lineas);
});

prueba("en orden: comisión, suplemento B2C y descuento", () => {
  const lineas: LineaDeActividad[] = [{ rateId: "j", etiqueta: "Joven", precio: 50, cantidad: 10 }];
  // 50 − 14 % = 43; + 5 € de B2C = 48; − 2 € de descuento = 46 por alumno.
  const final = lineasConDescuento(
    lineasConSuplemento(lineasConComision(lineas, 14), { tipo: "EUR", valor: 5 }),
    { tipo: "EUR", valor: 2 },
    10,
  );
  assert.equal(porAlumno(final, 10), 46);
});

prueba("cómo se dice en el documento del colegio", () => {
  assert.equal(textoDeLaComision(50, 14), "PVP 50,00 € − 14 % de comisión (−7,00 €) = neto 43,00 € por alumno");
  assert.equal(textoDeLaComision(50, 17), "PVP 50,00 € − 17 % de comisión (−8,50 €) = neto 41,50 € por alumno");
});

prueba("se lee de la propuesta guardada", () => {
  const stay = JSON.stringify({ comisionesCliente: { a1: 17, a2: 120 } });
  assert.equal(comisionGuardada(stay, "a1"), 17);
  assert.equal(comisionGuardada(stay, "a2"), null);
  assert.equal(comisionGuardada(stay, "otra"), null);
  assert.equal(comisionGuardada("no es json", "a1"), null);
});

console.log(`\n${pasadas} pasada(s), ${fallidas} fallida(s)`);
if (fallidas > 0) process.exit(1);

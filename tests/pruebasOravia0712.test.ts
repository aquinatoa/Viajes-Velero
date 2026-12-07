/**
 * Lo que Javier (04/12/2026) y Ricard (07/12/2026) vieron al probar la app, con
 * sus mensajes reales.
 *
 *   · «30 alumnes + 3 professors» (catalán) no se reconocía y la app volvía a
 *     preguntar cuántos alumnos eran.
 *   · «nombre grupo: jose luis capitan» y «teams Name: Muothathal 2027» no daban
 *     nombre al viaje («Salou 2027», «2027»).
 *   · «26.-29.03.2027» no se leía como fechas.
 *   · Un programa día a día (06.04, 07.04, 08.04) se quedaba en 1 noche.
 *   · «Bus … para 55 pax» en un segundo mensaje pasaba el grupo de 26 a 55.
 *
 * Cómo correrla:  npm run test:oravia-0712
 */
import assert from "node:assert/strict";

import { leerRango } from "../src/domain/fechas";
import { leerLaSolicitud } from "../src/services/lecturaDeLaSolicitud";
import {
  completarDatosDeContacto,
  extractClientInfo,
  nombreDelViajeEscrito,
  pareceNombreDeducido,
  readTripMessage,
} from "../src/services/requestService";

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

const HOY = new Date(Date.UTC(2026, 11, 7));

const JAVIER = `Bon dia Gerard,

Necessito preu per:

30 alumnes + 3 professors
Son de 6é
Hotel a Salou

06.04.2027 - Arribada a Salou
07.04.2027 - Port Aventura
08.04.2027 - Matí activitat d'scape room o similar - Check-out`;

const RICARD_1 = `HI Pablo

teams Name: Muothathal 2027

Can I offer the bungalows with natural grass for the following dates:

26.-29.03.2027 for around 26 Pax.

Thanks and best regards

Thomas
thomas.reinmann@destinationsports.ch`;

const RICARD_2 = `Añademe extras:

Bus Aeropuerto de Barcelona a Cambrils para 55 pax 26/03/2027
Bus Cambrils a Barcelona  para 55 pax 29/03/2027

Y un meet and greet en el aeropuerto`;

console.log("\nLos alumnos y profesores en catalán");

prueba("«30 alumnes + 3 professors» son 30 alumnos y 3 profesores", () => {
  const l = readTripMessage(JAVIER, HOY).normalized;
  assert.equal(l.participants, 30);
  assert.equal(l.teachers, 3);
});

prueba("«2 mestres» y «4 acompanyants» son acompañantes", () => {
  assert.equal(readTripMessage("Som 40 alumnes i 2 mestres", HOY).normalized.teachers, 2);
  assert.equal(readTripMessage("Serem 40 nens amb 4 acompanyants", HOY).normalized.teachers, 4);
});

console.log("\nLas fechas");

prueba("programa día a día: del primer al último día (2 noches)", () => {
  assert.deepEqual(leerRango(JAVIER, HOY), { desde: "2027-04-06", hasta: "2027-04-08" });
});

prueba("«26.-29.03.2027»", () => {
  assert.deepEqual(leerRango(RICARD_1, HOY), { desde: "2027-03-26", hasta: "2027-03-29" });
});

prueba("«26-29/03/2027» y «del 26 al 29/03/2027»", () => {
  assert.deepEqual(leerRango("26-29/03/2027", HOY), { desde: "2027-03-26", hasta: "2027-03-29" });
  assert.deepEqual(leerRango("del 26 al 29/03/2027", HOY), { desde: "2027-03-26", hasta: "2027-03-29" });
});

prueba("«30.-02.04.2027» empieza el mes anterior", () => {
  assert.deepEqual(leerRango("30.-02.04.2027", HOY), { desde: "2027-03-30", hasta: "2027-04-02" });
});

prueba("siguen igual: «31.01. – 06.02.2027» y dos fechas sueltas", () => {
  assert.deepEqual(leerRango("31.01. – 06.02.2027", HOY), { desde: "2027-01-31", hasta: "2027-02-06" });
  assert.deepEqual(leerRango("del 12/05/2027 al 16/05/2027", HOY), { desde: "2027-05-12", hasta: "2027-05-16" });
});

prueba("tres fechas muy separadas no son un programa: se leen las dos primeras", () => {
  assert.deepEqual(leerRango("Del 12/05/2027 al 16/05/2027. Contestad antes del 15/01/2027.", HOY), {
    desde: "2027-05-12",
    hasta: "2027-05-16",
  });
});

console.log("\nEl bus no es el grupo");

prueba("«para 55 pax» en una línea de bus no cambia el grupo de 26", () => {
  const salida = leerLaSolicitud({
    mensajes: [RICARD_1, RICARD_2],
    respuestas: [],
    previo: null,
    topePrevio: null,
    requisitosPrevios: [],
    fijados: [],
    hoy: HOY,
  });
  assert.equal(salida.entendido.participants, 26);
  assert.equal(salida.entendido.dateFrom, "2027-03-26");
  assert.equal(salida.entendido.dateTo, "2027-03-29");
});

prueba("pero «50 alumnos y 4 profesores, necesitamos autobús» sí se lee", () => {
  const l = readTripMessage("Somos 50 alumnos y 4 profesores, necesitamos autobús", HOY).normalized;
  assert.equal(l.participants, 50);
  assert.equal(l.teachers, 4);
});

prueba("«24 players and 3 coaches» siguen siendo 3 entrenadores", () => {
  assert.equal(readTripMessage("24 players and 3 coaches", HOY).normalized.teachers, 3);
});

console.log("\nEl nombre del viaje");

prueba("«teams Name: Muothathal 2027» da nombre al viaje", () => {
  assert.equal(extractClientInfo(RICARD_1).opportunityName, "MUOTHATHAL 2027");
});

prueba("«nombre grupo: jose luis capitan» en el chat, con el año del viaje", () => {
  assert.equal(nombreDelViajeEscrito("nombre grupo: jose luis capitan", "2027"), "JOSE LUIS CAPITAN 2027");
  const form = completarDatosDeContacto(
    { email: "administracion@viajesvelero.com", opportunityName: "Salou 2027" },
    "nombre grupo: jose luis capitan",
    { anio: "2027" },
  );
  assert.equal(form.opportunityName, "JOSE LUIS CAPITAN 2027");
});

prueba("un texto sin etiqueta no inventa nombre", () => {
  assert.equal(nombreDelViajeEscrito("Necessito preu per 30 alumnes"), "");
});

prueba("los nombres que pone la app sola se pueden sustituir; los tecleados no", () => {
  assert.equal(pareceNombreDeducido("Salou 2027"), true);
  assert.equal(pareceNombreDeducido("2027"), true);
  assert.equal(pareceNombreDeducido(""), true);
  assert.equal(pareceNombreDeducido("Viaje fin de curso Salou 2027"), true);
  assert.equal(pareceNombreDeducido("JAUME BALMES 3er ESO 2027"), false);
});

console.log(`\n${pasadas} pasadas, ${fallidas} fallidas`);
if (fallidas > 0) process.exit(1);

/**
 * Mover la fase de un trato de Grupos, que está en el blueprint «Gestión
 * comercial» del CRM de Oravia. Las transiciones son las que devolvió su CRM el
 * 07/12/2026 (lectura, sin escribir nada).
 *
 * Cómo correrla:  npm run test:blueprint
 */
import assert from "node:assert/strict";

import {
  datosDeLaTransicion,
  elegirTransicion,
  leerRespuestaDeBlueprint,
  type TransicionDeBlueprint,
} from "../server/faseEnBlueprint";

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

const ENVIADO: TransicionDeBlueprint = {
  id: "734060000000818032",
  nombre: "Presupuesto Enviado",
  destino: "Presupuesto Enviado",
  data: {
    CheckLists: {
      title: "Presupuesto enviado",
      items: [{ "¿Ha adjuntado y enviado el presupuesto?": false, $optional: false }],
    },
    Amount: 2121.03,
  },
  campos: [{ api_name: "Amount", data_type: "currency" }, { data_type: "CheckLists", mandatory: true }],
};
const ACTUALIZAR: TransicionDeBlueprint = {
  id: "734060000014675301",
  nombre: "Actualizar fase",
  destino: "Preparando Presupuesto",
  data: {},
  campos: [{ data_type: "message" }, { api_name: "Fase_update", data_type: "picklist" }],
};
const ESPERA: TransicionDeBlueprint = {
  id: "734060000000818044",
  nombre: "Lista de Espera",
  destino: "Lista de Espera",
  data: {},
  campos: [{ data_type: "notes", mandatory: true }],
};
const PERDIDA: TransicionDeBlueprint = {
  id: "734060000000818042",
  nombre: "Oportunidad Perdida",
  destino: "Oportunidad Perdida",
  data: {},
  campos: [{ api_name: "Motivo_de_p_rdida", data_type: "picklist" }],
};
const SEGUIMIENTO: TransicionDeBlueprint = {
  id: "734060000000818034",
  nombre: "Seguimiento al Presupuesto",
  destino: "Seguimiento al Presupuesto",
  data: {},
  campos: [{ api_name: "Fecha", data_type: "date" }],
};
const DEPOSITO: TransicionDeBlueprint = {
  id: "734060000000818038",
  nombre: "Pendiente de Depósito",
  destino: "Pendiente de deposito",
  data: { Attachments: [] },
  campos: [{ data_type: "Attachment" }, { api_name: "Forma_de_Cobro", data_type: "picklist" }, { data_type: "notes", mandatory: true }],
};

console.log("\nQué transición se da");

prueba("de Preparando a Presupuesto Enviado: la directa", () => {
  assert.equal(elegirTransicion("Preparando Presupuesto", "Presupuesto Enviado", [ENVIADO, ESPERA, PERDIDA, ACTUALIZAR])?.id, ENVIADO.id);
});

prueba("de Presupuesto Enviado a Pendiente de depósito: primero Seguimiento (no hay salto directo)", () => {
  assert.equal(elegirTransicion("Presupuesto Enviado", "Pendiente de deposito", [SEGUIMIENTO, PERDIDA, ACTUALIZAR, ESPERA])?.id, SEGUIMIENTO.id);
});

prueba("de Seguimiento a Pendiente de depósito: la directa, aunque cambie la tilde", () => {
  assert.equal(elegirTransicion("Seguimiento al Presupuesto", "Pendiente de deposito", [DEPOSITO, PERDIDA, ENVIADO, ACTUALIZAR, ESPERA])?.id, DEPOSITO.id);
});

prueba("de Preparando a Pendiente de depósito: avanza a Presupuesto Enviado", () => {
  assert.equal(elegirTransicion("Preparando Presupuesto", "Pendiente de deposito", [ENVIADO, ESPERA, PERDIDA, ACTUALIZAR])?.id, ENVIADO.id);
});

prueba("perder o pasar a lista de espera: la suya", () => {
  assert.equal(elegirTransicion("Presupuesto Enviado", "Oportunidad Perdida", [SEGUIMIENTO, PERDIDA, ACTUALIZAR, ESPERA])?.id, PERDIDA.id);
  assert.equal(elegirTransicion("Presupuesto Enviado", "Lista de Espera", [SEGUIMIENTO, PERDIDA, ACTUALIZAR, ESPERA])?.id, ESPERA.id);
});

prueba("volver a Preparando: «Actualizar fase», que es la que lleva allí", () => {
  assert.equal(elegirTransicion("Presupuesto Enviado", "Preparando Presupuesto", [SEGUIMIENTO, PERDIDA, ACTUALIZAR, ESPERA])?.id, ACTUALIZAR.id);
});

prueba("sin camino (retroceder a Seguimiento desde Pendiente sin transición): null", () => {
  assert.equal(elegirTransicion("Pendiente de deposito", "Seguimiento al Presupuesto", [PERDIDA, ENVIADO, ACTUALIZAR, ESPERA]), null);
});

console.log("\nCon qué datos");

prueba("la casilla de «Presupuesto Enviado» va marcada, en el formato de Zoho, con lo que ya trae el trato", () => {
  assert.deepEqual(datosDeLaTransicion(ENVIADO, "Enviado desde la app"), {
    Amount: 2121.03,
    CheckLists: [{ "¿Ha adjuntado y enviado el presupuesto?": true }],
  });
});

// Prueba real del 07/12/2026: sin contacto, cuenta y proveedores en la llamada, Zoho
// responde «mandatory param missing» aunque el trato ya los tenga.
const ENVIADO_REAL: TransicionDeBlueprint = {
  ...ENVIADO,
  data: {
    CheckLists: ENVIADO.data.CheckLists,
    Forma_de_Cobro: "Deposito 30%",
    Amount: 2121.03,
    Account_Name: { name: "VIAJES VELERO AZUL", id: "1" },
    Proveedores: [],
    N_mero_de_personas: 30,
    Contact_Name: { name: "JAVIER VINADER", id: "2" },
  },
  campos: [
    { api_name: "Contact_Name", data_type: "lookup" },
    { api_name: "Proveedores", data_type: "multiselectlookup" },
    { data_type: "CheckLists", mandatory: true },
  ],
};

prueba("«Presupuesto Enviado» real: repite lo del trato y pone los proveedores de las filas", () => {
  const d = datosDeLaTransicion(ENVIADO_REAL, "", ["v1", "v2", "v1"]);
  assert.deepEqual(d.Contact_Name, { name: "JAVIER VINADER", id: "2" });
  assert.deepEqual(d.Account_Name, { name: "VIAJES VELERO AZUL", id: "1" });
  assert.equal(d.Forma_de_Cobro, "Deposito 30%");
  assert.deepEqual(d.Proveedores, [{ Proveedores: { id: "v1" } }, { Proveedores: { id: "v2" } }]);
});

prueba("«Pendiente de Depósito» lleva la nota obligatoria", () => {
  assert.deepEqual(datosDeLaTransicion(DEPOSITO, "El colegio eligió la opción 1."), { Notes: "El colegio eligió la opción 1." });
});

prueba("sin nota, una por defecto (es obligatoria)", () => {
  assert.equal(datosDeLaTransicion(ESPERA, "").Notes, "Movido desde la app de Oravia.");
});

prueba("lee la respuesta de Zoho", () => {
  const bp = leerRespuestaDeBlueprint({
    blueprint: {
      process_info: { name: "Gestión comercial", field_value: "Preparando Presupuesto" },
      transitions: [{ id: "1", name: "Presupuesto Enviado", next_field_value: "Presupuesto Enviado", data: {}, fields: [] }],
    },
  });
  assert.equal(bp?.actual, "Preparando Presupuesto");
  assert.equal(bp?.transiciones[0].destino, "Presupuesto Enviado");
  assert.equal(leerRespuestaDeBlueprint({}), null);
});

console.log(`\n${pasadas} pasadas, ${fallidas} fallidas`);
if (fallidas > 0) process.exit(1);

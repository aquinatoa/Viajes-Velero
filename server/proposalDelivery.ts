/**
 * Entrega de propuestas al cliente: preparar, enviar y seguir la vida de cada
 * envío. Es la pieza que hoy no existe y que obliga a copiar y pegar el
 * presupuesto en un correo a mano.
 *
 * Decisiones que vienen de la reunión con el cliente del 17/06:
 * - El correo sale del buzón del departamento (groups@ / sports@), porque es lo
 *   único que Zoho vincula a la oportunidad.
 * - La referencia (ORV-2026-0184) viaja en el asunto y en el PDF, para poder
 *   reconocer el hilo aunque Zoho lo cuelgue de la oportunidad equivocada.
 * - Aceptar una opción arranca un plazo de 40 días para el depósito.
 *
 * Sin credenciales de correo NO falla: deja la entrega en SIMULATED con su PDF
 * generado, para poder probar el circuito entero antes de que llegue la clave.
 */

import { notasGuardadas } from "../src/domain/notasDeLaPropuesta";
import {
  lineasEnLista,
  preciosPorPersona,
  resumenDeLineas,
  textoDeLosProfesores,
  type LineaDeActividad,
} from "../src/domain/lineasDeActividad";
import { importeDe } from "../src/domain/importe";
import crypto from "node:crypto";
import { PrismaClient, type DeliveryStatus, type Prisma } from "@prisma/client";
import nodemailer from "nodemailer";
import { buildProposalPdf, documentoParaElCliente, type PdfActivity, type PdfInput, type PdfOption } from "./proposalPdf";
import { fechaEnIdioma, idiomaDelDocumento, texto, type IdiomaDelDocumento } from "../src/domain/idiomaDelDocumento";
import { documentoEnIdioma } from "./traduccionDelDocumento";
import { canSend, loadMailSettings, mailboxFor, replyToFor } from "./mailConfig";
import { marcarHito, type Hito } from "./crmPipeline";
import { contratarEnElCrm } from "./serviciosContratados";
import { tituloDelViaje } from "../src/domain/tituloDelViaje";
import { borrarBorradorDeSolicitudDb } from "./draftsDb";
import { guardarMensajeSaliente } from "./correoDb";
import { avisarPendienteDeDeposito } from "./avisoDeDeposito";

const prisma = new PrismaClient();

/** Días desde la aceptación hasta que vence el depósito (acuerdo de junio). */
export const DEPOSIT_DEADLINE_DAYS = 40;
/** Porcentaje del depósito. Igual que arriba: acordado, no inventado. */
export const DEPOSIT_PERCENT = 30;

/**
 * Referencia visible: ORV-2026-0184. El contador es por año natural y se
 * calcula sobre lo ya emitido; con el volumen de una agencia (cientos al año)
 * no compensa una tabla de secuencias.
 */
async function nextReference(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `ORV-${year}-`;
  const last = await prisma.proposalDelivery.findFirst({
    where: { reference: { startsWith: prefix } },
    orderBy: { reference: "desc" },
    select: { reference: true },
  });
  // parseInt y no Number: una versión («ORV-2026-0010-v2») es la última en
  // orden alfabético y Number("0010-v2") es NaN, que dejaba sin numerar.
  const lastNumber = last ? parseInt(last.reference.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(lastNumber + 1).padStart(4, "0")}`;
}

/**
 * La referencia de una propuesta: la siguiente del año o, si el viaje ya tenía
 * otra, la misma con su versión («ORV-2026-0009-v2»).
 *
 * Ruth, 26/10/2026: al rehacer la 0009 de ESCOLA ULL salió la 0010 como si
 * fuera otro viaje. Es el mismo viaje y el mismo trato: el colegio tiene que
 * reconocerlo por su número.
 */
async function referenciaDeLaPropuesta(proposalId: string, tripRequestId: string): Promise<string> {
  const delViaje = await prisma.proposalDelivery.findFirst({
    where: { proposal: { tripRequestId }, proposalId: { not: proposalId } },
    orderBy: { createdAt: "asc" },
    select: { reference: true },
  });
  if (!delViaje) return nextReference();
  const base = delViaje.reference.replace(/-v\d+$/i, "");
  const todas = await prisma.proposalDelivery.findMany({
    where: { reference: { startsWith: base } },
    select: { reference: true },
  });
  const version = Math.max(1, ...todas.map((d) => Number(/-v(\d+)$/i.exec(d.reference)?.[1] ?? 1)));
  return `${base}-v${version + 1}`;
}

/** Token del enlace público. Largo de verdad: es lo único que protege la página. */
function newPublicToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

interface PreparedContent {
  subject: string;
  bodyText: string;
}

/**
 * Texto del correo. Corto a propósito: el documento es el PDF, el correo solo
 * tiene que dar contexto y decir qué hacer a continuación.
 */
function composeMessage(input: {
  /** El idioma del correo: el mismo que el del documento que lleva adjunto. */
  idioma?: IdiomaDelDocumento;
  reference: string;
  tripTitle: string;
  recipientName?: string | null;
  optionCount: number;
  dateFrom?: Date | null;
  dateTo?: Date | null;
  publicUrl?: string | null;
  signature: string;
}): PreparedContent {
  const idioma = input.idioma ?? "es";
  const T = (clave: Parameters<typeof texto>[1], valores?: Record<string, string | number>) => texto(idioma, clave, valores);
  const saludo = input.recipientName ? T("correoSaludoCon", { nombre: input.recipientName }) : T("correoSaludo");
  const fechas =
    input.dateFrom || input.dateTo
      ? T("correoFechas", { desde: fechaEnIdioma(input.dateFrom, idioma), hasta: fechaEnIdioma(input.dateTo, idioma) })
      : "";
  const viaje = { titulo: input.tripTitle, fechas, n: input.optionCount };

  const lineas = [
    saludo,
    "",
    input.optionCount === 0 ? T("correoSoloActividades", viaje) : input.optionCount === 1 ? T("correoUnaOpcion", viaje) : T("correoVariasOpciones", viaje),
    "",
    // Solo actividades (Ruth, 02/11/2026): no hay entre qué elegir, se acepta o no.
    input.optionCount === 0
      ? input.publicUrl
        ? T("correoVerYAceptar", { url: input.publicUrl })
        : T("correoDecidSiEncaja")
      : input.publicUrl
        ? T("correoVerYElegir", { url: input.publicUrl })
        : T("correoDecidCual"),
    "",
    T("correoCualquierDuda", { ref: input.reference }),
    "",
    T("correoDespedida"),
    input.signature,
  ];

  return {
    subject: T("correoAsunto", { ref: input.reference, titulo: input.tripTitle }),
    bodyText: lineas.join("\n"),
  };
}

export interface PrepareDeliveryInput {
  proposalId: string;
  recipientEmail?: string;
  recipientName?: string;
  sentByUserId?: string;
}

export interface DeliveryResult {
  id: string;
  reference: string;
  status: DeliveryStatus;
  recipientEmail: string;
  subject: string;
  pdfPath: string | null;
  publicUrl: string | null;
  simulated: boolean;
  failureReason?: string | null;
  /** El trato del CRM de la solicitud, si lo tiene. */
  crmDealId?: string | null;
}

/**
 * Prepara la entrega: reúne los datos, numera, genera el PDF y la deja lista
 * para enviar. No envía nada todavía, para poder revisar antes de que salga.
 *
 * **Preparar dos veces no numera dos veces.** Si la propuesta ya tiene un
 * borrador (o un intento fallido), se reaprovecha: misma referencia y mismo
 * enlace público, con el PDF y el texto regenerados por si algo cambió. El
 * cierre del lienzo se reintenta cuando falla a mitad, y sin esto cada
 * reintento quemaba un número de referencia y dejaba otro borrador colgando.
 */
export function prepareDelivery(input: PrepareDeliveryInput): Promise<DeliveryResult> {
  return enCola(() => prepararEntrega(input));
}

/**
 * Una preparación detrás de otra.
 *
 * Reunión con Oravia, 05/11/2026: «Ver documento se bloquea si dos usuarios
 * están en la misma propuesta». Preparar calcula «la última referencia + 1»,
 * genera el PDF y crea la fila; con dos personas a la vez ambas calculaban el
 * mismo número y la segunda chocaba con la restricción de unicidad de
 * `reference`. Poniendo las preparaciones en cola, la segunda encuentra ya el
 * borrador de la primera y lo reutiliza (misma referencia, mismo enlace).
 *
 * Vale porque la API es un solo proceso Node. Preparar tarda una fracción de
 * segundo, así que la cola no se nota.
 */
let colaDePreparacion: Promise<unknown> = Promise.resolve();

function enCola<T>(trabajo: () => Promise<T>): Promise<T> {
  const turno = colaDePreparacion.then(trabajo, trabajo);
  // Lo que falla no puede dejar atascada a la siguiente persona.
  colaDePreparacion = turno.catch(() => undefined);
  return turno;
}

async function prepararEntrega(input: PrepareDeliveryInput): Promise<DeliveryResult> {
  const proposal = await prisma.tripProposal.findUnique({
    where: { id: input.proposalId },
    include: {
      accommodationOptions: { orderBy: { optionNumber: "asc" } },
      // Las actividades también: van DEBAJO de su alojamiento en el PDF y
      // entran en el total de cada opción. Antes no se cargaban siquiera.
      activityOptions: { orderBy: [{ optionNumber: "asc" }, { displayOrder: "asc" }] },
      tripRequest: { include: { client: true } },
    },
  });
  if (!proposal) throw new Error("La propuesta no existe.");

  const request = proposal.tripRequest;
  const client = request.client;
  const recipientEmail = input.recipientEmail?.trim() || client.email;
  if (!recipientEmail) throw new Error("La propuesta no tiene destinatario: falta el correo del cliente.");

  const settings = loadMailSettings();
  const box = mailboxFor(settings, request.department);

  // Un borrador previo de esta misma propuesta manda: conserva su número y su
  // enlace. Lo que ya salió (SENT/SIMULATED) no se toca.
  const previous = await prisma.proposalDelivery.findFirst({
    where: { proposalId: proposal.id, status: { in: ["DRAFT", "FAILED"] } },
    orderBy: { createdAt: "asc" },
  });

  const reference = previous?.reference ?? (await referenciaDeLaPropuesta(proposal.id, proposal.tripRequestId));
  const publicToken = previous?.publicToken ?? newPublicToken();
  const publicUrl = settings.publicBaseUrl ? `${settings.publicBaseUrl}/p/${publicToken}` : null;

  const options = opcionesDelDocumento(proposal);

  // Si el nombre es solo un año («2027»), el del centro: Ruth, 19/10/2026.
  const tripTitle = tituloDelViaje(request);

  const entradaDelPdf: PdfInput = {
    reference,
    department: request.department,
    clientName: client.fullName,
    // El nombre de la oportunidad YA es el título del viaje. Pasarlo tambien
    // como centro lo imprimia dos veces seguidas, una debajo de la otra. Bajo
    // el titulo va para quien es la propuesta, que es la persona que escribio.
    centreName: null,
    tripTitle,
    destination: request.destinationText,
    dateFrom: request.dateFrom,
    dateTo: request.dateTo,
    participants: request.participants,
    teachers: request.teachers,
    options,
    activities: actividadesSinAlojamiento(proposal, request.participants ?? 0, request.teachers ?? 0),
    publicUrl,
    preparedBy: box.displayName,
    notes: notasGuardadas(proposal.stayJson),
  };
  // El documento sale en el idioma en que llegó la solicitud (Oravia, 23/09/2026). Lo que cambia en cada
  // propuesta lo traduce el servidor una vez y lo guarda; si no se puede, sale entero en castellano.
  const enIdioma = await documentoEnIdioma(documentoParaElCliente(entradaDelPdf), idiomaDelDocumento(request.language));
  if (enIdioma.aviso) console.warn(`[idioma] ${reference}: ${enIdioma.aviso}`);
  const pdfPath = await buildProposalPdf({ ...entradaDelPdf, idioma: enIdioma.idioma, documentoTraducido: enIdioma.documento });

  const { subject, bodyText } = composeMessage({
    idioma: enIdioma.idioma,
    reference,
    tripTitle,
    recipientName: input.recipientName ?? client.firstName,
    optionCount: options.length,
    dateFrom: request.dateFrom,
    dateTo: request.dateTo,
    publicUrl,
    signature: box.displayName,
  });

  const content = {
    department: request.department,
    recipientEmail,
    recipientName: input.recipientName ?? client.fullName,
    replyToEmail: replyToFor(settings, box, reference) || null,
    subject,
    bodyText,
    pdfPath,
    status: "DRAFT" as const,
    failureReason: null,
    sentByUserId: input.sentByUserId ?? null,
  };

  const delivery = previous
    ? await prisma.proposalDelivery.update({ where: { id: previous.id }, data: content })
    : await prisma.proposalDelivery.create({
        data: { ...content, proposalId: proposal.id, reference, publicToken },
      });

  return {
    id: delivery.id,
    reference,
    status: delivery.status,
    recipientEmail,
    subject,
    pdfPath,
    publicUrl,
    simulated: !canSend(box),
  };
}

/**
 * Envía una entrega ya preparada. Si el buzón del departamento no tiene clave,
 * la marca como SIMULATED en vez de fallar: el circuito se puede probar entero
 * sin credenciales, y encenderlo consiste en rellenar el `.env`.
 */
export async function sendDelivery(
  deliveryId: string,
  /**
   * Lo que tiene que pasar justo antes de que salga el correo: crear el trato
   * del CRM (26/10/2026). Si falla, el correo NO sale y la entrega sigue como
   * estaba, para reintentar. No corre si el envío es simulado.
   */
  antesDeEnviar?: () => Promise<void>,
): Promise<DeliveryResult> {
  const delivery = await prisma.proposalDelivery.findUnique({ where: { id: deliveryId } });
  if (!delivery) throw new Error("La entrega no existe.");
  if (delivery.status === "SENT") throw new Error("Esta propuesta ya se envió.");

  // De qué solicitud viene, para poder cerrar su borrador al final.
  const solicitudId = await solicitudDeLaEntrega(delivery.id);

  const settings = loadMailSettings();
  const box = mailboxFor(settings, delivery.department);
  const publicUrl = settings.publicBaseUrl ? `${settings.publicBaseUrl}/p/${delivery.publicToken}` : null;

  const base = {
    id: delivery.id,
    reference: delivery.reference,
    recipientEmail: delivery.recipientEmail,
    subject: delivery.subject,
    pdfPath: delivery.pdfPath,
    publicUrl,
  };

  if (!canSend(box)) {
    const updated = await prisma.proposalDelivery.update({
      where: { id: delivery.id },
      data: { status: "SIMULATED", sentAt: new Date() },
    });
    // A propósito NO se mueve la fase del trato: el correo no ha salido de
    // aquí. Poner «Presupuesto Enviado» sería mentirle al CRM.
    console.info(
      `[crm] ${delivery.reference}: simulada, sin clave de buzón. La fase del trato se queda como está.`,
    );
    // El borrador SÍ se cierra: el documento está hecho y la solicitud montada,
    // así que ya no es trabajo a medias aunque el correo no haya salido.
    await cerrarBorradorDe(solicitudId);
    return { ...base, status: updated.status, simulated: true };
  }

  if (antesDeEnviar) await antesDeEnviar();

  const transporter = nodemailer.createTransport({
    host: box.host,
    port: box.port,
    secure: box.secure,
    auth: { user: box.address, pass: box.appPassword },
  });

  let messageId: string | null = null;
  try {
    const salida = await transporter.sendMail({
      from: { name: box.displayName, address: box.address },
      to: settings.testRecipient || delivery.recipientEmail,
      replyTo: delivery.replyToEmail ?? box.address,
      subject: delivery.subject,
      text: delivery.bodyText,
      attachments: delivery.pdfPath
        ? [{ filename: `Propuesta-${delivery.reference}.pdf`, path: delivery.pdfPath }]
        : [],
    });
    // El Message-ID es lo que permite reconocer la respuesta del colegio: su
    // cliente de correo lo devuelve en `In-Reply-To`. Se guarda porque el
    // subdireccionamiento —`groups+ORV-2026-0184@…`— NO funciona en su
    // servidor: probado el 25/09/2026, el correo se acepta y desaparece.
    messageId = salida?.messageId ?? null;
  } catch (error) {
    const failureReason = error instanceof Error ? error.message : "Error desconocido al enviar.";
    const updated = await prisma.proposalDelivery.update({
      where: { id: delivery.id },
      data: { status: "FAILED", failureReason },
    });
    return { ...base, status: updated.status, simulated: false, failureReason };
  }

  const updated = await prisma.proposalDelivery.update({
    where: { id: delivery.id },
    data: { status: "SENT", sentAt: new Date(), failureReason: null, messageId },
  });

  // Lo que sale también es parte de la conversación: sin esto, el hilo del
  // expediente empezaría por la respuesta del colegio y no se entendería.
  await guardarMensajeSaliente(delivery, box.address, settings.testRecipient, messageId);

  await cerrarBorradorDe(solicitudId);

  await reflejarEnElCrm(
    delivery.id,
    "presupuesto_enviado",
    `Propuesta ${delivery.reference} enviada a ${delivery.recipientEmail}.`,
  );

  return { ...base, status: updated.status, simulated: false, crmDealId: await tratoDeLaEntrega(delivery.id) };
}

/**
 * El número que hay dentro de un importe ya formateado.
 *
 * Los totales se guardan como texto —«8.294,40 €», «52 €»— porque es lo que se
 * enseña. Para poder SUMARLOS en el resumen del viaje hay que recuperarlos, y
 * hay que hacerlo con el formato español: el punto separa miles y la coma los
 * céntimos, justo al revés que en inglés. Confundirlos convertiría 8.294,40 en
 * ocho euros con veintinueve.
 */
// Esta versión era la única de las tres que estaba bien. Se queda la lógica,
// pero en un solo sitio: `src/domain/importe`, con pruebas.


/**
 * El trato de Zoho al que pertenece una entrega.
 *
 * La entrega cuelga de la propuesta, la propuesta de la solicitud, y es la
 * solicitud la que guarda el trato: una solicitud, un trato, aunque la
 * propuesta cambie de versión.
 */
async function tratoDeLaEntrega(deliveryId: string): Promise<string | null> {
  const fila = await prisma.proposalDelivery.findUnique({
    where: { id: deliveryId },
    select: { proposal: { select: { tripRequest: { select: { crmDealId: true } } } } },
  });
  return fila?.proposal?.tripRequest?.crmDealId ?? null;
}

/**
 * Refleja en el CRM lo que acaba de pasar, sin dejar que lo estropee.
 *
 * Deliberadamente no se espera el resultado ni se propaga el fallo: enviar una
 * propuesta o atender al colegio en su página no puede depender de que Zoho
 * conteste.
 */
async function reflejarEnElCrm(deliveryId: string, hito: Hito, nota?: string): Promise<void> {
  try {
    const dealId = await tratoDeLaEntrega(deliveryId);
    await marcarHito(dealId, hito, nota);
  } catch (error) {
    console.error("[crm] no se pudo reflejar el hito", hito, error);
  }
}

/** Prepara y envía de una vez: es lo que hace el botón "Enviar propuesta". */
export async function prepareAndSend(input: PrepareDeliveryInput): Promise<DeliveryResult> {
  const prepared = await prepareDelivery(input);
  return sendDelivery(prepared.id);
}

type PropuestaDelDocumento = Prisma.TripProposalGetPayload<{
  include: { accommodationOptions: true; activityOptions: true };
}>;

/**
 * Las opciones del documento, cada una con sus actividades: lo que reciben el
 * PDF y la página del enlace, que tienen que decir lo mismo (Ruth, 02/11/2026).
 */
export function opcionesDelDocumento(proposal: PropuestaDelDocumento): PdfOption[] {
  return proposal.accommodationOptions.map((option) => ({
    optionNumber: option.optionNumber,
    accommodationName: option.accommodationNameSnapshot ?? "Alojamiento",
    boardType: option.boardType,
    nights: option.nights,
    participants: option.participants,
    teachers: option.teachers,
    totalPvpText: option.totalPvpText,
    totalAmount: importeDe(option.totalPvpText),
    priceBreakdownText: option.priceBreakdownText,
    conditionsText: option.conditionsText,
    observationsText: option.observationsText,
    freePolicyText: option.freePolicyText,
    // Cada opción se lleva SUS actividades: el colegio elige una opción entera,
    // no un hotel por un lado y unas excursiones por otro.
    // NO se filtra por `isSelected`. Ese campo significa «el colegio eligió
    // esta opción» y se pone al aprobar, así que al generar el documento vale
    // false en todas: filtrando por él, el PDF salía SIEMPRE sin actividades
    // aunque se hubieran elegido. Las que están guardadas en una opción ya son
    // las que eligió quien cotiza.
    activities: proposal.activityOptions
      .filter((actividad) => actividad.optionNumber === option.optionNumber)
      .map((actividad) => actividadDelDocumento(actividad, option.participants ?? 0, option.teachers ?? 0)),
  }));
}

/**
 * Las actividades de una propuesta SIN alojamiento: van sueltas, no colgadas de
 * una opción. Ruth, 02/11/2026: «no todas las cotizaciones requieren de
 * alojamiento». Con alojamiento, ninguna: van dentro de cada opción.
 */
export function actividadesSinAlojamiento(proposal: PropuestaDelDocumento, alumnos: number, profesores: number): PdfActivity[] {
  if (proposal.accommodationOptions.length > 0) return [];
  return proposal.activityOptions.map((actividad) => actividadDelDocumento(actividad, alumnos, profesores));
}

function actividadDelDocumento(
  actividad: PropuestaDelDocumento["activityOptions"][number],
  alumnos: number,
  profesores: number,
): PdfActivity {
  const lineas = lineasGuardadas(actividad.linesJson);
  // Lo que paga cada alumno y cada profesor, sin repartir: `pvpSnapshot`
  // sigue siendo lo que se suma por alumno al viaje (Ruth, 02/11/2026).
  const porPersona = preciosPorPersona(lineas, alumnos, profesores);
  return {
    name: actividad.activityNameSnapshot,
    provider: actividad.providerSnapshot,
    duration: actividad.durationSnapshot,
    priceText: actividad.pvpSnapshot ? `${actividad.pvpSnapshot}${actividad.linesJson ? " por alumno" : ""}` : actividad.pvpSnapshot,
    amount: importeDe(actividad.pvpSnapshot),
    description: actividad.descriptionSnapshot,
    linesText: resumenDeLineas(lineas),
    linesList: lineasEnLista(lineas),
    groupAmount: actividad.amountTotal == null ? null : Number(actividad.amountTotal),
    studentAmount: porPersona?.alumno ?? null,
    teachersAmount: porPersona?.deLosProfesores ?? null,
    teachersText: textoDeLosProfesores(porPersona),
  };
}

/** Las líneas guardadas como JSON en la actividad de la propuesta. */
function lineasGuardadas(texto: string | null | undefined): LineaDeActividad[] {
  if (!texto) return [];
  try {
    const valor = JSON.parse(texto);
    return Array.isArray(valor) ? (valor as LineaDeActividad[]) : [];
  } catch {
    return [];
  }
}

/** Lo que ve el colegio al abrir su enlace. Registra la visita de paso. */
export async function readPublicProposal(token: string) {
  const delivery = await prisma.proposalDelivery.findUnique({
    where: { publicToken: token },
    include: {
      proposal: {
        include: {
          accommodationOptions: { orderBy: { optionNumber: "asc" } },
          // Las actividades también: la página dice lo mismo que el PDF (Ruth, 02/11/2026).
          activityOptions: { orderBy: [{ optionNumber: "asc" }, { displayOrder: "asc" }] },
          tripRequest: { include: { client: true } },
        },
      },
    },
  });
  if (!delivery) return null;

  const now = new Date();
  const esLaPrimeraVez = !delivery.firstViewedAt;

  await prisma.proposalDelivery.update({
    where: { id: delivery.id },
    data: {
      viewCount: { increment: 1 },
      lastViewedAt: now,
      firstViewedAt: delivery.firstViewedAt ?? now,
    },
  });

  // Solo la primera vez. Un colegio que vuelve a mirar la propuesta cinco veces
  // no cambia nada en el CRM, y no hay por qué escribir cinco notas.
  if (esLaPrimeraVez) {
    await reflejarEnElCrm(
      delivery.id,
      "presupuesto_visto",
      `El colegio abrió la propuesta ${delivery.reference}.`,
    );
  }

  return delivery;
}

/**
 * Una propuesta que ya no se puede aceptar porque después se envió otra versión del mismo viaje
 * (Anthony, 17/11/2026: la oferta rehecha hay que volver a aceptarla; la anterior deja de valer).
 */
export class PropuestaSustituida extends Error {
  constructor(public readonly referenciaNueva: string) {
    super(`Esta propuesta se ha sustituido por la ${referenciaNueva}: la opción hay que aceptarla en esa.`);
    this.name = "PropuestaSustituida";
  }
}

/** La referencia de la versión enviada después de esta entrega, si la hay. */
async function versionEnviadaDespues(delivery: { id: string; proposalId: string; createdAt: Date }): Promise<string | null> {
  const propuesta = await prisma.tripProposal.findUnique({ where: { id: delivery.proposalId }, select: { tripRequestId: true } });
  if (!propuesta) return null;
  const posterior = await prisma.proposalDelivery.findFirst({
    where: { id: { not: delivery.id }, status: "SENT", createdAt: { gt: delivery.createdAt }, proposal: { tripRequestId: propuesta.tripRequestId } },
    orderBy: { createdAt: "desc" },
    select: { reference: true },
  });
  return posterior?.reference ?? null;
}

/**
 * La opción aceptada, apuntada por nosotros.
 *
 * Existe porque hasta ahora la ÚNICA vía para marcarla era el botón de la
 * página pública, y el correo que manda la app dice «respondiendo a este correo
 * nos decís cuál preferís». El colegio contesta por correo, nadie se entera, y
 * ni arranca el plazo del depósito ni se mueve la fase en el CRM.
 *
 * Es la misma operación que `chooseOption`, por el identificador de la entrega
 * en vez de por el enlace público. Y como aquella, **no pisa** una elección que
 * ya exista: si el colegio ya eligió desde la web, manda lo suyo.
 *
 * `quien` se guarda en la nota del CRM: importa saber si eligió el colegio en
 * la página o lo apuntó alguien leyendo un correo.
 */
export async function marcarOpcionElegida(
  deliveryId: string,
  optionNumber: number,
  quien: string | null = null,
  visibilidad: Record<string, unknown> = {},
) {
  const delivery = await prisma.proposalDelivery.findFirst({
    where: { AND: [{ id: deliveryId }, visibilidad] } as never,
  });
  if (!delivery) return null;
  if (delivery.chosenOptionNumber) return delivery;
  const sustituta = await versionEnviadaDespues(delivery);
  if (sustituta) throw new PropuestaSustituida(sustituta);

  const chosenAt = new Date();
  const depositDueAt = new Date(chosenAt);
  depositDueAt.setDate(depositDueAt.getDate() + DEPOSIT_DEADLINE_DAYS);

  const elegida = await reclamarLaEleccion(delivery.id, optionNumber, chosenAt, depositDueAt);
  if (!elegida.primera) return elegida.delivery;

  await reflejarEnElCrm(
    delivery.id,
    "opcion_elegida",
    `El colegio eligió la opción ${optionNumber}${quien ? ` (apuntado por ${quien} desde la app)` : ""}. ` +
      `Depósito hasta el ${depositDueAt.toISOString().slice(0, 10)}.`,
  );
  // Y lo contratado, en su tabla. No lanza.
  await contratarEnElCrm(delivery.id, optionNumber);
  // Y el aviso a quien hizo la propuesta: la oportunidad pasa a «Pendiente de depósito».
  // Una sola vez: una opción ya elegida no llega hasta aquí. No lanza ni se espera: el SMTP
  // puede tardar y quien elige no tiene por qué esperarlo (06/11/2026).
  void avisarPendienteDeDeposito(delivery.id, optionNumber, quien);

  return elegida.delivery;
}

/**
 * Guarda la opción elegida SOLO si aún no había ninguna, en una sola operación.
 *
 * Javier, 04/12/2026: el colegio aceptó y en «Servicios Contratados» salió cada
 * fila dos veces, creadas en el mismo segundo y con los ids intercalados. Es lo
 * que deja una aceptación que llega dos veces a la vez (doble clic, reintento del
 * navegador): las dos miraban «¿ya hay opción?», las dos veían que no, y las dos
 * escribían lo contratado en el CRM. Con `updateMany` condicionado solo una de
 * las dos se lleva la elección; la otra ve que ya estaba y no toca el CRM.
 */
async function reclamarLaEleccion(
  deliveryId: string,
  optionNumber: number,
  chosenAt: Date,
  depositDueAt: Date,
): Promise<{ primera: boolean; delivery: Awaited<ReturnType<typeof prisma.proposalDelivery.findUniqueOrThrow>> }> {
  const { count } = await prisma.proposalDelivery.updateMany({
    where: { id: deliveryId, chosenOptionNumber: null },
    data: { chosenOptionNumber: optionNumber, chosenAt, depositDueAt },
  });
  const delivery = await prisma.proposalDelivery.findUniqueOrThrow({ where: { id: deliveryId } });
  return { primera: count === 1, delivery };
}

/**
 * El colegio acepta una opción. Aquí arranca el reloj del depósito, que es lo
 * que después persigue la pantalla de inicio.
 */
export async function chooseOption(token: string, optionNumber: number) {
  const delivery = await prisma.proposalDelivery.findUnique({ where: { publicToken: token } });
  if (!delivery) return null;
  if (delivery.chosenOptionNumber) return delivery; // ya eligieron: no se pisa
  const sustituta = await versionEnviadaDespues(delivery);
  if (sustituta) throw new PropuestaSustituida(sustituta);

  const chosenAt = new Date();
  const depositDueAt = new Date(chosenAt);
  depositDueAt.setDate(depositDueAt.getDate() + DEPOSIT_DEADLINE_DAYS);

  const elegida = await reclamarLaEleccion(delivery.id, optionNumber, chosenAt, depositDueAt);
  if (!elegida.primera) return elegida.delivery; // la otra petición ya lo está haciendo

  await reflejarEnElCrm(
    delivery.id,
    "opcion_elegida",
    `El colegio eligió la opción ${optionNumber}. Depósito hasta el ${depositDueAt
      .toISOString()
      .slice(0, 10)}.`,
  );
  // Y lo contratado, en su tabla. No lanza.
  await contratarEnElCrm(delivery.id, optionNumber);
  // Y el aviso a quien hizo la propuesta (06/11/2026). No lanza ni se espera: el colegio
  // no debe esperar al SMTP para ver su confirmación.
  void avisarPendienteDeDeposito(delivery.id, optionNumber);

  return elegida.delivery;
}

/**
 * El depósito ha entrado: el viaje está vendido.
 *
 * Todavía no hay pantalla que lo registre —la de inicio solo lee
 * `depositPaidAt`—, así que esto está aquí esperando a que exista, y para que
 * quien la construya no tenga que acordarse de tocar el CRM.
 */
export async function marcarDepositoCobrado(deliveryId: string, cuando = new Date()) {
  const actualizada = await prisma.proposalDelivery.update({
    where: { id: deliveryId },
    data: { depositPaidAt: cuando },
  });

  await reflejarEnElCrm(
    deliveryId,
    "deposito_cobrado",
    `Depósito cobrado de la propuesta ${actualizada.reference}.`,
  );

  return actualizada;
}

/** Una entrega concreta: la usa la descarga del documento. */
export async function getDelivery(id: string) {
  return prisma.proposalDelivery.findUnique({ where: { id } });
}

/**
 * Cerrar el borrador de una solicitud cuya propuesta ya está hecha.
 *
 * Un borrador es trabajo a medias. En cuanto la propuesta sale, deja de serlo,
 * y seguir listándolo hace que la pantalla de nueva solicitud ofrezca continuar
 * cosas ya terminadas. Pasó: llegó a haber cinco «IES Jaume Balmes · Salou ·
 * 2027-05-18» seguidas, las cinco de la misma solicitud, que existía desde
 * hacía una hora.
 *
 * Que falle no puede tumbar el envío: la propuesta ya salió, y lo peor que
 * ocurre es que quede un borrador de más.
 */
async function cerrarBorradorDe(tripRequestId: string | null): Promise<void> {
  if (!tripRequestId) return;
  try {
    await borrarBorradorDeSolicitudDb(tripRequestId);
  } catch (error) {
    console.error("No se pudo cerrar el borrador de la solicitud", error);
  }
}

/** De qué solicitud nace una entrega. Hace falta para cerrar su borrador. */
async function solicitudDeLaEntrega(deliveryId: string): Promise<string | null> {
  const fila = await prisma.proposalDelivery.findUnique({
    where: { id: deliveryId },
    select: { proposal: { select: { tripRequestId: true } } },
  });
  return fila?.proposal?.tripRequestId ?? null;
}

/**
 * Las entregas vivas, para la pantalla de inicio.
 *
 * El filtro llega ya resuelto desde `deliveryVisibilityWhere`: quién ve qué lo
 * decide el módulo de acceso, no esta consulta. Antes la regla estaba escrita a
 * mano en el endpoint y solo cubría a los administradores de departamento.
 */
export async function listDeliveries(where: Record<string, unknown> = {}) {
  return prisma.proposalDelivery.findMany({
    where: where as never,
    orderBy: [{ createdAt: "desc" }],
    take: 200,
    include: { proposal: { include: { tripRequest: true } } },
  });
}

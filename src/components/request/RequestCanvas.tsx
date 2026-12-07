import {
  avisosDeLaTarifa,
  esLineaDeGratuidad,
  esPorUnidad,
  idDeGratuidad,
  lineasPorDefecto,
  porAlumno,
  preciosPorPersona,
  resumenDeLineas,
  textoDeLaUnidad,
  textoDeLosProfesores,
  totalDeLineas,
  tramoDelGrupo,
  type ContextoDelEsbozo,
  type LineaDeActividad,
  type TramoDeEdad,
} from "../../domain/lineasDeActividad";
import { gratuidadDeProfesores, textoDeLaGratuidad } from "../../domain/gratuidadDeActividad";
import { periodoDePortAventura, periodosDelViaje, periodosPorDia } from "../../domain/calendarioPortAventura";
import { actividadesPedidas, candidatasDe, usaCalendarioDePortAventura, type ActividadPedida } from "../../domain/actividadesPedidas";
import {
  descuentoValido,
  lineasConDescuento,
  precioConDescuento,
  textoDelDescuento,
  type DescuentoDeActividad,
} from "../../domain/descuentoDeActividad";
import {
  lineasConSuplemento,
  precioConSuplemento,
  suplementoValido,
  textoDelSuplemento,
  type SuplementoB2C,
} from "../../domain/suplementoB2C";
import {
  COMISION_CLIENTE_ESPECIAL,
  COMISION_CLIENTE_NORMAL,
  comisionPorDefecto,
  comisionValida,
  lineasConComision,
  llevaComisionDelCliente,
  precioConComision,
} from "../../domain/comisionDelCliente";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  buildProposal,
  logCrmSyncAttempt,
  extractRequestExtras,
  findCandidateOpportunities,
  prepareNewOpportunityPayload,
  readTripMessage,
  validateTripRequest,
  saveNormalizedTripRequest,
  upsertClientFromRequest,
  extractClientInfo,
  completarDatosDeContacto,
  sugerirDepartamento,
  nombreDelViajeEscrito,
  pareceNombreDeducido,
} from "../../services/mcpTools";
import {
  abrirProposalPdf,
  buscarContactoCrmApi,
  borrarBorradorApi,
  guardarBorradorApi,
  auditarSolicitudConIaApi,
  leerSolicitudConIaApi,
  leerBorradorApi,
  listarBorradoresApi,
  tomarBorradorApi,
  type BorradorEnLista,
  prepareProposalDeliveryApi,
  searchAccommodationsApi,
  searchActivitiesApi,
  sendProposalDeliveryApi,
  type ContactoDelCrm,
  type ProposalDeliveryResult,
} from "../../services/apiClient";
import isotipoBlanco from "../../assets/oravia-isotipo-blanco.png";
import {
  borrarBorrador,
  estaVacio,
  guardarBorrador,
  haceCuanto,
  leerBorrador,
  tituloDelBorrador,
  type BorradorSolicitud,
} from "./draft";
import type { ClientSegment } from "../../domain/documentImportTypes";
import { podio, razonDelPodio } from "../../domain/podio";
import { algunCampoCoincide } from "../../domain/aliasDeProveedor";
import { separarPorDestino } from "../../domain/destinoDelAlojamiento";
import { agruparPorComplejo } from "../../domain/complejoDeAlojamiento";
import { ORDENES_DE_ACTIVIDADES, ordenarActividades, type OrdenDeActividades } from "../../domain/ordenDeActividades";
import {
  frasesDeDiscrepancia,
  leerLaSolicitud,
  textosConOrigen,
  type CampoFijado,
  type RespuestaLibre,
  type TextoConOrigen,
} from "../../services/lecturaDeLaSolicitud";
import { frasesDeLaIa, sumarLecturaIa } from "../../domain/lecturaIa";
import {
  FILA_A_CLAVE,
  valoresParaAuditar,
  type ClaveAuditada,
  type ValorAuditado,
  type Veredicto,
} from "../../domain/auditoriaIa";
import type { MarcaPedida } from "../../domain/marcasEnTexto";
import {
  SECCIONES,
  estaConfirmada,
  faltaEnSeccion,
  firmaDeSeccion,
  fraseDeLaPeticion,
  pasosPorConfirmar,
  resumenDeSeccion,
  sePuedeVerLoBuscado,
  seccionDeLaClave,
  valoresDeSeccion,
  type Confirmaciones,
  type SeccionDeValidacion,
  type SeccionId,
} from "../../domain/seccionesDeValidacion";
import {
  AUDITORIA_VACIA,
  FraseDeLaPeticion,
  MensajesMarcados,
  PasoDeValidacion,
  type EstadoDeLaAuditoria,
  type EstadoDeLaIaEnPantalla,
  type FilaDelPaso,
} from "./ValidacionPorPasos";
import { etiquetaDeRegimen, rejillaDeActividad } from "../../domain/rejillaDeTarifas";
import { TablaDeTarifas } from "../inventory/TablaDeTarifas";
import { leerRango, leerUnaFecha } from "../../domain/fechas";
import { interpretarRespuesta } from "../../domain/interpretarRespuesta";
import {
  bloquesParaValidar,
  type PeticionParaValidar,
} from "../../domain/validacionDeLaPeticion";
import {
  loQueSeIgnora,
  sePuedeRecomendar,
  siguientePregunta,
  type Hueco,
} from "../../domain/loQueFalta";
import { applyDefaultMarkup } from "../../services/pricing";
import type {
  AccommodationRate,
  AccommodationSearchMatch,
  ComprobacionDeEncaje,
  FindCandidateOpportunitiesResult,
  ActivitySearchMatch,
  NormalizedRequestDraft,
  ParseTripRequestInput,
  ParseTripRequestResult,
  SearchAccommodationsResult,
  SearchActivitiesResult,
  TripProposal,
} from "../../domain/types";
import { nombreDelCanal } from "../../domain/clientesEspeciales";
import { siguientesNombre } from "../../domain/tituloDelViaje";
import { MAX_NOTAS } from "../../domain/notasDeLaPropuesta";
import {
  avisosAntesDeEnviar,
  sePuedeEnviar,
  type ActividadParaRevisar,
} from "../../domain/avisosAntesDeEnviar";
import { codigoDePension, COMPOSICION_POR_DEFECTO, type ComposicionDeLaEstancia } from "../../domain/estancia";
import { encajeConLaEstancia } from "../../domain/encajeConLaEstancia";
import { estanciaDeHotel, type AcompanantesDelHotel } from "../../services/estanciaDeHotel";
import { gratuidadDeHotel } from "../../domain/gratuidadDeHotel";
import { PanelEstancia } from "./PanelEstancia";
import { useClientesEspeciales } from "../useClientesEspeciales";
import type { ClienteEspecial } from "../../domain/documentImportTypes";
import {
  actividadComoResultado,
  conLoAdHoc,
  hotelComoResultado,
  sustituidosPor,
  type ActividadAdHoc,
  type HotelAdHoc,
} from "../../domain/adHoc";
import { AltaAdHoc, ListaAdHoc } from "./AltaAdHoc";
import { idiomaDelDocumento, type IdiomaDelDocumento } from "../../domain/idiomaDelDocumento";

/**
 * El lienzo: pantalla de nueva solicitud.
 *
 * Sustituye al asistente de cinco pasos en ventana emergente. Aquí no hay
 * "siguiente": el mensaje del cliente está siempre a la izquierda y la propuesta
 * se construye a la derecha. La barra de arriba informa de cómo va, pero no
 * bloquea nada: solo el botón de enviar espera a que no falten datos.
 *
 * Una opción = un hotel + su programa de actividades. El programa se elige una
 * vez para todo el viaje (la base) y luego se puede quitar o añadir por opción,
 * que es lo que pidió el cliente. El modelo ya lo soportaba: `activitiesByOption`.
 */

const MAX_OPCIONES = 3;

export interface RequestCanvasProps {
  onFinished?: () => void;
  /** Grupos o Deportivo del usuario. Null en los roles globales (ADMIN). */
  departamentoDelUsuario?: "GROUPS" | "SPORTS" | null;
  onExit: () => void;
  /**
   * Quién está trabajando. Hace falta para no llamar «alguien» a uno mismo: la
   * lista de borradores decía «alguien la tiene abierta» sobre los borradores
   * del propio usuario, porque cada autoguardado deja la reserva puesta y nadie
   * la comparaba con quien estaba mirando la pantalla.
   */
  currentUserId?: string | null;
}

type HitoEstado = "pendiente" | "trabajando" | "aviso" | "hecho";

interface Hito {
  id: 1 | 2 | 3;
  titulo: string;
  detalle: string;
  estado: HitoEstado;
}

/**
 * Un turno ya cerrado del chat: lo que se preguntó y lo que se contestó.
 *
 * La pregunta PENDIENTE no se guarda aquí: se calcula en cada pintada desde lo
 * que falta. Guardarla obligaría a mantener dos verdades sobre el mismo hueco,
 * y acabarían discrepando en cuanto alguien corrija un campo a mano.
 */
interface TurnoDelChat {
  pregunta: string;
  /**
   * Lo contestado. Vacío cuando la app solo dice algo —«no he entendido esa
   * fecha»—: en un chat, no entender algo también es un turno.
   */
  respuesta: string;
}

/**
 * El precio de venta de una tarifa, con la MISMA regla con la que se cotiza.
 *
 * `server/pricing.ts` y `services/proposalService.ts` aplican el margen del 8%
 * cuando el documento solo trae el neto. Esta pantalla no lo hacía: enseñaba el
 * neto pelado, así que un hotel sin PVP salía en la lista un 8% más barato de
 * lo que después decía el presupuesto. Es exactamente el malentendido que este
 * repaso venía a quitar.
 */
function precioDeTarifa(tarifa: { pvpAmount: number; netSaleAmount: number }): number {
  return tarifa.pvpAmount || (tarifa.netSaleAmount ? applyDefaultMarkup(tarifa.netSaleAmount) : 0);
}

/** Precio por alumno de una opción: el hotel más las actividades con precio. */
function precioPorAlumno(
  hotel: AccommodationSearchMatch,
  actividades: ActivitySearchMatch[],
  noches: number,
): number {
  const base = hotel.estancia ? (hotel.estancia.porAlumnoMedio ?? hotel.estancia.porAlumno) : precioDeTarifa(hotel.rate) * Math.max(noches, 1);
  const extras = actividades.reduce((suma, item) => suma + (item.rate.salePvpAmount || 0), 0);
  return Math.round((base + extras) * 100) / 100;
}

/**
 * La pensión que se cobra: la de la estancia, con sus noches si se mezclan
 * («Pensión completa 3 noches + Media pensión 2 noches»), o la de la tarifa.
 * Antes la tarjeta, el podio y el detalle decían «Pensión completa» aunque se
 * hubieran puesto noches en MP (revisión del 20/10/2026).
 */
function pensionQueSeCobra(item: AccommodationSearchMatch): string {
  const e = item.estancia;
  if (!e || e.noches.length === 0) {
    return etiquetaDeRegimen(codigoDePension(item.rate.boardType)) || item.rate.boardType || "";
  }
  const cuenta = new Map<string, number>();
  for (const n of e.noches) cuenta.set(n.regimen, (cuenta.get(n.regimen) ?? 0) + 1);
  if (cuenta.size === 1) return etiquetaDeRegimen([...cuenta.keys()][0]);
  return [...cuenta]
    .map(([c, n]) => `${etiquetaDeRegimen(c)} ${n} ${n === 1 ? "noche" : "noches"}`)
    .join(" + ");
}

function nochesEntre(desde: string, hasta: string): number {
  if (!desde || !hasta) return 0;
  const inicio = new Date(desde).getTime();
  const fin = new Date(hasta).getTime();
  if (Number.isNaN(inicio) || Number.isNaN(fin)) return 0;
  return Math.max(Math.round((fin - inicio) / 86_400_000), 0);
}

function euros(valor: number): string {
  // Los céntimos se enseñan cuando los hay. Redondearlos a cero dejaba «19 €»
  // arriba y 383 € abajo (19,15 × 20), y nadie entendía la cuenta.
  const conCentimos = Math.abs(valor - Math.round(valor)) >= 0.005;
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: conCentimos ? 2 : 0,
    maximumFractionDigits: conCentimos ? 2 : 0,
  }).format(valor);
}

/** El canal de una tarifa, en palabras. GENERIC es un código interno, no un nombre. */
function canalEnPalabras(segmento: string | null | undefined, clientes: ClienteEspecial[]): string {
  const s = (segmento ?? "").trim();
  if (!s || s === "GENERIC") return "general · vale para cualquier cliente";
  return nombreDelCanal(s, clientes).replace("Cliente especial", "cliente especial");
}

/**
 * La temporada de una tarifa, sin repetirse. El espejo local guarda como
 * nombre de temporada el propio rango ISO, y salía dos veces: el rango y
 * debajo las mismas fechas formateadas.
 */
function temporadaDe(r: { seasonName?: string | null; year?: number | null; dateFrom?: string | null; dateTo?: string | null }): string {
  const nombre = (r.seasonName ?? "").trim();
  const nombreUtil = nombre && !/^\d{4}-\d{2}-\d{2}/.test(nombre) ? nombre : "";
  const fechas = r.dateFrom && r.dateTo ? `${fechaCorta(r.dateFrom)} → ${fechaCorta(r.dateTo)}` : "";
  if (nombreUtil && fechas) return `${nombreUtil} · ${fechas}`;
  return nombreUtil || fechas || String(r.year ?? "") || "sin nombre";
}

/** Orden natural del régimen en una lista: de menos a más servicio. */
const ORDEN_REGIMEN_LISTA = ["SA", "AD", "MP", "PC"];
function ordenRegimen(codigo: string | null | undefined): number {
  const i = ORDEN_REGIMEN_LISTA.indexOf((codigo ?? "").toUpperCase());
  return i === -1 ? 99 : i;
}

function sinAcentos(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Si este alojamiento NO está en el pueblo que pidió el colegio.
 *
 * La búsqueda trae a propósito los de la misma comarca: pidiendo Cambrils
 * aparecen los de Salou, que están a diez minutos, y muchas veces son la mejor
 * opción. Pero la lista no lo decía, y leída de corrido parecía que el destino
 * no se estaba aplicando. Un hotel puede estar en varias localidades
 * («Salou / Calafell»), así que se comparan todas.
 */
function esDeOtraLocalidad(localidad: string | null | undefined, destino: string): boolean {
  const pedido = sinAcentos(destino ?? "");
  const suya = (localidad ?? "").trim();
  if (!pedido || !suya) return false;
  return !suya
    .split(/[/,;&]|\s+y\s+/)
    .map(sinAcentos)
    .filter(Boolean)
    .includes(pedido);
}


/**
 * Por qué no ha salido ningún hotel, dicho con precisión.
 *
 * El mensaje de antes era siempre el mismo: «No hay hoteles con tarifa para esas
 * fechas. Revisa el destino o las fechas». En la reunión del 21/09 eso costó
 * veinte minutos. La petición del colegio no traía destino —solo decía la
 * actividad— y el aviso mandaba a mirar las fechas, así que se probó 2026, 2027,
 * octubre y junio antes de caer en que lo que faltaba era el pueblo.
 *
 * «Revisa A o B» cuando el sistema sabe cuál de los dos falla no es ayudar: es
 * repartir el trabajo de diagnóstico al que menos información tiene.
 */
function porQueNoHayHoteles(datos: NormalizedRequestDraft, resultado: SearchAccommodationsResult): string {
  if (!datos.destinationText.trim()) {
    return (
      "Falta el destino: la petición no dice a qué pueblo van. Escríbelo en «Destino» " +
      "y vuelve a buscar."
    );
  }

  if (!datos.dateFrom.trim() || !datos.dateTo.trim()) {
    return `Faltan las fechas del viaje. Escríbelas y se buscará en ${datos.destinationText}.`;
  }

  // El catálogo de Oravia es de 2027. Cotizar 2026 no devuelve nada y el aviso
  // no lo decía: en la reunión se dio varias vueltas a las fechas sin saberlo.
  const anio = Number(datos.dateFrom.slice(0, 4));
  const anios = [...new Set((resultado.matches ?? []).map((m) => m.rate.year))].filter(Boolean);
  if (anio && anios.length > 0 && !anios.includes(anio)) {
    return (
      `No hay tarifas de ${anio} en ${datos.destinationText}. ` +
      `El catálogo cargado cubre ${anios.sort().join(", ")}.`
    );
  }

  return (
    `No hay hoteles con tarifa en ${datos.destinationText} para esas fechas. ` +
    "Puede que el destino esté bien escrito pero no haya tarifas cargadas de ese año."
  );
}

/**
 * Por qué no hay actividades. Javier, 07/10/2026: «las actividades no me
 * salen cuando le doy a cotizar», y la pantalla decía «0 disponibles» y nada
 * más. Hay tres motivos distintos y cada uno se arregla en un sitio.
 */
function porQueNoHayActividades(datos: NormalizedRequestDraft | null, resultado: SearchActivitiesResult): string {
  if (resultado.status === "insufficient_filters") {
    const faltan = resultado.missingFields
      .filter((f) => f.severity === "critical")
      .map((f) => f.label.toLowerCase());
    return faltan.length
      ? `Para buscar actividades falta: ${faltan.join(", ")}.`
      : "Faltan datos de la petición para buscar actividades.";
  }
  if ((resultado.sinTarifa?.length ?? 0) > 0) {
    return "Las actividades del catálogo no tienen precio: aparecen abajo, marcadas para fijarlo al cotizar.";
  }
  const donde = datos?.destinationText?.trim() ? ` para ${datos.destinationText}` : "";
  return (
    `No hay actividades publicadas en el catálogo${donde}. ` +
    "Si hay actividades leídas pero sin aprobar o sin publicar, publícalas en Tarifas → el documento → " +
    "«Revisar y publicar aprobados»."
  );
}

/** ¿Esta actividad encaja con lo escrito en el buscador? Sin tildes ni mayúsculas. */
function coincideActividad(item: ActivitySearchMatch, texto: string): boolean {
  // \u00abMSH\u00bb encuentra lo de Cambrils Park: los alias viven en `aliasDeProveedor`.
  return algunCampoCoincide(
    // También el documento de origen: muchas tarifas no traen proveedor y el
    // documento se llama como él («MSH 2027», «Taiga»). Ricard, 07/12/2026.
    [item.activity.activityName, item.activity.supplierName, item.activity.sourceDocumentName, item.activity.locationMain, item.rate.ageLabel],
    texto,
  );
}

/**
 * ¿Este alojamiento encaja con lo escrito en el buscador? Por nombre, localidad
 * o categoría, sin tildes ni mayúsculas. Con 16 hoteles en Salou había que
 * buscar el 4R a ojo (Anthony, 20/10/2026).
 */
function coincideHotel(item: AccommodationSearchMatch, texto: string): boolean {
  // Escribir «MSH» encuentra Mediterrània, Villa Bonita…: los alias viven en
  // `aliasDeProveedor` (reunión con Oravia, 05/11/2026).
  return algunCampoCoincide(
    [item.accommodation.accommodationName, item.accommodation.locality, item.accommodation.categoryType, item.accommodation.sourceDocumentName],
    texto,
  );
}

/** Convierte cualquier error (incluidos los de validación) en una frase legible. */
function mensajeDeError(error: unknown, porDefecto: string): string {
  if (error && typeof error === "object" && "issues" in error) {
    const incidencias = (error as { issues?: Array<{ message?: string }> }).issues ?? [];
    const frases = incidencias.map((i) => i.message).filter(Boolean);
    if (frases.length) return frases.join(" ");
  }
  return error instanceof Error ? error.message : porDefecto;
}

export function RequestCanvas({
  onFinished,
  onExit,
  currentUserId = null,
  departamentoDelUsuario = null,
}: RequestCanvasProps) {
  // La petición
  const [mensajes, setMensajes] = useState<string[]>([]);
  const [borrador, setBorrador] = useState("");
  // La caja crece con lo que se escribe, hasta media pantalla (Javier,
  // 04/12/2026: «cuando escribimos varias líneas no se ven las de arriba»).
  const compositorRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const caja = compositorRef.current;
    if (!caja) return;
    caja.style.height = "auto";
    const tope = Math.round(window.innerHeight * 0.5);
    caja.style.height = `${Math.min(caja.scrollHeight + 2, tope)}px`;
    caja.style.overflowY = caja.scrollHeight + 2 > tope ? "auto" : "hidden";
  }, [borrador]);
  const [form, setForm] = useState<ParseTripRequestInput>({
    clientType: "new",
    email: "",
    firstName: "",
    lastName: "",
    opportunityName: "",
    rawTripRequestText: "",
  });
  const [entendido, setEntendido] = useState<NormalizedRequestDraft | null>(null);
  /** Tope por alumno y requisitos especiales, sacados del propio mensaje. */
  const [tope, setTope] = useState<number | null>(null);
  const [requisitos, setRequisitos] = useState<string[]>([]);
  /** Lo que se ha ido preguntando y contestando en el chat de la petición. */
  const [conversacion, setConversacion] = useState<TurnoDelChat[]>([]);
  /**
   * Lo que se ha ESCRITO en el chat, con cuántos mensajes del colegio había.
   *
   * Es un mensaje más: «lo entendido» se calcula leyendo estos textos junto con
   * los del colegio (`leerLaSolicitud`). Antes la respuesta solo se copiaba a
   * nueve campos y lo demás —actividades, tipo de grupo, texto libre— se perdía.
   */
  const [respuestasLibres, setRespuestasLibres] = useState<RespuestaLibre[]>([]);
  /**
   * Campos que alguien ha fijado a mano o con un botón. Ninguna lectura
   * posterior los vuelve a tocar: lo que corrige una persona manda.
   */
  const [fijados, setFijados] = useState<CampoFijado[]>([]);
  const fijar = useCallback((campos: CampoFijado[]) => {
    setFijados((actuales) =>
      campos.every((c) => actuales.includes(c)) ? actuales : [...new Set([...actuales, ...campos])],
    );
  }, []);
  /**
   * Preguntas ya hechas que se quedaron sin respuesta.
   *
   * Se guardan para NO repetirlas. Insistir con el tope por alumno cuando ya
   * han dicho que no lo tienen es lo que hace que se deje de leer la pantalla.
   * Las que bloquean -destino, fechas, alumnos- no entran aquí: esas se
   * preguntan hasta que se contestan, porque sin ellas no hay nada que buscar.
   */
  const [preguntadas, setPreguntadas] = useState<string[]>([]);
  /** La ventana de «Lo que hemos entendido» está abierta. */
  const [revisandoPeticion, setRevisandoPeticion] = useState(false);
  /**
   * La huella de la petición tal y como se validó.
   *
   * No un simple «validado: true»: así el visto bueno CADUCA. Si después
   * cambia algo -un segundo correo del colegio, una respuesta en el chat, un
   * campo corregido a mano- la huella deja de coincidir y se vuelve a pedir.
   * Un «revisado» sobre datos que ya han cambiado no vale nada.
   */
  const [confirmaciones, setConfirmaciones] = useState<Confirmaciones>({});
  /**
   * Avisos de la IA que quien cotiza ha dejado «como están»: la clave lleva el
   * valor, así que si el dato cambia, el aviso vuelve a mirarse.
   */
  const [dejados, setDejados] = useState<string[]>([]);
  /** Solicitudes previas del mismo cliente: evita crear dos tratos del mismo viaje. */
  const [previas, setPrevias] = useState<FindCandidateOpportunitiesResult | null>(null);
  const [parseResult, setParseResult] = useState<ParseTripRequestResult | null>(null);

  /**
   * Para qué cliente se cotiza. El mismo hotel tiene tarifa pactada con el
   * turoperador suizo y tarifa general, y valen distinto. Por defecto, colegio.
   */
  const [canal, setCanal] = useState<ClientSegment>("GENERIC");

  /**
   * Grupos o Turismo Deportivo.
   *
   * Decide DOS cosas: el campo «Departamento» del trato -que Oravia rellena en
   * el 99% de los suyos- y desde qué buzón sale el correo. Iban por separado:
   * sin departamento el correo salía igualmente de Grupos y el trato se quedaba
   * sin clasificar. Arranca con el del usuario; un ADMIN no tiene ninguno, así
   * que lo elige en la ventana de revisión.
   */
  const [departamento, setDepartamento] = useState<"GROUPS" | "SPORTS" | "">(
    departamentoDelUsuario ?? "",
  );

  // Lo que se construye
  const [hoteles, setHoteles] = useState<SearchAccommodationsResult | null>(null);
  const [actividades, setActividades] = useState<SearchActivitiesResult | null>(null);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [programaBase, setProgramaBase] = useState<string[]>([]);
  // El buscador de actividades. Con todas las del catálogo en la lista
  // (Javier, 08/10/2026: «sería una lista de 100 o 250 actividades»), lo que
  // hace útil la pantalla es escribir «kayak» y ver tres.
  const [busquedaActividades, setBusquedaActividades] = useState("");
  /** En qué orden se ven las actividades: el de la búsqueda, o el que elija quien cotiza. */
  const [ordenActividades, setOrdenActividades] = useState<OrdenDeActividades>("recomendado");
  // El buscador vive detrás de un botón con lupa en la cabecera de la sección
  // (Anthony, 08/10/2026: «en lugar de una franja, un icono amarillo que
  // despliegue el buscador»). Cerrado no ocupa nada; abierto es una píldora.
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);
  const campoBusqueda = useRef<HTMLInputElement>(null);
  // El mismo buscador, en Alojamientos.
  const [busquedaHoteles, setBusquedaHoteles] = useState("");
  const [buscadorHotelesAbierto, setBuscadorHotelesAbierto] = useState(false);
  /** Enseñar también los alojamientos de los pueblos de al lado, no solo los del destino pedido. */
  const [verDeCerca, setVerDeCerca] = useState(false);
  const campoBusquedaHoteles = useRef<HTMLInputElement>(null);
  // Las líneas de cada actividad: tarifa × cantidad. «No todos son adultos,
  // no todos son discapacitados» (Anthony, 08/10/2026). Al marcar una
  // actividad se hace un esbozo por la edad del grupo; en la ventana se corrige.
  const [lineas, setLineas] = useState<Record<string, LineaDeActividad[]>>({});
  /** Excepciones por opción: qué actividad se quita o se añade respecto a la base. */
  const [excepciones, setExcepciones] = useState<Record<number, { fuera: string[]; dentro: string[] }>>({});
  /**
   * Precios puestos a mano, para las actividades que el catálogo no tarifa.
   *
   * «Arbitraje» está en el catálogo sin ninguna tarifa, así que la búsqueda ni
   * lo enseñaba. Oravia lo quiere como opción elegible, diciendo que hay que
   * ponerle precio, y lo pone quien cotiza. Se guarda en el borrador como todo
   * lo demás: es una decisión suya, no un dato del catálogo.
   */
  const [preciosFijados, setPreciosFijados] = useState<Record<string, number>>({});
  /**
   * El descuento de cada actividad (reunión del 19/10/2026: «en cada concepto
   * de actividades poder elegir si aplica el descuento», abierto en importe o
   * porcentaje). Se elige en el programa y sale en el resumen y el documento.
   */
  const [descuentos, setDescuentos] = useState<Record<string, DescuentoDeActividad>>({});
  /**
   * El suplemento B2C de cada alojamiento y actividad (Ruth, 24/11/2026: «subir
   * € o % sobre el neto de B2B»). Va dentro del precio: el colegio no lo ve
   * como una línea aparte. Ver `domain/suplementoB2C.ts`.
   */
  const [suplementosB2C, setSuplementosB2C] = useState<Record<string, SuplementoB2C>>({});
  /**
   * La comisión del cliente puesta a mano en una actividad con PVP (PortAventura). Sin
   * ella, la de por defecto: 14 % cliente normal, 17 % cliente especial (Javier, 26/11/2026).
   */
  const [comisionesCliente, setComisionesCliente] = useState<Record<string, number>>({});
  /**
   * Cómo es la estancia (Ruth, 19/10/2026): la pensión de cada noche, y la
   * habitación y pensión de profesores y chófer. Cada hotel la calcula con sus
   * tarifas y suplementos.
   */
  const [composicion, setComposicion] = useState<ComposicionDeLaEstancia>(COMPOSICION_POR_DEFECTO);
  /**
   * Las «Notas» para el cliente (reunión del 05/11/2026): horarios de
   * entrenamiento, condiciones de pago, lo hablado. Las LEE EL CLIENTE: salen
   * tal cual en el PDF y en la página del enlace.
   */
  const [notas, setNotas] = useState("");
  /**
   * Cuántos alumnos van en cada tarifa de cada hotel: hotel → tarifa → cantidad
   * (reunión con Oravia, 05/11/2026; como las entradas de una actividad). La
   * tarifa que eligió la búsqueda lleva los que no se asignan a otra.
   */
  const [alumnosPorTarifa, setAlumnosPorTarifa] = useState<Record<string, Record<string, number>>>({});
  /**
   * Lo mismo para los profesores y el chófer de cada hotel, y las plazas de gratuidad del hotel
   * que se les aplican (06/11/2026). Por defecto nada: la gratuidad no se aplica sola.
   */
  const [acompanantesPorHotel, setAcompanantesPorHotel] = useState<Record<string, AcompanantesDelHotel>>({});
  /**
   * La huella de los avisos de envío que quien cotiza ha marcado como revisados.
   * Si cambian los avisos (se elige otra actividad, se cambia una tarifa), la
   * huella deja de coincidir y hay que volver a marcarlos.
   */
  const [avisosRevisados, setAvisosRevisados] = useState("");
  /**
   * Hoteles y actividades fuera del catálogo, con el precio del proveedor
   * (Ruth, 29/09/2026). Viven en la cotización: se mezclan con lo que devuelve
   * cada búsqueda y viajan con el borrador.
   */
  const [hotelesAdHoc, setHotelesAdHoc] = useState<HotelAdHoc[]>([]);
  const [actividadesAdHoc, setActividadesAdHoc] = useState<ActividadAdHoc[]>([]);
  const [altaAdHoc, setAltaAdHoc] = useState<"hotel" | "actividad" | null>(null);
  /**
   * Lo que pide el mensaje en actividades (Ruth, 26/10/2026): el día de cada
   * una —de él sale el periodo de PortAventura—, la entrada pedida, y qué se
   * añadió ya solo para no volver a añadirlo si quien cotiza lo quita.
   */
  const [fechasDeVisita, setFechasDeVisita] = useState<Record<string, string>>({});
  const [modalidades, setModalidades] = useState<Record<string, string>>({});
  const [pedidasHechas, setPedidasHechas] = useState<string[]>([]);
  /** La propuesta que se rehace: al enviar se sigue el mismo viaje y el mismo trato. */
  const [rehaceEntrega, setRehaceEntrega] = useState<string | null>(null);
  // La búsqueda se lanza desde manejadores que aún no ven el estado nuevo
  // (recuperar un borrador): lee lo ad hoc de aquí.
  const adHocRef = useRef<{ hoteles: HotelAdHoc[]; actividades: ActividadAdHoc[] }>({ hoteles: [], actividades: [] });
  // Lo elegido en este momento, para la búsqueda (que corre fuera del render), y el
  // nombre de cada alojamiento que ha salido, para poder decir cuál se ha quitado.
  const elegidosRef = useRef<string[]>([]);
  const nombresDeHotelRef = useRef(new Map<string, string>());
  adHocRef.current = { hoteles: hotelesAdHoc, actividades: actividadesAdHoc };

  // Cierre
  /**
   * Solicitud ya creada en la base, si el cierre llegó a crearla. Se guarda en
   * el borrador del navegador: si la pestaña se recarga a mitad del cierre, es
   * lo único que impide que el reintento cree una solicitud nueva y, tras ella,
   * un segundo trato en el CRM.
   */
  const [solicitudId, setSolicitudId] = useState<string | null>(null);
  const [propuesta, setPropuesta] = useState<TripProposal | null>(null);
  const [dealId, setDealId] = useState<string | null>(null);
  const [entrega, setEntrega] = useState<ProposalDeliveryResult | null>(null);
  const [enviada, setEnviada] = useState(false);
  /**
   * Cómo acabó el envío, para decirlo a la cara.
   *
   * Antes solo quedaba una franja ámbar arriba del lienzo y la pantalla igual
   * que estaba: con la propuesta ya fuera, se seguía mirando la misma lista de
   * hoteles sin saber si había que hacer algo más. Y un fallo salía en el mismo
   * sitio y con el mismo aspecto que cualquier otro aviso.
   */
  const [resultadoEnvio, setResultadoEnvio] = useState<
    { estado: "enviada" | "preparada" | "fallo"; motivo: string | null } | null
  >(null);

  /** El borrador que se está escribiendo, ya en el servidor. */
  const [borradorId, setBorradorId] = useState<string | null>(null);
  /** Los borradores a medias que este usuario puede continuar. */
  const [borradores, setBorradores] = useState<BorradorEnLista[]>([]);
  /** Borrador encontrado al entrar: se ofrece, no se aplica a la fuerza. */
  const [recuperable, setRecuperable] = useState<BorradorSolicitud | null>(null);
  const [guardadoEn, setGuardadoEn] = useState<string | null>(null);
  /** El contacto tal y como está en el CRM, si ese correo ya estaba. */
  const [contactoCrm, setContactoCrm] = useState<ContactoDelCrm | null>(null);
  /** Hotel cuyo detalle se está mirando. Popover, no modal: no interrumpe. */
  const [detalle, setDetalle] = useState<string | null>(null);
  /** Actividad cuya ventana de tarifas está abierta. */
  const [detalleActividad, setDetalleActividad] = useState<string | null>(null);
  const [revisando, setRevisando] = useState(false);
  /**
   * Se esta rehaciendo el documento, no enviando.
   *
   * Los dos usan , asi que sin distinguirlo el boton de
   * enviar decia «Enviando…» mientras solo se regeneraba el PDF. Eso asusta.
   */
  const [rehaciendo, setRehaciendo] = useState(false);
  /**
   * Qué se está eligiendo ahora: alojamientos o actividades.
   *
   * Antes iba todo en una sola columna, uno debajo de otro, con mucho
   * desplazamiento. Quien cotiza no tenía forma de ver de un vistazo si se
   * había dejado algo sin asignar, que es justo lo que hay que comprobar antes
   * de enviar.
   */
  const [selec, setSelec] = useState<"alojamientos" | "actividades">("alojamientos");
  const [vista, setVista] = useState<"lista" | "comparar">("lista");
  const [ocupado, setOcupado] = useState<"" | "leyendo" | "buscando" | "enviando">("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");


  // Al entrar, mirar si quedó trabajo a medias. No se aplica solo: se ofrece.
  useEffect(() => {
    const encontrado = leerBorrador();
    if (encontrado) setRecuperable(encontrado);
  }, []);

  // Y los borradores del servidor, que son los que se pueden continuar desde
  // otro ordenador o los que dejó un compañero.
  const recargarBorradores = useCallback(() => {
    return listarBorradoresApi()
      .then(({ drafts }) => setBorradores(drafts))
      .catch(() => {
        // Sin lista se sigue trabajando: se empieza una solicitud nueva.
      });
  }, []);

  useEffect(() => {
    void recargarBorradores();
  }, [recargarBorradores]);

  /** Los de la lista, menos el que se está editando ahora mismo. */
  const otrosBorradores = useMemo(
    () => borradores.filter((d) => d.id !== borradorId),
    [borradores, borradorId],
  );

  /**
   * Tirar un borrador que ya no sirve.
   *
   * Hasta ahora la lista solo dejaba continuar. Una prueba que salió mal se
   * quedaba ahí para siempre y no había forma de quitarla desde la pantalla.
   */
  async function descartarDelServidor(id: string) {
    setBorradores((antes) => antes.filter((d) => d.id !== id));
    if (id === borradorId) setBorradorId(null);
    await borrarBorradorApi(id).catch(() => {
      // Si no se pudo, la próxima recarga lo vuelve a enseñar: mejor eso que
      // afirmar que se borró algo que sigue ahí.
      void recargarBorradores();
    });
  }

  /**
   * Continuar un borrador del servidor, sea de quien sea.
   *
   * Si lo tenía abierto otra persona se avisa y se toma: no hay cerrojo duro a
   * propósito, porque si alguien se va de vacaciones con un borrador abierto su
   * compañera tiene que poder seguirlo. Lo que no puede pasar es que se lo
   * encuentre sin enterarse.
   */
  async function continuarBorrador(id: string) {
    setError("");
    setOcupado("leyendo");
    try {
      const { draft } = await leerBorradorApi(id);
      const estado = draft.payload as BorradorSolicitud | null;
      if (!estado) {
        setError("Ese borrador no se puede leer. Empieza una solicitud nueva.");
        return;
      }

      if (draft.lockedByUserId) {
        setAviso("Otra persona lo tenía abierto. Lo has tomado tú: avísale para que no trabajéis los dos.");
      }
      await tomarBorradorApi(id).catch(() => {});

      setBorradorId(draft.id);
      setSolicitudId(estado.solicitudId ?? null);
      setCanal(estado.canal ?? "GENERIC");
      setMensajes(estado.mensajes ?? []);
      setBorrador(estado.redaccion ?? "");
      setForm(estado.form);
      setEntendido(estado.entendido);
      // Sin esto, «Revisar y enviar» no hacía nada en un borrador abierto desde la lista
      // o con «Rehacer»: preparar exige haber leído la petición, y el panel se quedaba en
      // «Preparando la propuesta…» sin documento ni error (06/11/2026).
      if (estado.entendido) {
        setParseResult({
          normalized: estado.entendido,
          missingFields: [],
          warnings: [],
          requestStatus: "READY_FOR_SEARCH",
        });
      }
      setTope(estado.tope ?? null);
      setRequisitos(estado.requisitos ?? []);
      setDepartamento(estado.departamento ?? departamentoDelUsuario ?? "");
      setConversacion(estado.conversacion ?? []);
      setRespuestasLibres(estado.respuestasLibres ?? []);
      setFijados(estado.fijados ?? []);
      setPreguntadas(estado.preguntadas ?? []);
      setElegidos(estado.elegidos ?? []);
      setProgramaBase(estado.programaBase ?? []);
      setExcepciones(estado.excepciones ?? {});
      setPreciosFijados(estado.preciosFijados ?? {});
      setDescuentos(estado.descuentos ?? {});
      setSuplementosB2C(estado.suplementosB2C ?? {});
      setComisionesCliente(estado.comisionesCliente ?? {});
      setLineas(estado.lineas ?? {});
      setComposicion(estado.composicion ?? COMPOSICION_POR_DEFECTO);
      setNotas(estado.notas ?? "");
      setAlumnosPorTarifa(estado.alumnosPorTarifa ?? {});
      setAcompanantesPorHotel(estado.acompanantesPorHotel ?? {});
      setHotelesAdHoc(estado.hotelesAdHoc ?? []);
      setActividadesAdHoc(estado.actividadesAdHoc ?? []);
      adHocRef.current = { hoteles: estado.hotelesAdHoc ?? [], actividades: estado.actividadesAdHoc ?? [] };
      setFechasDeVisita(estado.fechasDeVisita ?? {});
      setModalidades(estado.modalidades ?? {});
      // Un borrador con programa ya hecho no recibe más actividades solas.
      setPedidasHechas(estado.pedidasHechas ?? ((estado.programaBase ?? []).length ? ["*"] : []));
      setRehaceEntrega(estado.rehaceEntrega ?? null);
      setRecuperable(null);

      // Las tarifas pueden haber cambiado desde que se guardó: se vuelve a
      // buscar en vez de enseñar precios viejos.
      if (estado.entendido?.destinationText) {
        await buscarHoteles(estado.entendido, estado.canal ?? "GENERIC", {
          requisitos: estado.requisitos ?? [],
          tope: estado.tope ?? null,
        });
      }
    } catch (err) {
      setError(mensajeDeError(err, "No se pudo abrir el borrador."));
    } finally {
      setOcupado("");
    }
  }

  // «Rehacer la propuesta» llega con ?borrador=… en la dirección: se abre ese.
  useEffect(() => {
    const parametros = new URLSearchParams(window.location.search);
    const id = parametros.get("borrador");
    if (!id) return;
    const loQueFalta = parametros.get("avisos") ?? "";
    window.history.replaceState({}, "", window.location.pathname);
    void continuarBorrador(id).then(() =>
      setAviso(
        `Propuesta enviada abierta para rehacerla: cambia lo que haga falta y envíala; saldrá como versión nueva.${
          loQueFalta ? ` ${loQueFalta}` : ""
        }`,
      ),
    );
    // Solo al entrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Quién es ese correo en el CRM, en cuanto se sabe.
   *
   * Va en un efecto y no dentro de «leer» para que valga en los tres caminos
   * por los que puede aparecer un correo: leído del mensaje, escrito a mano en
   * la ventana de revisión, o corregido después. Antes solo se intentaba al
   * leer, y encima con el valor anterior del estado, así que en la práctica no
   * se consultaba.
   *
   * Importa porque sin esto se crea una segunda ficha del mismo colegio cada
   * vez que alguien escribe el nombre de otra manera. En el Zoho de Oravia
   * quedaron tres cuentas llamadas «Marta Ferrer».
   */
  const ultimoCorreoConsultado = useRef<string>("");
  /** Lo último que se le dio a leer a la IA, para no repetir la misma lectura. */
  const ultimaLecturaIa = useRef<string>("");
  /** El estado de ahora mismo, para la IA: cuando contesta, los cierres de React están viejos. */
  const estadoParaIa = useRef({ entendido, tope, requisitos, form, departamento, fijados, canal });
  estadoParaIa.current = { entendido, tope, requisitos, form, departamento, fijados, canal };
  const [auditoria, setAuditoria] = useState<Record<SeccionId, EstadoDeLaAuditoria>>({
    viaje: AUDITORIA_VACIA,
    grupo: AUDITORIA_VACIA,
    piden: AUDITORIA_VACIA,
    tarifas: AUDITORIA_VACIA,
    contacto: AUDITORIA_VACIA,
  });
  /** Lo último que se le dio a revisar a la IA de cada paso: si no ha cambiado nada, no se repite. */
  const ultimaAuditoria = useRef<Partial<Record<SeccionId, string>>>({});
  /** `false` en cuanto el servidor dice que la IA está apagada: no se vuelve a preguntar. */
  const iaActiva = useRef<boolean | null>(null);
  useEffect(() => {
    const correo = form.email.trim().toLowerCase();
    // Sin arroba no es un correo todavía: se está escribiendo.
    if (!correo || !/.+@.+\..+/.test(correo)) return;
    if (correo === ultimoCorreoConsultado.current) return;

    const reloj = window.setTimeout(() => {
      ultimoCorreoConsultado.current = correo;
      void traerContactoDelCrm(correo);
    }, 600);
    return () => window.clearTimeout(reloj);
  }, [form.email]);

  /**
   * El hilo del chat, para poder llevarlo al final.
   *
   * La tarjeta tiene altura fija y el que se desplaza es el hilo, no la
   * página. Sin esto, cada respuesta nueva quedaba fuera de la vista y había
   * que bajar a mano para leer lo que acababa de contestar la app.
   */
  const hiloRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const hilo = hiloRef.current;
    if (!hilo) return;
    hilo.scrollTop = hilo.scrollHeight;
    // `entendido` y `preguntadas` en vez de la pregunta pendiente: esta se
    // calcula mas abajo y son justo los dos estados que la hacen cambiar.
  }, [conversacion, mensajes, entendido, preguntadas]);

  // Guardado continuo, con un respiro para no escribir en cada tecla.
  const guardadoRef = useRef<number | null>(null);
  useEffect(() => {
    if (enviada) return;
    if (guardadoRef.current) window.clearTimeout(guardadoRef.current);
    guardadoRef.current = window.setTimeout(() => {
      const estado = {
        solicitudId,
        canal,
        mensajes,
        redaccion: borrador,
        form,
        entendido,
        tope,
        requisitos,
        departamento,
        // El hilo del chat viaja con el borrador: sin esto, retomarlo mañana
        // volvía a preguntar lo que el colegio ya había contestado.
        conversacion,
        respuestasLibres,
        fijados,
        preguntadas,
        elegidos,
        programaBase,
        excepciones,
        preciosFijados,
        descuentos,
        suplementosB2C,
        comisionesCliente,
        lineas,
        composicion,
        notas,
        alumnosPorTarifa,
        acompanantesPorHotel,
        hotelesAdHoc,
        actividadesAdHoc,
        fechasDeVisita,
        modalidades,
        pedidasHechas,
        rehaceEntrega,
      };

      // En el navegador, siempre: es la red que salva lo escrito si se cae la
      // red justo ahora o se recarga la pestaña.
      guardarBorrador(estado);
      setGuardadoEn(new Date().toISOString());

      // Y en el servidor, que es donde vive de verdad y lo que permite
      // retomarlo desde otro ordenador o que lo continúe un compañero.
      if (estaVacio(estado)) return;
      void guardarBorradorApi({
        id: borradorId,
        title: tituloDelBorrador(estado),
        payload: estado,
        tripRequestId: solicitudId,
      })
        .then(({ draft }) => {
          if (!borradorId) setBorradorId(draft.id);
        })
        .catch(() => {
          // Sin servidor se sigue trabajando: lo del navegador ya está guardado
          // y el siguiente guardado reintentará.
        });
    }, 600);
    return () => {
      if (guardadoRef.current) window.clearTimeout(guardadoRef.current);
    };
  }, [mensajes, borrador, form, entendido, tope, requisitos, departamento, conversacion, respuestasLibres, fijados, preguntadas, elegidos, programaBase, excepciones, preciosFijados, descuentos, suplementosB2C, comisionesCliente, lineas, composicion, notas, alumnosPorTarifa, acompanantesPorHotel, hotelesAdHoc, actividadesAdHoc, fechasDeVisita, modalidades, pedidasHechas, rehaceEntrega, solicitudId, canal, enviada]);

  /** Recupera el borrador y vuelve a buscar hoteles: las tarifas pueden haber cambiado. */
  function recuperar() {
    if (!recuperable) return;
    setSolicitudId(recuperable.solicitudId ?? null);
    setCanal(recuperable.canal ?? "GENERIC");
    setMensajes(recuperable.mensajes);
    setBorrador(recuperable.redaccion);
    setForm(recuperable.form);
    setEntendido(recuperable.entendido);
    setTope(recuperable.tope);
    setDepartamento(recuperable.departamento ?? departamentoDelUsuario ?? "");
    setConversacion(recuperable.conversacion ?? []);
    setRespuestasLibres(recuperable.respuestasLibres ?? []);
    setFijados(recuperable.fijados ?? []);
    setPreguntadas(recuperable.preguntadas ?? []);
    setRequisitos(recuperable.requisitos);
    setElegidos(recuperable.elegidos);
    setProgramaBase(recuperable.programaBase);
    setExcepciones(recuperable.excepciones);
    setPreciosFijados(recuperable.preciosFijados ?? {});
    setDescuentos(recuperable.descuentos ?? {});
    setSuplementosB2C(recuperable.suplementosB2C ?? {});
    setComisionesCliente(recuperable.comisionesCliente ?? {});
    setLineas(recuperable.lineas ?? {});
    setComposicion(recuperable.composicion ?? COMPOSICION_POR_DEFECTO);
    setNotas(recuperable.notas ?? "");
    setAlumnosPorTarifa(recuperable.alumnosPorTarifa ?? {});
    setAcompanantesPorHotel(recuperable.acompanantesPorHotel ?? {});
    setHotelesAdHoc(recuperable.hotelesAdHoc ?? []);
    setActividadesAdHoc(recuperable.actividadesAdHoc ?? []);
    adHocRef.current = { hoteles: recuperable.hotelesAdHoc ?? [], actividades: recuperable.actividadesAdHoc ?? [] };
    setFechasDeVisita(recuperable.fechasDeVisita ?? {});
    setModalidades(recuperable.modalidades ?? {});
    setPedidasHechas(recuperable.pedidasHechas ?? (recuperable.programaBase.length ? ["*"] : []));
    setRehaceEntrega(recuperable.rehaceEntrega ?? null);
    if (recuperable.entendido) {
      setParseResult({
        normalized: recuperable.entendido,
        missingFields: [],
        warnings: [],
        requestStatus: "READY_FOR_SEARCH",
      });
      void buscarHoteles(recuperable.entendido, canal, {
        requisitos: recuperable.requisitos ?? [],
        tope: recuperable.tope ?? null,
      });
    }
    setRecuperable(null);
    setAviso("Recuperado el borrador. Las tarifas se han vuelto a consultar.");
  }

  /**
   * Descartar el trabajo a medias que ofrece el aviso de arriba.
   *
   * Antes solo limpiaba el navegador: la fila del servidor se quedaba, así que
   * el borrador «descartado» reaparecía en la lista de abajo y en cualquier
   * otro ordenador. Descartar tiene que descartar.
   */
  function descartarBorrador() {
    borrarBorrador();
    setRecuperable(null);
    if (borradorId) void descartarDelServidor(borradorId);
  }

  const noches = entendido ? nochesEntre(entendido.dateFrom, entendido.dateTo) : 0;

  /**
   * Los hoteles con su estancia calculada (pensión por noche, profesores y
   * chófer). Las tarjetas, el resumen y la propuesta leen de aquí, así que el
   * precio que se ve es el que va al documento.
   */
  const hotelesConEstancia = useMemo(() => {
    if (!hoteles) return hoteles;
    const viaje = {
      fechaEntrada: entendido?.dateFrom ?? "",
      noches,
      alumnos: entendido?.participants ?? 0,
      profesores: entendido?.teachers ?? 0,
      edad: tramoDelGrupo(entendido?.ageRangeText, entendido?.averageAgeText),
    };
    return {
      ...hoteles,
      matches: hoteles.matches.map((m) => ({
        ...m,
        estancia: estanciaDeHotel(
          m,
          composicion,
          viaje,
          alumnosPorTarifa[m.accommodation.id],
          acompanantesPorHotel[m.accommodation.id],
          suplementosB2C[m.accommodation.id],
        ),
      })),
    };
  }, [hoteles, composicion, alumnosPorTarifa, acompanantesPorHotel, suplementosB2C, entendido?.dateFrom, entendido?.participants, entendido?.teachers, entendido?.ageRangeText, entendido?.averageAgeText, noches]);

  // La petición tal y como está ahora mismo, con lo que no cabe en el borrador
  // normalizado: el tope y los requisitos. Es lo que mira el chat para decidir
  // qué preguntar y lo que mira la búsqueda para comprobar el encaje.
  const peticionEnCurso = entendido
    ? { ...entendido, topePorAlumno: tope, requisitos }
    : null;
  const pregunta = peticionEnCurso ? siguientePregunta(peticionEnCurso, preguntadas) : null;
  const seIgnora = peticionEnCurso ? loQueSeIgnora(peticionEnCurso, preguntadas) : [];

  // Hay lo mínimo para interpretar la petición: destino, fechas y alumnos.
  // Hasta aquí no se enseña nada de «Lo que hemos entendido»: un bloque de
  // catorce campos medio vacíos mientras el chat pregunta lo básico no se
  // revisa, y al no revisarse se manda un presupuesto sobre lo que la app
  // adivinó.
  const hayLoMinimo = peticionEnCurso ? sePuedeRecomendar(peticionEnCurso) : false;

  // Los datos de la ventana de validación, en un solo sitio: de ellos salen las
  // huellas de cada paso, lo que se le da a revisar a la IA y la frase.
  const datosPeticion: PeticionParaValidar | null = entendido
    ? {
        ...entendido,
        topePorAlumno: tope,
        requisitos,
        centreName: form.centreName ?? "",
        email: form.email,
        firstName: form.firstName,
        lastName: form.lastName,
        opportunityName: form.opportunityName ?? "",
        canal,
        departamento,
      }
    : null;
  /**
   * Se pueden enseñar los alojamientos y las actividades cuando están
   * confirmados los cuatro pasos que hacen falta para buscarlos. Cada
   * confirmación guarda la huella de SU paso: cambiar un dato solo caduca ese
   * paso. «Centro y contacto» no bloquea: se confirma al enviar.
   */
  const peticionValidada = datosPeticion ? sePuedeVerLoBuscado(confirmaciones, datosPeticion) : false;
  const contactoConfirmado = datosPeticion ? estaConfirmada(confirmaciones, "contacto", datosPeticion) : false;
  const clientesParaValidar = useClientesEspeciales();

  // La IA revisa los pasos EN SEGUNDO PLANO en cuanto hay lo mínimo, sin esperar
  // a que se abra la ventana: así, cuando se abre, ya está hecho. Un pequeño
  // retraso evita una revisión por cada cambio mientras se escribe, y solo se
  // vuelve a pedir el paso cuyos datos (o cuyo texto) han cambiado.
  const valoresParaIa = datosPeticion ? valoresParaAuditar(datosPeticion, clientesParaValidar) : [];
  const claveParaIa = JSON.stringify([textosConOrigen(mensajes, respuestasLibres), valoresParaIa]);
  useEffect(() => {
    if (!hayLoMinimo || iaActiva.current === false) return;
    const espera = setTimeout(() => void auditar(valoresParaIa), 1200);
    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveParaIa, hayLoMinimo]);

  /**
   * Busca hoteles y actividades para una petición ya entendida.
   *
   * Los requisitos y el tope llegan por parámetro, no del estado. Quien llama
   * acaba de hacer `setRequisitos` / `setTope` en el mismo manejador, y React
   * no ha actualizado nada todavía: leyéndolos del estado, la PRIMERA búsqueda
   * -la única que importa- iba sin requisitos y sin tope, así que ningún
   * alojamiento traía comprobaciones y no había podio. Por defecto se usan los
   * del estado, que es lo correcto cuando solo cambia el canal.
   */
  async function buscarHoteles(
    datos: NormalizedRequestDraft,
    canalPedido: ClientSegment = canal,
    pedido: { requisitos: string[]; tope: number | null; departamento?: "GROUPS" | "SPORTS" | "" } = {
      requisitos,
      tope,
    },
  ) {
    setOcupado("buscando");
    try {
      // `boardType` es el nombre que espera la búsqueda; el régimen del mensaje
      // viaja en `regimeRequested` y hay que traducirlo aquí.
      const filtros = {
        destinationText: datos.destinationText,
        destinationCountry: datos.destinationCountry,
        dateFrom: datos.dateFrom,
        dateTo: datos.dateTo,
        participants: datos.participants,
        teachers: datos.teachers,
        boardType: datos.regimeRequested,
        categoryRequested: datos.categoryRequested,
        // Para quién se cotiza. Sin decirlo, las tarifas pactadas con un canal
        // (el turoperador suizo) no aparecían NUNCA: quedaban cargadas y
        // muertas.
        clientSegment: canalPedido,
        // El departamento filtra los alojamientos: el mismo hotel vale
        // distinto para un colegio y para un club (Javier, 08/10/2026).
        // Recién deducido del mensaje, el estado todavía no lo tiene: manda lo
        // que llega por parámetro.
        department: (pedido.departamento || departamento) || null,
        // Lo que el centro pidió en prosa y el tope por alumno. Se leían del
        // mensaje y se pintaban en pantalla, pero no llegaban a la búsqueda:
        // los dos celíacos y la alumna con movilidad reducida no influían en
        // nada. Sin esto no se puede decir si un alojamiento encaja.
        requisitos: pedido.requisitos,
        topePorAlumno: pedido.tope,
      };
      const [alojamientos, planes] = await Promise.all([
        searchAccommodationsApi(filtros),
        searchActivitiesApi(filtros),
      ]);
      // Lo ad hoc no sale de la búsqueda: se vuelve a poner delante.
      const anioAdHoc = Number((datos.dateFrom ?? "").slice(0, 4)) || new Date().getFullYear();
      setHoteles(
        conLoAdHoc(
          alojamientos,
          adHocRef.current.hoteles.map((h) => hotelComoResultado(h, anioAdHoc)),
          (m) => m.accommodation.id,
          (m) => m.accommodation.accommodationName,
        ),
      );
      setActividades(
        conLoAdHoc(
          planes,
          adHocRef.current.actividades.map((a) => actividadComoResultado(a, anioAdHoc)),
          (m) => m.activity.id,
          (m) => m.activity.activityName,
        ),
      );
      // Lo elegido que ya no sale con los datos nuevos (otro destino, otras fechas,
      // otro grupo) se quita y se dice cuál. Antes se quedaba elegido sin verse y al
      // generar saltaba «Uno de los alojamientos seleccionados ya no está disponible
      // en la búsqueda actual» (Ricard, 07/12/2026).
      const siguen = new Set(alojamientos.matches.map((m: AccommodationSearchMatch) => m.accommodation.id));
      adHocRef.current.hoteles.forEach((h) => siguen.add(h.id));
      const perdidos = elegidosRef.current.filter((id) => !siguen.has(id));
      if (perdidos.length > 0) {
        setElegidos((actuales) => actuales.filter((id) => siguen.has(id)));
        const nombres = perdidos.map((id) => `«${nombresDeHotelRef.current.get(id) ?? "un alojamiento"}»`).join(", ");
        setAviso(
          `Se ha quitado de la selección ${nombres}: con los datos de la petición ya no sale en la búsqueda. Elige otro si hace falta.`,
        );
      }
      if (alojamientos.matches.length === 0) {
        setAviso(porQueNoHayHoteles(datos, alojamientos));
      }
    } finally {
      setOcupado("");
    }
  }

  /** Actividades que van en una opción: la base, menos las quitadas, más las añadidas. */
  function actividadesDe(opcion: number): string[] {
    const excepcion = excepciones[opcion] ?? { fuera: [], dentro: [] };
    return [...programaBase.filter((id) => !excepcion.fuera.includes(id)), ...excepcion.dentro];
  }

  /** Todas las que se pueden elegir: las tarifadas y las que hay que tarifar. */
  const actividadesElegibles = useMemo<ActivitySearchMatch[]>(
    () => [...(actividades?.matches ?? []), ...(actividades?.sinTarifa ?? [])],
    [actividades],
  );

  /**
   * Una actividad con su precio REAL, sea del catálogo o puesto a mano.
   *
   * Todo lo que suma —el precio por alumno, el tope, el documento— pasa por
   * aquí, así que el precio fijado se aplica una vez y en un solo sitio.
   */
  function matchActividad(id: string): ActivitySearchMatch | undefined {
    const encontrada = actividadesElegibles.find((m) => m.activity.id === id);
    if (!encontrada) return undefined;
    const puesto = preciosFijados[id];
    const base: ActivitySearchMatch =
      !encontrada.precioAFijar || !puesto
        ? encontrada
        : { ...encontrada, rate: { ...encontrada.rate, salePvpAmount: puesto }, precioFijado: puesto };
    // Con líneas, lo que se suma por alumno es el total del grupo repartido.
    // En orden: la comisión del cliente sobre el PVP (el neto B2B), el suplemento
    // B2C sobre ese neto y, al final, el descuento a cada persona.
    const descuento = descuentos[id];
    const suplemento = suplementosB2C[id];
    const comision = comisionDe(id, encontrada);
    const sinComision = (lineas[id] ?? []).filter((l) => l.cantidad > 0);
    const conComision = lineasConComision(sinComision, comision);
    const activas = lineasConSuplemento(conComision, suplemento);
    if (activas.length === 0) {
      const pvp = base.rate.salePvpAmount;
      const neto = comision === null ? pvp : precioConComision(pvp, comision);
      const datosComision = comision === null || !(pvp > 0) ? null : { porcentaje: comision, pvp, neto };
      const conSuplemento: ActivitySearchMatch = {
        ...base,
        rate: { ...base.rate, salePvpAmount: precioConSuplemento(neto, suplemento) },
        comisionCliente: datosComision,
      };
      if (!descuentoValido(descuento)) return conSuplemento;
      const antes = conSuplemento.rate.salePvpAmount;
      return {
        ...conSuplemento,
        rate: { ...conSuplemento.rate, salePvpAmount: precioConDescuento(antes, descuento) },
        descuento: { ...descuento, antes },
      };
    }
    const alumnos = entendido?.participants ?? 0;
    const conDescuento = lineasConDescuento(activas, descuento, alumnos);
    const comisionCliente =
      comision === null || !(alumnos > 0)
        ? null
        : { porcentaje: comision, pvp: porAlumno(sinComision, alumnos), neto: porAlumno(conComision, alumnos) };
    return {
      ...base,
      comisionCliente,
      lineas: conDescuento,
      rate: { ...base.rate, salePvpAmount: porAlumno(conDescuento, alumnos) },
      descuento: descuentoValido(descuento) ? { ...descuento, antes: porAlumno(activas, alumnos) } : null,
    };
  }

  // Lo que suma por alumno el programa (va en todas las opciones): el mismo en
  // el podio, en la lista y en el tope de «Lo que pidió el centro». Antes el
  // podio calculaba sin actividades y la lista con ellas, y el mismo hotel
  // salía a dos precios en la misma pantalla (revisión del 20/10/2026).
  const delPrograma = programaBase.map(matchActividad).filter(Boolean) as ActivitySearchMatch[];
  const extraDelPrograma = Math.round(delPrograma.reduce((s, a) => s + (a.rate.salePvpAmount || 0), 0) * 100) / 100;

  // La pensión y el tope de «Lo que pidió el centro», con la estancia que se
  // cobra y no con una tarifa × noches.
  const hotelesVista = useMemo(() => {
    if (!hotelesConEstancia) return hotelesConEstancia;
    const pension = codigoDePension(entendido?.regimeRequested);
    return {
      ...hotelesConEstancia,
      matches: hotelesConEstancia.matches.map((m) => ({
        ...m,
        encaje: encajeConLaEstancia(m.encaje, m.estancia, { pension, tope, extraPorAlumno: extraDelPrograma }),
      })),
    };
  }, [hotelesConEstancia, entendido?.regimeRequested, tope, extraDelPrograma]);

  // Primero SOLO los del destino pedido; los de cerca, a un clic (Sports,
  // 16/11/2026: «aunque filtres por Salou o Cambrils salen los mismos»). Lo que
  // ya está elegido y lo metido a mano no se esconde nunca, y el buscador mira
  // siempre en todos: quien escribe «Cambrils Park» lo quiere encontrar aunque
  // la petición diga Salou.
  const hotelesPorDestino = useMemo(
    () =>
      separarPorDestino(hotelesVista?.matches ?? hoteles?.matches ?? [], entendido?.destinationText, (m) => m.accommodation),
    [hotelesVista, hoteles, entendido?.destinationText],
  );
  const hotelesALaVista = useMemo(() => {
    const todos = hotelesVista?.matches ?? hoteles?.matches ?? [];
    if (busquedaHoteles.trim()) return todos.filter((m) => coincideHotel(m, busquedaHoteles));
    if (verDeCerca || hotelesPorDestino.deCerca.length === 0) return todos;
    const delDestino = new Set(hotelesPorDestino.delDestino.map((m) => m.accommodation.id));
    return todos.filter((m) => delDestino.has(m.accommodation.id) || m.adHoc || elegidos.includes(m.accommodation.id));
  }, [hotelesVista, hoteles, busquedaHoteles, verDeCerca, hotelesPorDestino, elegidos]);
  elegidosRef.current = elegidos;
  useEffect(() => {
    for (const m of hoteles?.matches ?? []) nombresDeHotelRef.current.set(m.accommodation.id, m.accommodation.accommodationName);
  }, [hoteles]);

  /** Pone, cambia o quita el descuento de una actividad. */
  function ponerDescuento(id: string, tipo: "" | "EUR" | "PCT", valor: number | null) {
    setDescuentos((antes) => {
      const siguiente = { ...antes };
      if (!tipo) delete siguiente[id];
      else siguiente[id] = { tipo, valor: valor ?? antes[id]?.valor ?? (tipo === "EUR" ? 2 : 10) };
      return siguiente;
    });
  }

  /**
   * La comisión del cliente de una actividad: null si su proveedor no da comisión sobre
   * el PVP; si no, la puesta a mano o la de por defecto según para quién se cotiza.
   */
  function comisionDe(id: string, item: ActivitySearchMatch): number | null {
    if (!llevaComisionDelCliente(item.rate) && !(item.alternativas ?? []).some(llevaComisionDelCliente)) return null;
    const puesta = comisionesCliente[id];
    return comisionValida(puesta) ? puesta : comisionPorDefecto(canal);
  }

  /** Cambia la comisión del cliente de una actividad; null vuelve a la de por defecto. */
  function ponerComision(id: string, porcentaje: number | null) {
    setComisionesCliente((antes) => {
      const siguiente = { ...antes };
      if (porcentaje === null || !comisionValida(porcentaje)) delete siguiente[id];
      else siguiente[id] = porcentaje;
      return siguiente;
    });
  }

  /** Pone, cambia o quita el suplemento B2C de un alojamiento o una actividad. */
  function ponerSuplemento(id: string, tipo: "" | "EUR" | "PCT", valor: number | null) {
    setSuplementosB2C((antes) => {
      const siguiente = { ...antes };
      if (!tipo) delete siguiente[id];
      else siguiente[id] = { tipo, valor: valor ?? antes[id]?.valor ?? (tipo === "EUR" ? 5 : 10) };
      return siguiente;
    });
  }

  /** Sin precio no se puede elegir: entraría en el documento valiendo cero. */
  function faltaPonerlePrecio(item: ActivitySearchMatch): boolean {
    return Boolean(item.precioAFijar) && !preciosFijados[item.activity.id];
  }

  /** El año de la petición: para la tarifa de lo ad hoc. */
  function anioDeLaPeticion(): number {
    return Number((entendido?.dateFrom ?? "").slice(0, 4)) || new Date().getFullYear();
  }

  function anadirHotelAdHoc(hotel: HotelAdHoc) {
    // «Que mande sobre el catálogo»: el mismo hotel del catálogo se va de la
    // lista y, si estaba elegido, el ad hoc ocupa su sitio.
    const sustituidos = new Set(
      sustituidosPor(hoteles?.matches ?? [], hotel, (m) => m.accommodation.id, (m) => m.accommodation.accommodationName),
    );
    setHotelesAdHoc((actuales) => [...actuales, hotel]);
    setHoteles((actual) =>
      actual
        ? conLoAdHoc(
            actual,
            [hotelComoResultado(hotel, anioDeLaPeticion())],
            (m) => m.accommodation.id,
            (m) => m.accommodation.accommodationName,
          )
        : actual,
    );
    setElegidos((actuales) => {
      const habia = actuales.some((id) => sustituidos.has(id));
      const sinEl = actuales.filter((id) => !sustituidos.has(id));
      if (habia) return [...sinEl, hotel.id];
      // Si quien lo mete es para ofrecerlo: queda elegido si hay hueco.
      return sinEl.length < MAX_OPCIONES ? [...sinEl, hotel.id] : sinEl;
    });
    setAltaAdHoc(null);
  }

  function anadirActividadAdHoc(actividad: ActividadAdHoc) {
    const sustituidas = new Set(
      sustituidosPor(actividades?.matches ?? [], actividad, (m) => m.activity.id, (m) => m.activity.activityName),
    );
    setActividadesAdHoc((actuales) => [...actuales, actividad]);
    setActividades((actual) =>
      actual
        ? conLoAdHoc(
            actual,
            [actividadComoResultado(actividad, anioDeLaPeticion())],
            (m) => m.activity.id,
            (m) => m.activity.activityName,
          )
        : actual,
    );
    setProgramaBase((actuales) => [...actuales.filter((id) => !sustituidas.has(id)), actividad.id]);
    setAltaAdHoc(null);
  }

  /** Lo que ya se sabe de la petición, para leer la cotización del proveedor. */
  function contextoDeCotizacion() {
    return {
      destino: entendido?.destinationText ?? "",
      regimen: entendido?.regimeRequested ?? "",
      fechaEntrada: entendido?.dateFrom ?? "",
      fechaSalida: entendido?.dateTo ?? "",
      alumnos: entendido?.participants ?? null,
      profesores: entendido?.teachers ?? null,
    };
  }

  function quitarAdHoc(id: string) {
    setHotelesAdHoc((actuales) => actuales.filter((h) => h.id !== id));
    setActividadesAdHoc((actuales) => actuales.filter((a) => a.id !== id));
    setHoteles((actual) => (actual ? { ...actual, matches: actual.matches.filter((m) => m.accommodation.id !== id) } : actual));
    setActividades((actual) =>
      actual ? { ...actual, matches: actual.matches.filter((m) => m.activity.id !== id) } : actual,
    );
    setElegidos((actuales) => actuales.filter((e) => e !== id));
    setProgramaBase((actuales) => actuales.filter((e) => e !== id));
  }

  function matchHotel(id: string): AccommodationSearchMatch | undefined {
    return hotelesVista?.matches.find((m) => m.accommodation.id === id);
  }

  // Sin hoteles y con actividades: se cotiza solo el programa. Ruth, 02/11/2026:
  // «no todas las cotizaciones requieren de alojamiento».
  const soloActividades = elegidos.length === 0 && programaBase.length > 0;

  // ── Los tres hitos, calculados del estado real ──────────────────────────────
  const hitos: Hito[] = useMemo(() => {
    const faltaEnPeticion: string[] = [];
    if (!entendido?.destinationText) faltaEnPeticion.push("el destino");
    if (!entendido?.dateFrom || !entendido?.dateTo) faltaEnPeticion.push("las fechas");
    if (!entendido?.participants) faltaEnPeticion.push("el número de alumnos");

    const peticion: Hito = {
      id: 1,
      titulo: "La petición",
      detalle: !entendido
        ? "Pega el mensaje del cliente"
        : faltaEnPeticion.length
          ? `Falta ${faltaEnPeticion.join(", ")}`
          : peticionValidada
            ? "Entendida y confirmada"
            : "Falta confirmarla",
      estado:
        ocupado === "leyendo"
          ? "trabajando"
          : !entendido
            ? "pendiente"
            : faltaEnPeticion.length || !peticionValidada
              ? "aviso"
              : "hecho",
    };

    const sinPrecio = soloActividades
      ? programaBase.some((actId) => !(matchActividad(actId)?.rate.salePvpAmount))
      : elegidos.some((id) =>
          actividadesDe(elegidos.indexOf(id) + 1).some((actId) => !(matchActividad(actId)?.rate.salePvpAmount)),
        );
    const fueraDeTope = tope
      ? elegidos.filter((id, indice) => {
          const hotel = matchHotel(id);
          if (!hotel) return false;
          const enOpcion = actividadesDe(indice + 1).map(matchActividad).filter(Boolean) as ActivitySearchMatch[];
          return precioPorAlumno(hotel, enOpcion, noches) > tope;
        }).length
      : 0;

    const opciones: Hito = {
      id: 2,
      titulo: "Las opciones",
      detalle:
        ocupado === "buscando"
          ? "Buscando hoteles…"
          : soloActividades
            ? `Solo actividades · ${programaBase.length} ${programaBase.length === 1 ? "actividad" : "actividades"}`
            : elegidos.length === 0
            ? hoteles
              ? `Elige hasta ${MAX_OPCIONES} hoteles de la lista`
              : "Sin montar"
            : fueraDeTope
              ? `${elegidos.length} ${elegidos.length === 1 ? "hotel" : "hoteles"} · ${fueraDeTope} se pasa${fueraDeTope === 1 ? "" : "n"} del tope`
              : `${elegidos.length} ${elegidos.length === 1 ? "hotel" : "hoteles"} · ${programaBase.length} ${programaBase.length === 1 ? "actividad" : "actividades"}`,
      estado:
        ocupado === "buscando"
          ? "trabajando"
          : soloActividades
            ? sinPrecio
              ? "aviso"
              : "hecho"
            : elegidos.length === 0
            ? "pendiente"
            : programaBase.length === 0 || sinPrecio || fueraDeTope
              ? "aviso"
              : "hecho",
    };

    const faltaContacto: string[] = [];
    if (!form.email.trim()) faltaContacto.push("el correo");
    if (!form.firstName.trim() || !form.lastName.trim()) faltaContacto.push("el nombre de contacto");
    const faltaCorreo = faltaContacto.length > 0;
    const enviar: Hito = {
      id: 3,
      titulo: "Enviar",
      detalle: enviada && entrega
        ? entrega.simulated
          ? `${entrega.reference} preparada, sin salir`
          : `Enviada como ${entrega.reference}`
        : faltaCorreo
          ? `Falta ${faltaContacto.join(" y ")}`
          : elegidos.length === 0 && !soloActividades
            ? "Aún no hay opciones"
            : "Todo listo",
      estado:
        enviada
          ? "hecho"
          : ocupado === "enviando"
            ? "trabajando"
            : faltaCorreo || (elegidos.length === 0 && !soloActividades)
              ? "pendiente"
              : "hecho",
    };

    return [peticion, opciones, enviar];
  }, [entendido, elegidos, programaBase, excepciones, form.email, form.firstName, form.lastName, ocupado, entrega, enviada, actividades, hoteles, tope, noches, peticionValidada, soloActividades]);

  // El visto bueno es la puerta de salida, no la de entrada. Buscar se busca
  // en cuanto hay lo mínimo -si no, la pantalla se queda muerta mientras se
  // revisa-, pero nada sale hacia el colegio ni hacia el CRM sin que alguien
  // haya leído y confirmado lo que se entendió.
  const puedeRevisar =
    hitos[2].estado === "hecho" && !enviada && (elegidos.length > 0 || soloActividades) && peticionValidada && contactoConfirmado;

  // ── Acciones ────────────────────────────────────────────────────────────────

  /**
   * Una respuesta del chat.
   *
   * `valor === null` es «no lo han dicho»: cierra la pregunta y NO rellena el
   * dato. Si el colegio no dijo el régimen, la petición se queda sin régimen y
   * el encaje no lo comprueba; ponerle «pensión completa» porque es lo habitual
   * sería inventarse lo que pidió un cliente.
   *
   * Y en cuanto hay lo justo se vuelve a buscar, sin esperar al final: el chat
   * tiene que enseñar el efecto de cada respuesta. Los valores nuevos se pasan
   * a mano a la búsqueda porque el estado de React todavía no los tiene.
   */
  async function contestar(
    hueco: Hueco,
    valor: string | string[] | number | null,
    dicho: string,
    ademas?: Partial<NormalizedRequestDraft>,
  ) {
    if (!entendido) return;
    setConversacion((hilo) => [...hilo, { pregunta: hueco.pregunta, respuesta: dicho }]);

    if (valor === null) {
      setPreguntadas((ya) => (ya.includes(hueco.clave) ? ya : [...ya, hueco.clave]));
      return;
    }

    let nuevo = entendido;
    let nuevoTope = tope;
    let nuevosReq = requisitos;

    switch (hueco.clave) {
      case "destinationText":
        nuevo = { ...entendido, destinationText: String(valor) };
        break;
      case "dateFrom":
        nuevo = { ...entendido, dateFrom: String(valor) };
        break;
      case "dateTo":
        nuevo = { ...entendido, dateTo: String(valor) };
        break;
      case "participants":
        nuevo = { ...entendido, participants: Number(valor) };
        break;
      case "teachers":
        nuevo = { ...entendido, teachers: Number(valor) };
        break;
      case "regimeRequested":
        nuevo = { ...entendido, regimeRequested: String(valor) };
        break;
      case "categoryRequested":
        nuevo = { ...entendido, categoryRequested: String(valor) };
        break;
      case "topePorAlumno":
        nuevoTope = Number(valor);
        break;
      case "requisitos":
        nuevosReq = Array.isArray(valor) ? valor : [String(valor)];
        break;
    }

    // Escribir «del 12 al 16 de mayo» contestando a «¿qué día llegan?» da las
    // dos fechas de una vez. Volver a preguntar la salida cuando acaban de
    // decirla es el tipo de cosa que hace abandonar un chat.
    if (ademas) nuevo = { ...nuevo, ...ademas };

    // Lo elegido con un botón lo ha decidido una persona: no lo pisa ninguna
    // lectura posterior.
    fijar([hueco.clave, ...(Object.keys(ademas ?? {}) as CampoFijado[])]);

    setEntendido(nuevo);
    setTope(nuevoTope);
    setRequisitos(nuevosReq);
    setAviso("");

    if (sePuedeRecomendar({ ...nuevo, topePorAlumno: nuevoTope, requisitos: nuevosReq })) {
      try {
        await buscarHoteles(nuevo, canal, { requisitos: nuevosReq, tope: nuevoTope });
      } catch (err) {
        setError(mensajeDeError(err, "No se pudo buscar con esa respuesta."));
      }
    }
  }

  /**
   * Los cambios hechos en el formulario de «Lo que hemos entendido».
   *
   * Cada campo que se toca queda fijado: sin esto, la siguiente relectura de lo
   * que dijo el colegio deshacía la corrección.
   */
  function editarEntendido(nuevo: NormalizedRequestDraft) {
    if (entendido) {
      const cambiados = (Object.keys(nuevo) as (keyof NormalizedRequestDraft)[]).filter(
        (k) => nuevo[k] !== entendido[k],
      );
      if (cambiados.length > 0) fijar(cambiados);
    }
    setEntendido(nuevo);
  }
  function editarTope(valor: number | null) {
    fijar(["topePorAlumno"]);
    setTope(valor);
  }
  function editarRequisitos(valor: string[]) {
    fijar(["requisitos"]);
    setRequisitos(valor);
  }

  /**
   * El departamento, deducido del mensaje cuando nadie lo ha elegido.
   *
   * Decide qué tarifas de hotel se ofrecen, cómo se clasifica el trato en el CRM
   * y desde qué buzón sale el correo, y para un administrador venía en «Sin
   * elegir» escondido al final de «Lo que hemos entendido». Un correo de un club
   * («FC…», «24 pax», «Natural Grass», «MSH») se quedaba sin departamento y la
   * búsqueda sin filtrar (05/11/2026). Quien tiene departamento propio no se
   * toca nunca, y lo que alguien elija a mano manda: esto solo rellena el hueco.
   * Se dice en el chat, con el porqué, para que se pueda corregir.
   */
  function deducirDepartamento(texto: string): "GROUPS" | "SPORTS" | "" {
    if (departamento || departamentoDelUsuario) return departamento || departamentoDelUsuario || "";
    const sugerido = sugerirDepartamento(texto);
    if (!sugerido) return "";
    setDepartamento(sugerido.departamento);
    const nombre = sugerido.departamento === "SPORTS" ? "Turismo Deportivo" : "Grupos";
    setConversacion((hilo) => [
      ...hilo,
      {
        pregunta: `He entendido que es de ${nombre} (${sugerido.motivo}). Decide qué tarifas se ofrecen y desde qué buzón sale el correo: si no es así, cámbialo en «Lo que hemos entendido» → Departamento.`,
        respuesta: "",
      },
    ]);
    return sugerido.departamento;
  }

  /**
   * La IA REVISA cada dato de «Lo que hemos entendido» contra lo escrito
   * (prueba de Anthony, 05/11/2026: el régimen era una frase del chat y nadie
   * lo avisó). Se revisa POR PASOS y en paralelo: cuatro llamadas pequeñas
   * tardan unos 5 s en total, frente a 9 s de una sola, y cada paso llega por
   * separado. Solo se vuelve a pedir un paso si cambió el texto o SUS datos.
   * Propone, no cambia nada.
   */
  async function auditar(valores: ValorAuditado[]) {
    if (iaActiva.current === false) return;
    const textos = textosConOrigen(mensajes, respuestasLibres);
    if (textos.length === 0) return;
    await Promise.all(
      SECCIONES.map(async (seccion) => {
        const vs = valoresDeSeccion(seccion.id, valores);
        if (vs.length === 0) return;
        const clave = JSON.stringify([textos, vs]);
        if (clave === ultimaAuditoria.current[seccion.id]) return;
        ultimaAuditoria.current[seccion.id] = clave;
        const poner = (estado: EstadoDeLaAuditoria) => setAuditoria((a) => ({ ...a, [seccion.id]: estado }));
        poner({ fase: "cargando", resultado: null, valores: vs, motivo: null });
        try {
          const r = await auditarSolicitudConIaApi({ textos, valores: vs });
          if (ultimaAuditoria.current[seccion.id] !== clave) return; // llegó tarde: ya se pidió otra
          if (!r.activa) {
            iaActiva.current = false;
            poner({ fase: "apagada", resultado: null, valores: vs, motivo: null });
          } else if (!r.auditoria) {
            poner({ fase: "error", resultado: null, valores: vs, motivo: r.motivo });
          } else {
            iaActiva.current = true;
            poner({ fase: "lista", resultado: r.auditoria, valores: vs, motivo: null });
          }
        } catch (err) {
          if (ultimaAuditoria.current[seccion.id] !== clave) return;
          poner({ fase: "error", resultado: null, valores: vs, motivo: err instanceof Error ? err.message : "sin respuesta" });
        }
      }),
    );
  }

  /** Confirmar un paso: se guarda la huella de SUS datos de ahora. */
  function confirmarPaso(id: SeccionId) {
    if (!datosPeticion) return;
    const firma = firmaDeSeccion(id, datosPeticion);
    setConfirmaciones((c) => ({ ...c, [id]: firma }));
  }
  function desconfirmarPaso(id: SeccionId) {
    setConfirmaciones((c) => {
      const resto = { ...c };
      delete resto[id];
      return resto;
    });
  }
  function dejarAviso(llave: string) {
    setDejados((d) => (d.includes(llave) ? d : [...d, llave]));
  }

  /**
   * Aplica lo que propone la IA en una fila, con un clic de quien cotiza.
   * `valor === null` quita el dato. Todo queda fijado, como una corrección a mano.
   */
  function aplicarAuditoria(clave: ClaveAuditada, valor: string | null) {
    if (!entendido) return;
    const v = valor ?? "";
    const numero = (t: string) => (/^\d+$/.test(t) ? Number(t) : null);
    switch (clave) {
      case "destino":
        editarEntendido({ ...entendido, destinationText: v });
        break;
      case "fechas": {
        const m = v.match(/^(\d{4}-\d{2}-\d{2})\s*→\s*(\d{4}-\d{2}-\d{2})$/);
        if (m) editarEntendido({ ...entendido, dateFrom: m[1], dateTo: m[2] });
        break;
      }
      case "alumnos":
        editarEntendido({ ...entendido, participants: numero(v) });
        break;
      case "profesores":
        editarEntendido({ ...entendido, teachers: valor === null ? null : numero(v) });
        break;
      case "edades":
        editarEntendido({ ...entendido, ageRangeText: v, averageAgeText: /^\d{1,2}$/.test(v) ? `${v} años` : "" });
        break;
      case "regimen":
        editarEntendido({ ...entendido, regimeRequested: v });
        break;
      case "categoria":
        editarEntendido({ ...entendido, categoryRequested: v });
        break;
      case "presupuesto":
        editarTope(valor === null ? null : Number(v) || null);
        break;
      case "requisitos":
        editarRequisitos(valor === null ? [] : v.split(" · ").map((r) => r.trim()).filter(Boolean));
        break;
      case "centro":
        setForm((actual) => ({
          ...actual,
          centreName: v,
          opportunityName: siguientesNombre(actual.opportunityName, actual.centreName, v, (entendido.dateFrom ?? "").slice(0, 4) || null),
        }));
        break;
      case "contacto": {
        const [nombre, ...resto] = v.split(/\s+/).filter(Boolean);
        setForm((actual) => ({ ...actual, firstName: nombre ?? "", lastName: resto.join(" ") }));
        break;
      }
      case "cotizamosPara":
        setCanal(v || "GENERIC");
        fijar(["canal"]);
        break;
      case "departamento":
        setDepartamento(v === "GROUPS" || v === "SPORTS" ? v : "");
        fijar(["departamento"]);
        break;
      default:
        break; // el correo no se corrige desde aquí: solo se comprueba
    }
  }

  /**
   * La IA lee lo mismo que las reglas y SE SUMA a lo que ellas entendieron
   * (reunión con Oravia, 05/11/2026). Va en segundo plano: la pantalla ya ha
   * respondido con las reglas cuando esto termina, y si la IA está apagada, no
   * contesta o falla, no pasa nada. Solo rellena huecos —nunca pisa lo leído por
   * las reglas ni lo fijado a mano— y cuenta en el chat qué ha añadido, de qué
   * frase lo sacó y en qué no está de acuerdo. Ver `domain/lecturaIa.ts`.
   *
   * Lee el estado de `estadoParaIa` y no el de esta función: cuando la IA
   * contesta, el cierre de React que la lanzó lleva varios segundos de retraso.
   */
  async function leerConIa(textos: TextoConOrigen[], reglas: unknown) {
    if (textos.length === 0) return;
    const clave = JSON.stringify(textos);
    if (clave === ultimaLecturaIa.current) return;
    ultimaLecturaIa.current = clave;
    try {
      const r = await leerSolicitudConIaApi({ textos, reglas });
      if (!r.activa) return;
      if (!r.lectura) {
        setConversacion((hilo) => [...hilo, { pregunta: `No he podido leer el mensaje con IA (${r.motivo ?? "sin motivo"}). Sigo con lo que entienden las reglas.`, respuesta: "" }]);
        return;
      }
      const e = estadoParaIa.current;
      const suma = sumarLecturaIa(
        {
          entendido: e.entendido ?? readTripMessage("").normalized,
          tope: e.tope,
          requisitos: e.requisitos,
          contacto: {
            firstName: e.form.firstName,
            lastName: e.form.lastName,
            email: e.form.email,
            centreName: e.form.centreName ?? "",
          },
          departamento: e.departamento || departamentoDelUsuario || "",
          canal: e.canal,
          clientes: r.clientes,
          fijados: e.fijados,
        },
        r.lectura,
      );

      if (suma.entendido) setEntendido(suma.entendido);
      if (suma.tope !== e.tope) setTope(suma.tope);
      if (suma.requisitos !== e.requisitos) setRequisitos(suma.requisitos);
      if (Object.keys(suma.contacto).length > 0) {
        // Solo huecos, también ahora: puede que alguien haya escrito algo mientras la IA leía.
        setForm((actual) => ({
          ...actual,
          email: actual.email.trim() || suma.contacto.email || "",
          firstName: actual.firstName.trim() || suma.contacto.firstName || "",
          lastName: actual.lastName.trim() || suma.contacto.lastName || "",
          centreName: (actual.centreName ?? "").trim() || suma.contacto.centreName || "",
        }));
      }
      if (suma.departamento) setDepartamento((actual) => actual || suma.departamento);
      // «Cotizamos para»: solo se cambia desde «general» y sin que nadie lo haya tocado.
      if (suma.canal) setCanal((actual) => (actual === "GENERIC" ? suma.canal : actual));

      const dicho = frasesDeLaIa(suma);
      setConversacion((hilo) => [
        ...hilo,
        {
          pregunta: dicho || "La IA ha leído el mensaje y coincide con lo que ya habían entendido las reglas: no añade nada.",
          respuesta: "",
        },
      ]);

      const entendidoFinal = suma.entendido ?? e.entendido;
      const departamentoFinal = e.departamento || departamentoDelUsuario || suma.departamento || "";
      if (
        suma.cambiaLaBusqueda &&
        entendidoFinal &&
        sePuedeRecomendar({ ...entendidoFinal, topePorAlumno: suma.tope, requisitos: suma.requisitos })
      ) {
        await buscarHoteles(entendidoFinal, suma.canal || e.canal, {
          requisitos: suma.requisitos,
          tope: suma.tope,
          departamento: departamentoFinal,
        });
      }
    } catch (err) {
      // La IA es un complemento: si falla, la pantalla sigue con las reglas.
      console.error("Lectura con IA", err);
    }
  }

  /**
   * Una respuesta escrita en el compositor.
   *
   * Hay UN solo sitio donde escribir, y aquí se decide qué hacer con lo que
   * pone. Lo importante es que casi nunca contesta exactamente a lo que se
   * preguntó: a «¿a qué destino quieren ir?» se contestó «Seríamos 48 alumnos
   * de entre 15 y 17 años. Nos interesa un hotel de 3 estrellas en pensión
   * completa» y la app guardó esa frase ENTERA como destino.
   *
   * Así que la respuesta se lee con los mismos lectores que leen el correo del
   * colegio, se aprovecha TODO lo que traiga, y si no contesta a lo que se
   * preguntaba, se dice y se insiste.
   */
  async function contestarEscribiendo(hueco: Hueco, texto: string) {
    const hoy = new Date();

    // Los lectores de siempre, aplicados a la respuesta: es un mensaje más. Sin
    // los correos: las cifras de «pablo2@colegio.es» no son profesores.
    const sinCorreos = texto.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, " ");
    const leido = readTripMessage(sinCorreos).normalized;
    const extrasLeidos = extractRequestExtras(sinCorreos);
    const rango = leerRango(sinCorreos, hoy);
    const unaFecha = leerUnaFecha(sinCorreos, hoy);

    const lectura = {
      destinationText: leido.destinationText,
      dateFrom: rango.desde || (hueco.clave === "dateFrom" ? unaFecha : leido.dateFrom) || "",
      dateTo: rango.hasta || (hueco.clave === "dateTo" ? unaFecha : leido.dateTo) || "",
      participants: leido.participants,
      teachers: leido.teachers,
      ageRangeText: leido.ageRangeText,
      regimeRequested: leido.regimeRequested,
      categoryRequested: leido.categoryRequested,
      topePorAlumno: extrasLeidos.budgetPerStudent,
      requisitos: extrasLeidos.specialRequirements,
    };

    const r = interpretarRespuesta(hueco, sinCorreos, lectura);

    // El contacto y el correo también pueden venir en este mensaje y no en el
    // primero (Oravia, 05/11/2026). Solo rellena huecos; si trae un correo, el
    // efecto de arriba consulta en el CRM quién es. Si la respuesta no ha servido
    // para nada más, un nombre suelto es el contacto.
    const sinNada = !r.contesta && Object.keys(r.aplicar).length === 0;
    // El año del viaje, para «nombre grupo: jose luis capitan» sin año (Javier, 04/12/2026).
    const anioDelViaje = (lectura.dateFrom || entendido?.dateFrom || "").slice(0, 4) || null;
    const contacto = completarDatosDeContacto(form, texto, { nombreSuelto: sinNada, anio: anioDelViaje });
    const apuntaContacto = contacto !== form;
    if (apuntaContacto) {
      setForm((actual) => completarDatosDeContacto(actual, texto, { nombreSuelto: sinNada, anio: anioDelViaje }));
    }

    // Si solo era el contacto, no se insiste con «eso no me dice cuántos
    // profesores van»: se dice que se ha apuntado y se vuelve a la pregunta.
    const dice =
      apuntaContacto && sinNada
        ? `Apunto como contacto ${[contacto.firstName, contacto.lastName].filter(Boolean).join(" ")}${
            contacto.email ? ` (${contacto.email})` : ""
          }. Sigo necesitando esto: ${hueco.pregunta}`
        : r.dice;

    // Lo dicho por la persona, y lo que la app contesta, van al hilo antes de
    // nada: si la búsqueda tarda, la conversación no se queda congelada.
    setConversacion((hilo) => [
      ...hilo,
      { pregunta: hueco.pregunta, respuesta: texto },
      ...(dice ? [{ pregunta: dice, respuesta: "" }] : []),
    ]);

    // Lo escrito es un mensaje más: se suma al texto y «lo entendido» se calcula
    // de nuevo con TODO lo dicho (Oravia, 05/11/2026). Antes se copiaban a mano
    // nueve campos de esta respuesta y el resto —actividades, tipo de grupo,
    // texto libre— se quedaba en el chat sin asignarse a nada.
    const respuestas = [...respuestasLibres, { texto, trasMensajes: mensajes.length }];
    setRespuestasLibres(respuestas);

    const comun = {
      mensajes,
      respuestas,
      previo: entendido,
      topePrevio: tope,
      requisitosPrevios: requisitos,
      fijados,
    };
    const base = leerLaSolicitud(comun);
    // La IA lee en paralelo, sin esperar: ver `leerConIa`.
    void leerConIa(textosConOrigen(mensajes, respuestas), {
      entendido: base.entendido,
      tope: base.tope,
      requisitos: base.requisitos,
      contacto: { email: contacto.email, firstName: contacto.firstName, lastName: contacto.lastName },
    });

    // Lo que la persona ha dado y la lectura del texto no ve por sí sola: un
    // número suelto («48»), un pueblo que no está en la lista. Se aplica y queda
    // fijado, como una corrección.
    const explicitos: Partial<Record<CampoFijado, unknown>> = {};
    const leidoYa = base.entendido as unknown as Record<string, unknown>;
    for (const [clave, valor] of Object.entries(r.aplicar)) {
      if (clave === "topePorAlumno") {
        if (base.tope !== valor) explicitos.topePorAlumno = valor;
      } else if (clave === "requisitos") {
        const dados = (valor as string[]) ?? [];
        if (dados.some((d) => !base.requisitos.includes(d))) {
          explicitos.requisitos = [...new Set([...base.requisitos, ...dados])];
        }
      } else if (JSON.stringify(leidoYa[clave]) !== JSON.stringify(valor)) {
        explicitos[clave as CampoFijado] = valor;
      }
    }
    const fundido = Object.keys(explicitos).length > 0 ? leerLaSolicitud({ ...comun, explicitos }) : base;

    const nuevo = fundido.entendido;
    const nuevoTope = fundido.tope;
    const nuevosReq = fundido.requisitos;

    const cambio =
      JSON.stringify([nuevo, nuevoTope, nuevosReq]) !== JSON.stringify([entendido, tope, requisitos]);
    if (!cambio && Object.keys(r.aplicar).length === 0 && !r.contesta) return;

    fijar(fundido.fijados);
    setEntendido(nuevo);
    setTope(nuevoTope);
    setRequisitos(nuevosReq);
    // Lo fijado manda, pero si el colegio dice otra cosa se dice, no se ignora.
    setAviso(
      fundido.discrepancias.length > 0
        ? `Ojo, ${frasesDeDiscrepancia(fundido.discrepancias)}. Se mantiene lo que tienes; cámbialo en «Lo que hemos entendido» si vale el texto.`
        : "",
    );

    const departamentoDeducido = deducirDepartamento(fundido.texto);
    if (sePuedeRecomendar({ ...nuevo, topePorAlumno: nuevoTope, requisitos: nuevosReq })) {
      try {
        await buscarHoteles(nuevo, canal, {
          requisitos: nuevosReq,
          tope: nuevoTope,
          departamento: departamentoDeducido,
        });
      } catch (err) {
        setError(mensajeDeError(err, "No se pudo buscar con esa respuesta."));
      }
    }
  }

  /**
   * El botón de enviar, que hace lo que toque según dónde esté la conversación.
   *
   * Si hay una pregunta abierta, lo escrito la contesta. Si no la hay, es un
   * mensaje nuevo del colegio y se vuelve a leer todo.
   */
  async function enviarDelCompositor() {
    const texto = borrador.trim();
    if (!texto || ocupado !== "") return;
    if (pregunta) {
      setBorrador("");
      await contestarEscribiendo(pregunta, texto);
      return;
    }
    await leerYBuscar();
  }

  // `añadirMensaje` ya no existe: con un solo botón de enviar, apilar mensajes
  // sin leerlos era un paso que no llevaba a ninguna parte. Enviar añade el
  // mensaje Y lo lee, que es lo que se quería hacer las dos veces.

  /**
   * Trae el contacto del CRM y rellena lo que falte.
   *
   * Nunca pisa lo que haya escrito el operador: solo completa los huecos. Si el
   * correo no está en Zoho no pasa nada, es un colegio nuevo. Y si Zoho no
   * contesta, tampoco: la solicitud se puede terminar sin el CRM.
   */
  async function traerContactoDelCrm(email: string): Promise<void> {
    try {
      const contacto = await buscarContactoCrmApi(email.trim());
      if (!contacto) {
        setContactoCrm(null);
        return;
      }
      setContactoCrm(contacto);
      setForm((actual) => ({
        ...actual,
        firstName: actual.firstName.trim() || contacto.firstName,
        lastName: actual.lastName.trim() || contacto.lastName,
        // El centro que manda es el de su cuenta en Zoho, no el que hayamos
        // adivinado del mensaje: si el colegio ya existe, su nombre bueno es el
        // que ellos escribieron alli. Asi no se crea una segunda cuenta por una
        // tilde o un «IES» de mas.
        centreName: contacto.accountName || (actual.centreName ?? ""),
      }));
    } catch {
      // Sin CRM se sigue trabajando: el contacto se escribe a mano, como antes.
      setContactoCrm(null);
    }
  }

  /** Lee el mensaje, saca los datos y busca hoteles: es un solo gesto para quien cotiza. */
  async function leerYBuscar() {
    const texto = [...mensajes, borrador].map((m) => m.trim()).filter(Boolean).join("\n\n");
    if (!texto) {
      setError("Pega antes el mensaje del cliente.");
      return;
    }
    setError("");
    setAviso("");
    setOcupado("leyendo");
    try {
      const datosCliente = extractClientInfo(texto);
      // Un nombre dicho con su etiqueta («teams Name: Muothathal 2027») sustituye
      // al que la app hubiera puesto sola («2027», «Salou 2027»), no a uno tecleado.
      const nombreEscrito = nombreDelViajeEscrito(texto, texto.match(/\b(20\d{2})\b/)?.[1] ?? null);
      const entrada: ParseTripRequestInput = {
        ...form,
        email: form.email || datosCliente.email || "",
        firstName: form.firstName || datosCliente.firstName || "",
        lastName: form.lastName || datosCliente.lastName || "",
        // El centro da nombre a la cuenta del CRM. Sin el, la app creaba la
        // cuenta con el nombre de la persona.
        centreName: form.centreName || datosCliente.centreName || "",
        opportunityName:
          nombreEscrito && pareceNombreDeducido(form.opportunityName)
            ? nombreEscrito
            : form.opportunityName || datosCliente.opportunityName || "",
        rawTripRequestText: texto,
      };
      setForm(entrada);

      // La consulta al CRM la dispara el efecto de más abajo, mirando
      // `form.email`. Aquí NO se llama: `form` todavía tiene el valor viejo
      // -`setForm` acaba de encolarse- y en la primera lectura eso es la cadena
      // vacía, así que la condición era falsa y el CRM no se consultaba NUNCA.
      // Es el mismo fallo que tenían los requisitos: leer del estado dentro del
      // manejador que lo acaba de cambiar.

      // Leer NO exige datos de contacto: el correo hace falta para enviar.
      //
      // «Lo entendido» sale de TODO lo dicho: los mensajes del colegio y lo que
      // se ha escrito en el chat, en orden (`leerLaSolicitud`). Lo que este
      // mensaje NO diga no borra lo ya entendido —un segundo correo que no
      // repite el destino no hace perder el «Salou»— y lo que una persona fijó a
      // mano no lo pisa ninguna lectura; si el colegio lo contradice, se avisa.
      const lectura = leerLaSolicitud({
        mensajes: [...mensajes, borrador].map((m) => m.trim()).filter(Boolean),
        respuestas: respuestasLibres,
        previo: entendido,
        topePrevio: tope,
        requisitosPrevios: requisitos,
        fijados,
      });
      setParseResult(lectura.resultado);
      const leido = lectura.entendido;
      setEntendido(leido);

      const topeLeido = lectura.tope;
      const reqLeidos = lectura.requisitos;
      setTope(topeLeido);
      setRequisitos(reqLeidos);
      if (lectura.discrepancias.length > 0) {
        setAviso(
          `Ojo, ${frasesDeDiscrepancia(lectura.discrepancias)}. Se mantiene lo que tienes; cámbialo en «Lo que hemos entendido» si vale el texto.`,
        );
      }

      // La IA lee en paralelo, sin esperar: ver `leerConIa`.
      void leerConIa(
        textosConOrigen([...mensajes, borrador].map((m) => m.trim()).filter(Boolean), respuestasLibres),
        {
          entendido: leido,
          tope: topeLeido,
          requisitos: reqLeidos,
          contacto: { email: entrada.email, firstName: entrada.firstName, lastName: entrada.lastName },
        },
      );

      if (borrador.trim()) {
        setMensajes((actuales) => [...actuales, borrador.trim()]);
        setBorrador("");
      }

      // Sin destino, fechas y alumnos no hay nada que buscar: el chat lo
      // pregunta y se busca en cuanto esté. Lanzar la búsqueda igualmente
      // devolvía cero hoteles y un aviso, que es la pantalla vacía de siempre.
      const departamentoDeducido = deducirDepartamento(lectura.texto);
      if (sePuedeRecomendar({ ...leido, topePorAlumno: topeLeido, requisitos: reqLeidos })) {
        await buscarHoteles(leido, canal, {
          requisitos: reqLeidos,
          tope: topeLeido,
          departamento: departamentoDeducido,
        });
      }
    } catch (err) {
      setError(mensajeDeError(err, "No se pudo leer el mensaje."));
    } finally {
      setOcupado("");
    }
  }

  /**
   * Cuántos alumnos van en una tarifa de un hotel (tabla «Lo que tiene este hotel
   * para estas fechas»). 0 la quita; la elegida por la búsqueda lleva los demás.
   */
  function asignarAlumnos(hotelId: string, tarifaId: string, cantidad: number) {
    setAlumnosPorTarifa((actual) => {
      const delHotel = { ...(actual[hotelId] ?? {}) };
      const n = Math.max(0, Math.floor(cantidad || 0));
      if (n > 0) delHotel[tarifaId] = n;
      else delete delHotel[tarifaId];
      const siguiente = { ...actual };
      if (Object.keys(delHotel).length) siguiente[hotelId] = delHotel;
      else delete siguiente[hotelId];
      return siguiente;
    });
  }

  /**
   * Profesores y chófer en cada tarifa del hotel, y las plazas de gratuidad (06/11/2026).
   * Se guarda solo lo que no es cero; sin nada, el hotel se cotiza como siempre.
   */
  function cambiarAcompanantes(hotelId: string, siguiente: AcompanantesDelHotel) {
    const limpio: AcompanantesDelHotel = {};
    for (const quien of ["profesores", "chofer"] as const) {
      const lleno = Object.fromEntries(Object.entries(siguiente[quien] ?? {}).filter(([, n]) => n > 0));
      if (Object.keys(lleno).length) limpio[quien] = lleno;
    }
    if ((siguiente.gratisProfesores ?? 0) > 0) limpio.gratisProfesores = Math.floor(siguiente.gratisProfesores ?? 0);
    if ((siguiente.gratisChofer ?? 0) > 0) limpio.gratisChofer = Math.floor(siguiente.gratisChofer ?? 0);
    setAcompanantesPorHotel((actual) => {
      const todos = { ...actual };
      if (Object.keys(limpio).length) todos[hotelId] = limpio;
      else delete todos[hotelId];
      return todos;
    });
  }

  function alternarHotel(id: string) {
    // El aviso se decide FUERA del updater: cambiar otro estado dentro de él
    // dispara el aviso de React de "actualizar mientras se renderiza" y, en
    // modo estricto, el updater corre dos veces.
    if (elegidos.includes(id)) {
      setElegidos(elegidos.filter((x) => x !== id));
      setAviso("");
      return;
    }
    if (elegidos.length >= MAX_OPCIONES) {
      setAviso(`Solo caben ${MAX_OPCIONES} opciones. Quita una antes de añadir otra.`);
      return;
    }
    setElegidos([...elegidos, id]);
    setAviso("");
  }

  /** Lo que el esbozo necesita del viaje y del proveedor (periodos de PortAventura, gratuidades). */
  function contextoDelEsbozo(item: ActivitySearchMatch): ContextoDelEsbozo {
    // Con el día de la actividad, su periodo y solo ese: el 17/04/2027 es C
    // aunque el viaje sea casi todo B (Ruth, 26/10/2026, ESCOLA ULL).
    const dia = fechasDeVisita[item.activity.id];
    const periodo = dia ? periodoDePortAventura(dia) : null;
    return {
      periodos: periodo && periodo !== "CERRADO" ? [periodo] : periodosDelViaje(entendido?.dateFrom, entendido?.dateTo),
      gratuidad: gratuidadDeProfesores(item.activity.policies),
      modalidad: modalidades[item.activity.id] ?? null,
    };
  }
  function esbozoDe(item: ActivitySearchMatch): LineaDeActividad[] {
    return lineasPorDefecto(
      [item.rate, ...(item.alternativas ?? [])],
      entendido?.participants ?? 0,
      entendido?.teachers ?? 0,
      tramoDelGrupo(entendido?.ageRangeText, entendido?.averageAgeText),
      contextoDelEsbozo(item),
    );
  }

  // Si cambian los alumnos o los profesores, las entradas que nadie tocó a
  // mano se rehacen. Antes seguían «25 × 17 €» con 30 alumnos y el precio por
  // alumno salía repartido entre 30 (revisión del 20/10/2026).
  const esbozosRef = useRef<Record<string, string>>({});
  useEffect(() => {
    if (!actividadesElegibles.length) return;
    setLineas((actuales) => {
      let cambio = false;
      const siguiente = { ...actuales };
      for (const id of programaBase) {
        const item = actividadesElegibles.find((m) => m.activity.id === id);
        if (!item || item.precioAFijar) continue;
        const nuevo = esbozoDe(item);
        const firma = JSON.stringify(nuevo);
        const actual = JSON.stringify(actuales[id] ?? []);
        // Solo si lo que hay es el esbozo anterior (no lo tocaron a mano).
        if (actual === firma) continue;
        if (esbozosRef.current[id] === actual || !actuales[id]) {
          siguiente[id] = nuevo;
          cambio = true;
        }
        esbozosRef.current[id] = firma;
      }
      return cambio ? siguiente : actuales;
    });
    // Solo cuando cambia el grupo, las fechas, el día o la entrada de una actividad.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entendido?.participants, entendido?.teachers, entendido?.ageRangeText, entendido?.dateFrom, entendido?.dateTo, actividadesElegibles, fechasDeVisita, modalidades, programaBase]);

  /**
   * Lo que el mensaje pide en actividades («multiaventura en Cambrils»,
   * «PortAventura con ticket plus el 17 de abril»). Ruth, 26/10/2026: «lo
   * escribo en el inicio de la descripción y no aparece ni lo interpreta».
   */
  const pedidas = useMemo(
    () =>
      actividadesPedidas(
        // Lo escrito en el chat también cuenta: «queremos multiaventura» dicho
        // en una respuesta no llegaba al programa (Oravia, 05/11/2026).
        [...mensajes, ...respuestasLibres.map((r) => r.texto), entendido?.requirementsText ?? ""].join("\n"),
        Number((entendido?.dateFrom ?? "").slice(0, 4)) || null,
      ),
    [mensajes, respuestasLibres, entendido?.requirementsText, entendido?.dateFrom],
  );

  // Lo pedido que tiene UNA actividad clara en el catálogo se añade solo, con
  // su día y su entrada. Lo que tiene varias se enseña para elegir.
  useEffect(() => {
    if (!actividadesElegibles.length || !pedidas.length || pedidasHechas.includes("*")) return;
    const catalogo = actividadesElegibles.map((m) => m.activity);
    const hechas = [...pedidasHechas];
    const anadir: string[] = [];
    const fechas = { ...fechasDeVisita };
    const mods = { ...modalidades };
    for (const p of pedidas) {
      if (hechas.includes(p.clave)) continue;
      const candidatas = candidatasDe(p, catalogo);
      if (candidatas.length !== 1) continue;
      const id = candidatas[0].id;
      hechas.push(p.clave);
      if (p.fecha && !fechas[id]) fechas[id] = p.fecha;
      if (p.modalidad && !mods[id]) mods[id] = p.modalidad;
      if (!programaBase.includes(id) && !anadir.includes(id)) anadir.push(id);
    }
    if (hechas.length === pedidasHechas.length) return;
    setPedidasHechas(hechas);
    setFechasDeVisita(fechas);
    setModalidades(mods);
    if (anadir.length) setProgramaBase((actuales) => [...actuales, ...anadir.filter((id) => !actuales.includes(id))]);
    // Solo cuando llega el catálogo o cambia lo pedido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actividadesElegibles, pedidas]);

  function alternarBase(id: string) {
    const yaEstaba = programaBase.includes(id);
    setProgramaBase((actuales) =>
      actuales.includes(id) ? actuales.filter((x) => x !== id) : [...actuales, id],
    );
    if (!yaEstaba && !lineas[id]) {
      const item = actividadesElegibles.find((m) => m.activity.id === id);
      if (item && !item.precioAFijar) {
        const esbozo = esbozoDe(item);
        esbozosRef.current[id] = JSON.stringify(esbozo);
        if (esbozo.length) setLineas((actuales) => ({ ...actuales, [id]: esbozo }));
      }
    }
  }

  /** Marca o desmarca una actividad en UNA opción concreta (la matriz). */
  function alternarEnOpcion(actividadId: string, opcion: number) {
    const puesta = actividadesDe(opcion).includes(actividadId);
    const enBase = programaBase.includes(actividadId);
    setExcepciones((actuales) => {
      const actual = actuales[opcion] ?? { fuera: [], dentro: [] };
      let { fuera, dentro } = { fuera: [...actual.fuera], dentro: [...actual.dentro] };
      if (puesta) {
        if (enBase) fuera = [...fuera, actividadId];
        else dentro = dentro.filter((x) => x !== actividadId);
      } else {
        if (enBase) fuera = fuera.filter((x) => x !== actividadId);
        else dentro = [...dentro, actividadId];
      }
      return { ...actuales, [opcion]: { fuera, dentro } };
    });
  }

  /**
   * Prepara la propuesta SIN enviarla: crea el cliente, guarda la solicitud,
   * monta las opciones, crea el trato en Zoho y genera el documento. Deja la
   * entrega en borrador para poder revisarla antes de que salga.
   */
  /**
   * Rehacer el documento sin salir de la pantalla de revisión.
   *
   * Es la misma preparación, así que reaprovecha la entrega en borrador: se
   * conservan la referencia y el enlace público, y el PDF se regenera con lo
   * que hay ahora. No crea una segunda entrega ni un segundo trato.
   *
   * Solo se marca aparte para que el botón de enviar no diga «Enviando…»
   * mientras esto ocurre.
   */
  async function generarDocumento() {
    if (enviada) return;
    // La pestaña se abre YA, en el clic: generar tarda, y el navegador bloquea las ventanas
    // que se abren después de esperar. Cuando el documento está, se carga en ella.
    const ventana = window.open("", "_blank");
    setRehaciendo(true);
    setAviso("");
    try {
      const lista = await prepararParaRevisar();
      if (!lista) {
        ventana?.close();
        return;
      }
      await abrirProposalPdf(lista.id, ventana);
      setAviso("Documento generado con lo que hay ahora. Puedes volver a generarlo hasta que lo envíes.");
    } catch (err) {
      ventana?.close();
      setError(mensajeDeError(err, "No se pudo abrir el documento."));
    } finally {
      setRehaciendo(false);
    }
  }

  async function prepararParaRevisar(): Promise<Awaited<ReturnType<typeof prepareProposalDeliveryApi>> | null> {
    if (!parseResult || !entendido) {
      // Nunca en silencio: el panel de revisión se quedaría abierto y vacío.
      setError("Falta la lectura de la petición para preparar el documento. Vuelve a la solicitud y pulsa «Revisar y enviar» de nuevo.");
      setRevisando(false);
      return null;
    }
    setError("");
    const validacion = validateTripRequest({
      clientType: form.clientType,
      email: form.email,
      firstName: form.firstName,
      lastName: form.lastName,
      normalized: entendido,
    });
    const errores = validacion.issues.filter((i) => i.severity === "error");
    if (errores.length) {
      setError(errores.map((i) => i.message).join(" "));
      setRevisando(false);
      return null;
    }

    setOcupado("enviando");
    try {
      // Los cinco pasos son reintentables: ninguno se salta, todos reescriben lo
      // que ya crearon. Saltárselos parecía más rápido, pero dejaba fuera las
      // correcciones hechas entre el fallo y el reintento, y no sobrevivía a una
      // recarga del navegador, que es cuando de verdad se duplicaba todo.
      const cliente = await upsertClientFromRequest(form);

      const candidatas = await findCandidateOpportunities(cliente, entendido);
      setPrevias(candidatas);

      // `entendido` y no `parseResult`: lo segundo es la primera lectura del
      // mensaje y no recoge ni las correcciones a mano ni lo contestado en el
      // chat. Guardando aquello, el documento salía «para 0 alumnos».
      const guardada = await saveNormalizedTripRequest(
        cliente.id,
        form,
        parseResult,
        entendido,
        solicitudId,
        // Lo elegido aquí manda sobre el departamento del usuario: un ADMIN no
        // tiene ninguno, y de este mismo dato salen el campo del CRM y el buzón
        // desde el que se envía.
        departamento || null,
        rehaceEntrega,
      );
      setSolicitudId(guardada.id);

      const actividadesPorOpcion: Record<number, string[]> = {};
      elegidos.forEach((_, indice) => {
        actividadesPorOpcion[indice + 1] = actividadesDe(indice + 1);
      });
      // Solo actividades: el programa entero, en la opción 1 sin hotel.
      if (elegidos.length === 0) actividadesPorOpcion[1] = [...programaBase];

      const nueva = await buildProposal({
        tripRequestId: guardada.id,
        normalized: entendido,
        accommodationMatches: hotelesVista?.matches ?? [],
        // Con el precio ya resuelto: las que el catálogo no tarifa llevan el
        // que puso quien cotiza. Mandando `matches` a secas, «Arbitraje» ni
        // llegaba, y si llegara entraría valiendo cero.
        activityMatches: actividadesElegibles.map(
          (item) => matchActividad(item.activity.id) ?? item,
        ),
        builderState: {
          selectedAccommodationIds: elegidos,
          activitiesByOption: actividadesPorOpcion,
          activityLines: Object.fromEntries(
            Object.entries(lineas).map(([id, ls]) => [
              id,
              lineasConDescuento(
                lineasConSuplemento(
                  lineasConComision(
                    ls.filter((l) => l.cantidad > 0),
                    (() => {
                      const item = actividadesElegibles.find((a) => a.activity.id === id);
                      return item ? comisionDe(id, item) : null;
                    })(),
                  ),
                  suplementosB2C[id],
                ),
                descuentos[id],
                entendido?.participants ?? 0,
              ),
            ]),
          ),
          selectedActivityIds: programaBase,
          composicion,
          notas,
          alumnosPorTarifa,
          acompanantesPorHotel,
          canal,
          tope,
          requisitos,
          descuentos,
          suplementosB2C,
          comisionesCliente,
          preciosFijados,
          lineasSinDescuento: lineas,
          fechasDeVisita,
          modalidades,
        },
      });
      setPropuesta(nueva);

      const payload = prepareNewOpportunityPayload({
        client: cliente,
        request: entendido,
        proposal: nueva,
        opportunityName: form.opportunityName,
      });
      // El trato del CRM NO se crea aquí: se crea al enviar. Ruth, 26/10/2026:
      // «debería crearse solo lo que se envíe; lo que no se envía, NO». Aquí
      // solo se mandan sus datos, que el servidor guarda con la propuesta. El
      // servidor también guarda en la ficha del cliente lo que Zoho resuelva.
      logCrmSyncAttempt(payload);
      const preparada = await prepareProposalDeliveryApi(nueva.id, {
        recipientEmail: form.email,
        recipientName: [form.firstName, form.lastName].filter(Boolean).join(" "),
        crmPayload: {
          contact: payload.contact,
          account: payload.account,
          opportunity: payload.opportunity,
          proposalOptions: payload.activities,
        },
      });
      setEntrega(preparada);
      setAviso("");
      return preparada;
    } catch (err) {
      setError(mensajeDeError(err, "No se pudo preparar la propuesta."));
      setRevisando(false);
      return null;
    } finally {
      setOcupado("");
    }
  }

  /** Ya revisada: esto es lo único que la pone en el buzón del colegio. */
  async function enviarAhora() {
    if (!entrega) return;
    setError("");
    setOcupado("enviando");
    try {
      const enviada = await sendProposalDeliveryApi(entrega.id);
      setEntrega(enviada);
      setEnviada(true);
      // El trato nace al enviar: es aquí cuando se sabe.
      setDealId(enviada.crmDealId ?? null);

      // La propuesta ya salió: esto deja de ser trabajo a medias. El servidor
      // cierra su borrador al enviar; aquí se quita de la pantalla y del
      // navegador para que el aviso de «tienes una solicitud a medias» no siga
      // ofreciendo continuar algo que ya está hecho.
      borrarBorrador();
      setRecuperable(null);
      setBorradorId(null);
      void recargarBorradores();
      setRevisando(false);
      borrarBorrador();
      // «Preparada» NO es «enviada»: en local no hay clave de buzón y el
      // colegio no recibe nada. Darlo por enviado es lo que hace que alguien
      // se quede esperando una respuesta que nunca iba a llegar.
      setResultadoEnvio({
        estado: enviada.simulated ? "preparada" : "enviada",
        motivo: enviada.simulated ? "falta la clave del buzón del departamento" : null,
      });
    } catch (err) {
      const motivo = mensajeDeError(err, "No se pudo enviar la propuesta.");
      setError(motivo);
      setResultadoEnvio({ estado: "fallo", motivo });
    } finally {
      setOcupado("");
    }
  }

  /** Abrir el documento tal cual lo recibirá el colegio. */
  async function verDocumento() {
    if (!entrega) return;
    try {
      await abrirProposalPdf(entrega.id);
    } catch (err) {
      setError(mensajeDeError(err, "No se pudo abrir el documento."));
    }
  }

  /** Lo siguiente que hay que hacer, dicho en una frase. */
  function siguientePaso(): string {
    if (!entendido) return "Pega el mensaje del cliente en La petición y pulsa enviar.";
    if (pregunta) return `Contesta en La petición: ${pregunta.pregunta}`;
    if (!soloActividades) {
      if (!hoteles) return "Contesta lo que falte en La petición y buscaré los hoteles.";
      if (hoteles.matches.length === 0) return "No hay hoteles para esas fechas: revisa el destino o las fechas, o cotiza solo actividades.";
      if (elegidos.length === 0) return `Elige hasta ${MAX_OPCIONES} hoteles (cada uno será una opción), o solo las actividades si no lleva alojamiento.`;
    }
    if (!peticionValidada) return "Revisa «Lo que hemos entendido» y confírmalo antes de enviar.";
    if (programaBase.length === 0) return "Elige las actividades del programa, o envía solo con alojamiento.";
    if (!form.email.trim() || !form.firstName.trim() || !form.lastName.trim()) {
      return "Rellena el correo y el nombre de contacto del centro para poder enviar.";
    }
    if (!contactoConfirmado) return "Confirma «Centro y contacto» en «Lo que hemos entendido» antes de enviar.";
    return "Todo listo: pulsa Revisar y enviar para ver antes lo que saldrá.";
  }

  // ── Pintado ─────────────────────────────────────────────────────────────────

  // ── Avisos antes de enviar (reunión con Oravia, 05/11/2026) ──────────────────
  // Lo elegido a medias: una actividad con varias tarifas que se quedó con la
  // primera, sin el día de PortAventura, fuera de temporada, sin precio… La
  // lógica vive en `domain/avisosAntesDeEnviar.ts`; aquí solo se resume lo elegido.
  const periodosDelViajeDistintos = new Set(
    periodosPorDia(entendido?.dateFrom, entendido?.dateTo)
      .map((d) => d.periodo)
      .filter(Boolean),
  ).size;
  const actividadesParaRevisar: ActividadParaRevisar[] = (soloActividades
    ? programaBase
    : [...new Set(elegidos.flatMap((_, indice) => actividadesDe(indice + 1)))]
  ).flatMap((id) => {
    const item = actividadesElegibles.find((m) => m.activity.id === id);
    if (!item) return [];
    const puesta = matchActividad(id);
    const todasLasTarifas = [item.rate, ...(item.alternativas ?? [])];
    const entradas = lineas[id] ?? [];
    const hayEsbozo = !item.precioAFijar && esbozosRef.current[id] !== undefined;
    return [
      {
        id,
        nombre: item.activity.activityName,
        enOpciones: soloActividades ? [] : elegidos.flatMap((_, i) => (actividadesDe(i + 1).includes(id) ? [i + 1] : [])),
        sinPrecio: !puesta?.rate.salePvpAmount,
        tarifas: todasLasTarifas.length,
        tarifaQueSale:
          entradas.some((l) => l.cantidad > 0)
            ? resumenDeLineas(puesta?.lineas ?? entradas)
            : `${item.rate.ageLabel ? `Tarifa: ${item.rate.ageLabel}` : "Tarifa única"} · ${textoDeLaUnidad(item.rate)}`,
        // Lo que hay son las entradas que propuso el sistema: nadie las tocó.
        sinTocar: hayEsbozo && esbozosRef.current[id] === JSON.stringify(entradas),
        necesitaDia: /per[ií]odo/i.test(todasLasTarifas.map((r) => r.ageLabel).join(" ")) && periodosDelViajeDistintos > 1,
        tieneDia: Boolean(fechasDeVisita[id]),
        fueraDeTemporada: Boolean(item.fueraDeTemporada),
        sinEntradas: entradas.length > 0 && !entradas.some((l) => l.cantidad > 0),
      },
    ];
  });
  const avisosDeEnvio = avisosAntesDeEnviar({
    alumnos: entendido?.participants ?? 0,
    opciones: soloActividades ? 0 : elegidos.length,
    soloActividades,
    actividades: actividadesParaRevisar,
  });
  const huellaDeAvisos = avisosDeEnvio.map((a) => a.id).join("|");
  const envioPosible = sePuedeEnviar(avisosDeEnvio, avisosRevisados === huellaDeAvisos && huellaDeAvisos !== "");

  const titulo = form.opportunityName?.trim() || entendido?.destinationText || "Nueva solicitud";

  return (
    <div className="cv">
      {/* Franja de marca: ancla la pantalla a la casa y separa el trabajo del
          resto de la consola. Sin ella todo quedaba blanco sobre gris. */}
      <div className="cv__rail" aria-hidden="true">
        <img className="cv__raillogo" src={isotipoBlanco} alt="" width={26} height={26} />
        <span className="cv__railtxt">Nueva solicitud</span>
      </div>

      <div className="cv__main">
      <header className="cv__top">
        <div>
          <p className="cv__crumb">Oportunidades · nueva solicitud</p>
          <h1 className="cv__title">{titulo}</h1>
        </div>
        <div className="cv__actions">
          <button type="button" className="cv__ghost" onClick={onExit}>
            Salir
          </button>
          <button
            type="button"
            className={puedeRevisar ? "cv__send" : "cv__send cv__send--off"}
            onClick={() => {
              // Se prepara siempre, no solo la primera vez: el paso es
              // reintentable y así lo que se revisa es lo elegido AHORA. Antes,
              // volver atrás y cambiar de hotel dejaba en pantalla el documento
              // anterior.
              setRevisando(true);
              void prepararParaRevisar();
            }}
            disabled={!puedeRevisar || ocupado !== ""}
          >
            {enviada ? "Enviada" : "Revisar y enviar"}
          </button>
        </div>
      </header>

      {recuperable ? (
        <div className="cv__resume" role="status">
          <span>
            Tienes una solicitud a medias de {haceCuanto(recuperable.guardadoEn)}
            {recuperable.entendido?.destinationText ? ` · ${recuperable.entendido.destinationText}` : ""}.
          </span>
          <span className="cv__resumeacc">
            <button type="button" className="cv__ghost cv__ghost--sm" onClick={descartarBorrador}>
              Descartar
            </button>
            <button type="button" className="cv__primary cv__primary--sm" onClick={recuperar}>
              Seguir con ella
            </button>
          </span>
        </div>
      ) : null}

      {/* Los borradores del servidor. Antes solo había UNO y vivía en este
          navegador: empezar otra solicitud pisaba la anterior y nadie podía
          continuar la de un compañero. Puntos 4 y 5 de Ruth. */}
      {/* La que tienes abierta AHORA no se lista: ya la estás viendo, y salía
          repetida debajo del aviso de «tienes una solicitud a medias». */}
      {otrosBorradores.length > 0 && !entendido && mensajes.length === 0 ? (
        <div className="cv__drafts">
          <p className="cv__draftsh">
            Solicitudes a medias · {otrosBorradores.length}
            <span>Tuyas y de tu departamento. Se pueden continuar.</span>
          </p>
          <ul>
            {otrosBorradores.slice(0, 8).map((d) => (
              <li key={d.id}>
                <button type="button" className="cv__draft" onClick={() => void continuarBorrador(d.id)}>
                  <span className="cv__draftt">{d.title}</span>
                  <span className="cv__draftm">
                    {/* Por dónde se quedó. Dos intentos del mismo colegio —uno
                        enviado y otro abandonado— daban dos líneas idénticas, y
                        la pregunta «¿por qué me sigue apareciendo una pendiente
                        si ya la envié?» no tenía respuesta en la pantalla. */}
                    {d.avance ? <b>{d.avance}</b> : null}
                    {d.avance ? " · " : ""}
                    {haceCuanto(d.updatedAt)}
                    {/* «Alguien» solo si de verdad es otra persona. Cada
                        autoguardado deja la reserva puesta, así que sin
                        comparar con quien mira la pantalla, tus propios
                        borradores decían que los tenía abierta alguien. */}
                    {d.lockedByUserId && d.lockedByUserId !== currentUserId
                      ? " · alguien la tiene abierta"
                      : ""}
                  </span>
                </button>
                <button
                  type="button"
                  className="cv__draftx"
                  onClick={() => void descartarDelServidor(d.id)}
                  title={`Descartar «${d.title}»`}
                  aria-label={`Descartar «${d.title}»`}
                >
                  Descartar
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <nav className="cv__track" aria-label="Avance de la solicitud">
        {hitos.map((hito, indice) => (
          <div key={hito.id} className="cv__hitowrap">
            {indice > 0 ? <span className="cv__arrow" aria-hidden="true" /> : null}
            <div className="cv__hito" data-estado={hito.estado}>
              <span className="cv__hitoico">{hito.estado === "hecho" ? "✓" : hito.id}</span>
              <span className="cv__hitotxt">
                <span className="cv__hitot">{hito.titulo}</span>
                <span className="cv__hitos">{hito.detalle}</span>
              </span>
            </div>
          </div>
        ))}
      </nav>

      {error ? (
        <div className="cv__alert alert alert--error" role="alert">
          {error}
        </div>
      ) : null}
      {aviso ? (
        <div className="cv__alert alert alert--warning" role="status">
          {aviso}
        </div>
      ) : null}

      <div className="cv__panes">
        {/* ── La petición ── */}
        <section className="cv__left" aria-label="La petición">
          <div className="cv__card">
            <div className="cv__cardh">
              <span className="cv__lbl">La petición</span>
              <span className="cv__note">
                {mensajes.length} mensaje{mensajes.length === 1 ? "" : "s"}
                {conversacion.length > 0 ? ` · ${conversacion.length} contestadas` : ""}
              </span>
            </div>
            <div className="cv__cardb">
              {/* El hilo: lo único que se desplaza. La tarjeta tiene altura
                  fija y el compositor se queda abajo, como en cualquier chat.
                  Antes crecía la tarjeta y se desplazaba la página entera, así
                  que con seis turnos el sitio donde escribir se iba fuera de
                  la pantalla. */}
              <div className="cv__hilo" ref={hiloRef}>
              {mensajes.length === 0 ? (
                <p className="cv__empty">Pega abajo el correo o el WhatsApp del colegio.</p>
              ) : (
                mensajes.map((mensaje, indice) => (
                  <p className="cv__bubble" key={indice}>
                    {mensaje}
                  </p>
                ))
              )}

              {/* El hilo: lo que la app ha ido preguntando y lo contestado.
                  Antes esto era una lista de campos vacíos con el rótulo «faltan
                  datos». Un campo vacío no dice qué escribir ni por qué hace
                  falta; una pregunta sí. */}
              {conversacion.map((turno, indice) => (
                <Fragment key={indice}>
                  <p className="cv__bubble cv__bubble--app">{turno.pregunta}</p>
                  {/* Sin respuesta cuando la app solo avisa de algo: «no he
                      entendido esa fecha». Pintar una burbuja vacia debajo
                      pareceria que se contesto y no se ve. */}
                  {turno.respuesta ? (
                    <p className="cv__bubble cv__bubble--yo">{turno.respuesta}</p>
                  ) : null}
                </Fragment>
              ))}

              {pregunta ? (
                <div className={pregunta.bloquea ? "cv__preg cv__preg--stop" : "cv__preg"}>
                  <p className="cv__pregt">{pregunta.pregunta}</p>
                  {/* El porqué va con la pregunta. «¿Qué régimen?» es un
                      trámite; «¿qué régimen? es lo que más mueve el precio» es
                      una razón para pararse a contestar. */}
                  <p className="cv__pregp">{pregunta.porque}</p>
                  <RespuestaAlHueco hueco={pregunta} onContestar={contestar} />
                </div>
              ) : entendido ? (
                <div className="cv__listo">
                  <p className="cv__listot">Ya tengo lo necesario para recomendar.</p>
                  <p className="cv__listop">
                    {seIgnora.length === 0
                      ? "Y sé todo lo que pidieron: la lista de la derecha ya está comprobada contra cada punto."
                      : `Sigo sin saber ${seIgnora.join(", ")}. Los alojamientos salen igual, pero esos puntos no se comprueban.`}
                  </p>
                </div>
              ) : null}

              </div>

              <div className="cv__pie">
              <textarea
                ref={compositorRef}
                className="cv__composer"
                value={borrador}
                onChange={(evento) => setBorrador(evento.target.value)}
                placeholder={textoDeAyuda(pregunta, mensajes.length)}
                rows={4}
                onKeyDown={(evento) => {
                  // Enter envía; Mayús+Enter parte la línea, como en cualquier
                  // chat. Pegar un correo de ocho líneas tiene que seguir
                  // siendo posible.
                  if (evento.key === "Enter" && !evento.shiftKey) {
                    evento.preventDefault();
                    void enviarDelCompositor();
                  }
                }}
              />
              <div className="cv__composerrow">
                <span className="cv__pista">
                  {pregunta
                    ? "Escribe la respuesta y pulsa Enter"
                    : "Pega aquí lo que te vaya llegando del colegio"}
                </span>
                <button
                  type="button"
                  className="cv__enviar"
                  onClick={enviarDelCompositor}
                  disabled={!borrador.trim() || ocupado !== ""}
                  aria-label={pregunta ? "Contestar" : "Enviar el mensaje y leerlo"}
                  title={pregunta ? "Contestar" : "Enviar el mensaje y leerlo"}
                >
                  {ocupado === "leyendo" ? (
                    <span className="cv__enviando" aria-hidden="true" />
                  ) : (
                    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                      <path
                        d="M3.4 20.4 21 12 3.4 3.6 3.4 10.2 15.6 12 3.4 13.8Z"
                        fill="currentColor"
                      />
                    </svg>
                  )}
                </button>
              </div>
              </div>
            </div>
          </div>

          {/* Aquí vivían «Lo que pide el centro», el aviso de solicitudes
              previas y «Lo que hemos entendido» con sus catorce campos, y
              después la barra de revisión. Todo eso está ahora en la ventana y
              en la columna de la derecha: aquí solo hay chat, con altura fija
              y su propio desplazamiento. */}
        </section>

        {/* ── Las opciones ── */}
        <section className="cv__right" aria-label="Las opciones">
          {/* Las opciones no se enseñan hasta que alguien ha leído y confirmado
              lo que se entendió. Enseñarlas antes invita a elegir tres hoteles
              sobre un destino que la app dedujo y nadie miró; y con el podio
              delante, nadie vuelve atrás a revisar nada.

              La búsqueda sí corre por detrás: al confirmar, la lista ya está.
              Lo que se retiene es el enseñarla, no el trabajo. */}
          {!peticionValidada ? (
            <div className="cv__puerta">
              <p className="cv__puertat">
                {!entendido
                  ? "Aquí aparecerán los alojamientos y las actividades."
                  : !hayLoMinimo
                    ? "Primero, lo mínimo para poder buscar"
                    : "Falta un paso: confirmar lo que hemos entendido"}
              </p>
              <p className="cv__puertap">
                {!entendido
                  ? "Pega el mensaje del colegio en La petición y pulsa enviar."
                  : !hayLoMinimo
                    ? pregunta
                      ? `Contesta en el chat: ${pregunta.pregunta}`
                      : "Contesta lo que falte en el chat."
                    : "Léelo y confírmalo. Con eso se busca, y con eso se cotiza."}
                {/* Que el contacto ya exista cambia lo que hay que revisar, así
                    que se dice antes de abrir la ventana, no dentro. */}
                {hayLoMinimo && contactoCrm ? (
                  <b>
                    {contactoCrm.deals.length
                      ? ` Ojo: ya está en el CRM, con ${contactoCrm.deals.length} oportunidad(es) abiertas.`
                      : " Este contacto ya está en el CRM."}
                  </b>
                ) : null}
              </p>
              {hayLoMinimo && entendido ? (
                <button
                  type="button"
                  className="cv__primary"
                  onClick={() => setRevisandoPeticion(true)}
                >
                  Lo que hemos entendido
                </button>
              ) : null}
              {hayLoMinimo && hoteles ? (
                <p className="cv__puertan">
                  {hoteles.matches.length} alojamientos encontrados, listos para cuando confirmes.
                </p>
              ) : null}
            </div>
          ) : (
            <>
          <div className="cv__revisado">
            <span>
              <b>Revisado por ti.</b> Si cambia algo de la petición, habrá que volver a confirmarlo.
            </span>
            <button
              type="button"
              className="cv__ghost cv__ghost--sm"
              onClick={() => setRevisandoPeticion(true)}
            >
              Lo que hemos entendido
            </button>
          </div>

          {/* Las notas que lee el cliente: horarios de entrenamiento, condiciones
              de pago, lo que se ha hablado (reunión con Oravia, 05/11/2026). Van
              en el PDF y en la página del enlace, así que se escribe como se le
              diría a él. Es opcional. */}
          <label className="cv__field cv__field--ancho cv__notas">
            <span>Notas para el cliente (opcional)</span>
            <textarea
              rows={2}
              maxLength={MAX_NOTAS}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Horarios de entrenamiento, condiciones de pago, lo que se ha hablado con el cliente…"
            />
            <small>Salen tal cual en el PDF y en la página del enlace.</small>
          </label>

          {hoteles ? (
            <>
              {/* Dos pestañas, alojamientos y actividades. Antes iba todo en una
                  sola columna con mucho desplazamiento, y quien cotiza no tenía
                  forma de ver de un vistazo si se había dejado algo sin asignar.
                  Cada pestaña lleva su cuenta al lado. */}
              <div className="cv__tabs" role="tablist" aria-label="Qué se está eligiendo">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selec === "alojamientos"}
                  className={selec === "alojamientos" ? "is-on" : ""}
                  onClick={() => setSelec("alojamientos")}
                >
                  Alojamientos
                  <b>{elegidos.length} de {MAX_OPCIONES}</b>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={selec === "actividades"}
                  className={selec === "actividades" ? "is-on" : ""}
                  onClick={() => setSelec("actividades")}
                >
                  Actividades
                  <b>
                    {programaBase.length === 0
                      ? "ninguna"
                      : `${programaBase.length} ${programaBase.length === 1 ? "elegida" : "elegidas"}`}
                  </b>
                </button>
              </div>

              {selec === "alojamientos" ? (
                <p className="cv__elegidos" aria-live="polite">
                  {elegidos.length === 0 ? (
                    <span className="cv__elegidos-vacio">Ningún alojamiento elegido todavía.</span>
                  ) : (
                    <>
                      <span className="cv__lbl">Elegidos</span>
                      {elegidos.map((id, i) => (
                        <span key={id} className="cv__elegido">
                          <b>{i + 1}</b> {matchHotel(id)?.accommodation.accommodationName ?? nombresDeHotelRef.current.get(id) ?? "Alojamiento"}
                          <button type="button" aria-label="Quitar de la selección" title="Quitar de la selección" onClick={() => alternarHotel(id)}>
                            ×
                          </button>
                        </span>
                      ))}
                    </>
                  )}
                </p>
              ) : null}
              {selec === "alojamientos" ? (
                <div className="cv__opsh">
                  <span className="cv__lbl">
                    {hotelesPorDestino.deCerca.length > 0 && !verDeCerca
                      ? `${hotelesPorDestino.delDestino.length} en ${entendido?.destinationText?.trim() || "el destino"}`
                      : `${hoteles.matches.length} con tarifa`}{" "}
                    · elige hasta {MAX_OPCIONES}
                  </span>
                  {hotelesPorDestino.deCerca.length > 0 ? (
                    <button
                      type="button"
                      className="cv__ghost cv__ghost--sm"
                      aria-pressed={verDeCerca}
                      onClick={() => setVerDeCerca((v) => !v)}
                    >
                      {verDeCerca
                        ? `Solo ${entendido?.destinationText?.trim() || "el destino"}`
                        : `Ver también los de cerca (${hotelesPorDestino.deCerca.length})`}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="cv__ghost cv__ghost--sm ah__abrir"
                    aria-expanded={altaAdHoc === "hotel"}
                    onClick={() => setAltaAdHoc((a) => (a === "hotel" ? null : "hotel"))}
                  >
                    + Fuera del catálogo
                  </button>
                  {vista === "lista" ? (
                    <div className={buscadorHotelesAbierto ? "cv__buscar is-open" : "cv__buscar"}>
                      <span className="cv__buscar-pill">
                        <input
                          ref={campoBusquedaHoteles}
                          type="search"
                          value={busquedaHoteles}
                          onChange={(e) => setBusquedaHoteles(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              setBusquedaHoteles("");
                              setBuscadorHotelesAbierto(false);
                            }
                          }}
                          placeholder="Buscar alojamiento o proveedor…"
                          aria-label="Buscar alojamiento"
                          autoComplete="off"
                          tabIndex={buscadorHotelesAbierto ? 0 : -1}
                        />
                        {busquedaHoteles.trim() ? (
                          <span className="cv__buscar-n">
                            {hoteles.matches.filter((m) => coincideHotel(m, busquedaHoteles)).length} de{" "}
                            {hoteles.matches.length}
                          </span>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        className="cv__lupa"
                        aria-label={buscadorHotelesAbierto ? "Cerrar el buscador" : "Buscar alojamiento"}
                        aria-expanded={buscadorHotelesAbierto}
                        onClick={() => {
                          const abrir = !buscadorHotelesAbierto;
                          setBuscadorHotelesAbierto(abrir);
                          if (abrir) window.setTimeout(() => campoBusquedaHoteles.current?.focus(), 30);
                          else setBusquedaHoteles("");
                        }}
                      >
                        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                          <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
                          <line x1="15.5" y1="15.5" x2="21" y2="21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                  ) : null}
                  <div className="cv__seg" role="tablist" aria-label="Vista">
                    <button type="button" className={vista === "lista" ? "is-on" : ""} onClick={() => setVista("lista")}>
                      Lista
                    </button>
                    <button
                      type="button"
                      className={vista === "comparar" ? "is-on" : ""}
                      onClick={() => setVista("comparar")}
                      disabled={elegidos.length === 0}
                    >
                      Comparar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="cv__opsh">
                  <span className="cv__lbl">
                    {(actividades?.matches.length ?? 0)} disponibles · van en todas las opciones
                  </span>
                  <button
                    type="button"
                    className="cv__ghost cv__ghost--sm ah__abrir"
                    aria-expanded={altaAdHoc === "actividad"}
                    onClick={() => setAltaAdHoc((a) => (a === "actividad" ? null : "actividad"))}
                  >
                    + Fuera del catálogo
                  </button>
                  {(actividades?.matches.length ?? 0) > 1 ? (
                    <label className="pm-sort cv__orden">
                      Ordenar por
                      <select
                        value={ordenActividades}
                        onChange={(e) => setOrdenActividades(e.target.value as OrdenDeActividades)}
                        aria-label="Ordenar las actividades por"
                      >
                        {ORDENES_DE_ACTIVIDADES.map((o) => (
                          <option key={o.valor} value={o.valor}>
                            {o.rotulo}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  {(actividades?.matches.length ?? 0) > 0 ? (
                    <div className={buscadorAbierto ? "cv__buscar is-open" : "cv__buscar"}>
                      <span className="cv__buscar-pill">
                        <input
                          ref={campoBusqueda}
                          type="search"
                          value={busquedaActividades}
                          onChange={(e) => setBusquedaActividades(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              setBusquedaActividades("");
                              setBuscadorAbierto(false);
                            }
                          }}
                          placeholder="Buscar actividad o proveedor…"
                          aria-label="Buscar actividad"
                          autoComplete="off"
                          tabIndex={buscadorAbierto ? 0 : -1}
                        />
                        {busquedaActividades.trim() ? (
                          <span className="cv__buscar-n">
                            {actividades!.matches.filter((m) => coincideActividad(m, busquedaActividades)).length} de{" "}
                            {actividades!.matches.length}
                          </span>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        className="cv__lupa"
                        aria-label={buscadorAbierto ? "Cerrar el buscador" : "Buscar actividad"}
                        aria-expanded={buscadorAbierto}
                        onClick={() => {
                          const abrir = !buscadorAbierto;
                          setBuscadorAbierto(abrir);
                          if (abrir) window.setTimeout(() => campoBusqueda.current?.focus(), 30);
                          else setBusquedaActividades("");
                        }}
                      >
                        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                          <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
                          <line x1="15.5" y1="15.5" x2="21" y2="21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                  ) : null}
                </div>
              )}

              {selec === "alojamientos" && altaAdHoc === "hotel" ? (
                <AltaAdHoc
                  tipo="hotel"
                  contexto={contextoDeCotizacion()}
                  departamento={departamento}
                  onAnadir={anadirHotelAdHoc}
                  onCerrar={() => setAltaAdHoc(null)}
                />
              ) : null}
              {selec === "actividades" && altaAdHoc === "actividad" ? (
                <AltaAdHoc
                  tipo="actividad"
                  contexto={contextoDeCotizacion()}
                  departamento={departamento}
                  onAnadir={anadirActividadAdHoc}
                  onCerrar={() => setAltaAdHoc(null)}
                />
              ) : null}
              <ListaAdHoc
                elementos={
                  selec === "alojamientos"
                    ? hotelesAdHoc.map((h) => ({
                        id: h.id,
                        nombre: h.nombre,
                        detalle: `${h.regimen} · ${h.precioAlumno.toLocaleString("es-ES")} € alumno/noche${h.precioProfesor ? ` · ${h.precioProfesor.toLocaleString("es-ES")} € profesor/noche` : ""}${h.costeAlumno ? ` · coste ${h.costeAlumno.toLocaleString("es-ES")} € (+${(h.margen ?? 0).toLocaleString("es-ES")} %)` : ""}`,
                        cotizacionId: h.cotizacionId,
                        documento: h.documento,
                      }))
                    : actividadesAdHoc.map((a) => ({
                        id: a.id,
                        nombre: a.nombre,
                        detalle: `${a.proveedor ? `${a.proveedor} · ` : ""}${a.precioPorAlumno.toLocaleString("es-ES")} € por alumno${a.coste ? ` · coste ${a.coste.toLocaleString("es-ES")} € (+${(a.margen ?? 0).toLocaleString("es-ES")} %)` : ""}`,
                        cotizacionId: a.cotizacionId,
                        documento: a.documento,
                      }))
                }
                onQuitar={quitarAdHoc}
              />
            </>
          ) : null}

          {selec === "alojamientos" && hoteles && hoteles.matches.length > 0 ? (
            <PanelEstancia
              composicion={composicion}
              onCambiar={setComposicion}
              fechaEntrada={entendido?.dateFrom ?? ""}
              noches={noches}
              profesores={entendido?.teachers ?? 0}
              regimenPedido={entendido?.regimeRequested ?? ""}
            />
          ) : null}

          {selec === "alojamientos" ? (
            !hoteles ? (
            <div className="cv__slot">
              {ocupado === "buscando"
                ? "Buscando hoteles con tarifa para esas fechas…"
                : "Aquí aparecerán los hoteles en cuanto leamos la petición."}
            </div>
          ) : hoteles.matches.length === 0 ? (
            <div className="cv__slot">
              {entendido
                ? porQueNoHayHoteles(entendido, hoteles)
                : "No hay hoteles con tarifa para esas fechas."}
            </div>
          ) : vista === "lista" && busquedaHoteles.trim() &&
            !(hotelesVista?.matches ?? hoteles.matches).some((m) => coincideHotel(m, busquedaHoteles)) ? (
            <div className="cv__slot">
              Ningún alojamiento con tarifa para esta petición coincide con «{busquedaHoteles.trim()}».
            </div>
          ) : vista === "lista" ? (
            <ListaOpciones
              hoteles={hotelesALaVista}
              elegidos={elegidos}
              noches={noches}
              tope={tope}
              actividadesDe={actividadesDe}
              matchActividad={matchActividad}
              programaBase={programaBase}
              onAlternar={alternarHotel}
              alumnos={entendido?.participants ?? 0}
              profesores={entendido?.teachers ?? 0}
              desde={entendido?.dateFrom ?? ""}
              hasta={entendido?.dateTo ?? ""}
              destinoPedido={entendido?.destinationText ?? ""}
              detalle={detalle}
              onDetalle={(id) => setDetalle((actual) => (actual === id ? null : id))}
              alumnosPorTarifa={alumnosPorTarifa}
              onAsignarAlumnos={asignarAlumnos}
              acompanantesPorHotel={acompanantesPorHotel}
              onAcompanantes={cambiarAcompanantes}
              suplementosB2C={suplementosB2C}
              onSuplemento={ponerSuplemento}
            />
          ) : (
            <MatrizPrograma
              elegidos={elegidos}
              matchHotel={matchHotel}
              actividadesDisponibles={actividadesElegibles.map((a) => matchActividad(a.activity.id) ?? a)}
              programaBase={programaBase}
              actividadesDe={actividadesDe}
              noches={noches}
              onAlternarOpcion={alternarEnOpcion}
            />
          )
          ) : null}

          {selec === "actividades" && actividades ? (
            <div className="cv__card">
              {detalleActividad
                ? (() => {
                    const item = actividades.matches.find((m) => m.activity.id === detalleActividad);
                    return item ? (
                      <VentanaDeActividad
                        item={item}
                        alumnos={entendido?.participants ?? 0}
                        profesores={entendido?.teachers ?? 0}
                        edadGrupo={tramoDelGrupo(entendido?.ageRangeText, entendido?.averageAgeText)}
                        lineas={lineas[item.activity.id] ?? []}
                        contexto={contextoDelEsbozo(item)}
                        fechas={{ desde: entendido?.dateFrom ?? "", hasta: entendido?.dateTo ?? "" }}
                        diaVisita={fechasDeVisita[item.activity.id] ?? null}
                        onDia={(dia) =>
                          setFechasDeVisita((actuales) => {
                            const siguiente = { ...actuales };
                            if (dia) siguiente[item.activity.id] = dia;
                            else delete siguiente[item.activity.id];
                            return siguiente;
                          })
                        }
                        onCambiar={(nuevas) => {
                          setLineas((actuales) => ({ ...actuales, [item.activity.id]: nuevas }));
                          // Con líneas puestas, la actividad entra en el programa.
                          if (nuevas.some((l) => l.cantidad > 0) && !programaBase.includes(item.activity.id)) {
                            setProgramaBase((actuales) => [...actuales, item.activity.id]);
                          }
                        }}
                        onCerrar={() => setDetalleActividad(null)}
                      />
                    ) : null;
                  })()
                : null}
              <div className="cv__cardh">
                <span className="cv__lbl">El programa</span>
                <button
                  type="button"
                  className="cv__link"
                  onClick={() => { setSelec("alojamientos"); setVista("comparar"); }}
                  disabled={elegidos.length === 0}
                >
                  Personalizar por opción
                </button>
              </div>
              <PedidasDelMensaje
                pedidas={pedidas}
                catalogo={actividadesElegibles.map((m) => m.activity)}
                programa={programaBase}
                onBuscar={(texto) => {
                  setBusquedaActividades(texto);
                  setBuscadorAbierto(true);
                }}
              />
              {actividades.matches.length === 0 ? (
                <div className="cv__slot">{porQueNoHayActividades(entendido, actividades)}</div>
              ) : null}
              {actividades.warnings.some((w) => w.code === "activities_outside_destination") ? (
                <div className="cv__slot">
                  No hay actividades en el destino pedido: se muestran las de otras zonas, marcadas en cada una.
                </div>
              ) : null}
              {busquedaActividades.trim() &&
              actividades.matches.filter((m) => coincideActividad(m, busquedaActividades)).length === 0 ? (
                <div className="cv__slot">Ninguna actividad coincide con «{busquedaActividades.trim()}».</div>
              ) : null}
              <ul className="cv__acts">
                {ordenarActividades(
                  actividades.matches.filter((item) => coincideActividad(item, busquedaActividades)),
                  ordenActividades,
                ).map((item) => {
                  const puesta = programaBase.includes(item.activity.id);
                  return (
                    <li key={item.activity.id}>
                      <button
                        type="button"
                        className={puesta ? "cv__act is-on" : "cv__act"}
                        onClick={() => alternarBase(item.activity.id)}
                        aria-pressed={puesta}
                      >
                        <span className="cv__actchk">{puesta ? "✓" : ""}</span>
                        <span className="cv__actm">
                          <span className="cv__actt">
                            {item.activity.activityName}
                            {item.destacada ? <span className="cv__actchip cv__actchip--top">Destacada</span> : null}
                            {item.adHoc ? <span className="cv__actchip cv__actchip--top">Ad hoc</span> : null}
                            {item.fueraDelDestino ? (
                              <span className="cv__actchip cv__actchip--fuera">Fuera del destino</span>
                            ) : null}
                            {/* Ninguna de sus tarifas vale en esas fechas (el
                                Tuna Tour Educa en julio). Se ve igual: Javier
                                quiere todas siempre, pero que se note. */}
                            {item.fueraDeTemporada ? (
                              <span
                                className="cv__actchip cv__actchip--fuera"
                                title={item.matchReasons.find((m) => m.startsWith("Fuera de temporada")) ?? undefined}
                              >
                                Fuera de temporada
                              </span>
                            ) : null}
                          </span>
                          <span className="cv__acts2">{[item.activity.locationMain, item.activity.durationText].filter(Boolean).join(" · ")}</span>
                          {/* Qué tarifa es. PortAventura Park tiene 81 y aquí
                              solo se veía un precio, sin decir de cuál. */}
                          <span className="cv__acts2 cv__acttar">
                            {(lineas[item.activity.id] ?? []).some((l) => l.cantidad > 0)
                              ? // Con el descuento dentro: si no, decía «= 849,15 €» con 4 € menos puestos.
                                resumenDeLineas(matchActividad(item.activity.id)?.lineas ?? lineas[item.activity.id] ?? [])
                              : (() => {
                                  // La tarifa que usaría el esbozo (la de la edad del grupo y el
                                  // periodo del viaje), no la más barata del catálogo.
                                  const muestra = esbozoDe(item)[0];
                                  const tarifaMuestra = muestra
                                    ? [item.rate, ...(item.alternativas ?? [])].find((r) => r.id === muestra.rateId) ?? item.rate
                                    : item.rate;
                                  return `${tarifaMuestra.ageLabel ? `Tarifa: ${tarifaMuestra.ageLabel}` : "Tarifa única"} · ${textoDeLaUnidad(tarifaMuestra)}${
                                    (item.alternativas?.length ?? 0) > 0 ? ` · ${item.alternativas!.length + 1} tarifas` : ""
                                  }`;
                                })()}
                          </span>
                        </span>
                        {(() => {
                          const conLineas = matchActividad(item.activity.id);
                          const activas = conLineas?.lineas ?? [];
                          // Sin elegir: lo que saldría por alumno con el esbozo (edad, periodo,
                          // gratuidad, unidad), que es lo que se va a sumar. Antes se enseñaba
                          // la tarifa más barata (12 € de discapacidad) y al elegir saltaba.
                          const alumnosGrupo = entendido?.participants ?? 0;
                          const esbozo = activas.length || item.precioAFijar ? [] : esbozoDe(item);
                          const importe = activas.length
                            ? conLineas?.rate.salePvpAmount ?? 0
                            : esbozo.length && alumnosGrupo > 0
                              ? porAlumno(lineasConComision(esbozo, comisionDe(item.activity.id, item)), alumnosGrupo)
                              : conLineas?.rate.salePvpAmount ?? item.rate.salePvpAmount;
                          const porUnidad = esbozo.length === 1 && esPorUnidad(
                            [item.rate, ...(item.alternativas ?? [])].find((r) => r.id === esbozo[0].rateId)?.rateUnit,
                          );
                          return (
                            <span className={importe ? "cv__actp" : "cv__actp cv__actp--none"}>
                              {importe ? euros(importe) : "a consultar"}
                              {activas.length || (esbozo.length && alumnosGrupo > 0) ? (
                                <small>{porUnidad ? " por alumno (repartido)" : " por alumno"}</small>
                              ) : null}
                            </span>
                          );
                        })()}
                      </button>
                      <button
                        type="button"
                        className="cv__info cv__info--act"
                        aria-haspopup="dialog"
                        onClick={() => setDetalleActividad(item.activity.id)}
                      >
                        Ver tarifas
                      </button>
                      {puesta ? (
                        <div className="cv__desc">
                          <SelectorDeSuplemento
                            suplemento={suplementosB2C[item.activity.id]}
                            onCambiar={(tipo, valor) => ponerSuplemento(item.activity.id, tipo, valor)}
                          />
                          <label>
                            <span>Descuento</span>
                            <select
                              value={descuentos[item.activity.id]?.tipo ?? ""}
                              onChange={(e) => ponerDescuento(item.activity.id, e.target.value as "" | "EUR" | "PCT", null)}
                            >
                              <option value="">Sin descuento</option>
                              <option value="EUR">€ por alumno</option>
                              <option value="PCT">%</option>
                            </select>
                          </label>
                          {descuentos[item.activity.id] ? (
                            <label>
                              <span className="sr-only">Importe del descuento</span>
                              <input
                                type="number"
                                min="0"
                                step={descuentos[item.activity.id].tipo === "EUR" ? "0.5" : "1"}
                                inputMode="decimal"
                                value={descuentos[item.activity.id].valor}
                                onChange={(e) =>
                                  ponerDescuento(item.activity.id, descuentos[item.activity.id].tipo, Number(e.target.value))
                                }
                              />
                              <span aria-hidden="true">{descuentos[item.activity.id].tipo === "EUR" ? "€" : "%"}</span>
                            </label>
                          ) : null}
                          {(() => {
                            const m = matchActividad(item.activity.id);
                            return m?.descuento ? (
                              <span className="cv__desc-r">
                                {euros(m.descuento.antes)} → <b>{euros(m.rate.salePvpAmount)}</b> por alumno
                              </span>
                            ) : null;
                          })()}
                          {(() => {
                            // PVP, comisión del cliente y neto (Javier, 26/11/2026): al colegio
                            // se le descuenta un 14 % (cliente normal) o un 17 % (especial) del
                            // PVP, y ese neto es lo que suma. El coste no se enseña nunca.
                            const m = matchActividad(item.activity.id);
                            const c = m?.comisionCliente;
                            if (!c) return null;
                            const porDefecto = comisionPorDefecto(canal);
                            return (
                              <span className="cv__desc cv__desc--b2c">
                                <label title="La comisión que se le descuenta al colegio sobre el PVP">
                                  <span>Comisión del cliente</span>
                                  <input
                                    type="number"
                                    min="0"
                                    max="99"
                                    step="1"
                                    inputMode="decimal"
                                    value={c.porcentaje}
                                    onChange={(e) =>
                                      ponerComision(item.activity.id, e.target.value === "" ? null : Number(e.target.value))
                                    }
                                  />
                                  <span aria-hidden="true">%</span>
                                </label>
                                <span className="cv__desc-r">
                                  PVP {euros(c.pvp)} − {c.porcentaje} % (−{euros(Math.round((c.pvp - c.neto) * 100) / 100)}) = neto{" "}
                                  <b>{euros(c.neto)}</b> por alumno
                                  {c.porcentaje !== porDefecto ? (
                                    <button type="button" className="cv__link" onClick={() => ponerComision(item.activity.id, null)}>
                                      volver al {porDefecto} %
                                    </button>
                                  ) : (
                                    <small>
                                      {" "}
                                      · {porDefecto === COMISION_CLIENTE_ESPECIAL ? "cliente especial" : "cliente normal"} (
                                      {COMISION_CLIENTE_NORMAL} % normal, {COMISION_CLIENTE_ESPECIAL} % especial)
                                    </small>
                                  )}
                                </span>
                              </span>
                            );
                          })()}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              {/* Las que el catálogo no tarifa. Antes ni aparecían: la búsqueda
                  recorre las tarifas de cada actividad, y sin tarifas no salía
                  ni una. «Arbitraje» llevaba así desde el principio. */}
              {(actividades.sinTarifa ?? []).length > 0 ? (
                <div className="cv__actsx">
                  <p className="cv__actsxh">
                    Sin precio en el catálogo
                    <span>Ponle el precio y quedará elegible. Es por persona.</span>
                  </p>
                  <ul className="cv__acts">
                    {(actividades.sinTarifa ?? []).map((item) => {
                      const puesta = programaBase.includes(item.activity.id);
                      const falta = faltaPonerlePrecio(item);
                      return (
                        <li key={item.activity.id}>
                          <button
                            type="button"
                            className={puesta ? "cv__act is-on" : "cv__act"}
                            onClick={() => alternarBase(item.activity.id)}
                            aria-pressed={puesta}
                            disabled={falta}
                            title={falta ? "Ponle precio antes de añadirla al programa" : undefined}
                          >
                            <span className="cv__actchk">{puesta ? "✓" : ""}</span>
                            <span className="cv__actm">
                              <span className="cv__actt">{item.activity.activityName}</span>
                              <span className="cv__acts2">
                                {[item.activity.supplierName || item.activity.sourceDocumentName, item.activity.durationText]
                                  .filter(Boolean)
                                  .join(" · ") || "Sin proveedor ni duración en el catálogo"}
                              </span>
                            </span>
                          </button>
                          <label className="cv__actprecio">
                            <span className="sr-only">
                              Precio por persona de {item.activity.activityName}
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              inputMode="decimal"
                              placeholder="0,00"
                              value={preciosFijados[item.activity.id] ?? ""}
                              onChange={(evento) => {
                                const valor = Number(evento.target.value);
                                setPreciosFijados((antes) => {
                                  const siguiente = { ...antes };
                                  if (Number.isFinite(valor) && valor > 0) {
                                    siguiente[item.activity.id] = valor;
                                  } else {
                                    delete siguiente[item.activity.id];
                                    // Sin precio no puede seguir en el programa:
                                    // entraría en el documento valiendo cero.
                                    setProgramaBase((base) =>
                                      base.filter((id) => id !== item.activity.id),
                                    );
                                  }
                                  return siguiente;
                                });
                              }}
                            />
                            <span aria-hidden="true">€</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
            </>
          )}
        </section>
      </div>


      {resultadoEnvio ? (
        <AvisoDelEnvio
          estado={resultadoEnvio.estado}
          referencia={entrega?.reference ?? null}
          destinatario={entrega?.recipientEmail ?? null}
          motivo={resultadoEnvio.motivo}
          hayDocumento={Boolean(entrega)}
          onVerDocumento={verDocumento}
          onReintentar={() => {
            setResultadoEnvio(null);
            void enviarAhora();
          }}
          onVolver={() => {
            setResultadoEnvio(null);
            setRevisando(true);
          }}
          // Terminado el envío, esta pantalla ya no tiene nada que hacer: se
          // vuelve al inicio, donde está la lista de presupuestos.
          onInicio={() => {
            setResultadoEnvio(null);
            onFinished?.();
          }}
        />
      ) : null}

      {revisandoPeticion && entendido ? (
        <PanelEntendido
          entendido={entendido}
          setEntendido={editarEntendido}
          form={form}
          setForm={setForm}
          tope={tope}
          setTope={editarTope}
          requisitos={requisitos}
          setRequisitos={editarRequisitos}
          canal={canal}
          setCanal={(valor) => {
            setCanal(valor);
            // Lo elegido a mano manda: la IA lo contrasta pero no lo cambia.
            fijar(["canal"]);
          }}
          departamento={departamento}
          setDepartamento={(valor) => {
            setDepartamento(valor);
            fijar(["departamento"]);
          }}
          contactoCrm={contactoCrm}
          previas={previas}
          textos={textosConOrigen(mensajes, respuestasLibres)}
          auditoria={auditoria}
          onAuditar={auditar}
          onAplicar={aplicarAuditoria}
          dejados={dejados}
          onDejar={dejarAviso}
          confirmaciones={confirmaciones}
          onConfirmar={confirmarPaso}
          onDesconfirmar={desconfirmarPaso}
          onVer={() => {
            // Con los pasos confirmados se enseñan las opciones. La búsqueda se
            // repite con lo corregido en la ventana.
            setRevisandoPeticion(false);
            void buscarHoteles(entendido, canal, { requisitos, tope });
          }}
          onCerrar={() => setRevisandoPeticion(false)}
        />
      ) : null}

      {revisando ? (
        <div className="rv" role="dialog" aria-modal="true" aria-label="Revisar antes de enviar">
          <div className="rv__back" onClick={() => (enviada ? undefined : setRevisando(false))} />
          <aside className="rv__panel">
            <header className="rv__head">
              <div>
                <p className="rv__k">Antes de que salga</p>
                <h2 className="rv__t">{entrega ? entrega.reference : "Preparando la propuesta…"}</h2>
              </div>
              <button type="button" className="cv__ghost cv__ghost--sm" onClick={() => setRevisando(false)}>
                Volver
              </button>
            </header>

            <div className="rv__body">
              {ocupado === "enviando" && !entrega ? (
                <p className="cv__empty">
                  Creando el cliente, guardando la solicitud, montando las opciones, creando el trato en
                  Zoho y generando el documento…
                </p>
              ) : (
                <>
                  {/* Lo que se dejó sin elegir. Lo que bloquea impide enviar; lo
                      demás hay que haberlo visto: se marca una sola vez. */}
                  {avisosDeEnvio.length > 0 ? (
                    <section className="rv__block rv__avisos" aria-label="Avisos antes de enviar">
                      <h3 className="rv__bt">
                        {avisosDeEnvio.some((a) => a.gravedad === "bloquea")
                          ? "Falta algo para poder enviar"
                          : `Revisa antes de enviar · ${avisosDeEnvio.length} ${avisosDeEnvio.length === 1 ? "aviso" : "avisos"}`}
                      </h3>
                      <ul className="rv__avlista">
                        {avisosDeEnvio.map((a) => (
                          <li key={a.id} className={a.gravedad === "bloquea" ? "is-bloquea" : ""}>
                            {a.texto}
                          </li>
                        ))}
                      </ul>
                      {avisosDeEnvio.every((a) => a.gravedad === "aviso") ? (
                        <label className="rv__avmarca">
                          <input
                            type="checkbox"
                            checked={avisosRevisados === huellaDeAvisos}
                            onChange={(e) => setAvisosRevisados(e.target.checked ? huellaDeAvisos : "")}
                          />
                          He revisado {avisosDeEnvio.length === 1 ? "el aviso" : "los avisos"} y quiero enviar así
                        </label>
                      ) : null}
                    </section>
                  ) : null}

                  <section className="rv__block">
                    <h3 className="rv__bt">Sobre qué se ha hecho</h3>
                    <dl className="rv__datos">
                      <div>
                        <dt>Destino</dt>
                        <dd>{entendido?.destinationText || "—"}</dd>
                      </div>
                      <div>
                        <dt>Fechas</dt>
                        <dd>
                          {entendido?.dateFrom && entendido?.dateTo
                            ? `${entendido.dateFrom} → ${entendido.dateTo}`
                            : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt>Noches</dt>
                        <dd>{noches || "—"}</dd>
                      </div>
                      <div>
                        <dt>Grupo</dt>
                        <dd>
                          {entendido?.participants ?? 0} alumnos
                          {entendido?.teachers ? ` · ${entendido.teachers} profesores` : ""}
                          {composicion.chofer.cantidad > 0
                            ? ` · ${composicion.chofer.cantidad} ${composicion.chofer.cantidad === 1 ? "chófer" : "chóferes"}`
                            : ""}
                        </dd>
                      </div>
                      <div>
                        {/* Lo que pidió el centro; lo que se envía va en cada opción. */}
                        <dt>Régimen pedido</dt>
                        <dd>{entendido?.regimeRequested || "sin especificar"}</dd>
                      </div>
                      <div>
                        <dt>Categoría</dt>
                        <dd>{entendido?.categoryRequested || "sin especificar"}</dd>
                      </div>
                      {tope ? (
                        <div>
                          <dt>Presupuesto</dt>
                          <dd>{tope} € por alumno</dd>
                        </div>
                      ) : null}
                      <div>
                        <dt>Actividades</dt>
                        <dd>
                          {programaBase.length === 0
                            ? "ninguna"
                            : `${programaBase.length} en el programa`}
                        </dd>
                      </div>
                    </dl>
                    {requisitos.length ? (
                      <p className="rv__sub">Piden: {requisitos.join(" · ")}</p>
                    ) : null}
                    {/* El total de cada opción se multiplica por el grupo, así
                        que sin alumnos el documento sale a cero y sin sumar
                        actividades. Pasó: salió «para 0 alumnos». */}
                    {!entendido?.participants ? (
                      <p className="rv__ojo">
                        Sin número de alumnos el documento sale con los totales a cero y sin sumar las
                        actividades. Vuelve y contéstalo antes de enviar.
                      </p>
                    ) : null}
                  </section>

                  <section className="rv__block">
                    <h3 className="rv__bt">A quién va</h3>
                    <p className="rv__line">
                      <strong>{[form.firstName, form.lastName].filter(Boolean).join(" ") || "Sin nombre"}</strong>
                      <span>{form.email}</span>
                    </p>
                    {entrega ? <p className="rv__sub">Asunto: {entrega.subject}</p> : null}
                  </section>

                  <section className="rv__block">
                    <h3 className="rv__bt">Notas para el cliente</h3>
                    {notas.trim() ? (
                      <p className="rv__line rv__notas">{notas.trim()}</p>
                    ) : (
                      <p className="rv__sub">Sin notas.</p>
                    )}
                  </section>

                  <section className="rv__block">
                    <h3 className="rv__bt">Qué recibirá</h3>
                    <ul className="rv__opts">
                      {elegidos.map((id, indice) => {
                        const hotel = matchHotel(id);
                        const enOpcion = actividadesDe(indice + 1)
                          .map(matchActividad)
                          .filter(Boolean) as ActivitySearchMatch[];
                        return (
                          <li key={id}>
                            <div className="rv__opth">
                              <span className="rv__optn">Opción {indice + 1}</span>
                              <span className="rv__optp">
                                {hotel ? euros(precioPorAlumno(hotel, enOpcion, noches)) : "—"} por alumno
                              </span>
                            </div>
                            <p className="rv__optt">{hotel?.accommodation.accommodationName ?? "Alojamiento"}</p>
                            {hotel ? (
                              <p className="rv__sub">
                                {/* Lo que se envía: la pensión que se cobra y el total de la
                                    opción, con lo que sale por alumno repartiendo también
                                    profesores y chófer, como el resumen del documento. */}
                                {pensionQueSeCobra(hotel)}
                                {(() => {
                                  const alumnosGrupo = entendido?.participants ?? 0;
                                  const personas = alumnosGrupo + (entendido?.teachers ?? 0);
                                  const alojamiento = hotel.estancia?.total ?? null;
                                  if (alojamiento === null || alumnosGrupo === 0) return null;
                                  const actividadesGrupo = enOpcion.reduce(
                                    (s, a) =>
                                      s + (a.lineas?.length ? a.rate.salePvpAmount * alumnosGrupo : a.rate.salePvpAmount * personas),
                                    0,
                                  );
                                  const total = alojamiento + actividadesGrupo;
                                  return ` · total de la opción ${euros(total)} (${euros(total / alumnosGrupo)} por alumno contando profesores${
                                    composicion.chofer.cantidad > 0 ? " y chófer" : ""
                                  })`;
                                })()}
                              </p>
                            ) : null}
                            {tope && hotel && precioPorAlumno(hotel, enOpcion, noches) > tope ? (
                              <p className="rv__warnline">
                                Se pasa {euros(precioPorAlumno(hotel, enOpcion, noches) - tope)} del tope que
                                puso el centro.
                              </p>
                            ) : null}
                            <p className="rv__optl">
                              {enOpcion.length
                                ? enOpcion.map((a) => a.activity.activityName).join(" · ")
                                : "Sin actividades"}
                            </p>
                            {enOpcion.some((a) => a.descuento) ? (
                              <p className="rv__desc">
                                Con descuento:{" "}
                                {enOpcion
                                  .filter((a) => a.descuento)
                                  .map((a) => `${a.activity.activityName} (${textoDelDescuento(a.descuento)})`)
                                  .join(" · ")}
                              </p>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </section>

                  <section className="rv__block">
                    <h3 className="rv__bt">Qué se queda registrado</h3>
                    <p className="rv__line">
                      <span>Trato en Zoho</span>
                      <strong>{dealId ?? "se creará al enviar"}</strong>
                    </p>
                    <p className="rv__line">
                      <span>Solicitud y propuesta</span>
                      <strong>{propuesta ? "guardadas" : "se guardarán"}</strong>
                    </p>
                    <p className="rv__line">
                      <span>Documento</span>
                      <strong>{entrega?.pdfPath ? "generado" : "se generará"}</strong>
                    </p>
                  </section>

                  {entrega ? (
                    <section className="rv__block">
                      <h3 className="rv__bt">El correo que saldrá</h3>
                      <pre className="rv__mail">{entrega.subject}</pre>
                      {entrega.simulated ? (
                        <p className="rv__warn">
                          Ojo: todavía no hay clave del buzón del departamento, así que al enviar la
                          propuesta quedará preparada pero no saldrá de verdad.
                        </p>
                      ) : null}
                    </section>
                  ) : null}
                </>
              )}
            </div>

            <footer className="rv__foot">
              <div className="rv__docrow">
                {/* Un solo botón para el documento (pedido de Anthony, 06/11/2026): genera
                    siempre de nuevo con lo que hay AHORA (notas, precios, hoteles…) y lo abre.
                    Hasta que se envíe se puede repetir las veces que haga falta. Conserva la
                    referencia y el enlace: por dentro reaprovecha la entrega en borrador. */}
                <button
                  type="button"
                  className="cv__ghost"
                  onClick={() => void generarDocumento()}
                  disabled={ocupado !== "" || enviada}
                  title="Vuelve a generar el documento con todo lo que hay ahora (notas, precios…) y lo abre. Puedes repetirlo hasta que lo envíes; la referencia no cambia."
                >
                  {rehaciendo ? "Generando…" : "Generar el documento"}
                </button>
              </div>
              <div className="rv__footr">
                <button type="button" className="cv__ghost" onClick={() => setRevisando(false)} disabled={ocupado !== ""}>
                  Guardar sin enviar
                </button>
                <button
                  type="button"
                  className={entrega ? "cv__send" : "cv__send cv__send--off"}
                  onClick={enviarAhora}
                  disabled={!entrega || ocupado !== "" || enviada || !envioPosible.si}
                  title={entrega && !envioPosible.si ? (envioPosible.motivo ?? undefined) : undefined}
                >
                  {ocupado === "enviando" && !rehaciendo ? "Enviando…" : "Enviar al colegio"}
                </button>
              </div>
            </footer>
          </aside>
        </div>
      ) : null}

      <footer className="cv__foot">
        <span className="cv__foott">
          {entrega
            ? `Propuesta ${entrega.reference}${dealId ? ` · trato ${dealId}` : ""}`
            : siguientePaso()}
        </span>
        <span className="cv__footr">
          {guardadoEn && !enviada ? "Guardado · " : ""}
          {noches ? `${noches} ${noches === 1 ? "noche" : "noches"} · ${entendido?.participants ?? 0} alumnos` : "Sin fechas todavía"}
        </span>
      </footer>
      </div>
    </div>
  );
}

/* ── Piezas ────────────────────────────────────────────────────────────────── */

/**
 * El texto de ayuda del compositor, que cambia con la pregunta abierta.
 *
 * Es lo que sustituye al campo propio de cada pregunta: si solo hay un sitio
 * donde escribir, ese sitio tiene que decir qué se espera ahora mismo.
 */
/**
 * La ventana de «Lo que hemos entendido».
 *
 * Antes era un bloque más de la columna izquierda, debajo del chat: catorce
 * campos sueltos que aparecían desde el primer momento, medio vacíos, mientras
 * el chat todavía preguntaba lo básico. Nadie revisa catorce campos vacíos, y
 * al no revisarlos se manda un presupuesto sobre lo que la app adivinó.
 *
 * Ahora es un alto en el camino: aparece cuando hay lo mínimo, se LEE, y se
 * valida o se corrige. Dos modos en la misma ventana, no dos pantallas:
 *
 *   LEER      agrupado como se lee —el viaje, el grupo, lo que piden, el
 *             centro— y con lo que falta de verdad en ámbar.
 *   MODIFICAR los mismos bloques, editables ahí mismo.
 *
 * No hay un botón de «dímelo en el chat» aquí dentro a propósito. Dos caminos
 * para la misma corrección acaban con medio dato cambiado en cada uno: la
 * ventana corrige, el chat conversa.
 */
/**
 * Qué ha pasado al enviar, dicho a la cara.
 *
 * Antes, enviar dejaba una franja ámbar arriba del lienzo y la pantalla igual
 * que estaba. Con la propuesta ya fuera, quien cotiza se quedaba mirando la
 * misma lista de hoteles sin saber si tenía que hacer algo más, y el fallo
 * -cuando lo había- salía en el mismo sitio y con el mismo aspecto que un
 * aviso cualquiera.
 *
 * Tres desenlaces, y los tres se dicen distinto:
 *
 *   ENVIADA    salió. Se cierra y se vuelve al inicio.
 *   PREPARADA  el documento está, pero NO ha salido: falta la clave del buzón.
 *              Esto pasa siempre en local y no puede parecer un envío.
 *   FALLO      no salió. Aquí lo importante no es el error, es que nada se ha
 *              perdido y que reintentar no duplica: el trato de Zoho, la
 *              solicitud y el documento ya están creados y se reutilizan.
 */
function AvisoDelEnvio({
  estado,
  referencia,
  destinatario,
  motivo,
  hayDocumento,
  onVerDocumento,
  onReintentar,
  onVolver,
  onInicio,
}: {
  estado: "enviada" | "preparada" | "fallo";
  referencia: string | null;
  destinatario: string | null;
  motivo: string | null;
  hayDocumento: boolean;
  onVerDocumento: () => void;
  onReintentar: () => void;
  onVolver: () => void;
  onInicio: () => void;
}) {
  const fallo = estado === "fallo";

  // Escape solo cuando hay algo que reintentar: con la propuesta ya enviada,
  // cerrar sin querer y quedarse en el lienzo confunde más que ayuda.
  useEffect(() => {
    if (!fallo) return;
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onVolver();
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [fallo, onVolver]);

  return (
    <div className="cv__velo" role="dialog" aria-modal="true" aria-label="Resultado del envío">
      <div className={`cv__fin cv__fin--${estado}`}>
        <span className="cv__finico" aria-hidden="true">
          {estado === "enviada" ? "✓" : estado === "preparada" ? "!" : "✕"}
        </span>

        <p className="cv__fint">
          {estado === "enviada"
            ? "Enviada"
            : estado === "preparada"
              ? "Preparada, pero no ha salido"
              : "No se ha podido enviar"}
        </p>

        <p className="cv__finp">
          {estado === "enviada" ? (
            <>
              La propuesta <b>{referencia}</b> está en el correo de <b>{destinatario}</b>.
            </>
          ) : estado === "preparada" ? (
            <>
              La propuesta <b>{referencia}</b> está generada y guardada, pero{" "}
              <b>el colegio no ha recibido nada</b>: {motivo ?? "falta la clave del buzón del departamento"}.
            </>
          ) : (
            <>{motivo ?? "El servidor de correo no aceptó el envío."}</>
          )}
        </p>

        {fallo ? (
          <div className="cv__finsalvo">
            <p className="cv__finsalvot">No se ha perdido nada</p>
            <ul>
              <li>La solicitud y la propuesta están guardadas.</li>
              <li>El trato del CRM se crea al enviar: al reintentar se usa el mismo, nunca otro.</li>
              <li>El documento está generado.</li>
            </ul>
            <p className="cv__finsalvop">
              Reintentar no duplica nada: reutiliza lo que ya existe, incluida la referencia.
            </p>
          </div>
        ) : null}

        <div className="cv__finacc">
          {hayDocumento ? (
            <button type="button" className="cv__ghost cv__ghost--sm" onClick={onVerDocumento}>
              Ver el documento
            </button>
          ) : null}
          {fallo ? (
            <>
              <button type="button" className="cv__ghost cv__ghost--sm" onClick={onVolver}>
                Volver a la propuesta
              </button>
              <button type="button" className="cv__primary cv__primary--sm" onClick={onReintentar}>
                Reintentar el envío
              </button>
            </>
          ) : (
            <button type="button" className="cv__primary cv__primary--sm" onClick={onInicio}>
              Ir al inicio
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * «Lo que hemos entendido», validado paso a paso (maqueta C, 06/11/2026).
 *
 * NO se enseñan los alojamientos ni las actividades hasta confirmar los cuatro
 * pasos que hacen falta para buscarlos (el viaje, el grupo, lo que piden y qué
 * tarifas se aplican). «Centro y contacto» no bloquea: se confirma al enviar.
 * La IA revisa cada paso contra lo escrito, por separado y en segundo plano;
 * propone, nunca cambia. Ver `domain/seccionesDeValidacion.ts`.
 */
export function PanelEntendido({
  entendido,
  setEntendido,
  form,
  setForm,
  tope,
  setTope,
  requisitos,
  setRequisitos,
  canal,
  setCanal,
  departamento,
  setDepartamento,
  contactoCrm,
  previas,
  textos,
  auditoria,
  onAuditar,
  onAplicar,
  dejados,
  onDejar,
  confirmaciones,
  onConfirmar,
  onDesconfirmar,
  onVer,
  onCerrar,
}: {
  entendido: NormalizedRequestDraft;
  setEntendido: (valor: NormalizedRequestDraft) => void;
  form: ParseTripRequestInput;
  setForm: (valor: ParseTripRequestInput) => void;
  tope: number | null;
  setTope: (valor: number | null) => void;
  requisitos: string[];
  setRequisitos: (valor: string[]) => void;
  canal: ClientSegment;
  setCanal: (valor: ClientSegment) => void;
  departamento: "GROUPS" | "SPORTS" | "";
  setDepartamento: (valor: "GROUPS" | "SPORTS" | "") => void;
  contactoCrm: ContactoDelCrm | null;
  previas: FindCandidateOpportunitiesResult | null;
  /** Lo que escribieron (el cliente y quien cotiza), para enseñarlo con lo usado subrayado. */
  textos: TextoConOrigen[];
  auditoria: Record<SeccionId, EstadoDeLaAuditoria>;
  onAuditar: (valores: ValorAuditado[]) => void;
  onAplicar: (clave: ClaveAuditada, valor: string | null) => void;
  dejados: string[];
  onDejar: (llave: string) => void;
  confirmaciones: Confirmaciones;
  onConfirmar: (id: SeccionId) => void;
  onDesconfirmar: (id: SeccionId) => void;
  onVer: () => void;
  onCerrar: () => void;
}) {
  const [editando, setEditando] = useState(false);
  /** El dato sobre el que está el ratón: enlaza la fila con su frase en el mensaje. */
  const [foco, setFoco] = useState<string | null>(null);
  /** Pasos que se confirmaron y la IA ha reabierto porque encontró algo después. */
  const [reabiertos, setReabiertos] = useState<SeccionId[]>([]);
  const clientesEspeciales = useClientesEspeciales();

  const datos: PeticionParaValidar = {
    ...entendido,
    topePorAlumno: tope,
    requisitos,
    centreName: form.centreName ?? "",
    email: form.email,
    firstName: form.firstName,
    lastName: form.lastName,
    opportunityName: form.opportunityName ?? "",
    canal,
    departamento,
  };
  const bloques = bloquesParaValidar(datos, clientesEspeciales);
  const filaPorNombre = new Map(bloques.flatMap((b) => b.filas).map((f) => [f.que, f] as const));
  const valores = valoresParaAuditar(datos, clientesEspeciales);

  // La revisión suele estar hecha ya (se lanza al leer el mensaje); esto cubre
  // abrir la ventana antes de que llegue y volver de «Modificar» con datos nuevos.
  // Si no ha cambiado nada, `onAuditar` no hace nada.
  const auditarAhora = useRef(onAuditar);
  auditarAhora.current = onAuditar;
  const valoresAhora = useRef(valores);
  valoresAhora.current = valores;
  useEffect(() => {
    if (!editando) auditarAhora.current(valoresAhora.current);
  }, [editando]);

  const llaveDeDejado = (v: ValorAuditado) => `${v.clave}::${v.valor}::${v.codigo ?? ""}`;

  /** Las filas de un paso, cada una con el veredicto vigente de la IA (si el dato no ha cambiado desde entonces). */
  const filasDe = (seccion: SeccionDeValidacion): FilaDelPaso[] =>
    seccion.filas.flatMap((que) => {
      const fila = filaPorNombre.get(que);
      if (!fila) return [];
      const clave = FILA_A_CLAVE[que] ?? null;
      let v: Veredicto | null = null;
      let cambiado = false;
      let dejado = false;
      if (clave) {
        const estado = auditoria[seccionDeLaClave(clave)];
        const veredicto = estado.fase === "lista" ? estado.resultado?.veredictos[clave] : undefined;
        if (veredicto) {
          const antes = estado.valores.find((x) => x.clave === clave);
          const ahora = valores.find((x) => x.clave === clave);
          if (antes && ahora && antes.valor === ahora.valor && antes.codigo === ahora.codigo) {
            v = veredicto;
            dejado = dejados.includes(llaveDeDejado(ahora));
          } else {
            cambiado = true;
          }
        }
      }
      return [{ fila, clave, v, cambiado, dejado }];
    });
  const pendientesDe = (seccion: SeccionDeValidacion) =>
    filasDe(seccion).filter((f) => f.v?.estado === "no_cuadra" && !f.dejado).length;

  // Si la IA encuentra algo en un paso que ya se confirmó (llegó tarde), se reabre.
  useEffect(() => {
    for (const seccion of SECCIONES) {
      if (estaConfirmada(confirmaciones, seccion.id, datos) && pendientesDe(seccion) > 0) {
        onDesconfirmar(seccion.id);
        setReabiertos((r) => (r.includes(seccion.id) ? r : [...r, seccion.id]));
      }
    }
  });

  // Escape cierra, como cualquier ventana. Sin esto hay que buscar la aspa.
  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [onCerrar]);

  const confirmado = (seccion: SeccionDeValidacion) => estaConfirmada(confirmaciones, seccion.id, datos);
  const faltaDe = (seccion: SeccionDeValidacion) => faltaEnSeccion(seccion.id, datos, clientesEspeciales);
  const sinConfirmar = pasosPorConfirmar(confirmaciones, datos);
  const sePuedeVer = sinConfirmar.length === 0;

  // Los pasos que se pueden confirmar de golpe: la IA los ha revisado y no ve nada
  // que no cuadre. Un clic para lo limpio; lo que tiene avisos hay que resolverlo.
  const limpias = SECCIONES.filter(
    (s) => s.bloquea && !confirmado(s) && auditoria[s.id].fase === "lista" && pendientesDe(s) === 0 && faltaDe(s).length === 0,
  );

  // «Aprobar todo» (pedido de Anthony, 06/11/2026): un solo clic para confirmar todos los pasos
  // que se pueden confirmar, hayan pasado o no la revisión de la IA. Lo que falta de verdad
  // (un dato obligatorio vacío) no se aprueba. Los avisos de la IA que quedaran se dejan
  // «como están», que es exactamente lo que haría quien los mirara y los diera por buenos.
  const aprobables = SECCIONES.filter((s) => !confirmado(s) && faltaDe(s).length === 0);
  // «Confirmar los que están bien» solo tiene sentido si hay pasos que NO lo están.
  const hayDudosos = aprobables.some((s) => s.bloquea && !limpias.includes(s));
  const avisosPorDejar = aprobables.flatMap((s) => filasDe(s).filter((f) => f.v?.estado === "no_cuadra" && !f.dejado && f.clave !== null));
  const aprobarTodo = () => {
    for (const f of avisosPorDejar) {
      const ahora = valores.find((x) => x.clave === f.clave);
      if (ahora) onDejar(llaveDeDejado(ahora));
    }
    for (const s of aprobables) {
      setReabiertos((r) => r.filter((x) => x !== s.id));
      onConfirmar(s.id);
    }
  };

  const marcas: MarcaPedida[] = SECCIONES.flatMap((s) => filasDe(s)).flatMap((f) =>
    f.v && f.clave && f.v.cita && f.v.estado !== "sin_respaldo"
      ? [{ clave: f.clave, cita: f.v.cita, aviso: f.v.estado === "no_cuadra" && !f.dejado }]
      : [],
  );

  const fases = SECCIONES.map((s) => auditoria[s.id].fase);
  const comprobandoAlgo = fases.includes("cargando");
  const iaApagada = fases.every((f) => f === "apagada");
  const iaFalla = !comprobandoAlgo && !fases.includes("lista") && fases.includes("error");
  const motivoDelFallo = SECCIONES.map((s) => auditoria[s.id].motivo).find(Boolean);

  // Lo que hace la IA, en una línea (en la esquina de la frase): no ocupa un bloque propio.
  const comprobadosPorIa = SECCIONES.flatMap((s) => filasDe(s)).filter((f) => f.v?.estado === "correcto" && f.v.cita !== "").length;
  const iaEnPantalla: EstadoDeLaIaEnPantalla | null = comprobandoAlgo
    ? { tono: "espera", texto: "La IA está comprobando…" }
    : iaFalla
      ? { tono: "error", texto: "La IA no ha respondido: sin comprobar", detalle: motivoDelFallo ?? undefined }
      : iaApagada
        ? { tono: "apagada", texto: "La IA no está activada: sin comprobar" }
        : fases.includes("lista")
          ? { tono: "ok", texto: `✓ La IA ha comprobado ${comprobadosPorIa} datos` }
          : null;

  /** Quién es este correo en el CRM y si este cliente ya tenía solicitudes: cambia lo que hay que revisar, va arriba. */
  const avisosDelCrm = (
    <>
      {contactoCrm ? (
        <div className={contactoCrm.deals.length ? "cv__ventavi" : "cv__ventcrmok"}>
          <p className="cv__ventavit">
            {contactoCrm.deals.length
              ? "Este contacto ya está en el CRM, y con oportunidades abiertas"
              : "Este contacto ya está en el CRM"}
          </p>
          <p className="cv__ventavip">
            <b>{contactoCrm.fullName}</b>
            {contactoCrm.accountName ? ` · ${contactoCrm.accountName}` : " · sin cuenta asociada"}
            {contactoCrm.phone ? ` · ${contactoCrm.phone}` : ""}
          </p>
          {contactoCrm.deals.length ? (
            <>
              <ul>
                {contactoCrm.deals.map((d) => (
                  <li key={d.id ?? d.dealName}>
                    {d.dealName} <span className="cv__ventchip">{d.stage}</span>
                  </li>
                ))}
              </ul>
              <p className="cv__ventavip">
                Si este viaje es una de ellas, mejor continuarla que crear una segunda oportunidad del mismo viaje.
              </p>
            </>
          ) : null}
        </div>
      ) : form.email.trim() ? (
        <div className="cv__ventcrmno">
          <b>{form.email.trim()}</b> no está en el CRM: se creará el contacto y su cuenta al enviar.
        </div>
      ) : null}

      {/* Un trato repetido no se descubre en el CRM tres días después. */}
      {previas && previas.opportunities.length ? (
        <div className="cv__ventavi">
          <p className="cv__ventavit">Ojo: este cliente ya tenía solicitudes</p>
          <ul>
            {previas.opportunities.map((oportunidad) => (
              <li key={oportunidad.id}>{oportunidad.name}</li>
            ))}
          </ul>
          <p className="cv__ventavip">Si es el mismo viaje, mejor continuar aquella que crear una segunda oportunidad.</p>
        </div>
      ) : null}
    </>
  );

  return (
    <div className="cv__velo" role="dialog" aria-modal="true" aria-label="Lo que hemos entendido">
      <div className={editando ? "cv__vent" : "cv__vent cv__vent--ancha"}>
        <header className="cv__venth">
          <div>
            <p className="cv__venttl">Lo que hemos entendido</p>
            <p className="cv__ventsub">
              {editando
                ? "Corrige lo que haga falta. Los pasos que cambies habrá que volver a confirmarlos."
                : "Confirma cada paso para ver los alojamientos y las actividades."}
            </p>
          </div>
          <button type="button" className="cv__ventx" onClick={onCerrar} aria-label="Cerrar">
            ✕
          </button>
        </header>

        {editando ? (
          <div className="cv__ventb">
            {avisosDelCrm}
            <CamposEntendido
              entendido={entendido}
              setEntendido={setEntendido}
              form={form}
              setForm={setForm}
              tope={tope}
              setTope={setTope}
              requisitos={requisitos}
              setRequisitos={setRequisitos}
              canal={canal}
              setCanal={setCanal}
              departamento={departamento}
              setDepartamento={setDepartamento}
              contactoCrm={contactoCrm}
            />
          </div>
        ) : (
          <div className="cv__ventb cv__ventb--vc">
            <aside className="cv__vcizq" aria-label="El mensaje del cliente">
              <p className="cv__ventbt">El mensaje del cliente, con lo que se ha usado subrayado</p>
              {/* Solo lo que escribió el cliente: lo que se contesta en el chat es de quien cotiza,
                  no hay nada que validar contra ello y ocupaba la mitad de la columna. */}
              <MensajesMarcados textos={textos.filter((t) => t.origen !== "chat")} marcas={marcas} foco={foco} onFoco={setFoco} />
              {marcas.length > 0 ? (
                <div className="cv__vcleyenda">
                  <span>
                    <mark className="cv__vcmark">Se ha usado</mark>
                  </span>
                  <span>
                    <mark className="cv__vcmark is-aviso">No cuadra</mark>
                  </span>
                </div>
              ) : null}
              <p className="cv__vcayuda">
                {marcas.length > 0
                  ? "Pasa el ratón por un dato y verás de dónde sale."
                  : "Cuando la IA termine, aquí se subrayará lo que se ha usado."}
              </p>
            </aside>

            <div className="cv__vcder">
              {avisosDelCrm}
              <FraseDeLaPeticion frase={fraseDeLaPeticion(datos, clientesEspeciales)} ia={iaEnPantalla} />

              {SECCIONES.map((seccion) => (
                <PasoDeValidacion
                  key={seccion.id}
                  seccion={seccion}
                  filas={filasDe(seccion)}
                  confirmado={confirmado(seccion)}
                  resumen={resumenDeSeccion(seccion.id, datos, clientesEspeciales)}
                  falta={faltaDe(seccion)}
                  pendientes={pendientesDe(seccion)}
                  comprobando={auditoria[seccion.id].fase === "cargando"}
                  revisadoPorIa={auditoria[seccion.id].fase === "lista"}
                  foco={foco}
                  onFoco={setFoco}
                  clientes={clientesEspeciales}
                  onAplicar={onAplicar}
                  onDejar={(clave) => {
                    const ahora = valores.find((x) => x.clave === clave);
                    if (ahora) onDejar(llaveDeDejado(ahora));
                  }}
                  onConfirmar={() => {
                    setReabiertos((r) => r.filter((x) => x !== seccion.id));
                    onConfirmar(seccion.id);
                  }}
                  onCambiar={() => onDesconfirmar(seccion.id)}
                  nota={
                    reabiertos.includes(seccion.id) ? (
                      <div className="cv__vcestado is-reabierto">
                        La IA ha encontrado algo en este paso después de que lo confirmaras: lo he reabierto.
                      </div>
                    ) : undefined
                  }
                />
              ))}
            </div>
          </div>
        )}

        <footer className="cv__ventf">
          {editando ? (
            <button type="button" className="cv__primary cv__primary--sm" onClick={() => setEditando(false)}>
              Volver a los pasos
            </button>
          ) : (
            <>
              <span className={sePuedeVer ? "cv__ventconf is-ok" : "cv__ventconf"}>
                {sePuedeVer
                  ? "✓ Todo confirmado"
                  : `Falta confirmar: ${sinConfirmar.map((id) => SECCIONES.find((s) => s.id === id)!.titulo).join(", ")}`}
              </span>
              <button type="button" className="cv__ghost cv__ghost--sm" onClick={() => setEditando(true)}>
                Modificar
              </button>
              {limpias.length >= 2 && hayDudosos ? (
                <button
                  type="button"
                  className="cv__ghost cv__ghost--sm"
                  onClick={() => limpias.forEach((s) => onConfirmar(s.id))}
                >
                  Confirmar los {limpias.length} que están bien
                </button>
              ) : null}
              {aprobables.length > 0 ? (
                <button
                  type="button"
                  className="cv__ghost cv__ghost--sm"
                  data-aprobar-todo
                  title={
                    avisosPorDejar.length > 0
                      ? `Confirma ${aprobables.length === 1 ? "el paso" : `los ${aprobables.length} pasos`} y deja como están ${avisosPorDejar.length === 1 ? "el aviso" : `los ${avisosPorDejar.length} avisos`} de la IA. Lo que falta de verdad no se aprueba.`
                      : "Confirma de una vez todos los pasos que se pueden confirmar."
                  }
                  onClick={aprobarTodo}
                >
                  {avisosPorDejar.length > 0
                    ? `Aprobar todo y dejar ${avisosPorDejar.length === 1 ? "el aviso" : `${avisosPorDejar.length} avisos`} como ${avisosPorDejar.length === 1 ? "está" : "están"}`
                    : "Aprobar todo"}
                </button>
              ) : null}
              <button type="button" className="cv__primary cv__primary--sm" disabled={!sePuedeVer} onClick={onVer}>
                Ver alojamientos y actividades
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

/**
 * Los mismos datos, editables, y agrupados igual que al leerlos.
 *
 * Es el modo «Modificar» de la ventana. Estaba suelto en la columna izquierda
 * como catorce campos en fila; agrupado en los mismos cuatro bloques que la
 * lectura, se corrige donde se acaba de ver el fallo.
 */
function CamposEntendido({
  entendido,
  setEntendido,
  form,
  setForm,
  tope,
  setTope,
  requisitos,
  setRequisitos,
  canal,
  setCanal,
  departamento,
  setDepartamento,
  contactoCrm,
}: {
  entendido: NormalizedRequestDraft;
  setEntendido: (valor: NormalizedRequestDraft) => void;
  form: ParseTripRequestInput;
  setForm: (valor: ParseTripRequestInput) => void;
  tope: number | null;
  setTope: (valor: number | null) => void;
  requisitos: string[];
  setRequisitos: (valor: string[]) => void;
  canal: ClientSegment;
  setCanal: (valor: ClientSegment) => void;
  departamento: "GROUPS" | "SPORTS" | "";
  setDepartamento: (valor: "GROUPS" | "SPORTS" | "") => void;
  contactoCrm: ContactoDelCrm | null;
}) {
  const clientesEspeciales = useClientesEspeciales();
  // Se escribe como texto y se guarda como lista: así la coma que se acaba de
  // teclear no desaparece antes de escribir el siguiente.
  const [requisitosTexto, setRequisitosTexto] = useState(requisitos.join(", "));
  return (
    <>
      <section className="cv__ventbloq">
        <p className="cv__ventbt">El viaje</p>
        <div className="cv__fields">
          <Campo
            etiqueta="Destino"
            valor={entendido.destinationText}
            onChange={(v) => setEntendido({ ...entendido, destinationText: v })}
            resaltar={!entendido.destinationText.trim()}
            ayuda="Busca en toda la comarca: pidiendo Cambrils también salen los de Salou."
          />
          <Campo
            etiqueta="Desde"
            valor={entendido.dateFrom}
            onChange={(v) => setEntendido({ ...entendido, dateFrom: v })}
            placeholder="2027-05-12"
          />
          <Campo
            etiqueta="Hasta"
            valor={entendido.dateTo}
            onChange={(v) => setEntendido({ ...entendido, dateTo: v })}
            placeholder="2027-05-16"
          />
        </div>
      </section>

      <section className="cv__ventbloq">
        <p className="cv__ventbt">El grupo</p>
        <div className="cv__fields">
          <Campo
            etiqueta="Alumnos"
            valor={entendido.participants?.toString() ?? ""}
            onChange={(v) => setEntendido({ ...entendido, participants: Number(v) || null })}
          />
          <Campo
            etiqueta="Profesores"
            valor={entendido.teachers?.toString() ?? ""}
            onChange={(v) => setEntendido({ ...entendido, teachers: Number(v) || null })}
            ayuda="Se alojan y se cobran, muchas veces en habitación individual."
          />
          {/* La edad no estaba y la busqueda la exige: el aviso «hace falta una
              edad o rango de edad» no tenia donde contestarse y dejaba la
              solicitud atascada. Se escriben los DOS campos porque el buscador
              saca el numero de `averageAgeText` cuando no hay guion; solo con
              `ageRangeText` la edad se veria pero no filtraria nada. */}
          <Campo
            etiqueta="Edades"
            valor={entendido.ageRangeText}
            onChange={(v) => {
              const limpio = v.trim();
              const suelta = limpio.match(/^(\d{1,2})$/);
              setEntendido({
                ...entendido,
                ageRangeText: v,
                averageAgeText: suelta ? `${suelta[1]} años` : "",
              });
            }}
            placeholder="15-17, o 15"
            ayuda="Descarta actividades por edad. No es obligatoria."
          />
        </div>
      </section>

      <section className="cv__ventbloq">
        <p className="cv__ventbt">Lo que piden</p>
        <div className="cv__fields">
          <Campo
            etiqueta="Régimen"
            valor={entendido.regimeRequested}
            onChange={(v) => setEntendido({ ...entendido, regimeRequested: v })}
            placeholder="pensión completa"
          />
          <Campo
            etiqueta="Categoría"
            valor={entendido.categoryRequested}
            onChange={(v) => setEntendido({ ...entendido, categoryRequested: v })}
            placeholder="3*"
          />
          {/* El presupuesto sale en el idioma en que llegó la solicitud (Oravia, 23/09/2026). Se lee del
              mensaje, y aquí se puede corregir antes de preparar el documento (17/11/2026). */}
          <label className="cv__field">
            <span>Idioma del documento</span>
            <select
              value={idiomaDelDocumento(entendido.language)}
              onChange={(e) =>
                setEntendido({
                  ...entendido,
                  language: ({ es: "Español", ca: "Catalán", en: "Inglés", fr: "Francés" } as Record<IdiomaDelDocumento, string>)[e.target.value as IdiomaDelDocumento],
                })
              }
            >
              <option value="es">Castellano</option>
              <option value="ca">Catalán</option>
              <option value="en">Inglés</option>
              <option value="fr">Francés</option>
            </select>
            <small>El PDF, la página del enlace y el correo salen en este idioma.</small>
          </label>
          {/* «Tope por alumno» no se entendia. Es el presupuesto que dice el
              colegio, y solo sirve para marcar en la lista lo que se pasa: no
              descarta nada ni cambia ningun precio. */}
          <Campo
            etiqueta="Presupuesto por alumno"
            valor={tope?.toString() ?? ""}
            onChange={(v) => setTope(Number(v) || null)}
            placeholder="sin tope"
            ayuda="Solo marca en la lista lo que se pasa: no descarta nada."
          />
        </div>
        {/* Ruth, 26/10/2026: «durante la edición de la información a tener en
            cuenta no podemos corregir ni añadir información extra». Aquí no
            había dónde: el texto de la petición y los requisitos solo se leían. */}
        <label className="cv__field cv__field--ancho">
          <span>Requisitos especiales</span>
          <input
            value={requisitosTexto}
            onChange={(e) => {
              setRequisitosTexto(e.target.value);
              setRequisitos(e.target.value.split(",").map((r) => r.trim()).filter(Boolean));
            }}
            placeholder="Alergias / dietas especiales, habitaciones de profesores cercanas…"
          />
          <small>Separados por comas. Se comprueban con cada alojamiento.</small>
        </label>
        <label className="cv__field cv__field--ancho">
          <span>Información a tener en cuenta</span>
          <textarea
            rows={5}
            value={entendido.requirementsText}
            onChange={(e) => setEntendido({ ...entendido, requirementsText: e.target.value })}
            placeholder="Lo que pide el colegio y no cabe en los campos de arriba: actividades, horarios, el día del parque…"
          />
          <small>Corrígelo o añade lo que haga falta. Se guarda con la solicitud y en el trato del CRM.</small>
        </label>
      </section>

      <section className="cv__ventbloq">
        <p className="cv__ventbt">El centro y el contacto</p>
        <div className="cv__fields">
          {/* El centro es la CUENTA del CRM. Sin el, la app creaba la cuenta
              con el nombre de la persona y en el Zoho de Oravia quedaron tres
              cuentas llamadas «Marta Ferrer». */}
          <Campo
            etiqueta="Centro"
            valor={form.centreName ?? ""}
            onChange={(v) =>
              setForm({
                ...form,
                centreName: v,
                // El nombre del viaje sigue al centro mientras sea el
                // automático; si lo escribiste a mano, no se toca.
                opportunityName: siguientesNombre(
                  form.opportunityName,
                  form.centreName,
                  v,
                  (entendido?.dateFrom ?? "").slice(0, 4) || null,
                ),
              })
            }
            placeholder="IES Jaume Balmes"
            resaltar={!(form.centreName ?? "").trim()}
            ayuda="El colegio, club o agencia. Es lo que da nombre a la cuenta en Zoho."
          />
          <Campo
            etiqueta="Correo del centro"
            valor={form.email}
            onChange={(v) => setForm({ ...form, email: v })}
            placeholder="direccion@colegio.es"
            resaltar={!form.email.trim()}
          />
          <Campo
            etiqueta="Contacto · nombre"
            valor={form.firstName}
            onChange={(v) => setForm({ ...form, firstName: v })}
            placeholder="Marta"
            resaltar={!form.firstName.trim()}
          />
          <Campo
            etiqueta="Contacto · apellidos"
            valor={form.lastName}
            onChange={(v) => setForm({ ...form, lastName: v })}
            placeholder="Ferrer"
            resaltar={!form.lastName.trim()}
          />
          <Campo
            etiqueta="Nombre del viaje"
            valor={form.opportunityName ?? ""}
            onChange={(v) => setForm({ ...form, opportunityName: v })}
            placeholder="IES JAUME BALMES 2027"
          />
          {/* Sin esto no se sabe qué tarifa aplica: el mismo hotel tiene una
              general y otra pactada con un cliente especial (el turoperador
              suizo, Azul Marino). */}
          <label className="cv__field">
            <span>Cotizamos para</span>
            <select value={canal} onChange={(evento) => setCanal(evento.target.value as ClientSegment)}>
              <option value="GENERIC">Colegio, club o agencia</option>
              {clientesEspeciales.map((c) => (
                <option key={c.codigo} value={c.codigo}>
                  Cliente especial · {c.nombre}
                </option>
              ))}
            </select>
          </label>
          {/* El departamento decide DOS cosas: el campo «Departamento» del
              trato -que Oravia rellena en el 99% de los suyos- y desde qué
              buzón sale el correo. Iban por separado: sin departamento el
              correo salía igualmente de Grupos y el trato se quedaba sin
              clasificar. Viene relleno con el del usuario; quien lo tiene no lo
              toca nunca, y un ADMIN -que es rol global y no tiene- lo elige. */}
          <label className={departamento ? "cv__field" : "cv__field cv__field--ojo"}>
            <span>Departamento</span>
            <select
              value={departamento}
              onChange={(evento) => setDepartamento(evento.target.value as "GROUPS" | "SPORTS" | "")}
            >
              <option value="">Sin elegir</option>
              <option value="GROUPS">Grupos</option>
              <option value="SPORTS">Turismo Deportivo</option>
            </select>
            <small>
              Clasifica el trato en el CRM, elige el buzón desde el que sale el correo y qué tarifas de
              hotel se ofrecen.
            </small>
          </label>
        </div>
        {/* Que el contacto venga del CRM hay que decirlo: si no, el operador no
            sabe si lo escribió él o si son los datos buenos de Zoho, y vuelve a
            teclearlo por si acaso. */}
        {contactoCrm ? (
          <p className="cv__crmhit">
            <b>{contactoCrm.fullName}</b> ya está en el CRM
            {contactoCrm.accountName ? ` · ${contactoCrm.accountName}` : ""}
          </p>
        ) : null}
      </section>
    </>
  );
}

function textoDeAyuda(hueco: Hueco | null, mensajes: number): string {
  if (!hueco) {
    return mensajes === 0
      ? "Hola, somos el IES… queremos un fin de curso a…"
      : "Escribe o pega lo siguiente que te digan…";
  }
  switch (hueco.clave) {
    case "destinationText":
      return "Salou, Cambrils, Andorra…";
    case "dateFrom":
      return "12/05/2027 · o «del 12 al 16 de mayo de 2027»";
    case "dateTo":
      return "16/05/2027";
    case "participants":
      return "48";
    case "teachers":
      return "4";
    case "topePorAlumno":
      return "300";
    default:
      return "Escribe la respuesta…";
  }
}

/**
 * Los atajos de una pregunta: elegir de una lista y «No lo han dicho».
 *
 * Aquí NO hay ninguna casilla de texto. La había, y con el compositor de abajo
 * quedaban dos sitios donde escribir la misma respuesta: «no pueden haber dos
 * casillas de respuesta». Lo que se escribe va siempre al compositor; esto son
 * solo las respuestas de un toque.
 */
function RespuestaAlHueco({
  hueco,
  onContestar,
}: {
  hueco: Hueco;
  onContestar: (hueco: Hueco, valor: string | string[] | number | null, dicho: string) => void;
}) {
  const [marcados, setMarcados] = useState<string[]>([]);

  // Al cambiar de pregunta se limpia lo marcado: sin esto, los requisitos
  // señalados se arrastraban a la pregunta siguiente.
  useEffect(() => {
    setMarcados([]);
  }, [hueco.clave, hueco.pregunta]);

  const noLoHanDicho = (
    <button
      type="button"
      className="cv__nodicho"
      onClick={() =>
        onContestar(
          hueco,
          null,
          hueco.clave === "requisitos" ? "No hay nada especial" : "No lo han dicho",
        )
      }
    >
      {hueco.clave === "requisitos" ? "No hay nada especial" : "No lo han dicho"}
    </button>
  );

  if (hueco.tipo === "opciones") {
    return (
      <div className="cv__respuesta">
        <div className="cv__ops">
          {(hueco.opciones ?? []).map((o) => (
            <button
              key={o.valor}
              type="button"
              className="cv__op"
              onClick={() => onContestar(hueco, o.valor, o.etiqueta)}
            >
              {o.etiqueta}
            </button>
          ))}
        </div>
        {noLoHanDicho}
      </div>
    );
  }

  if (hueco.tipo === "varias") {
    const alternar = (valor: string) =>
      setMarcados((ya) => (ya.includes(valor) ? ya.filter((x) => x !== valor) : [...ya, valor]));
    return (
      <div className="cv__respuesta">
        <div className="cv__ops">
          {(hueco.opciones ?? []).map((o) => (
            <button
              key={o.valor}
              type="button"
              className={marcados.includes(o.valor) ? "cv__op is-on" : "cv__op"}
              aria-pressed={marcados.includes(o.valor)}
              onClick={() => alternar(o.valor)}
            >
              {marcados.includes(o.valor) ? "✓ " : ""}
              {o.etiqueta}
            </button>
          ))}
        </div>
        <div className="cv__respuestarow">
          <button
            type="button"
            className="cv__primary cv__primary--sm"
            disabled={marcados.length === 0}
            onClick={() => {
              const dicho = (hueco.opciones ?? [])
                .filter((o) => marcados.includes(o.valor))
                .map((o) => o.etiqueta)
                .join(", ");
              onContestar(hueco, marcados, dicho);
            }}
          >
            Listo
          </button>
          {noLoHanDicho}
        </div>
      </div>
    );
  }

  // Lo que se escribe va al compositor. Aqui solo queda, cuando se puede, la
  // salida: lo que bloquea no se puede saltar, porque sin destino no hay nada
  // que buscar y ofrecerlo solo lleva a una pantalla vacia sin explicacion.
  if (hueco.bloquea) return null;
  return <div className="cv__respuesta">{noLoHanDicho}</div>;
}

function Campo({
  etiqueta,
  valor,
  onChange,
  placeholder,
  resaltar,
  ayuda,
}: {
  etiqueta: string;
  valor: string;
  onChange: (valor: string) => void;
  placeholder?: string;
  resaltar?: boolean;
  /** Una frase bajo el campo, para lo que la etiqueta sola no explica. */
  ayuda?: string;
}) {
  return (
    <label className={resaltar ? "cv__field cv__field--miss" : "cv__field"}>
      <span>{etiqueta}</span>
      <input value={valor} onChange={(evento) => onChange(evento.target.value)} placeholder={placeholder} />
      {ayuda ? <small className="cv__ayuda">{ayuda}</small> : null}
    </label>
  );
}

/**
 * Un ✓, una ✗ o un — por cada cosa que pidió el centro.
 *
 * La tira va en la propia fila, no dentro del detalle: la queja era que había
 * que abrir un popover diminuto para saber si el hotel servía, y con veinte
 * hoteles eso son veinte aperturas. Aquí se ve de un vistazo y el detalle queda
 * para leer la letra pequeña.
 *
 * El guion NO es una cruz. «No consta» quiere decir que el documento del hotel
 * no habla del tema, no que no lo tenga.
 */
function TiraDeEncaje({ encaje, corta = false }: { encaje?: ComprobacionDeEncaje[]; corta?: boolean }) {
  if (!encaje || encaje.length === 0) return null;
  const items = corta ? encaje.slice(0, 4) : encaje;
  const restantes = encaje.length - items.length;

  return (
    <span className="cv__enc">
      {items.map((c, i) => (
        <span
          key={`${c.que}-${i}`}
          className={`cv__encit cv__encit--${c.estado}`}
          title={c.detalle ? `${c.que} · ${c.detalle}` : c.que}
        >
          <b>{c.estado === "cumple" ? "✓" : c.estado === "no_cumple" ? "✗" : "—"}</b>
          {c.que}
        </span>
      ))}
      {restantes > 0 ? <span className="cv__encmas">+{restantes}</span> : null}
    </span>
  );
}

/** Una fecha ISO escrita como la escribiría una persona: «12 may 2027». */
function fechaCorta(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

/**
 * El podio: los tres que mejor encajan con lo que pidió ESTE centro.
 *
 * No es la cabecera de la lista con otro color. La lista ordena por la
 * puntuación de la búsqueda —parecido con los filtros— y el podio por cuántas
 * de las cosas que pidió el colegio cumple cada hotel. Al podio no sube nada
 * que incumpla algo, así que puede tener dos, uno o ninguno.
 */
function Podio({
  tres,
  elegidos,
  delPrograma,
  noches,
  tope,
  onAlternar,
  onDetalle,
}: {
  tres: AccommodationSearchMatch[];
  elegidos: string[];
  /** Las actividades del programa: van en todas las opciones y se suman igual que en la lista. */
  delPrograma: ActivitySearchMatch[];
  noches: number;
  tope: number | null;
  onAlternar: (id: string) => void;
  onDetalle: (id: string) => void;
}) {
  if (tres.length === 0) return null;

  return (
    <section className="cv__podio" aria-label="Los que mejor encajan">
      <p className="cv__podioh">
        <span className="cv__lbl">Los que mejor encajan</span>
        <span>
          Ordenados por lo que pidió el centro y, a igualdad, por precio. Ninguno de estos incumple nada de lo que
          pidieron.
        </span>
      </p>
      <ol className="cv__podiol">
        {tres.map((item, i) => {
          const puesto = elegidos.includes(item.accommodation.id);
          const precio = precioPorAlumno(item, delPrograma, noches);
          return (
            <li key={item.accommodation.id} className={puesto ? "cv__pcard is-on" : "cv__pcard"}>
              <button
                type="button"
                className="cv__pmain"
                onClick={() => onAlternar(item.accommodation.id)}
                aria-pressed={puesto}
              >
                <span className="cv__ppos">{i + 1}º</span>
                <span className="cv__pt">{item.accommodation.accommodationName}</span>
                <span className="cv__ps">
                  {[item.accommodation.categoryType, pensionQueSeCobra(item), item.accommodation.locality]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span className="cv__pp">
                  {euros(precio)}
                  <b>por alumno</b>
                  {tope ? (
                    <i className={precio > tope ? "cv__tope cv__tope--out" : "cv__tope cv__tope--in"}>
                      {precio > tope ? `+${euros(precio - tope)}` : "cabe"}
                    </i>
                  ) : null}
                </span>
                <span className="cv__prazon">{razonDelPodio(item)}</span>
                <TiraDeEncaje encaje={item.encaje} />
                <span className="cv__pcta">{puesto ? "Quitar de las opciones" : "Elegir este"}</span>
              </button>
              <button type="button" className="cv__plink" onClick={() => onDetalle(item.accommodation.id)}>
                Ver todo el detalle
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Qué se está seleccionando exactamente, antes de mandárselo a un colegio.
 *
 * Sustituye al popover de 330 px que enseñaba cuatro líneas. Lo pidió así:
 * «si agrupamos por hotel y en detalles mostramos todo… para que sepamos qué
 * estamos seleccionando y qué estamos reservando para que no haya malentendidos
 * antes de pasar a revisar y enviar».
 *
 * De ahí el orden de los bloques: primero lo que se reserva con su precio
 * —habitación, régimen, temporada, total del grupo—, después lo que pidió el
 * centro punto por punto, y solo entonces las OTRAS tarifas del mismo hotel.
 * Ese último bloque es el que faltaba: el 4R tiene cuarenta tarifas, la
 * búsqueda elige una, y hasta ahora no había forma de saber que existían las
 * demás.
 */
export function DetalleAlojamiento({
  item,
  noches,
  alumnos,
  profesores,
  desde,
  hasta,
  asignacion,
  onAsignar,
  acompanantes = {},
  onAcompanantes = () => {},
}: {
  item: AccommodationSearchMatch;
  noches: number;
  alumnos: number;
  profesores: number;
  desde: string;
  hasta: string;
  asignacion: Record<string, number>;
  onAsignar: (tarifaId: string, cantidad: number) => void;
  /** Profesores y chófer en cada tarifa, y la gratuidad del hotel que se les aplica. */
  acompanantes?: AcompanantesDelHotel;
  onAcompanantes?: (siguiente: AcompanantesDelHotel) => void;
}) {
  const clientesEspeciales = useClientesEspeciales();
  const nAlumno = item.estancia?.noches[0]?.alumno.precio ?? precioDeTarifa(item.rate);
  const nProfesor =
    item.estancia?.noches[0]?.profesor.precio ?? (item.singleRate ? precioDeTarifa(item.singleRate) : nAlumno);
  const dias = Math.max(noches, 1);
  // Alumnos en bloques con otra habitación o con otra pensión (05/11/2026): los
  // del grupo principal y, aparte, cada bloque con su precio.
  const alumnosOtros = item.estancia?.noches[0]?.alumnosOtros ?? [];
  const alumnosAqui = Math.max(alumnos - alumnosOtros.reduce((s, g) => s + g.cantidad, 0), 0);
  const totalDeBloques = (clave: "alumnosOtros" | "profesoresOtros" | "choferOtros") =>
    (item.estancia?.noches ?? []).reduce((s, n) => s + (n[clave] ?? []).reduce((a, g) => a + g.precio * g.cantidad, 0), 0);
  const totalAlumnosPrincipal = item.estancia
    ? item.estancia.noches.reduce((s, n) => s + n.alumno.precio, 0) * (alumnosOtros.length ? alumnosAqui : alumnos)
    : nAlumno * alumnos * dias;
  const totalAlumnos = totalAlumnosPrincipal + (item.estancia ? totalDeBloques("alumnosOtros") : 0);
  // Profesores y chóferes repartidos en varias habitaciones (21/10/2026): los
  // de la habitación principal y, aparte, cada grupo con su precio.
  const profesoresOtros = item.estancia?.noches[0]?.profesoresOtros ?? [];
  const choferOtros = item.estancia?.noches[0]?.choferOtros ?? [];
  const profesoresAqui = Math.max(profesores - profesoresOtros.reduce((s, g) => s + g.cantidad, 0), 0);
  const choferAqui = Math.max((item.estancia?.chofer ?? 0) - choferOtros.reduce((s, g) => s + g.cantidad, 0), 0);
  // Profesores y chófer por tarifa, y la gratuidad del hotel (06/11/2026).
  const choferTotal = item.estancia?.chofer ?? 0;
  const gratuidad = gratuidadDeHotel(item.accommodation.freePolicy);
  const plazasGratis = gratuidad ? Math.floor(alumnos / gratuidad.cada) * gratuidad.gratis : null;
  const asigProfesores = acompanantes.profesores ?? {};
  const asigChofer = acompanantes.chofer ?? {};
  const gratisProfesores = acompanantes.gratisProfesores ?? 0;
  const gratisChofer = acompanantes.gratisChofer ?? 0;
  const suma = (r: Record<string, number>, salvo?: string) =>
    Object.entries(r).reduce((s, [k, n]) => (k === salvo ? s : s + n), 0);
  /** Cuántos caben aún en una tarifa (o en la gratuidad) sin pasar de los que van. */
  const huecoDeProfesores = (tarifaId: string) => Math.max(profesores - suma(asigProfesores, tarifaId) - gratisProfesores, 0);
  const huecoDeChofer = (tarifaId: string) => Math.max(choferTotal - suma(asigChofer, tarifaId) - gratisChofer, 0);
  const ponerEnTarifa = (quien: "profesores" | "chofer", tarifaId: string, cantidad: number) => {
    const tope = quien === "profesores" ? huecoDeProfesores(tarifaId) : huecoDeChofer(tarifaId);
    const n = Math.min(Math.max(Math.floor(cantidad || 0), 0), tope);
    onAcompanantes({ ...acompanantes, [quien]: { ...(acompanantes[quien] ?? {}), [tarifaId]: n } });
  };
  const ponerGratis = (quien: "profesores" | "chofer", cantidad: number) => {
    const sinTarifa = quien === "profesores" ? profesores - suma(asigProfesores) : choferTotal - suma(asigChofer);
    const otraGratis = quien === "profesores" ? gratisChofer : gratisProfesores;
    const porPlazas = plazasGratis === null ? Infinity : Math.max(plazasGratis - otraGratis, 0);
    const n = Math.min(Math.max(Math.floor(cantidad || 0), 0), Math.max(sinTarifa, 0), porPlazas);
    onAcompanantes({ ...acompanantes, [quien === "profesores" ? "gratisProfesores" : "gratisChofer"]: n });
  };
  const usarLasPlazas = () => {
    const paraProfesores = Math.min(Math.max(profesores - suma(asigProfesores), 0), plazasGratis ?? 0);
    onAcompanantes({ ...acompanantes, gratisProfesores: paraProfesores, gratisChofer: 0 });
  };
  const hayGratuidadQueGestionar = Boolean(item.accommodation.freePolicy) && (profesores > 0 || choferTotal > 0);
  const totalDeGrupos = (clave: "profesoresOtros" | "choferOtros") => totalDeBloques(clave);
  const totalProfesores = item.estancia
    ? item.estancia.noches.reduce((s, n) => s + n.profesor.precio, 0) * profesoresAqui + totalDeGrupos("profesoresOtros")
    : nProfesor * profesores * dias;
  const totalChofer = item.estancia
    ? item.estancia.noches.reduce((s, n) => s + (n.chofer?.precio ?? 0), 0) * choferAqui + totalDeGrupos("choferOtros")
    : 0;
  const total = totalAlumnos + totalProfesores + totalChofer;
  // Con temporadas o pensiones distintas, cada noche tiene su precio: «38,12 €
  // × 25 × 5 noches» con un total que no es esa cuenta despista. Se enseñan
  // las noches de cada precio (20/10/2026).
  const porPrecio = (precios: number[], personas: number): string | null => {
    const grupos: Array<{ precio: number; noches: number }> = [];
    for (const p of precios) {
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.precio === p) ultimo.noches += 1;
      else grupos.push({ precio: p, noches: 1 });
    }
    if (grupos.length < 2) return null;
    return `(${grupos.map((g) => `${g.noches} ${g.noches === 1 ? "noche" : "noches"} a ${euros(g.precio)}`).join(" + ")}) × ${personas}`;
  };
  const tramosAlumno = item.estancia ? porPrecio(item.estancia.noches.map((n) => n.alumno.precio), alumnosOtros.length ? alumnosAqui : alumnos) : null;
  const tramosProfesor = item.estancia ? porPrecio(item.estancia.noches.map((n) => n.profesor.precio), profesoresAqui) : null;
  const tramosChofer = item.estancia
    ? porPrecio(item.estancia.noches.map((n) => n.chofer?.precio ?? 0), choferAqui)
    : null;
  const variasPensiones = item.estancia ? new Set(item.estancia.noches.map((n) => n.regimen)).size > 1 : false;

  // Las tarifas que usa la estancia, con cuántas noches cada una. Con el 4R
  // del 5 al 10/06 son dos: T. Baja (2 noches) y T. Media (3). Antes solo se
  // marcaba la primera y la cabecera decía una sola temporada.
  const todasLasTarifas = [item.rate, ...(item.alternativas ?? [])];
  const nochesPorTarifa = new Map<string, number>();
  for (const n of item.estancia?.noches ?? []) {
    if (n.alumno.tarifaId) nochesPorTarifa.set(n.alumno.tarifaId, (nochesPorTarifa.get(n.alumno.tarifaId) ?? 0) + 1);
  }
  const usadasEnOrden = [...nochesPorTarifa.keys()]
    .map((id) => todasLasTarifas.find((r) => r.id === id))
    .filter((r): r is AccommodationRate => Boolean(r));
  const usaVarias = usadasEnOrden.length > 1;
  const temporadasDeLaEstancia = usaVarias
    ? [...new Set(usadasEnOrden.map((r) => temporadaDe(r)))].map((tmp) => {
        const n = usadasEnOrden
          .filter((r) => temporadaDe(r) === tmp)
          .reduce((s, r) => s + (nochesPorTarifa.get(r.id) ?? 0), 0);
        return `${tmp} (${n} ${n === 1 ? "noche" : "noches"})`;
      })
    : null;
  const tramosDistintos = new Set(todasLasTarifas.map((r) => r.minNights || 1)).size > 1;
  // Profesores y chófer: la tarifa de la que sale su precio (su individual o
  // doble propia; con suplemento, la de los alumnos y se dice el suplemento).
  const nochesPorTarifaDe = (quien: "profesor" | "chofer") => {
    const m = new Map<string, number>();
    for (const n of item.estancia?.noches ?? []) {
      const principal = quien === "profesor" ? (profesoresAqui > 0 ? n.profesor : null) : choferAqui > 0 ? n.chofer : null;
      const grupos = quien === "profesor" ? (n.profesoresOtros ?? []) : (n.choferOtros ?? []);
      const ids = new Set([principal, ...grupos].map((p) => p?.tarifaId).filter((id): id is string => Boolean(id) && id !== n.alumno.tarifaId));
      for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
    }
    return m;
  };
  const tarifasDeProfesores = nochesPorTarifaDe("profesor");
  const tarifasDeChofer = nochesPorTarifaDe("chofer");
  const etiquetaDe = (r: AccommodationRate, quien: string, m: Map<string, number>): string | null => {
    const n = m.get(r.id);
    if (!n) return null;
    return usaVarias || m.size > 1 ? `${quien} · ${n} ${n === 1 ? "noche" : "noches"}` : quien;
  };
  const etiquetasDeProfesoresYChofer = (r: AccommodationRate): string[] =>
    item.estancia
      ? [
          profesores > 0 ? etiquetaDe(r, "profesores", tarifasDeProfesores) : null,
          etiquetaDe(r, "chófer", tarifasDeChofer),
        ].filter((x): x is string => Boolean(x))
      : item.singleRate && r.id === item.singleRate.id
        ? ["profesores"]
        : [];

  const etiquetaAlumnos = (r: AccommodationRate): string | null => {
    if (!item.estancia) return r.id === item.rate.id ? "alumnos" : null;
    const n = nochesPorTarifa.get(r.id);
    if (!n) return null;
    return usaVarias ? `alumnos · ${n} ${n === 1 ? "noche" : "noches"}` : "alumnos";
  };

  const alternativas = item.alternativas ?? [];
  // «3 noches · 20 pax»: el mínimo de noches y, si el documento lo dice, de plazas.
  const minimoDe = (r: AccommodationRate) =>
    [r.minNights ? `${r.minNights} ${r.minNights === 1 ? "noche" : "noches"}` : null, r.minPax ? `${r.minPax} pax` : null]
      .filter(Boolean)
      .join(" · ") || "—";
  const nombreTarifa = (r: AccommodationRate) =>
    [etiquetaDeRegimen(r.boardType), r.occupancyLabel, r.unitName, r.includedService].filter(Boolean).join(" · ") ||
    "sin describir";
  // Las alternativas, ordenadas como se leen: por régimen y, dentro, por precio.
  const alternativasOrdenadas = [...alternativas].sort(
    (a, b) => ordenRegimen(a.boardType) - ordenRegimen(b.boardType) || precioDeTarifa(a) - precioDeTarifa(b),
  );

  // Dos tarifas con la misma descripcion y distinto precio son dos cosas
  // distintas que el documento no distinguio: el Santa Monica tiene media
  // pension a 28,75 EUR y a 51,75 EUR para las mismas fechas, y en el catalogo
  // no hay nada -ni habitacion, ni servicio, ni hoja de origen- que diga en que
  // se diferencian. Callarlo seria dejar elegir a ciegas.
  // Misma temporada y mismo tramo por noches: dos precios de T. Baja y T.
  // Media, o de «desde 1» y «desde 3» noches, no son indistinguibles (20/10/2026).
  const descripciones = [item.rate, ...alternativas].map(
    (r) => `${nombreTarifa(r)}|${temporadaDe(r)}|${r.minNights || 1}`,
  );
  const hayIndistinguibles = descripciones.some((d, i) => descripciones.indexOf(d) !== i);

  return (
    <div className="cv__det" role="region" aria-label={`Detalle de ${item.accommodation.accommodationName}`}>
      {/* 1 · Lo que se reserva. Es la razon de ser de este panel. */}
      <div className="cv__detbloq">
        <p className="cv__deth">Esto es lo que vas a reservar</p>
        <p className="cv__detsub">
          {item.accommodation.accommodationName}
          {item.accommodation.locality ? ` · ${item.accommodation.locality}` : ""}
          {item.accommodation.categoryType ? ` · ${item.accommodation.categoryType}` : ""}
        </p>
        <dl className="cv__detgrid">
          <div>
            <dt>Estancia</dt>
            <dd>
              {dias} {dias === 1 ? "noche" : "noches"}
              {desde && hasta ? ` · ${fechaCorta(desde)} → ${fechaCorta(hasta)}` : ""}
            </dd>
          </div>
          <div>
            <dt>Grupo</dt>
            <dd>
              {alumnos} {alumnos === 1 ? "alumno" : "alumnos"}
              {profesores > 0 ? ` · ${profesores} ${profesores === 1 ? "profesor" : "profesores"}` : ""}
              {item.estancia && item.estancia.chofer > 0
                ? ` · ${item.estancia.chofer} ${item.estancia.chofer === 1 ? "chófer" : "chóferes"}`
                : ""}
            </dd>
          </div>
          <div>
            <dt>Régimen</dt>
            <dd>{pensionQueSeCobra(item) || "sin especificar en la tarifa"}</dd>
          </div>
          <div>
            <dt>Habitación</dt>
            <dd>
              {/* De cada uno: los alumnos en la de su tarifa; profesores y chófer
                  en la que diga la estancia, con su suplemento (20/10/2026). */}
              {item.estancia && item.estancia.noches[0]
                ? [
                    alumnosOtros.length
                      ? `alumnos: ${[
                          ...(alumnosAqui > 0 ? [`${alumnosAqui} en ${item.rate.occupancyLabel || "la de la tarifa"}`] : []),
                          ...alumnosOtros.map((g) => `${g.cantidad} en ${g.como}`),
                        ].join(" y ")}`
                      : `alumnos en ${item.rate.occupancyLabel || "la de la tarifa"}`,
                    profesores > 0
                      ? profesoresOtros.length
                        ? `profesores: ${[
                            ...(profesoresAqui > 0 ? [`${profesoresAqui} en ${item.estancia.noches[0].profesor.como}`] : []),
                            ...profesoresOtros.map((g) => `${g.cantidad} en ${g.como}`),
                          ].join(" y ")}`
                        : `profesores en ${item.estancia.noches[0].profesor.como}`
                      : "",
                    item.estancia.chofer > 0
                      ? choferOtros.length
                        ? `chóferes: ${[
                            ...(choferAqui > 0 && item.estancia.noches[0].chofer ? [`${choferAqui} en ${item.estancia.noches[0].chofer.como}`] : []),
                            ...choferOtros.map((g) => `${g.cantidad} en ${g.como}`),
                          ].join(" y ")}`
                        : item.estancia.noches[0].chofer
                          ? `${item.estancia.chofer === 1 ? "chófer" : "chóferes"} en ${item.estancia.noches[0].chofer.como}`
                          : ""
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : item.rate.occupancyLabel || "la que trae la tarifa (sin detallar)"}
            </dd>
          </div>
          {item.rate.includedService ? (
            <div>
              <dt>Incluye además</dt>
              <dd>{item.rate.includedService}</dd>
            </div>
          ) : null}
          <div>
            <dt>{temporadasDeLaEstancia && temporadasDeLaEstancia.length > 1 ? "Temporadas" : "Temporada"}</dt>
            <dd>
              {temporadasDeLaEstancia && temporadasDeLaEstancia.length > 1
                ? temporadasDeLaEstancia.join(" · ")
                : temporadaDe(item.rate)}
            </dd>
          </div>
          {item.rate.minNights ? (
            <div>
              {/* El 4R cobra distinto con 1-2, 3 o 4 noches: no es una estancia
                  mínima, es el tramo que toca por las noches del viaje. */}
              <dt>{tramosDistintos ? "Tramo por noches" : "Estancia mínima"}</dt>
              <dd>
                {tramosDistintos ? `desde ${item.rate.minNights} noches` : `${item.rate.minNights} noches`}
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Tarifa</dt>
            <dd>{canalEnPalabras(item.rate.clientSegment, clientesEspeciales)}</dd>
          </div>
        </dl>

        <table className="cv__dettabla cv__dettabla--precio">
          <tbody>
            <tr>
              <th scope="row">Alumnos</th>
              <td>
                {tramosAlumno ?? `${euros(nAlumno)} × ${alumnosOtros.length ? alumnosAqui : alumnos} × ${dias} ${dias === 1 ? "noche" : "noches"}`}
                {alumnosOtros.length ? " · grupo principal" : ""}
              </td>
              <td className="cv__num">{euros(totalAlumnosPrincipal)}</td>
            </tr>
            {item.estancia
              ? alumnosOtros.map((g, i) => {
                  const precios = item.estancia!.noches.map((n) => n.alumnosOtros?.[i]?.precio ?? 0);
                  return (
                    <tr key={`alum-${i}`}>
                      <th scope="row">Alumnos</th>
                      <td>
                        {porPrecio(precios, g.cantidad) ?? `${euros(precios[0] ?? 0)} × ${g.cantidad} × ${dias} ${dias === 1 ? "noche" : "noches"}`}
                        {` · ${g.como}`}
                        {g.regimen !== item.estancia!.noches[0]?.regimen ? `, ${etiquetaDeRegimen(g.regimen).toLowerCase()}` : ""}
                      </td>
                      <td className="cv__num">{euros(precios.reduce((s, p) => s + p, 0) * g.cantidad)}</td>
                    </tr>
                  );
                })
              : null}
            {profesores > 0 && (profesoresAqui > 0 || !item.estancia) ? (
              <tr>
                <th scope="row">Profesores</th>
                <td>
                  {tramosProfesor ?? `${euros(nProfesor)} × ${item.estancia ? profesoresAqui : profesores} × ${dias} ${dias === 1 ? "noche" : "noches"}`}
                  {/* Sin tarifa individual los profesores se cotizan al precio de
                      los alumnos. Callarlo es prometer una habitacion individual
                      que nadie ha tarifado. */}
                  {item.estancia
                    ? ` · ${item.estancia.noches[0]?.profesor.como ?? ""}${
                        item.estancia.noches.some((n) => n.profesor.regimen !== n.regimen)
                          ? `, ${etiquetaDeRegimen(item.estancia.noches[0].profesor.regimen).toLowerCase()}`
                          : ""
                      }`
                    : item.singleRate
                      ? " · uso individual"
                      : " · sin tarifa individual: mismo precio"}
                </td>
                <td className="cv__num">
                  {euros(
                    profesoresOtros.length && item.estancia
                      ? item.estancia.noches.reduce((s, n) => s + n.profesor.precio, 0) * profesoresAqui
                      : totalProfesores,
                  )}
                </td>
              </tr>
            ) : null}
            {item.estancia
              ? profesoresOtros.map((g, i) => {
                  const precios = item.estancia!.noches.map((n) => n.profesoresOtros?.[i]?.precio ?? 0);
                  return (
                    <tr key={`prof-${i}`}>
                      <th scope="row">Profesores</th>
                      <td>
                        {porPrecio(precios, g.cantidad) ?? `${euros(precios[0] ?? 0)} × ${g.cantidad} × ${dias} ${dias === 1 ? "noche" : "noches"}`}
                        {` · ${g.como}`}
                        {g.regimen !== item.estancia!.noches[0]?.regimen ? `, ${etiquetaDeRegimen(g.regimen).toLowerCase()}` : ""}
                      </td>
                      <td className="cv__num">{euros(precios.reduce((s, p) => s + p, 0) * g.cantidad)}</td>
                    </tr>
                  );
                })
              : null}
            {item.estancia && choferAqui > 0 ? (
              <tr>
                <th scope="row">Chófer</th>
                <td>
                  {tramosChofer ??
                    `${euros(item.estancia.noches[0]?.chofer?.precio ?? 0)} × ${choferAqui} × ${dias} ${dias === 1 ? "noche" : "noches"}`}{" "}
                  · {item.estancia.noches[0]?.chofer?.como}
                  {item.estancia.noches.some((n) => n.chofer && n.chofer.regimen !== n.regimen)
                    ? `, ${etiquetaDeRegimen(item.estancia.noches[0]?.chofer?.regimen ?? "").toLowerCase()}`
                    : ""}
                </td>
                <td className="cv__num">
                  {euros(item.estancia.noches.reduce((s, n) => s + (n.chofer?.precio ?? 0), 0) * choferAqui)}
                </td>
              </tr>
            ) : null}
            {item.estancia
              ? choferOtros.map((g, i) => {
                  const precios = item.estancia!.noches.map((n) => n.choferOtros?.[i]?.precio ?? 0);
                  return (
                    <tr key={`chof-${i}`}>
                      <th scope="row">Chófer</th>
                      <td>
                        {porPrecio(precios, g.cantidad) ?? `${euros(precios[0] ?? 0)} × ${g.cantidad} × ${dias} ${dias === 1 ? "noche" : "noches"}`}
                        {` · ${g.como}`}
                        {g.regimen !== item.estancia!.noches[0]?.regimen ? `, ${etiquetaDeRegimen(g.regimen).toLowerCase()}` : ""}
                      </td>
                      <td className="cv__num">{euros(precios.reduce((s, p) => s + p, 0) * g.cantidad)}</td>
                    </tr>
                  );
                })
              : null}
            {item.estancia && variasPensiones ? (
              <tr>
                <th scope="row">Pensión</th>
                <td colSpan={2}>
                  {item.estancia.tramos
                    .map((tr) => `${tr.noches} ${tr.noches === 1 ? "noche" : "noches"} en ${tr.regimen} a ${euros(tr.alumno.precio)}`)
                    .join(" · ")}
                </td>
              </tr>
            ) : null}
            <tr className="cv__dettotal">
              <th scope="row">Total del alojamiento</th>
              <td>solo el hotel, sin actividades</td>
              <td className="cv__num">{euros(total)}</td>
            </tr>
          </tbody>
        </table>
        {item.estancia && item.estancia.avisos.length > 0 ? (
          <ul className="cv__detavisos">
            {item.estancia.avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {/* 2 · Contra lo que pidio el centro, punto por punto. */}
      {item.encaje && item.encaje.length > 0 ? (
        <div className="cv__detbloq">
          <p className="cv__deth">Lo que pidió el centro</p>
          <ul className="cv__detenc">
            {item.encaje.map((c, i) => (
              <li key={`${c.que}-${i}`} className={`cv__detenc--${c.estado}`}>
                <b>{c.estado === "cumple" ? "✓" : c.estado === "no_cumple" ? "✗" : "—"}</b>
                <span>
                  {c.que}
                  {c.detalle ? <em>{c.detalle}</em> : null}
                </span>
              </li>
            ))}
          </ul>
          <p className="cv__detnota">
            Un guion no es un no: quiere decir que el documento de este hotel no habla del tema. Hay que
            preguntárselo antes de prometerlo.
          </p>
        </div>
      ) : null}

      {/* 3 · Las demas tarifas del mismo hotel. Esto es lo que no existia. */}
      {alternativas.length > 0 || hayGratuidadQueGestionar ? (
        <div className="cv__detbloq">
          <p className="cv__deth">
            Lo que tiene este hotel para estas fechas{" "}
            <span className="cv__detn">{alternativas.length + 1}</span>
          </p>
          <div className="cv__detscroll">
            <table className="cv__dettabla">
              <thead>
                <tr>
                  <th scope="col">Tarifa</th>
                  <th scope="col">Temporada</th>
                  <th scope="col">Mín.</th>
                  <th scope="col" className="cv__num">
                    Por persona y noche
                  </th>
                  <th scope="col" className="cv__num" title="Cuántos alumnos van en cada tarifa">
                    Alumnos
                  </th>
                  {profesores > 0 ? (
                    <th scope="col" className="cv__num" title="Cuántos profesores van en cada tarifa">
                      Profesores
                    </th>
                  ) : null}
                  {choferTotal > 0 ? (
                    <th scope="col" className="cv__num" title="Cuántos chóferes van en cada tarifa">
                      Chófer
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                <tr className={etiquetaAlumnos(item.rate) ? "cv__detsel" : undefined}>
                  <td title={item.rate.rawText || undefined}>
                    {nombreTarifa(item.rate)}
                    {etiquetaAlumnos(item.rate) ? (
                      <>
                        {" "}
                        <span className="cv__detchip">{etiquetaAlumnos(item.rate)}</span>
                      </>
                    ) : null}
                  </td>
                  <td>{temporadaDe(item.rate)}</td>
                  <td>{minimoDe(item.rate)}</td>
                  <td className="cv__num">{euros(precioDeTarifa(item.rate))}</td>
                  {/* La elegida lleva los alumnos que no se asignen a otra tarifa. */}
                  <td className="cv__num cv__detasig" title="Los alumnos que no asignes a otra tarifa van en esta">
                    <b>{alumnos > 0 ? alumnosAqui : "—"}</b>
                  </td>
                  {profesores > 0 ? (
                    <td className="cv__num cv__detasig" title="Los profesores que no asignes a otra tarifa ni a la gratuidad van en esta">
                      <b>{profesoresAqui}</b>
                    </td>
                  ) : null}
                  {choferTotal > 0 ? (
                    <td className="cv__num cv__detasig" title="Los chóferes que no asignes a otra tarifa ni a la gratuidad van en esta">
                      <b>{choferAqui}</b>
                    </td>
                  ) : null}
                </tr>
                {alternativasOrdenadas.map((r) => (
                  <tr
                    key={r.id}
                    className={
                      etiquetasDeProfesoresYChofer(r).length ||
                      etiquetaAlumnos(r) ||
                      (asignacion[r.id] ?? 0) > 0 ||
                      (asigProfesores[r.id] ?? 0) > 0 ||
                      (asigChofer[r.id] ?? 0) > 0
                        ? "cv__detsel"
                        : undefined
                    }
                  >
                    <td title={r.rawText || undefined}>
                      {nombreTarifa(r)}
                      {etiquetaAlumnos(r) ? (
                        <>
                          {" "}
                          <span className="cv__detchip">{etiquetaAlumnos(r)}</span>
                        </>
                      ) : null}
                      {etiquetasDeProfesoresYChofer(r).map((e) => (
                        <span key={e}>
                          {" "}
                          <span className="cv__detchip">{e}</span>
                        </span>
                      ))}
                      {(asignacion[r.id] ?? 0) > 0 ? (
                        <>
                          {" "}
                          <span className="cv__detchip">
                            {asignacion[r.id]} {asignacion[r.id] === 1 ? "alumno" : "alumnos"}
                          </span>
                        </>
                      ) : null}
                      {(asigProfesores[r.id] ?? 0) > 0 ? (
                        <>
                          {" "}
                          <span className="cv__detchip">
                            {asigProfesores[r.id]} {asigProfesores[r.id] === 1 ? "profesor" : "profesores"}
                          </span>
                        </>
                      ) : null}
                      {(asigChofer[r.id] ?? 0) > 0 ? (
                        <>
                          {" "}
                          <span className="cv__detchip">
                            {asigChofer[r.id]} {asigChofer[r.id] === 1 ? "chófer" : "chóferes"}
                          </span>
                        </>
                      ) : null}
                    </td>
                    <td>{temporadaDe(r)}</td>
                    <td>{minimoDe(r)}</td>
                    <td className="cv__num">{euros(precioDeTarifa(r))}</td>
                    <td className="cv__num cv__detasig">
                      <input
                        type="number"
                        min={0}
                        max={Math.max(alumnosAqui + (asignacion[r.id] ?? 0) - 1, 0)}
                        value={asignacion[r.id] ?? 0}
                        disabled={!item.estancia || alumnos < 2}
                        aria-label={`Alumnos en ${nombreTarifa(r)}`}
                        onChange={(e) => onAsignar(r.id, Math.floor(Number(e.target.value) || 0))}
                      />
                    </td>
                    {profesores > 0 ? (
                      <td className="cv__num cv__detasig">
                        <input
                          type="number"
                          min={0}
                          max={huecoDeProfesores(r.id)}
                          value={asigProfesores[r.id] ?? 0}
                          disabled={!item.estancia}
                          aria-label={`Profesores en ${nombreTarifa(r)}`}
                          onChange={(e) => ponerEnTarifa("profesores", r.id, Number(e.target.value))}
                        />
                      </td>
                    ) : null}
                    {choferTotal > 0 ? (
                      <td className="cv__num cv__detasig">
                        <input
                          type="number"
                          min={0}
                          max={huecoDeChofer(r.id)}
                          value={asigChofer[r.id] ?? 0}
                          disabled={!item.estancia}
                          aria-label={`Chófer en ${nombreTarifa(r)}`}
                          onChange={(e) => ponerEnTarifa("chofer", r.id, Number(e.target.value))}
                        />
                      </td>
                    ) : null}
                  </tr>
                ))}
                {hayGratuidadQueGestionar ? (
                  <tr className={gratisProfesores + gratisChofer > 0 ? "cv__detsel" : undefined} data-gratuidad>
                    <td colSpan={3} title={item.accommodation.freePolicy || undefined}>
                      <b>Gratuidad del hotel</b>{" "}
                      <span className="cv__detchip">
                        {gratuidad
                          ? `${gratuidad.gratis} cada ${gratuidad.cada}${
                              plazasGratis !== null ? ` · con ${alumnos} alumnos: ${plazasGratis} ${plazasGratis === 1 ? "plaza" : "plazas"}` : ""
                            }`
                          : "sin cifra clara en el documento"}
                      </span>
                      <em className="cv__detgrat">{item.accommodation.freePolicy}</em>
                      {gratuidad && plazasGratis && profesores > 0 && gratisProfesores + gratisChofer === 0 ? (
                        <button type="button" className="cv__detusar" disabled={!item.estancia} onClick={usarLasPlazas}>
                          Usar {Math.min(plazasGratis, Math.max(profesores - suma(asigProfesores), 0))} en profesores
                        </button>
                      ) : null}
                    </td>
                    <td className="cv__num">{euros(0)}</td>
                    <td className="cv__num cv__detasig">—</td>
                    {profesores > 0 ? (
                      <td className="cv__num cv__detasig">
                        <input
                          type="number"
                          min={0}
                          max={Math.max(Math.min(profesores - suma(asigProfesores), plazasGratis === null ? Infinity : plazasGratis - gratisChofer), 0)}
                          value={gratisProfesores}
                          disabled={!item.estancia}
                          aria-label="Profesores en gratuidad del hotel"
                          onChange={(e) => ponerGratis("profesores", Number(e.target.value))}
                        />
                      </td>
                    ) : null}
                    {choferTotal > 0 ? (
                      <td className="cv__num cv__detasig">
                        <input
                          type="number"
                          min={0}
                          max={Math.max(Math.min(choferTotal - suma(asigChofer), plazasGratis === null ? Infinity : plazasGratis - gratisProfesores), 0)}
                          value={gratisChofer}
                          disabled={!item.estancia}
                          aria-label="Chófer en gratuidad del hotel"
                          onChange={(e) => ponerGratis("chofer", Number(e.target.value))}
                        />
                      </td>
                    ) : null}
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <p className="cv__detnota">
            Las tarifas que valen para alguna noche del viaje (las que no dicen sus fechas también salen).
            Las marcadas son las que se cobran, con sus noches; con suplemento, a profesores y chófer se les
            cobra la de los alumnos más el suplemento. En la columna «Alumnos» se dice cuántos alumnos van en
            cada tarifa (los que no asignes van en la elegida); lo mismo vale para profesores y chófer.
            {hayGratuidadQueGestionar
              ? " La fila de gratuidad es la del documento del hotel: aquí decides cuántos profesores o chóferes ocupan esas plazas (a 0 €); por defecto no se aplica ninguna."
              : ""}{" "}
            La habitación de profesores y chófer que no asignes se cambia en el panel de la estancia, encima de
            la lista.
          </p>
          {hayIndistinguibles ? (
            <p className="cv__detaviso">
              Hay tarifas con la misma descripción y distinto precio. El documento no dejó registrado en qué
              se diferencian —habitación, edificio, servicio—, así que no se puede saber cuál corresponde a
              este grupo sin preguntárselo al hotel.
            </p>
          ) : null}
        </div>
      ) : null}

      {/* 4 · Todo lo que el documento del hotel dice, entero. */}
      {item.accommodation.freePolicy ? (
        <div className="cv__detbloq">
          <p className="cv__deth">Gratuidades</p>
          <p className="cv__dettxt">{item.accommodation.freePolicy}</p>
        </div>
      ) : null}
      {item.accommodation.conditionsText ? (
        <div className="cv__detbloq">
          <p className="cv__deth">Condiciones</p>
          <ul className="cv__detlista">
            {item.accommodation.conditionsText.split(" | ").map((linea, i) => (
              <li key={i}>{linea.replace(/^\[([A-Z_]+)\]\s*/, "")}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {item.accommodation.observations ? (
        <div className="cv__detbloq">
          <p className="cv__deth">Observaciones</p>
          <ul className="cv__detlista">
            {item.accommodation.observations.split(" | ").map((linea, i) => (
              <li key={i}>{linea}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {!item.accommodation.freePolicy &&
      !item.accommodation.conditionsText &&
      !item.accommodation.observations ? (
        <div className="cv__detbloq">
          <p className="cv__detnota">
            De este alojamiento no se publicó ninguna condición ni gratuidad. Si su documento las traía, hay
            que volver a publicarlo: lo que no está aquí tampoco saldrá en el presupuesto.
          </p>
        </div>
      ) : null}

      <p className="cv__detpie">
        De: {item.accommodation.sourceDocumentName || item.accommodation.sourceFile || "origen sin registrar"}
      </p>
    </div>
  );
}

/**
 * El detalle de un hotel, en una ventana sobre el velo.
 *
 * Antes se desplegaba en línea debajo de la fila: con las tres tablas que
 * trae, empujaba la lista entera hacia abajo y había que volver a buscar
 * dónde estabas. Una ventana se lee, se cierra, y la lista no se ha movido.
 * Es el mismo velo que «Lo que hemos entendido».
 */
function VentanaDeDetalle({
  item,
  noches,
  alumnos,
  profesores,
  desde,
  hasta,
  asignacion,
  onAsignar,
  acompanantes,
  onAcompanantes,
  onCerrar,
}: {
  item: AccommodationSearchMatch;
  noches: number;
  alumnos: number;
  profesores: number;
  desde: string;
  hasta: string;
  asignacion: Record<string, number>;
  onAsignar: (tarifaId: string, cantidad: number) => void;
  acompanantes: AcompanantesDelHotel;
  onAcompanantes: (siguiente: AcompanantesDelHotel) => void;
  onCerrar: () => void;
}) {
  // Escape cierra, como cualquier ventana. Sin esto hay que buscar la aspa.
  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [onCerrar]);

  const sub = [
    item.accommodation.categoryType,
    pensionQueSeCobra(item),
    item.accommodation.locality,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className="cv__velo"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle de ${item.accommodation.accommodationName}`}
      onClick={(evento) => {
        // Pulsar fuera de la ventana la cierra; dentro, no.
        if (evento.target === evento.currentTarget) onCerrar();
      }}
    >
      <div className="cv__vent cv__vent--detalle">
        <header className="cv__venth">
          <div>
            <p className="cv__venttl">{item.accommodation.accommodationName}</p>
            {sub ? <p className="cv__ventsub">{sub}</p> : null}
          </div>
          <button type="button" className="cv__ventx" onClick={onCerrar} aria-label="Cerrar">
            ✕
          </button>
        </header>
        <div className="cv__ventb">
          <DetalleAlojamiento
            item={item}
            noches={noches}
            alumnos={alumnos}
            profesores={profesores}
            desde={desde}
            hasta={hasta}
            asignacion={asignacion}
            onAsignar={onAsignar}
            acompanantes={acompanantes}
            onAcompanantes={onAcompanantes}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * La ventana de una actividad: qué tarifa se ha elegido, por qué, y todas las
 * que tiene para este canal, con la elegida marcada. Antes la fila enseñaba un
 * precio sin decir de qué tarifa era, y PortAventura Park tiene 81.
 */
/** «Adulto · Entrada + Ticket Plus · Periodo B» → «Entrada + Ticket Plus». */
const MODALIDADES_DE_ENTRADA = ["Entrada", "Entrada + Ticket Plus", "Entrada + Ticket Plus + Express 10"];
function modalidadDe(etiqueta: string | null | undefined): string | null {
  const partes = (etiqueta ?? "").split(" · ").map((p) => p.trim());
  return partes.find((p) => MODALIDADES_DE_ENTRADA.includes(p)) ?? null;
}
const ORDEN_DE_CATEGORIA = ["júnior", "primaria", "joven", "secundaria", "adulto", "sénior", "discapacidad"];
/**
 * Las tarifas en el orden en que se leen: por modalidad (Entrada, + Ticket
 * Plus, + Express) y, dentro, por categoría (PROMO aparte) y periodo. Si la
 * actividad no tiene modalidades, tal cual.
 */
function ordenarPorModalidad<T extends { ageLabel: string | null }>(tarifas: T[]): Array<{ r: T; cabecera: string | null }> {
  if (!tarifas.some((r) => modalidadDe(r.ageLabel))) return tarifas.map((r) => ({ r, cabecera: null }));
  const categoria = (r: T) => {
    const e = (r.ageLabel ?? "").toLowerCase();
    const i = ORDEN_DE_CATEGORIA.findIndex((c) => e.includes(c));
    return (e.startsWith("promo") ? 100 : 0) + (i < 0 ? 50 : i);
  };
  const periodo = (r: T) => /periodo\s+([a-f])/i.exec(r.ageLabel ?? "")?.[1]?.toUpperCase() ?? "";
  const ordenadas = [...tarifas].sort(
    (a, b) =>
      MODALIDADES_DE_ENTRADA.indexOf(modalidadDe(a.ageLabel) ?? "") - MODALIDADES_DE_ENTRADA.indexOf(modalidadDe(b.ageLabel) ?? "") ||
      categoria(a) - categoria(b) ||
      periodo(a).localeCompare(periodo(b)),
  );
  return ordenadas.map((r, i) => {
    const m = modalidadDe(r.ageLabel);
    return { r, cabecera: i === 0 || modalidadDe(ordenadas[i - 1].ageLabel) !== m ? (m ?? "Otras") : null };
  });
}
/** Lo que dicen las condiciones del proveedor de esa modalidad (PortAventura: cuándo vale el Express). */
function notaDeModalidad(modalidad: string, condiciones: Array<{ policyText: string }>): string | null {
  const de = (patron: RegExp) => condiciones.find((c) => patron.test(c.policyText))?.policyText ?? null;
  if (modalidad.includes("Express")) {
    const c = de(/Express 10: sujeto a disponibilidad|únicamente son válidos/i);
    const cuando = c ? /lunes a viernes[^.]*/i.exec(c)?.[0] : null;
    return cuando ? `solo ${cuando.replace(/,\s*$/, "")}` : null;
  }
  if (modalidad.includes("Ticket Plus")) {
    const c = de(/Ticket Plus: los paquetes/i);
    return c ? "con un menú y una bebida por día de visita" : null;
  }
  return null;
}

/**
 * Lo que pide el mensaje en actividades, y qué ha pasado con cada una.
 *
 * Ruth, 26/10/2026: «no veo la manera de añadir las actividades adicionales,
 * las tenemos que elegir del desplegable, ¿sería posible añadirlo de
 * entrada?». Lo que tiene una actividad clara ya está en el programa; lo que
 * tiene varias (multiaventura en Cambrils: nueve de Saltapark) abre el buscador
 * con ellas; lo que no está en el catálogo se dice.
 */
function PedidasDelMensaje({
  pedidas,
  catalogo,
  programa,
  onBuscar,
}: {
  pedidas: ActividadPedida[];
  catalogo: Array<{ id: string; activityName: string; locationMain?: string | null; supplierName?: string | null }>;
  programa: string[];
  onBuscar: (texto: string) => void;
}) {
  if (!pedidas.length) return null;
  return (
    <div className="cv__pedidas">
      <p className="cv__pedidast">Lo que pide el mensaje</p>
      <ul>
        {pedidas.map((p) => {
          const candidatas = candidatasDe(p, catalogo);
          const puestas = candidatas.filter((c) => programa.includes(c.id));
          const periodo = p.fecha && usaCalendarioDePortAventura(p) ? periodoDePortAventura(p.fecha) : null;
          const detalle = [
            p.lugar ? `en ${p.lugar}` : null,
            p.modalidad,
            p.fecha ? `el ${diaCorto(p.fecha)}${periodo && periodo !== "CERRADO" ? ` · periodo ${periodo}` : ""}` : null,
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={p.clave} className={puestas.length ? "is-ok" : candidatas.length ? "is-elegir" : "is-no"}>
              <b>{p.etiqueta}</b>
              {detalle ? <span> · {detalle}</span> : null}
              <span className="cv__pedidasq">
                {puestas.length ? (
                  <>En el programa: {puestas.map((c) => c.activityName).join(", ")}</>
                ) : candidatas.length ? (
                  <button type="button" className="cv__link" onClick={() => onBuscar(p.busqueda)}>
                    Elegir entre {candidatas.length} {candidatas.length === 1 ? "actividad" : "actividades"}
                  </button>
                ) : (
                  <>No está en el catálogo: añádela con «+ Fuera del catálogo»</>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** «jue 17/04». */
function diaCorto(fechaISO: string): string {
  const d = new Date(`${fechaISO.slice(0, 10)}T12:00:00Z`);
  const semana = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][d.getUTCDay()];
  return `${semana} ${fechaISO.slice(8, 10)}/${fechaISO.slice(5, 7)}`;
}

function VentanaDeActividad({
  item,
  alumnos,
  profesores,
  edadGrupo,
  lineas,
  contexto,
  fechas,
  diaVisita,
  onDia,
  onCambiar,
  onCerrar,
}: {
  item: ActivitySearchMatch;
  alumnos: number;
  profesores: number;
  edadGrupo: TramoDeEdad | null;
  lineas: LineaDeActividad[];
  contexto: ContextoDelEsbozo;
  fechas: { desde: string; hasta: string };
  /** El día de la actividad (AAAA-MM-DD), si se sabe. */
  diaVisita: string | null;
  onDia: (dia: string | null) => void;
  onCambiar: (lineas: LineaDeActividad[]) => void;
  onCerrar: () => void;
}) {
  const [todosLosPeriodos, setTodosLosPeriodos] = useState(false);
  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [onCerrar]);

  const todas = [item.rate, ...(item.alternativas ?? [])];
  // Lo que no encaja entre el grupo y las tarifas que se usan, y el periodo de
  // PortAventura si el viaje cruza varios (20/10/2026).
  const usadas = todas.filter((r) => lineas.some((l) => l.cantidad > 0 && (l.rateId === r.id || l.rateId === idDeGratuidad(r.id))));
  const avisosGrupo = [...new Set((usadas.length ? usadas : [item.rate]).flatMap((r) => avisosDeLaTarifa(r, alumnos, profesores, edadGrupo)))];
  const porDia = /per[ií]odo/i.test(todas.map((r) => r.ageLabel).join(" ")) ? periodosPorDia(fechas.desde, fechas.hasta) : [];
  const periodosDistintos = [...new Set(porDia.map((d) => d.periodo).filter(Boolean))];
  // El periodo del día de la visita: con él, solo sus tarifas. Ruth, 26/10/2026:
  // «si no aparecen todas las opciones y te obliga a consultar el calendario».
  const periodoDelDia = diaVisita ? periodoDePortAventura(diaVisita) : null;
  const filtrarPorPeriodo = !!periodoDelDia && periodoDelDia !== "CERRADO" && !todosLosPeriodos;
  const delPeriodo = (r: (typeof todas)[number]) => {
    if (!filtrarPorPeriodo) return true;
    const p = /per[ií]odo\s+([a-f])\b/i.exec(r.ageLabel ?? "")?.[1]?.toUpperCase();
    return !p || p === periodoDelDia || cantidadDe(r.id) > 0;
  };
  const elegirDia = (dia: string | null) => {
    onDia(dia);
    const p = dia ? periodoDePortAventura(dia) : null;
    // Cambiar el día rehace las entradas con su periodo: es justo para lo que se elige.
    onCambiar(
      lineasPorDefecto(todas, alumnos, profesores, edadGrupo, {
        ...contexto,
        periodos: p && p !== "CERRADO" ? [p] : periodosDelViaje(fechas.desde, fechas.hasta),
      }),
    );
  };
  const gratuidad = contexto.gratuidad ?? null;
  const rejilla = rejillaDeActividad(
    todas.map((r) => ({
      id: r.id,
      year: r.year,
      ageLabel: r.ageLabel || null,
      label: r.ageLabel || null,
      currency: "EUR",
      amount: r.salePvpAmount > 0 ? r.salePvpAmount : null,
      durationText: r.durationText || null,
      clientSegment: null,
    })),
  );

  const sub = [item.activity.supplierName, item.activity.locationMain, item.activity.durationText]
    .filter(Boolean)
    .join(" · ");

  // Las líneas: una fila por tarifa con su cantidad. Lo que no tiene cantidad
  // no entra. El esbozo se hace por la edad del grupo y se puede rehacer.
  const cantidadDe = (rateId: string) => lineas.find((l) => l.rateId === rateId)?.cantidad ?? 0;
  const ponerCantidad = (r: (typeof todas)[number], cantidad: number) => {
    const resto = lineas.filter((l) => l.rateId !== r.id);
    // Si ya tenía un precio cambiado a mano, se conserva al cambiar la cantidad.
    const precio = lineas.find((l) => l.rateId === r.id)?.precio ?? r.salePvpAmount;
    const nuevas =
      cantidad > 0 ? [...resto, { rateId: r.id, etiqueta: r.ageLabel || "Tarifa única", precio, cantidad }] : resto;
    onCambiar(nuevas);
  };
  // El precio de un servicio (por hora, por partido, por servicio) se puede cambiar en
  // cada presupuesto. Javier, 26/11/2026, con el arbitraje: «déjalo abierto que lo podamos
  // modificar, a veces cambia dependiendo de la categoría». Las entradas por persona no.
  const precioDe = (r: (typeof todas)[number]) => lineas.find((l) => l.rateId === r.id && l.cantidad > 0)?.precio ?? r.salePvpAmount;
  const ponerPrecio = (r: (typeof todas)[number], precio: number) => {
    if (!(precio >= 0)) return;
    onCambiar(lineas.map((l) => (l.rateId === r.id ? { ...l, precio: Math.round(precio * 100) / 100 } : l)));
  };
  const activas = lineas.filter((l) => l.cantidad > 0);
  const total = totalDeLineas(activas);
  const personasPuestas = activas.reduce((n, l) => n + l.cantidad, 0);
  const grupo = alumnos + profesores;
  const rehacerEsbozo = () => onCambiar(lineasPorDefecto(todas, alumnos, profesores, edadGrupo, contexto));

  return (
    <div
      className="cv__velo"
      role="dialog"
      aria-modal="true"
      aria-label={`Tarifas de ${item.activity.activityName}`}
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) onCerrar();
      }}
    >
      <div className="cv__vent cv__vent--detalle">
        <header className="cv__venth">
          <div>
            <p className="cv__venttl">{item.activity.activityName}</p>
            {sub ? <p className="cv__ventsub">{sub}</p> : null}
          </div>
          <button type="button" className="cv__ventx" onClick={onCerrar} aria-label="Cerrar">
            ✕
          </button>
        </header>
        <div className="cv__ventb">
          <div className="cv__det">
            <div className="cv__detbloq">
              <p className="cv__deth">
                Quién va con qué tarifa
                {grupo > 0 ? <span className="cv__detn">{personasPuestas} de {grupo}</span> : null}
              </p>
              {item.precioAFijar ? (
                <p className="cv__detnota">Esta actividad no tiene precio en el catálogo: se pone en la lista, no aquí.</p>
              ) : (
                <>
                  {porDia.length ? (
                    <div className="cv__dia">
                      <label>
                        <span>Día de la visita</span>
                        <select value={diaVisita ?? ""} onChange={(e) => elegirDia(e.target.value || null)}>
                          <option value="">Sin elegir · el periodo más frecuente del viaje</option>
                          {porDia.map((d) => (
                            <option key={d.fecha} value={d.fecha} disabled={!d.periodo || d.periodo === "CERRADO"}>
                              {diaCorto(d.fecha)} ·{" "}
                              {d.periodo === "CERRADO" ? "parque cerrado" : d.periodo ? `periodo ${d.periodo}` : "sin calendario"}
                            </option>
                          ))}
                        </select>
                      </label>
                      {filtrarPorPeriodo || todosLosPeriodos ? (
                        <button type="button" className="cv__link" onClick={() => setTodosLosPeriodos((v) => !v)}>
                          {todosLosPeriodos ? `Solo las del periodo ${periodoDelDia}` : "Ver todos los periodos"}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  <table className="cv__lineas">
                    <thead>
                      <tr>
                        <th>Tarifa</th>
                        <th>Precio</th>
                        <th>Cuántos</th>
                        <th>Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ordenarPorModalidad(todas.filter((r) => r.salePvpAmount > 0 && delPeriodo(r))).flatMap(({ r, cabecera }) => {
                          const cantidad = cantidadDe(r.id);
                          const filas: ReactNode[] = [];
                          if (cabecera) {
                            const nota = notaDeModalidad(cabecera, item.activity.policies);
                            filas.push(
                              <tr key={`mod-${cabecera}`} className="cv__lineas-mod">
                                <td colSpan={4}>
                                  <b>{cabecera}</b>
                                  {nota ? <small> · {nota}</small> : null}
                                </td>
                              </tr>,
                            );
                          }
                          filas.push(
                            <tr key={r.id} className={cantidad > 0 ? "is-on" : undefined}>
                              <td>
                                {r.ageLabel || "Tarifa única"}
                                {esPorUnidad(r.rateUnit) ? <small> · {textoDeLaUnidad(r)}</small> : null}
                              </td>
                              <td className="cv__lineas-n">
                                {esPorUnidad(r.rateUnit) && cantidad > 0 ? (
                                  <span className="cv__lineas-precio">
                                    <input
                                      type="number"
                                      min={0}
                                      step="0.01"
                                      inputMode="decimal"
                                      value={precioDe(r)}
                                      onChange={(e) => ponerPrecio(r, Number(e.target.value))}
                                      aria-label={`Precio de ${r.ageLabel || "tarifa única"}`}
                                    />
                                    {precioDe(r) !== r.salePvpAmount ? <small>catálogo {euros(r.salePvpAmount)}</small> : null}
                                  </span>
                                ) : (
                                  euros(r.salePvpAmount)
                                )}
                              </td>
                              <td>
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  value={cantidad === 0 ? "" : cantidad}
                                  placeholder="0"
                                  onChange={(e) => ponerCantidad(r, Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                                  aria-label={`Cuántos con ${r.ageLabel || "tarifa única"}`}
                                />
                              </td>
                              <td className="cv__lineas-n">{cantidad > 0 ? euros(precioDe(r) * cantidad) : "—"}</td>
                            </tr>,
                          );
                          return filas;
                        })}
                    </tbody>
                    {lineas
                      .filter((l) => esLineaDeGratuidad(l) && l.cantidad > 0)
                      .map((l) => (
                        <tbody key={l.rateId}>
                          <tr className="is-on">
                            <td>{l.etiqueta}</td>
                            <td className="cv__lineas-n">{euros(0)}</td>
                            <td>
                              <input
                                type="number"
                                min={0}
                                step={1}
                                value={l.cantidad}
                                onChange={(e) => {
                                  const n = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                  const resto = lineas.filter((x) => x.rateId !== l.rateId);
                                  onCambiar(n > 0 ? [...resto, { ...l, cantidad: n }] : resto);
                                }}
                                aria-label={`Cuántos con ${l.etiqueta}`}
                              />
                            </td>
                            <td className="cv__lineas-n">{euros(0)}</td>
                          </tr>
                        </tbody>
                      ))}
                    <tfoot>
                      <tr>
                        <td colSpan={2}>Total del grupo</td>
                        <td className="cv__lineas-n">{personasPuestas || ""}</td>
                        <td className="cv__lineas-n">{activas.length ? euros(total) : "—"}</td>
                      </tr>
                      {activas.length && alumnos > 0 ? (
                        <tr>
                          <td colSpan={3}>Repartido entre los {alumnos} alumnos</td>
                          <td className="cv__lineas-n">{euros(porAlumno(activas, alumnos))} por alumno</td>
                        </tr>
                      ) : null}
                      {(() => {
                        // Lo que lee el colegio en el documento: cada uno lo suyo,
                        // sin cargar a los alumnos lo de los profesores (Ruth, 02/11/2026).
                        const porPersona = activas.length ? preciosPorPersona(activas, alumnos, profesores) : null;
                        if (!porPersona) return null;
                        const deProfesores = textoDeLosProfesores(porPersona);
                        return (
                          <tr>
                            <td colSpan={3}>En el documento del colegio</td>
                            <td className="cv__lineas-n">
                              {euros(porPersona.alumno)} por alumno
                              {deProfesores ? <> · {deProfesores}</> : null}
                            </td>
                          </tr>
                        );
                      })()}
                    </tfoot>
                  </table>
                  <div className="cv__lineas-pie">
                    <button type="button" className="cv__link" onClick={rehacerEsbozo}>
                      Rehacer el esbozo por edad ({alumnos} alumnos, {profesores} profesores)
                    </button>
                    {personasPuestas > 0 && grupo > 0 && personasPuestas !== grupo && !usadas.some((r) => esPorUnidad(r.rateUnit)) ? (
                      <span className="cv__lineas-aviso">
                        Hay {personasPuestas} personas con entrada y el grupo son {grupo}.
                      </span>
                    ) : null}
                  </div>
                  {gratuidad ? <p className="cv__detnota">{textoDeLaGratuidad(gratuidad, alumnos, profesores)}</p> : null}
                  {avisosGrupo.length || (periodosDistintos.length > 1 && !periodoDelDia) ? (
                    <ul className="cv__detavisos">
                      {avisosGrupo.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                      {periodosDistintos.length > 1 && !periodoDelDia ? (
                        <li>
                          PortAventura cobra según el día: {porDia
                            .filter((d) => d.periodo)
                            .map((d) => `${d.fecha.slice(8, 10)}/${d.fecha.slice(5, 7)} ${d.periodo === "CERRADO" ? "cerrado" : `periodo ${d.periodo}`}`)
                            .join(" · ")}. El esbozo usa el periodo más frecuente: elige arriba el día de la visita.
                        </li>
                      ) : null}
                    </ul>
                  ) : null}
                  <p className="cv__detnota">
                    Lo que se suma al precio por alumno de cada opción es el total del grupo repartido entre los alumnos.
                  </p>
                </>
              )}
            </div>

            {item.matchReasons.length > 0 ? (
              <div className="cv__detbloq">
                <p className="cv__deth">Cómo encaja con la petición</p>
                <ul className="cv__detenc">
                  {item.matchReasons.map((razon, i) => {
                    // «Fuera del destino», «Fuera de temporada», «Edad sin especificar» y
                    // «no encaja» son avisos, no cosas cumplidas (revisión del 20/10/2026).
                    const aviso = /^fuera|sin especificar|no encaja/i.test(razon);
                    return (
                      <li key={i} className={aviso ? "cv__detenc--no_consta" : "cv__detenc--cumple"}>
                        <b>{aviso ? "—" : "✓"}</b>
                        <span>{razon}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {item.activity.policies.length > 0 ? (
              <div className="cv__detbloq">
                <p className="cv__deth">Condiciones del proveedor</p>
                <ul className="cv__detenc">
                  {item.activity.policies.map((p) => (
                    <li key={p.id} className="cv__detenc--no_consta">
                      <b>·</b>
                      <span>{p.policyText}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {rejilla && todas.length > 1 ? (
              <div className="cv__detbloq">
                <p className="cv__deth">
                  Todas las tarifas de esta actividad <span className="cv__detn">{todas.length}</span>
                </p>
                <TablaDeTarifas rejilla={rejilla} seleccionadaId={activas[0]?.rateId ?? item.rate.id} />
                <p className="cv__detnota">La misma información en rejilla, para comparar periodos y tramos.</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * El suplemento B2C de un alojamiento o una actividad: «Sin suplemento», € o %.
 * Lo ve quien cotiza; el colegio ve el precio ya con él (24/11/2026).
 */
function SelectorDeSuplemento({
  suplemento,
  enAlojamiento = false,
  onCambiar,
}: {
  suplemento?: SuplementoB2C;
  enAlojamiento?: boolean;
  onCambiar: (tipo: "" | "EUR" | "PCT", valor: number | null) => void;
}) {
  return (
    <span className="cv__desc cv__desc--b2c">
      <label>
        <span>Suplemento B2C</span>
        <select value={suplemento?.tipo ?? ""} onChange={(e) => onCambiar(e.target.value as "" | "EUR" | "PCT", null)}>
          <option value="">Sin suplemento</option>
          <option value="EUR">{enAlojamiento ? "€ por persona y noche" : "€ por persona"}</option>
          <option value="PCT">%</option>
        </select>
      </label>
      {suplemento ? (
        <label>
          <span className="sr-only">Importe del suplemento</span>
          <input
            type="number"
            min="0"
            step={suplemento.tipo === "EUR" ? "0.5" : "1"}
            inputMode="decimal"
            value={suplemento.valor}
            onChange={(e) => onCambiar(suplemento.tipo, Number(e.target.value))}
          />
          <span aria-hidden="true">{suplemento.tipo === "EUR" ? "€" : "%"}</span>
        </label>
      ) : null}
      {suplementoValido(suplemento) ? (
        <span className="cv__desc-r" title="Va dentro del precio: el colegio no lo ve como una línea aparte">
          {textoDelSuplemento(suplemento, enAlojamiento)}, ya sumado al precio
        </span>
      ) : null}
    </span>
  );
}

function ListaOpciones({
  hoteles,
  elegidos,
  noches,
  tope,
  alumnos,
  profesores,
  desde,
  hasta,
  actividadesDe,
  matchActividad,
  programaBase,
  onAlternar,
  destinoPedido,
  detalle,
  onDetalle,
  alumnosPorTarifa,
  onAsignarAlumnos,
  acompanantesPorHotel,
  onAcompanantes,
  suplementosB2C = {},
  onSuplemento = () => {},
}: {
  hoteles: AccommodationSearchMatch[];
  elegidos: string[];
  noches: number;
  tope: number | null;
  alumnos: number;
  profesores: number;
  desde: string;
  hasta: string;
  actividadesDe: (opcion: number) => string[];
  matchActividad: (id: string) => ActivitySearchMatch | undefined;
  programaBase: string[];
  onAlternar: (id: string) => void;
  destinoPedido: string;
  detalle: string | null;
  onDetalle: (id: string) => void;
  alumnosPorTarifa: Record<string, Record<string, number>>;
  onAsignarAlumnos: (hotelId: string, tarifaId: string, cantidad: number) => void;
  acompanantesPorHotel: Record<string, AcompanantesDelHotel>;
  onAcompanantes: (hotelId: string, siguiente: AcompanantesDelHotel) => void;
  /** El suplemento B2C de cada alojamiento (24/11/2026). */
  suplementosB2C?: Record<string, SuplementoB2C>;
  onSuplemento?: (hotelId: string, tipo: "" | "EUR" | "PCT", valor: number | null) => void;
}) {
  const tres = podio(hoteles);
  const enElPodio = new Set(tres.map((item) => item.accommodation.id));
  const enDetalle = detalle ? hoteles.find((item) => item.accommodation.id === detalle) ?? null : null;
  // Cambrils Park sale como UNO y dentro sus tipos (Javier, 17/11/2026): ver
  // `complejoDeAlojamiento`. Cerrado al principio; abierto si ya hay uno elegido.
  const entradas = agruparPorComplejo(hoteles, (m) => m.accommodation.accommodationName, (m) => m.accommodation.locality);
  const [complejosAbiertos, setComplejosAbiertos] = useState<Record<string, boolean>>({});

  const filaDeHotel = (item: AccommodationSearchMatch, titulo?: string) => {
    const puesto = elegidos.includes(item.accommodation.id);
    const opcion = elegidos.indexOf(item.accommodation.id) + 1;
    const enOpcion = puesto ? actividadesDe(opcion) : [];
    const fuera = puesto ? programaBase.filter((id) => !enOpcion.includes(id)) : [];
    const dentro = puesto ? enOpcion.filter((id) => !programaBase.includes(id)) : [];
    const precio = puesto
      ? precioPorAlumno(item, enOpcion.map(matchActividad).filter(Boolean) as ActivitySearchMatch[], noches)
      : precioPorAlumno(item, programaBase.map(matchActividad).filter(Boolean) as ActivitySearchMatch[], noches);
    const abierto = detalle === item.accommodation.id;

    return (
      <li key={item.accommodation.id} className={puesto ? "cv__hotel is-on" : "cv__hotel"}>
        <button
          type="button"
          className="cv__hotelmain"
          onClick={() => onAlternar(item.accommodation.id)}
          aria-pressed={puesto}
        >
          <span className="cv__hotelchk">{puesto ? opcion : ""}</span>
          <span className="cv__hotelm">
            <span className="cv__hotelt">
              {titulo ?? item.accommodation.accommodationName}
              {item.adHoc ? <span className="cv__actchip cv__actchip--top">Ad hoc</span> : null}
              {enElPodio.has(item.accommodation.id) ? (
                <span className="cv__reco">recomendado</span>
              ) : null}
            </span>
            <span className="cv__hotels2">
              {[
                item.accommodation.categoryType,
                pensionQueSeCobra(item),
                [item.rate.occupancyLabel, item.rate.includedService].filter(Boolean).join(" · "),
                item.accommodation.locality,
              ]
                .filter(Boolean)
                .join(" · ")}
              {/* Un hotel de otro pueblo de la misma comarca tambien sale, a
                  proposito: pidiendo Cambrils aparece Salou, que esta a diez
                  minutos. Lo que faltaba era decirlo. Sin esta marca la
                  lista parecia ignorar el destino. */}
              {esDeOtraLocalidad(item.accommodation.locality, destinoPedido) ? (
                <span className="cv__cerca">cerca</span>
              ) : null}
            </span>
            {/* La tira de ✓ y — va en la fila, no dentro del detalle: con
                veinte hoteles, abrir veinte fichas para saber cual sirve
                era justamente la queja. */}
            <TiraDeEncaje encaje={item.encaje} corta />
          </span>
          <span className="cv__hotelp">
            {euros(precio)}
            <b>por alumno</b>
          </span>
          {tope ? (
            <span className={precio > tope ? "cv__tope cv__tope--out" : "cv__tope cv__tope--in"}>
              {precio > tope ? `+${euros(precio - tope)}` : "cabe"}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className="cv__info"
          aria-haspopup="dialog"
          aria-expanded={abierto}
          onClick={() => onDetalle(item.accommodation.id)}
        >
          Ver todo el detalle
        </button>
        {puesto ? (
          <SelectorDeSuplemento
            suplemento={suplementosB2C[item.accommodation.id]}
            enAlojamiento
            onCambiar={(tipo, valor) => onSuplemento(item.accommodation.id, tipo, valor)}
          />
        ) : null}
        {puesto && (fuera.length || dentro.length) ? (
          <p className="cv__delta">
            <span>Programa base</span>
            {fuera.map((id) => (
              <span key={id} className="cv__delta--out">
                sin {matchActividad(id)?.activity.activityName ?? "una actividad"}
              </span>
            ))}
            {dentro.map((id) => (
              <span key={id} className="cv__delta--in">
                + {matchActividad(id)?.activity.activityName ?? "una actividad"}
              </span>
            ))}
          </p>
        ) : null}
      </li>
    );
  };

  return (
    <>
      {enDetalle ? (
        <VentanaDeDetalle
          item={enDetalle}
          noches={noches}
          alumnos={alumnos}
          profesores={profesores}
          desde={desde}
          hasta={hasta}
          asignacion={alumnosPorTarifa[enDetalle.accommodation.id] ?? {}}
          onAsignar={(tarifaId, cantidad) => onAsignarAlumnos(enDetalle.accommodation.id, tarifaId, cantidad)}
          acompanantes={acompanantesPorHotel[enDetalle.accommodation.id] ?? {}}
          onAcompanantes={(siguiente) => onAcompanantes(enDetalle.accommodation.id, siguiente)}
          onCerrar={() => onDetalle(enDetalle.accommodation.id)}
        />
      ) : null}
      <Podio
        tres={tres}
        elegidos={elegidos}
        delPrograma={programaBase.map(matchActividad).filter(Boolean) as ActivitySearchMatch[]}
        noches={noches}
        tope={tope}
        onAlternar={onAlternar}
        onDetalle={onDetalle}
      />

      {tres.length > 0 ? (
        <p className="cv__opsh cv__opsh--sub">
          <span className="cv__lbl">Todos los alojamientos con tarifa</span>
        </p>
      ) : null}

      <ul className="cv__hotels">
        {entradas.slice(0, 20).map((entrada) => {
          if (entrada.clase === "suelto") return filaDeHotel(entrada.item);
          const ids = entrada.items.map((x) => x.item.accommodation.id);
          const algunoElegido = ids.some((id) => elegidos.includes(id));
          const abierto = complejosAbiertos[entrada.clave] ?? algunoElegido;
          const precios = entrada.items.map((x) =>
            precioPorAlumno(x.item, programaBase.map(matchActividad).filter(Boolean) as ActivitySearchMatch[], noches),
          );
          const desde = Math.min(...precios);
          const elegidosAqui = entrada.items.filter((x) => elegidos.includes(x.item.accommodation.id));
          return (
            <li key={`complejo-${entrada.clave}`} className={algunoElegido ? "cv__complejo is-on" : "cv__complejo"}>
              <button
                type="button"
                className="cv__complejoh"
                aria-expanded={abierto}
                onClick={() => setComplejosAbiertos((a) => ({ ...a, [entrada.clave]: !abierto }))}
              >
                <span className="cv__complejoflecha" aria-hidden="true">
                  {abierto ? "▾" : "▸"}
                </span>
                <span className="cv__hotelm">
                  <span className="cv__hotelt">
                    {entrada.nombre}
                    <span className="cv__detn">{entrada.items.length} tipos</span>
                  </span>
                  <span className="cv__hotels2">
                    {entrada.items.map((x) => x.tipo).join(" · ")}
                    {elegidosAqui.length
                      ? ` — elegido: ${elegidosAqui
                          .map((x) => `${x.tipo} (opción ${elegidos.indexOf(x.item.accommodation.id) + 1})`)
                          .join(", ")}`
                      : ""}
                  </span>
                </span>
                <span className="cv__hotelp">
                  {Number.isFinite(desde) ? `desde ${euros(desde)}` : ""}
                  <b>por alumno</b>
                </span>
              </button>
              {abierto ? (
                <ul className="cv__hotels cv__complejol">{entrada.items.map((x) => filaDeHotel(x.item, x.tipo))}</ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function MatrizPrograma({
  elegidos,
  matchHotel,
  actividadesDisponibles,
  programaBase,
  actividadesDe,
  noches,
  onAlternarOpcion,
}: {
  elegidos: string[];
  matchHotel: (id: string) => AccommodationSearchMatch | undefined;
  actividadesDisponibles: ActivitySearchMatch[];
  programaBase: string[];
  actividadesDe: (opcion: number) => string[];
  noches: number;
  onAlternarOpcion: (actividadId: string, opcion: number) => void;
}) {
  // Se muestran las de la base más las añadidas a alguna opción.
  const enAlguna = new Set(programaBase);
  elegidos.forEach((_, indice) => actividadesDe(indice + 1).forEach((id) => enAlguna.add(id)));
  const filas = actividadesDisponibles.filter((item) => enAlguna.has(item.activity.id));

  return (
    <div className="cv__mx" style={{ ["--cols" as string]: elegidos.length }}>
      <div className="cv__mxrow cv__mxrow--head">
        <div className="cv__mxk">El programa</div>
        {elegidos.map((id, indice) => (
          <div className="cv__mxh" key={id}>
            Opción {indice + 1}
            <span>{matchHotel(id)?.accommodation.accommodationName ?? ""}</span>
          </div>
        ))}
      </div>

      {filas.length === 0 ? (
        <p className="cv__empty" style={{ padding: "14px" }}>
          Elige actividades en la vista de lista y aquí podrás quitarlas o añadirlas por opción.
        </p>
      ) : (
        filas.map((item) => {
          const puestas = elegidos.filter((_, indice) => actividadesDe(indice + 1).includes(item.activity.id)).length;
          const varia = puestas > 0 && puestas < elegidos.length;
          return (
            <div className="cv__mxrow" key={item.activity.id}>
              <div className="cv__mxk">
                <span className="cv__mxt">
                  {item.activity.activityName}
                  {varia ? <span className="cv__varia">varía</span> : null}
                </span>
                <span className="cv__mxs">
                  {item.rate.salePvpAmount ? euros(item.rate.salePvpAmount) : "a consultar"}
                </span>
              </div>
              {elegidos.map((hotelId, indice) => {
                const puesta = actividadesDe(indice + 1).includes(item.activity.id);
                return (
                  <div className="cv__mxc" key={hotelId}>
                    <button
                      type="button"
                      className={puesta ? "cv__chk is-on" : "cv__chk"}
                      aria-pressed={puesta}
                      aria-label={`${item.activity.activityName} en la opción ${indice + 1}`}
                      onClick={() => onAlternarOpcion(item.activity.id, indice + 1)}
                    >
                      ✓
                    </button>
                  </div>
                );
              })}
            </div>
          );
        })
      )}

      <div className="cv__mxrow cv__mxrow--foot">
        <div className="cv__mxk">Precio por alumno</div>
        {elegidos.map((hotelId, indice) => {
          const hotel = matchHotel(hotelId);
          const enOpcion = actividadesDe(indice + 1)
            .map((id) => actividadesDisponibles.find((a) => a.activity.id === id))
            .filter(Boolean) as ActivitySearchMatch[];
          return (
            <div className="cv__mxc cv__mxn" key={hotelId}>
              {hotel ? euros(precioPorAlumno(hotel, enOpcion, noches)) : "—"}
            </div>
          );
        })}
      </div>
    </div>
  );
}

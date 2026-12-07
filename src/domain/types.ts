import type { LineaDeActividad } from "./lineasDeActividad";
export type ClientType = "new" | "existing";

/**
 * Usuario activo que consume la pantalla inicial (HomeLanding).
 *
 * Hoy se deriva del usuario autenticado del backend (login propio). El día que
 * la app viva como widget dentro de Zoho CRM, este mismo objeto se rellenará
 * desde el SDK de Zoho (usuario conectado) sin tocar la pantalla: solo cambia
 * la FUENTE que lo construye. La auditoría de cada acción se asocia a este id.
 */
export interface CurrentUser {
  id: string;
  name: string;
  email?: string;
  role?: "admin" | "operativo" | "lectura";
}

export type RequestStatus =
  | "RECEIVED"
  | "PARSED_WITH_GAPS"
  | "READY_FOR_SEARCH"
  | "PROPOSAL_IN_PROGRESS"
  | "APPROVED"
  | "CRM_READY";

export type ProposalStatus = "DRAFT" | "READY_FOR_APPROVAL" | "APPROVED";

export type RecommendationAction = "create_new" | "update_existing" | "ask_user";

export interface Client {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  /** El colegio, club o agencia. En el CRM de Oravia es la CUENTA. */
  centreName?: string;
  isReturningCustomer: boolean;
  crmContactId?: string;
  crmAccountId?: string;
}

export interface MissingField {
  field: string;
  label: string;
  reason: string;
  severity: "critical" | "warning";
}

export interface WarningItem {
  code: string;
  message: string;
}

export interface NormalizedRequestDraft {
  language: string;
  destinationText: string;
  destinationCountry: string;
  dateFrom: string;
  dateTo: string;
  participants: number | null;
  teachers: number | null;
  ageRangeText: string;
  averageAgeText: string;
  groupType: string;
  regimeRequested: string;
  categoryRequested: string;
  requirementsText: string;
}

export interface TripRequest {
  id: string;
  clientId: string;
  /** El centro tal y como se leyó en este mensaje. */
  centreName?: string;
  opportunityName?: string;
  originalMessage: string;
  language: string;
  destinationText: string;
  destinationCountry: string;
  dateFrom: string;
  dateTo: string;
  participants: number | null;
  teachers: number | null;
  ageRangeText: string;
  averageAgeText: string;
  groupType: string;
  regimeRequested: string;
  categoryRequested: string;
  requirementsText: string;
  requestStatus: RequestStatus;
  missingFields: MissingField[];
  warnings: WarningItem[];
}

export interface ParseTripRequestInput {
  clientType: ClientType;
  email: string;
  firstName: string;
  lastName: string;
  /** El colegio o club que escribe. Da nombre a la cuenta del CRM. */
  centreName?: string;
  opportunityName?: string;
  rawTripRequestText: string;
}

export interface ParseTripRequestResult {
  normalized: NormalizedRequestDraft;
  missingFields: MissingField[];
  warnings: WarningItem[];
  requestStatus: RequestStatus;
}

export interface ValidationIssue {
  field: string;
  label: string;
  message: string;
  severity: "error" | "warning";
}

export interface ValidateTripRequestInput {
  clientType: ClientType;
  email: string;
  firstName: string;
  lastName: string;
  normalized: NormalizedRequestDraft;
}

export interface ValidateTripRequestResult {
  isValid: boolean;
  issues: ValidationIssue[];
  criticalMissingFields: string[];
}

export interface SearchFilters {
  destinationText: string;
  destinationCountry?: string;
  boardType?: string;
  categoryRequested?: string;
  dateFrom?: string;
  dateTo?: string;
  participants?: number | null;
  teachers?: number | null;
  ageRangeText?: string;
  averageAgeText?: string;
  /**
   * Para qué cliente se cotiza. Fútbol Salou tiene tarifa pactada con el
   * turoperador suizo y otra general; sin esto no se sabe cuál coger.
   * Vacío = cliente general.
   */
  clientSegment?: string | null;
  /**
   * El departamento de la petición: GROUPS o SPORTS. Filtra los alojamientos,
   * porque el mismo hotel vale distinto para un colegio y para un club. No
   * filtra actividades: Javier las quiere ver todas siempre.
   */
  department?: string | null;
  /**
   * Lo que el centro pidió en prosa: dietas, accesibilidad, lo que sea.
   *
   * Se leía del mensaje y se pintaba en pantalla, pero no llegaba a la
   * búsqueda: los dos celíacos y la alumna con movilidad reducida no influían
   * en nada. Sin esto no se puede decir si un alojamiento encaja.
   */
  requisitos?: string[] | null;
  /** Tope por alumno que dijo el colegio, para poder decir si cabe. */
  topePorAlumno?: number | null;
}

/** Una comprobación del alojamiento contra lo que pidió el centro. */
export interface ComprobacionDeEncaje {
  /** De qué es: «regimen» y «tope» se rehacen en pantalla con la estancia. */
  clave?: "categoria" | "regimen" | "tope" | "noches" | "plazas" | "requisito" | "disponibilidad" | "destino" | "fechas";
  que: string;
  estado: "cumple" | "no_cumple" | "no_consta";
  detalle?: string;
}

export interface Accommodation {
  id: string;
  accommodationName: string;
  locality: string;
  categoryType: string;
  accommodationType: string;
  observations: string;
  conditionsText: string;
  freePolicy: string;
  sourceFile: string;
  /** Trazabilidad: documento del que se publicó este alojamiento (si aplica). */
  sourceDocumentId?: string;
  sourceDocumentName?: string;
}

export interface AccommodationRate {
  id: string;
  accommodationId: string;
  rateSource: string;
  year: number;
  seasonName: string;
  dateFrom: string;
  dateTo: string;
  minNights: number;
  boardType: string;
  tariffUnit: string;
  pvpAmount: number;
  netSaleAmount: number;
  netAzulmarinoAmount: number;
  /** El tipo de unidad: distingue dos tarifas que parecían iguales. */
  unitName?: string | null;
  minPax?: number | null;
  rawText?: string | null;
  /** Canal al que pertenece este precio. Vacío = vale para cualquier cliente. */
  clientSegment: string;
  /** Qué va incluido además del alojamiento (campo artificial, natural...). */
  includedService: string;
  /** Doble, Individual… Con el mismo régimen y campo, el precio cambia. */
  occupancyLabel: string;
  sourceFile: string;
  sourceSheet: string;
}

/** Una condicion publicada de una actividad: gratuidades, minimo de grupo, edades... */
export interface ActivityPolicy {
  id: string;
  policyType: string;
  policyText: string;
}

export interface Activity {
  id: string;
  activityName: string;
  supplierName: string;
  locationMain: string;
  durationText: string;
  descriptionText: string;
  /**
   * Condiciones de la actividad. Viajan con ella al cotizar porque cambian el
   * precio: en las entradas de grupo de PortAventura son las gratuidades (una
   * entrada gratis por profesor cada 10 escolares) y el minimo de 20 personas
   * de pago. Antes iban plegadas dentro de `descriptionText`, en una sola
   * cadena de la que no se podia sacar nada.
   */
  policies: ActivityPolicy[];
  sourceFile: string;
  /** Trazabilidad: documento del que se publicó esta actividad (si aplica). */
  sourceDocumentId?: string;
  sourceDocumentName?: string;
}

export interface ActivityRate {
  id: string;
  activityId: string;
  year: number;
  ageLabel: string;
  /** Sin edad en la tarifa: null (la etiqueta puede decirla en palabras). */
  ageMin: number | null;
  ageMax: number | null;
  /** PER_PAX, PER_GROUP, PER_HOUR, PER_DAY, PER_SERVICE: cómo se cobra. */
  rateUnit?: string | null;
  /** Tamaño de grupo al que vale la tarifa. */
  minPax?: number | null;
  maxPax?: number | null;
  seasonName?: string | null;
  salePvpAmount: number;
  costNetAmount: number;
  commissionPercent: number;
  durationText: string;
  sourceFile: string;
  sourceSheet: string;
  /** El periodo en que vale (AAAA-MM-DD). Sin fechas, todo el año. */
  dateFrom?: string | null;
  dateTo?: string | null;
}

export interface AccommodationSearchMatch {
  accommodation: Accommodation;
  /** La tarifa de los alumnos: la de ocupación compartida. */
  rate: AccommodationRate;
  /**
   * La misma tarifa en uso individual, si el documento la trae. Es la de los
   * profesores: en Fútbol Salou duermen solos y cuesta 19 € más por noche. Si
   * falta, los profesores se cotizan al precio de los alumnos y se avisa.
   */
  singleRate?: AccommodationRate | null;
  score: number;
  matchReasons: string[];
  /**
   * Qué cumple y qué no de lo que pidió el centro.
   *
   * Es lo que convierte una lista de hoteles en una decisión: sin esto la
   * pantalla enseña precios y no dice si el alojamiento sirve para ESTE grupo.
   */
  encaje?: ComprobacionDeEncaje[];
  /**
   * Las demás tarifas del mismo alojamiento: otro régimen, otra habitación,
   * otra temporada. Se calculaban y se tiraban, así que quien cotiza veía una
   * sola de las cuarenta que tiene el 4R y no sabía que había alternativas.
   */
  alternativas?: AccommodationRate[];
  /**
   * Lo que cuesta la estancia en este hotel con la composición elegida (pensión
   * por noche, habitación de profesores y chófer). Lo pone el lienzo; si está,
   * manda sobre `rate` para el precio y el desglose.
   */
  estancia?: (import("./estancia").ResultadoDeLaEstancia & { chofer: number }) | null;
  /** Los suplementos de habitación del hotel, para profesores y chófer (19/10/2026). */
  suplementosHabitacion?: { individual?: { tipo: "PCT" | "EUR"; valor: number } | null; doble?: { tipo: "PCT" | "EUR"; valor: number } | null };
  /** Metido a mano por quien cotiza, con el precio del proveedor: no está en el catálogo. */
  adHoc?: boolean;
  /** Ad hoc: el justificante del precio (la cotización del proveedor guardada). */
  cotizacionId?: string | null;
}

export interface ActivitySearchMatch {
  activity: Activity;
  rate: ActivityRate;
  score: number;
  matchReasons: string[];
  /** Una de las que Oravia quiere siempre arriba (PortAventura…). */
  destacada?: boolean;
  /** Las líneas elegidas por quien cotiza; si las hay, `rate.salePvpAmount` ya es el importe por alumno. */
  lineas?: LineaDeActividad[];
  /** No está en el destino pedido ni en su zona: se enseña igual, marcada. */
  fueraDelDestino?: boolean;
  /**
   * Ninguna de sus tarifas vale en las fechas del viaje (el Tuna Tour Educa en
   * julio). Se enseña igual, marcada y después de las que sí.
   */
  fueraDeTemporada?: boolean;
  /** Metida a mano por quien cotiza, con el precio del proveedor: no está en el catálogo. */
  adHoc?: boolean;
  /** Ad hoc: el justificante del precio (la cotización del proveedor guardada). */
  cotizacionId?: string | null;
  /**
   * El catálogo no le pone precio y hay que ponérselo al cotizar.
   *
   * No es lo mismo que un importe a cero: un cero puede ser un precio real.
   * Esto dice que NO HAY dato, que es una decisión de quien cotiza y no un
   * número que se pueda sumar.
   */
  precioAFijar?: boolean;
  /** El precio que ha puesto a mano quien cotiza, cuando lo ha puesto. */
  precioFijado?: number | null;
  /**
   * El descuento elegido para esta actividad (reunión del 19/10/2026) y el
   * precio por alumno que tenía antes. Si lo hay, `rate.salePvpAmount` ya es el
   * precio con descuento.
   */
  descuento?: { tipo: "EUR" | "PCT"; valor: number; antes: number } | null;
  /**
   * La comisión del cliente en una entrada con PVP (PortAventura, 26/11/2026): el
   * porcentaje, el PVP por alumno y el neto por alumno, antes del suplemento B2C y del
   * descuento. Si la hay, `rate.salePvpAmount` ya es el precio con la comisión descontada.
   */
  comisionCliente?: { porcentaje: number; pvp: number; neto: number } | null;
  /**
   * Las demás tarifas de la actividad para este canal. PortAventura Park tiene
   * 81 -tramo de edad × tipo de entrada × periodo- y quien cotizaba veía una
   * sola, sin saber cuál era ni que había otras.
   */
  alternativas?: ActivityRate[];
}

export interface SearchAccommodationsResult {
  filters: SearchFilters;
  matches: AccommodationSearchMatch[];
  warnings: WarningItem[];
  missingFields: MissingField[];
  status: "ok" | "no_matches" | "insufficient_filters";
}

export interface SearchActivitiesResult {
  filters: SearchFilters;
  matches: ActivitySearchMatch[];
  /**
   * Las que el catálogo tiene sin ninguna tarifa.
   *
   * Van aparte porque no se pueden puntuar: sin tarifa no hay ni localidad ni
   * tramo de edad con los que comparar, así que cualquier filtro las esconde.
   * Es el caso de «Arbitraje», que lleva en el catálogo desde el principio y
   * nunca se pudo ofrecer.
   */
  sinTarifa?: ActivitySearchMatch[];
  warnings: WarningItem[];
  missingFields: MissingField[];
  status: "ok" | "no_matches" | "insufficient_filters";
}

export interface ProposalBuilderState {
  selectedAccommodationIds: string[];
  activitiesByOption: Record<number, string[]>;
  /** Las líneas (tarifa × cantidad) de cada actividad, por id de actividad. */
  activityLines?: Record<string, LineaDeActividad[]>;
  /** Actividades elegidas para todo el viaje (aplican a todas las opciones). */
  selectedActivityIds: string[];
  /** Pensión por noche y habitación de profesores y chófer (19/10/2026). */
  composicion?: import("./estancia").ComposicionDeLaEstancia;
  /**
   * Lo que «Rehacer la propuesta» necesita y no está en las opciones: para qué
   * cliente se cotizó, los descuentos, los precios puestos a mano y las
   * entradas sin el descuento aplicado (20/10/2026).
   */
  canal?: string | null;
  tope?: number | null;
  requisitos?: string[];
  descuentos?: Record<string, import("./descuentoDeActividad").DescuentoDeActividad>;
  /** El suplemento B2C de cada alojamiento y actividad, sumado al precio (24/11/2026). */
  suplementosB2C?: Record<string, import("./suplementoB2C").SuplementoB2C>;
  /** La comisión del cliente puesta a mano en cada actividad con PVP (26/11/2026). */
  comisionesCliente?: Record<string, number>;
  preciosFijados?: Record<string, number>;
  lineasSinDescuento?: Record<string, LineaDeActividad[]>;
  /** El día de cada actividad y la entrada pedida (26/10/2026). */
  fechasDeVisita?: Record<string, string>;
  modalidades?: Record<string, string>;
  /** Las «Notas» para el cliente: salen en el PDF y en la página del enlace (05/11/2026). */
  notas?: string;
  /** Cuántos alumnos van en cada tarifa de cada hotel: hotel → tarifa → cantidad (06/11/2026). */
  alumnosPorTarifa?: Record<string, Record<string, number>>;
  /** Profesores y chófer en cada tarifa de cada hotel, y la gratuidad: hotel → reparto (06/11/2026). */
  acompanantesPorHotel?: Record<string, import("../services/estanciaDeHotel").AcompanantesDelHotel>;
}

export interface ProposalAccommodationOption {
  id: string;
  optionNumber: number;
  /**
   * El alojamiento del catálogo, si sigue existiendo.
   *
   * Puede quedarse vacío: volver a publicar un documento borra y recrea sus
   * alojamientos, y una propuesta ya enviada no puede perder sus opciones por
   * eso. Todo lo que hace falta para leerla está en los campos `...Snapshot`,
   * que son la foto de lo que se ofreció.
   */
  accommodationId: string | null;
  accommodationNameSnapshot: string;
  boardType: string;
  dateFrom: string;
  dateTo: string;
  nights: number;
  participants: number;
  teachers: number;
  totalPvpText: string;
  priceBreakdownText: string;
  conditionsText: string;
  observationsText: string;
  /** Las gratuidades del hotel. Cambian el precio, asi que van en la propuesta. */
  freePolicyText?: string;
  /** Lo que nos cobra el proveedor por alumno y por profesor y noche, si se sabe. */
  studentCostAmount?: number | null;
  teacherCostAmount?: number | null;
  /** El coste de cada tramo de la estancia, en JSON (ver el esquema). */
  costsJson?: string | null;
  /** Ad hoc: la cotización del proveedor que justifica el precio. */
  supplierQuoteId?: string | null;
  isSelected: boolean;
}

export interface ProposalActivityOption {
  id: string;
  optionNumber: number;
  /** La actividad del catálogo, si sigue existiendo. Ver el alojamiento. */
  activityId: string | null;
  displayOrder: number;
  activityNameSnapshot: string;
  providerSnapshot: string;
  durationSnapshot: string;
  pvpSnapshot: string;
  descriptionSnapshot: string;
  /** Las líneas con las que se cotizó, si las hubo. */
  lines?: LineaDeActividad[] | null;
  /** El total del grupo para esta actividad. */
  amountTotal?: number | null;
  /** Lo que nos cobra el proveedor por alumno, si se sabe. */
  unitCostAmount?: number | null;
  supplierQuoteId?: string | null;
  isSelected: boolean;
}

export interface TripProposal {
  id: string;
  tripRequestId: string;
  versionNumber: number;
  proposalStatus: ProposalStatus;
  approvedOptionNumber?: number;
  crmPayloadJson?: CrmPayload;
  summaryText: string;
  accommodationOptions: ProposalAccommodationOption[];
  activityOptions: ProposalActivityOption[];
}

export interface BuildProposalInput {
  tripRequestId: string;
  normalized: NormalizedRequestDraft;
  accommodationMatches: AccommodationSearchMatch[];
  activityMatches: ActivitySearchMatch[];
  builderState: ProposalBuilderState;
}

export interface ApproveProposalInput {
  proposal: TripProposal;
  approvedOptionNumber: number;
}

export interface CrmSyncLog {
  id: string;
  entityType: string;
  actionType: string;
  requestPayload: Record<string, unknown>;
  responsePayload?: Record<string, unknown>;
  syncStatus: "PENDING" | "SUCCESS" | "ERROR";
  errorMessage?: string;
}

export interface CandidateOpportunity {
  id: string;
  name: string;
  reason: string;
  score: number;
  status: "open" | "won" | "lost";
}

export interface FindCandidateOpportunitiesResult {
  recommendation: RecommendationAction;
  opportunities: CandidateOpportunity[];
  rationale: string;
}

export interface CrmPayload {
  contact: Record<string, unknown>;
  account: Record<string, unknown>;
  opportunity: Record<string, unknown>;
  approved_option: Record<string, unknown> | null;
  activities: Record<string, unknown>[];
}

export interface CrmOpportunityOptionRecord {
  optionNumber: number;
  accommodationName: string;
  totalPvpText: string;
  boardType: string;
}

export interface CrmOpportunityRecord {
  id: string;
  clientEmail: string;
  clientName: string;
  opportunityName: string;
  destination: string;
  status: "draft" | "sent" | "approved";
  proposalId?: string;
  approvedOptionNumber?: number;
  proposalOptions: CrmOpportunityOptionRecord[];
  payload: Record<string, unknown>;
}

export interface PrepareCrmPayloadInput {
  client: Client;
  request: NormalizedRequestDraft;
  proposal: TripProposal;
  opportunityRecommendation?: FindCandidateOpportunitiesResult;
  /** Nombre de la oportunidad escrito por el operador (se usa tal cual como Deal_Name). */
  opportunityName?: string;
}

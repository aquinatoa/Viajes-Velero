import { Prisma, PrismaClient } from "@prisma/client";
import type {
  AiDocumentAnalysisResult,
  BulkReviewResult,
  DeleteDocumentResult,
  DryRunDeleteDocumentResult,
  DryRunPublishResult,
  DryRunUnpublishResult,
  PublishedInventoryCatalog,
  PublishedInventorySummary,
  PublishedItemKind,
  UnpublishItemResult,
  UnpublishResult,
} from "../src/domain/documentImportTypes";
import { deriveSalePrice, resolveRatePrices, toRateKind, type RateKind } from "./pricing";
import { componerTextos } from "./textoDelAlojamiento";

const prisma = new PrismaClient();

export interface CreateInventoryDocumentInput {
  targetType: "ACCOMMODATION" | "ACTIVITY" | "MIXED" | "UNKNOWN";
  controlName: string;
  controlLocation?: string;
  controlYear?: number | null;
  controlCategory?: string;
  controlNotes?: string;
  rateKind?: string;
  marginPercent?: number | null;
  clientSegment?: string | null;
  department?: string | null;
  originalFileName?: string;
  fileMimeType?: string;
  fileSizeBytes?: number;
  storedFilePath?: string;
  fileHash?: string;
}

export interface AttachInventoryDocumentFileInput {
  documentId: string;
  originalFileName: string;
  storedFilePath: string;
  fileMimeType: string;
  fileSizeBytes: number;
  fileHash: string;
}

export async function createInventoryDocument(input: CreateInventoryDocumentInput) {
  return prisma.sourceDocument.create({
    data: {
      targetType: input.targetType,
      controlName: input.controlName,
      controlLocation: input.controlLocation ?? null,
      controlYear: input.controlYear ?? null,
      controlCategory: input.controlCategory ?? null,
      controlNotes: input.controlNotes ?? null,
      rateKind: toRateKind(input.rateKind),
      marginPercent: input.marginPercent ?? null,
      clientSegment: input.clientSegment ?? null,
      department: input.department ?? null,
      originalFileName: input.originalFileName ?? null,
      fileMimeType: input.fileMimeType ?? null,
      fileSizeBytes: input.fileSizeBytes ?? null,
      storedFilePath: input.storedFilePath ?? null,
      fileHash: input.fileHash ?? null,
      status: "UPLOADED",
      extractionStatus: "NOT_STARTED",
      requiresOcr: false,
    },
  });
}

/**
 * Anota el consumo de IA de la última lectura del documento.
 * No toca nada más: es solo contabilidad.
 */
export async function updateInventoryDocumentAiUsage(
  documentId: string,
  usage: { inputTokens: number; outputTokens: number; model: string },
) {
  return prisma.sourceDocument.update({
    where: { id: documentId },
    data: {
      aiInputTokens: usage.inputTokens,
      aiOutputTokens: usage.outputTokens,
      aiModel: usage.model,
    },
  });
}

export interface LecturaIaParaRegistrar {
  sourceDocumentId: string;
  proveedor: string;
  modelo: string;
  variante?: string | null;
  resultado: "OK" | "FALLIDA";
  error?: string | null;
  llamadas: number;
  inputTokens: number;
  outputTokens: number;
  cacheCreationTokens: number;
  cacheReadTokens: number;
  outputChars: number;
  iniciadaEn: Date;
}

/**
 * Una fila por intento de lectura, termine como termine.
 *
 * Es lo que permite saber cuánto se gastó en un mes, cuánto costó un intento
 * fallido y cuánto se leyó de caché. `updateInventoryDocumentAiUsage` sigue
 * guardando el resumen de la última lectura buena en el documento, para no
 * cambiar lo que ya se enseña.
 */
export async function registrarLecturaIa(lectura: LecturaIaParaRegistrar) {
  return prisma.aiLectura.create({
    data: {
      sourceDocumentId: lectura.sourceDocumentId,
      proveedor: lectura.proveedor,
      modelo: lectura.modelo,
      variante: lectura.variante ?? null,
      resultado: lectura.resultado,
      error: lectura.error ?? null,
      llamadas: lectura.llamadas,
      inputTokens: lectura.inputTokens,
      outputTokens: lectura.outputTokens,
      cacheCreationTokens: lectura.cacheCreationTokens,
      cacheReadTokens: lectura.cacheReadTokens,
      outputChars: lectura.outputChars,
      iniciadaEn: lectura.iniciadaEn,
    },
  });
}

/** Todas las lecturas registradas, con el nombre del documento, de la más reciente a la más antigua. */
export async function listarLecturasIa(limite = 1000) {
  const filas = await prisma.aiLectura.findMany({
    orderBy: { terminadaEn: "desc" },
    take: limite,
    include: { sourceDocument: { select: { controlName: true, originalFileName: true } } },
  });
  return filas.map((f) => ({
    id: f.id,
    sourceDocumentId: f.sourceDocumentId,
    documento: f.sourceDocument.controlName || f.sourceDocument.originalFileName || f.sourceDocumentId,
    proveedor: f.proveedor,
    modelo: f.modelo,
    variante: f.variante,
    resultado: f.resultado,
    error: f.error,
    llamadas: f.llamadas,
    inputTokens: f.inputTokens,
    outputTokens: f.outputTokens,
    cacheCreationTokens: f.cacheCreationTokens,
    cacheReadTokens: f.cacheReadTokens,
    outputChars: f.outputChars,
    iniciadaEn: f.iniciadaEn,
    terminadaEn: f.terminadaEn,
  }));
}

export async function attachInventoryDocumentFile(input: AttachInventoryDocumentFileInput) {
  return prisma.sourceDocument.update({
    where: {
      id: input.documentId,
    },
    data: {
      originalFileName: input.originalFileName,
      storedFilePath: input.storedFilePath,
      fileMimeType: input.fileMimeType,
      fileSizeBytes: input.fileSizeBytes,
      fileHash: input.fileHash,
      status: "UPLOADED",
      extractionStatus: "NOT_STARTED",
      requiresOcr: false,
    },
  });
}

export interface UpdateInventoryDocumentMetadataInput {
  targetType?: "ACCOMMODATION" | "ACTIVITY" | "MIXED" | "UNKNOWN";
  controlName?: string;
  controlLocation?: string | null;
  controlYear?: number | null;
  controlCategory?: string | null;
  controlNotes?: string | null;
  rateKind?: string;
  marginPercent?: number | null;
  clientSegment?: string | null;
  department?: string | null;
}

/**
 * Actualiza los metadatos de control de un documento (nombre, ubicación, año,
 * categoría, notas, tipo, y qué precios trae). NO toca el archivo, el staging
 * ni el inventario operativo. Solo incluye los campos presentes en la entrada.
 */
export async function updateInventoryDocumentMetadata(
  documentId: string,
  input: UpdateInventoryDocumentMetadataInput,
) {
  const data: Record<string, unknown> = {};
  if (input.targetType !== undefined) data.targetType = input.targetType;
  if (input.controlName !== undefined) data.controlName = input.controlName.trim();
  if (input.controlLocation !== undefined) data.controlLocation = input.controlLocation || null;
  if (input.controlYear !== undefined) data.controlYear = input.controlYear ?? null;
  if (input.controlCategory !== undefined) data.controlCategory = input.controlCategory || null;
  if (input.controlNotes !== undefined) data.controlNotes = input.controlNotes || null;
  if (input.rateKind !== undefined) data.rateKind = toRateKind(input.rateKind);
  if (input.marginPercent !== undefined) data.marginPercent = input.marginPercent ?? null;
  if (input.clientSegment !== undefined) data.clientSegment = input.clientSegment || null;
  if (input.department !== undefined) data.department = input.department || null;

  const updated = await prisma.sourceDocument.update({
    where: { id: documentId },
    data,
  });
  return decimalsToNumbers(updated);
}

/**
 * Quita el archivo asociado a un documento: limpia los campos del fichero y
 * reinicia el estado de extracción. No borra el archivo físico de storage/ ni
 * los candidatos staging ya creados. Útil para corregir una subida equivocada.
 */
export async function removeInventoryDocumentFile(documentId: string) {
  const updated = await prisma.sourceDocument.update({
    where: { id: documentId },
    data: {
      originalFileName: null,
      storedFilePath: null,
      fileMimeType: null,
      fileSizeBytes: null,
      fileHash: null,
      status: "UPLOADED",
      extractionStatus: "NOT_STARTED",
      requiresOcr: false,
    },
  });
  return decimalsToNumbers(updated);
}

export async function listInventoryDocuments() {
  const reviewSelect = { select: { reviewStatus: true, yaExistente: true } } as const;
  const documents = await prisma.sourceDocument.findMany({
    orderBy: {
      createdAt: "desc",
    },
    select: {
      id: true,
      targetType: true,
      controlName: true,
      controlLocation: true,
      controlYear: true,
      controlCategory: true,
      // Sin estos tres la lista mostraba "Sin declarar" aunque estuviera
      // declarado: el select los omitía y nunca llegaban a la pantalla.
      rateKind: true,
      marginPercent: true,
      clientSegment: true,
      department: true,
      status: true,
      extractionStatus: true,
      requiresOcr: true,
      aiConfidence: true,
      createdAt: true,
      updatedAt: true,
      // Para saber si hay archivo que descargar y cómo se llama (Ruth,
      // 24/11/2026: «cuando pido ver detalle no veo el archivo»).
      originalFileName: true,
      fileSizeBytes: true,
      storedFilePath: true,
      stagingAccommodations: {
        select: {
          reviewStatus: true,
          rates: reviewSelect,
          adjustments: reviewSelect,
          policies: reviewSelect,
          blackoutDates: reviewSelect,
        },
      },
      stagingActivities: {
        select: {
          reviewStatus: true,
          rates: reviewSelect,
          policies: reviewSelect,
        },
      },
    },
  });

  // Qué está EN USO: cuántas tarifas del catálogo que usa el cotizador salen
  // de cada documento, y desde cuándo. Ruth, 24/11/2026: «hay dos documentos
  // con el nombre Hoteles Oravia 2027 [...] no sé cuál es el último». El
  // estado «Publicado» no lo dice: un documento sustituido por otro sigue
  // «Publicado» aunque ya no aporte nada.
  // Por el alojamiento o la actividad, que es lo que guarda de qué documento
  // salió: las tarifas no siempre lo llevan (las de Fútbol Salou no).
  const [hoteles, actividadesPublicadas] = await Promise.all([
    prisma.accommodation.findMany({
      where: { sourceDocumentId: { not: null } },
      select: { sourceDocumentId: true, createdAt: true, _count: { select: { rates: true } } },
    }),
    prisma.activity.findMany({
      where: { sourceDocumentId: { not: null } },
      select: { sourceDocumentId: true, createdAt: true, _count: { select: { rates: true } } },
    }),
  ]);
  const enUso = new Map<string, { tarifas: number; desde: Date | null }>();
  for (const fila of [...hoteles, ...actividadesPublicadas]) {
    if (!fila.sourceDocumentId) continue;
    const antes = enUso.get(fila.sourceDocumentId);
    enUso.set(fila.sourceDocumentId, {
      tarifas: (antes?.tarifas ?? 0) + fila._count.rates,
      desde: antes?.desde && antes.desde < fila.createdAt ? antes.desde : fila.createdAt,
    });
  }

  // Calcula contadores de revisión por documento (para priorizar de un vistazo)
  // y descarta las relaciones del payload de la lista.
  return documents.map((document) => {
    const statuses: string[] = [];
    // Cuántas filas se aprobaron solas por ser iguales a lo publicado.
    let yaExistentes = 0;
    const contarYa = (filas: Array<{ yaExistente: boolean }>) => {
      yaExistentes += filas.filter((f) => f.yaExistente).length;
    };
    for (const accommodation of document.stagingAccommodations) {
      contarYa([...accommodation.rates, ...accommodation.adjustments, ...accommodation.policies, ...accommodation.blackoutDates]);
      statuses.push(accommodation.reviewStatus);
      accommodation.rates.forEach((row) => statuses.push(row.reviewStatus));
      accommodation.adjustments.forEach((row) => statuses.push(row.reviewStatus));
      accommodation.policies.forEach((row) => statuses.push(row.reviewStatus));
      accommodation.blackoutDates.forEach((row) => statuses.push(row.reviewStatus));
    }
    for (const activity of document.stagingActivities) {
      contarYa([...activity.rates, ...activity.policies]);
      statuses.push(activity.reviewStatus);
      activity.rates.forEach((row) => statuses.push(row.reviewStatus));
      activity.policies.forEach((row) => statuses.push(row.reviewStatus));
    }

    const { stagingAccommodations: _a, stagingActivities: _b, storedFilePath, ...summary } = document;
    const uso = enUso.get(document.id);
    return {
      ...summary,
      // La ruta del disco no sale de aquí: solo si hay archivo.
      hasFile: Boolean(storedFilePath),
      inUseRateCount: uso?.tarifas ?? 0,
      inUseSince: uso?.tarifas ? (uso.desde?.toISOString() ?? null) : null,
      // El margen es Decimal en Prisma; la pantalla espera un número.
      marginPercent: summary.marginPercent === null ? null : Number(summary.marginPercent),
      candidateCount: statuses.length,
      pendingReviewCount: statuses.filter(
        (status) => status === "PENDING" || status === "NEEDS_CHANGES",
      ).length,
      approvedCount: statuses.filter((status) => status === "APPROVED").length,
      yaExistenteCount: yaExistentes,
    };
  });
}

/**
 * Convierte recursivamente los Decimal de Prisma a number para que la respuesta
 * JSON exponga importes numéricos (no strings) y los tipos del dominio se
 * cumplan. Preserva fechas y el resto de valores.
 */
/**
 * Transacciones que recorren el catalogo entero fila a fila. Con SQLite cada
 * consulta era un acceso a fichero local y sobraba el limite de 5 s que Prisma
 * pone por defecto a las transacciones interactivas; contra PostgreSQL cada una
 * es una ida y vuelta por red, y con unos cientos de tarifas el import se pasa
 * del limite y muere con P2028.
 */
const BULK_TX_OPTIONS = { timeout: 120_000, maxWait: 10_000 };

function decimalsToNumbers<T>(value: T): T {
  if (value instanceof Prisma.Decimal) {
    return Number(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => decimalsToNumbers(item)) as unknown as T;
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = decimalsToNumbers(item);
    }
    return out as unknown as T;
  }
  return value;
}

/** El archivo guardado de un documento: nombre, ruta y tipo. Para descargarlo. */
export async function archivoDelDocumento(documentId: string) {
  return prisma.sourceDocument.findUnique({
    where: { id: documentId },
    select: { originalFileName: true, storedFilePath: true, fileMimeType: true },
  });
}

export async function getInventoryDocumentDetail(documentId: string) {
  const detail = await prisma.sourceDocument.findUnique({
    where: {
      id: documentId,
    },
    include: {
      extractions: {
        orderBy: {
          createdAt: "desc",
        },
      },
      importIssues: {
        orderBy: {
          createdAt: "desc",
        },
      },
      stagingAccommodations: {
        include: {
          rates: true,
          adjustments: true,
          policies: true,
          blackoutDates: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      },
      stagingActivities: {
        include: {
          rates: true,
          policies: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });

  return decimalsToNumbers(detail);
}

export async function updateInventoryDocumentStatus(
  documentId: string,
  status: string,
  extractionStatus?: string,
) {
  return prisma.sourceDocument.update({
    where: {
      id: documentId,
    },
    data: {
      status,
      ...(extractionStatus ? { extractionStatus } : {}),
      processedAt:
        status === "PENDING_REVIEW" || status === "APPROVED" || status === "PUBLISHED"
          ? new Date()
          : undefined,
    },
  });
}

/**
 * Tipos de incidencia INFO que son eventos de bitácora repetibles: al registrar
 * uno nuevo se marcan como resueltos los anteriores del mismo tipo, de modo que
 * solo el último queda "activo". No se borra historial (sigue disponible para
 * trazabilidad), pero se evita que la lista de incidencias activas crezca sin
 * fin con cada análisis/publicación.
 */
const SUPERSEDING_ISSUE_TYPES = new Set([
  "AI_ANALYSIS_EXECUTED",
  "STAGING_CANDIDATES_CREATED",
  "STAGING_REGENERATED",
  "PUBLISH_COMPLETED",
  "UNPUBLISH_COMPLETED",
  "TEXT_ALREADY_EXTRACTED",
]);

export async function addInventoryDocumentIssue(input: {
  sourceDocumentId: string;
  severity: "INFO" | "WARNING" | "ERROR" | "CRITICAL";
  issueType: string;
  message: string;
  fieldName?: string;
  rawValue?: string;
  pageNumber?: number;
}) {
  if (input.severity === "INFO" && SUPERSEDING_ISSUE_TYPES.has(input.issueType)) {
    await prisma.importIssue.updateMany({
      where: {
        sourceDocumentId: input.sourceDocumentId,
        issueType: input.issueType,
        resolved: false,
      },
      data: { resolved: true },
    });
  }

  return prisma.importIssue.create({
    data: {
      sourceDocumentId: input.sourceDocumentId,
      severity: input.severity,
      issueType: input.issueType,
      message: input.message,
      fieldName: input.fieldName ?? null,
      rawValue: input.rawValue ?? null,
      pageNumber: input.pageNumber ?? null,
    },
  });
}

export async function addInventoryDocumentExtraction(input: {
  sourceDocumentId: string;
  extractionMethod: "TEXT" | "TABLE" | "OCR" | "AI" | "MANUAL";
  pageNumber?: number;
  rawText?: string;
  confidenceScore?: number;
}) {
  return prisma.documentExtraction.create({
    data: {
      sourceDocumentId: input.sourceDocumentId,
      extractionMethod: input.extractionMethod,
      pageNumber: input.pageNumber ?? null,
      rawText: input.rawText ?? null,
      confidenceScore: input.confidenceScore ?? null,
    },
  });
}

export async function markInventoryDocumentAsPendingReview(documentId: string) {
  return updateInventoryDocumentStatus(documentId, "PENDING_REVIEW", "EXTRACTED");
}

export interface StagingCreationContext {
  targetType: string;
  controlName: string;
}

export interface StagingCreationResult {
  /** Precios de actividad guardados (antes se descartaban siempre). */
  activityRates?: number;
  accommodations: number;
  rates: number;
  adjustments: number;
  policies: number;
  blackoutDates: number;
  activities: number;
  warnings: string[];
}

/**
 * Convierte una fecha en texto (ISO o similar) a Date, o null si no es válida.
 */
function toStagingDate(value?: string | null): Date | null {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Cuenta los candidatos staging existentes para un documento, usado para evitar
 * duplicados antes de crear nuevos candidatos.
 */
export async function countInventoryDocumentStaging(sourceDocumentId: string) {
  const [accommodations, activities] = await Promise.all([
    prisma.stagingAccommodation.count({ where: { sourceDocumentId } }),
    prisma.stagingActivity.count({ where: { sourceDocumentId } }),
  ]);

  return { accommodations, activities, total: accommodations + activities };
}

/**
 * Crea candidatos revisables en las tablas staging a partir del resultado del
 * análisis IA/mock. Es transaccional: o se crean todos los candidatos del
 * documento, o ninguno. No escribe nada en el inventario operativo.
 */
/** Un suplemento, tal y como lo propone la lectura del documento. */
interface SuplementoLeido {
  accommodationName?: string | null;
  adjustmentType?: string | null;
  concept: string;
  amountType?: string | null;
  amount?: number | null;
  appliesPer?: string | null;
  conditionText?: string | null;
  rawText?: string | null;
}

/** Para comparar: sin tildes, sin mayúsculas y sin espacios de más. */
function normalizarParaComparar(valor?: string | null): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Agrupa los suplementos que son el mismo repetido.
 *
 * El maestro de hoteles es una hoja de cálculo con una fila por tarifa, y las
 * condiciones del hotel están escritas EN CADA FILA. Un hotel con seis
 * temporadas, dos regímenes y tres ocupaciones repite sus tres suplementos
 * treinta y seis veces. La lectura los propone todos, y alguien tiene que
 * aprobarlos o descartarlos de uno en uno.
 *
 * Dos suplementos son el mismo si coinciden en todo lo que los define: de qué
 * alojamiento son, qué tipo, qué concepto, cuánto, sobre qué se aplica y con
 * qué condición. La comparación ignora tildes, mayúsculas y espacios de más,
 * porque la misma frase escrita dos veces en un Excel no siempre sale igual.
 *
 * Se conserva el PRIMERO y se dice cuántas veces aparecía: esa cuenta es
 * información, no ruido. Un suplemento que aparece en las 36 filas del hotel es
 * del hotel; uno que aparece en 2 puede ser de una temporada concreta, y eso
 * quien revisa quiere verlo.
 */
export function agruparSuplementos(suplementos: SuplementoLeido[]): {
  filas: SuplementoLeido[];
  agrupados: number;
} {
  const vistos = new Map<string, { fila: SuplementoLeido; veces: number }>();

  for (const suplemento of suplementos) {
    const clave = [
      normalizarParaComparar(suplemento.accommodationName),
      normalizarParaComparar(suplemento.adjustmentType),
      normalizarParaComparar(suplemento.concept),
      normalizarParaComparar(suplemento.amountType),
      suplemento.amount ?? "",
      normalizarParaComparar(suplemento.appliesPer),
      normalizarParaComparar(suplemento.conditionText),
    ].join("|");

    const yaEstaba = vistos.get(clave);
    if (yaEstaba) {
      yaEstaba.veces += 1;
      continue;
    }
    vistos.set(clave, { fila: { ...suplemento }, veces: 1 });
  }

  const filas = [...vistos.values()].map(({ fila, veces }) =>
    veces > 1
      ? {
          ...fila,
          // Quien revisa necesita saber que esto venía repetido, y cuántas
          // veces: distingue una condición del hotel de una de una temporada.
          rawText: `${fila.rawText ?? fila.concept} · repetido en ${veces} filas del documento`,
        }
      : fila,
  );

  return { filas, agrupados: suplementos.length - filas.length };
}

export async function createInventoryDocumentStaging(
  sourceDocumentId: string,
  analysis: AiDocumentAnalysisResult,
  context: StagingCreationContext,
): Promise<StagingCreationResult> {
  const warnings: string[] = [];
  const confidence = analysis.confidence ?? null;

  /**
   * Un documento de SOLO actividades: hay actividades y ni un alojamiento.
   *
   * En ese caso las condiciones generales pertenecen a las actividades, no a un
   * alojamiento. Antes iban a uno inventado con el nombre del documento, y en
   * PortAventura eso metio al catalogo de alojamientos un "hotel" llamado
   * "PortAventura · Entradas grupos parques 2027" con cero tarifas y las quince
   * condiciones colgando. Un hotel que no existe, y unas gratuidades que nadie
   * encuentra al cotizar una entrada.
   */
  const soloActividades =
    analysis.detectedActivities.length > 0 &&
    (analysis.detectedAccommodations?.length ?? 0) === 0 &&
    analysis.detectedAccommodation == null;

  const hasAccommodationData =
    analysis.detectedAccommodations?.length > 0 ||
    analysis.detectedAccommodation != null ||
    analysis.candidateRates.length > 0 ||
    // Con solo actividades, tener condiciones o suplementos no justifica
    // inventarse un alojamiento: son del documento y van a las actividades.
    (!soloActividades &&
      (analysis.candidateSupplements.length > 0 ||
        analysis.candidatePolicies.length > 0 ||
        analysis.candidateBlackoutDates.length > 0));

  const rateData = analysis.candidateRates.map((rate) => {
    if (rate.pvpAmount != null && !rate.currency) {
      warnings.push("Se detectó una tarifa con importe pero sin moneda; se asignó EUR por defecto.");
    }
    if (rate.dateFrom && !toStagingDate(rate.dateFrom)) {
      warnings.push(`No se pudo interpretar la fecha de inicio "${rate.dateFrom}" de una tarifa.`);
    }

    return {
      sourceDocumentId,
      // Se guarda aparte para repartir; no es columna de la tabla.
      _accommodationName: rate.accommodationName ?? null,
      seasonName: rate.seasonName ?? null,
      year: rate.year ?? null,
      dateFrom: toStagingDate(rate.dateFrom),
      dateTo: toStagingDate(rate.dateTo),
      boardType: rate.boardType ?? null,
      unitName: rate.unitName ?? null,
      rateUnit: rate.rateUnit ?? null,
      occupancyLabel: rate.occupancyLabel ?? null,
      includedService: rate.includedService ?? null,
      minNights: rate.minNights ?? null,
      minPax: rate.minPax ?? null,
      currency: rate.currency ?? "EUR",
      pvpAmount: rate.pvpAmount ?? null,
      netAmount: rate.netAmount ?? null,
      costAmount: rate.costAmount ?? null,
      rawText: rate.rawText ?? null,
      confidenceScore: confidence,
      reviewStatus: "PENDING",
    };
  });

  // El maestro repite las condiciones del hotel en cada fila de tarifa, así que
  // la lectura propone el mismo suplemento decenas de veces. Se agrupan antes
  // de crear candidatos: si no, hay que aprobarlos o descartarlos de uno en uno.
  const suplementos = agruparSuplementos(analysis.candidateSupplements);
  if (suplementos.agrupados > 0) {
    warnings.push(
      `Se han agrupado ${suplementos.agrupados} suplementos repetidos: quedan ` +
        `${suplementos.filas.length} distintos. En cada uno se dice en cuántas filas venía.`,
    );
  }
  /**
   * Suplementos sin ningún alojamiento al que colgarlos.
   *
   * Javier, 19/10/2026: el Excel de extras de MSH (hielo, balones perdidos,
   * entrenamientos, árbitros) falló dos veces al leerlo. La IA lo vio como
   * actividades y además propuso «suplementos»; sin hotel en el documento, esos
   * suplementos iban al «primer alojamiento», que no existía, y la lectura
   * entera reventaba (`reading 'push'`) después de pagarla.
   *
   * Se probó a convertirlos en actividades y no: con ese Excel eran las notas
   * de la columna «Observaciones» («Sin margen», «Venta por debajo de coste»),
   * mientras los 61 extras de verdad ya venían como actividades. Así que no se
   * guardan, y se avisa de cuáles eran por si alguno sí se vende suelto.
   */
  const sinAlojamiento =
    (analysis.detectedAccommodations?.length ?? 0) === 0 &&
    analysis.detectedAccommodation == null &&
    !hasAccommodationData;
  const suplementosComoExtras = sinAlojamiento ? suplementos.filas : [];

  const adjustmentData = (sinAlojamiento ? [] : suplementos.filas).map((supplement) => ({
    _accommodationName: supplement.accommodationName ?? null,
    adjustmentType: supplement.adjustmentType ?? "UNKNOWN",
    concept: supplement.concept,
    amountType: supplement.amountType ?? null,
    amount: supplement.amount ?? null,
    appliesPer: supplement.appliesPer ?? null,
    conditionText: supplement.conditionText ?? null,
    rawText: supplement.rawText ?? null,
    confidenceScore: confidence,
    reviewStatus: "PENDING",
  }));

  const activityRateData = (analysis.candidateActivityRates ?? []).map((rate) => ({
    // Se guarda aparte para repartir; no es columna de la tabla.
    _activityName: rate.activityName,
    year: rate.year ?? null,
    seasonName: rate.seasonName ?? null,
    dateFrom: toStagingDate(rate.dateFrom),
    dateTo: toStagingDate(rate.dateTo),
    ageLabel: rate.ageLabel ?? null,
    ageMin: rate.ageMin ?? null,
    ageMax: rate.ageMax ?? null,
    rateUnit: rate.rateUnit ?? null,
    currency: rate.currency ?? "EUR",
    salePvpAmount: rate.salePvpAmount ?? null,
    costNetAmount: rate.costNetAmount ?? null,
    commissionPercent: rate.commissionPercent ?? null,
    minPax: rate.minPax ?? null,
    maxPax: rate.maxPax ?? null,
    durationText: rate.durationText ?? null,
    rawText: rate.rawText ?? null,
    confidenceScore: confidence,
    reviewStatus: "PENDING",
  }));

  // Los suplementos de un documento sin alojamientos: no se guardan, se avisa.
  const descartados = suplementosComoExtras.map((s) => (s.concept ?? "").trim()).filter(Boolean);
  if (descartados.length > 0) {
    warnings.push(
      `${descartados.length} suplemento(s) o nota(s) sin alojamiento en el documento no se han guardado (${descartados
        .slice(0, 4)
        .join(" · ")}${descartados.length > 4 ? "…" : ""}). Suelen ser observaciones de la tabla; si alguno se vende suelto, revisa el documento.`,
    );
  }
  const actividadesACrear = analysis.detectedActivities;

  // Una condición con `activityName` es de esa actividad y de ninguna otra:
  // ni va a un alojamiento ni se copia al resto de actividades.
  const condicionesGenerales = analysis.candidatePolicies.filter((policy) => !policy.activityName);
  const condicionesDeUna = analysis.candidatePolicies.filter((policy) => policy.activityName);

  const policyData = condicionesGenerales.map((policy) => ({
    policyType: policy.policyType ?? "UNKNOWN",
    policyText: policy.policyText,
    structuredJson: policy.rawText ? { rawText: policy.rawText } : undefined,
    confidenceScore: confidence,
    reviewStatus: "PENDING",
  }));

  /**
   * Las mismas condiciones, con la forma que pide StagingActivityPolicy.
   *
   * Se calcula aparte y no se reutiliza `policyData` porque las dos tablas no
   * tienen las mismas columnas: la de alojamiento guarda `structuredJson` y la
   * de actividad no.
   */
  const comoPoliticaDeActividad = (policy: (typeof analysis.candidatePolicies)[number]) => ({
    policyType: policy.policyType ?? "UNKNOWN",
    policyText: policy.policyText,
    structuredJson: policy.rawText ? { rawText: policy.rawText } : undefined,
    confidenceScore: confidence,
    reviewStatus: "PENDING",
  });
  const politicasDeActividad = condicionesGenerales.map(comoPoliticaDeActividad);
  const politicasPorActividad = new Map<string, ReturnType<typeof comoPoliticaDeActividad>[]>();
  for (const policy of condicionesDeUna) {
    const clave = (policy.activityName ?? "").trim().toLowerCase().replace(/\s+/g, " ");
    politicasPorActividad.set(clave, [
      ...(politicasPorActividad.get(clave) ?? []),
      comoPoliticaDeActividad(policy),
    ]);
  }

  const blackoutData = analysis.candidateBlackoutDates.map((blackout) => ({
    dateFrom: toStagingDate(blackout.dateFrom),
    dateTo: toStagingDate(blackout.dateTo),
    availabilityStatus: blackout.availabilityStatus ?? "UNKNOWN",
    reason: blackout.reason ?? null,
    rawText: blackout.rawText ?? null,
    confidenceScore: confidence,
    reviewStatus: "PENDING",
  }));

  // Los alojamientos del documento. Si la IA no detectó ninguno pero sí hay
  // tarifas, se crea uno provisional con el nombre de control para no perderlas.
  const detectedList = analysis.detectedAccommodations?.length
    ? analysis.detectedAccommodations
    : analysis.detectedAccommodation
      ? [analysis.detectedAccommodation]
      : [];

  const accommodationsToCreate =
    detectedList.length > 0
      ? detectedList
      : hasAccommodationData
        ? [{ accommodationName: context.controlName } as (typeof detectedList)[number]]
        : [];

  if (detectedList.length === 0 && hasAccommodationData) {
    warnings.push(
      "Se detectaron tarifas o condiciones sin un alojamiento claro; se creó un alojamiento provisional a partir del nombre de control.",
    );
  }
  if (detectedList.length > 1) {
    warnings.push(
      `El documento trae ${detectedList.length} alojamientos: ${detectedList
        .map((accommodation) => accommodation.accommodationName)
        .join(", ")}. Revisa que cada tarifa esté en el suyo.`,
    );
  }

  // Reparto por nombre. La clave se normaliza porque la IA no siempre repite el
  // nombre con las mismas mayúsculas o espacios que en la cabecera.
  const normalizeKey = (value: string | null | undefined) =>
    (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

  const nameToIndex = new Map<string, number>();
  accommodationsToCreate.forEach((accommodation, index) => {
    nameToIndex.set(normalizeKey(accommodation.accommodationName), index);
  });

  /** Índice del alojamiento al que pertenece un candidato; 0 si no se sabe. */
  function indexFor(accommodationName: string | null | undefined): number {
    if (accommodationsToCreate.length <= 1) return 0;
    const exact = nameToIndex.get(normalizeKey(accommodationName));
    if (exact !== undefined) return exact;
    // La IA a veces devuelve "Mediterrània MED1 (doble)" o un fragmento.
    const key = normalizeKey(accommodationName);
    if (key) {
      for (const [name, index] of nameToIndex) {
        if (key.includes(name) || name.includes(key)) return index;
      }
    }
    return -1;
  }

  const orphanRates: string[] = [];
  const ratesByAccommodation = accommodationsToCreate.map(() => [] as typeof rateData);
  for (const rate of rateData) {
    const index = indexFor(rate._accommodationName);
    if (index < 0) {
      orphanRates.push(rate._accommodationName ?? "(sin nombre)");
      ratesByAccommodation[0]?.push(rate);
    } else {
      ratesByAccommodation[index]?.push(rate);
    }
  }

  const adjustmentsByAccommodation = accommodationsToCreate.map(() => [] as typeof adjustmentData);
  for (const adjustment of adjustmentData) {
    const index = indexFor(adjustment._accommodationName);
    adjustmentsByAccommodation[index < 0 ? 0 : index]?.push(adjustment);
  }

  // Las condiciones con hotel (plantilla de hoteles) van al suyo; las que no
  // lo dicen, al primero, como hasta ahora.
  const politicasConHotel = condicionesGenerales.some((p) => p.accommodationName);
  const policiesByAccommodation = accommodationsToCreate.map(() => [] as typeof policyData);
  condicionesGenerales.forEach((policy, i) => {
    const index = policy.accommodationName ? indexFor(policy.accommodationName) : 0;
    policiesByAccommodation[index < 0 ? 0 : index]?.push(policyData[i]);
  });

  if (orphanRates.length > 0) {
    const unique = [...new Set(orphanRates)];
    warnings.push(
      `${orphanRates.length} tarifa(s) no decían a qué alojamiento pertenecen (${unique
        .slice(0, 3)
        .join(", ")}); se han dejado en "${accommodationsToCreate[0]?.accommodationName}". Compruébalas.`,
    );
  }

  if (accommodationsToCreate.length > 1 && !politicasConHotel && (policyData.length > 0 || blackoutData.length > 0)) {
    warnings.push(
      `Las condiciones y fechas bloqueadas del documento se han asociado a "${accommodationsToCreate[0]?.accommodationName}". Si valen para todos los alojamientos, cópialas.`,
    );
  }

  const counts = await prisma.$transaction(async (tx) => {
    let accommodationsCount = 0;

    for (const [index, detected] of accommodationsToCreate.entries()) {
      // Las condiciones del documento son de ámbito general: se cuelgan del
      // primero para no multiplicarlas por cada hotel sin que nadie lo decida.
      const isFirst = index === 0;
      const rates = ratesByAccommodation[index].map(
        ({ _accommodationName, ...rate }) => rate,
      );
      const adjustments = adjustmentsByAccommodation[index].map(
        ({ _accommodationName, ...adjustment }) => adjustment,
      );

      await tx.stagingAccommodation.create({
        data: {
          sourceDocumentId,
          accommodationName: detected?.accommodationName?.trim() || context.controlName,
          providerName: detected?.providerName ?? null,
          locality: detected?.locality ?? null,
          province: detected?.province ?? null,
          country: detected?.country ?? null,
          categoryType: detected?.categoryType ?? null,
          accommodationType: detected?.accommodationType ?? null,
          confidenceScore: confidence,
          reviewStatus: "PENDING",
          rates: rates.length > 0 ? { create: rates } : undefined,
          adjustments: adjustments.length > 0 ? { create: adjustments } : undefined,
          policies: politicasConHotel
            ? policiesByAccommodation[index].length > 0
              ? { create: policiesByAccommodation[index] }
              : undefined
            : isFirst && policyData.length > 0
              ? { create: policyData }
              : undefined,
          blackoutDates: isFirst && blackoutData.length > 0 ? { create: blackoutData } : undefined,
        },
      });

      accommodationsCount += 1;
    }

    let activitiesCount = 0;

    // Las tarifas de actividad se reparten por nombre, igual que las de
    // alojamiento. Hasta ahora se creaba la actividad y se tiraba cualquier
    // precio, así que entraban al catálogo mudas y las propuestas salían con
    // "a consultar".
    const tarifasPorActividad = new Map<string, typeof activityRateData>();
    for (const rate of activityRateData) {
      const clave = normalizeKey(rate._activityName);
      tarifasPorActividad.set(clave, [...(tarifasPorActividad.get(clave) ?? []), rate]);
    }

    for (const activity of actividadesACrear) {
      const suyas = tarifasPorActividad.get(normalizeKey(activity.activityName)) ?? [];
      const rates = suyas.map(({ _activityName, ...rate }) => rate);
      // Las generales del documento (si es de solo actividades) más las de
      // esta actividad en concreto.
      const policies = [
        ...(soloActividades ? politicasDeActividad : []),
        ...(politicasPorActividad.get(normalizeKey(activity.activityName)) ?? []),
      ];

      await tx.stagingActivity.create({
        data: {
          sourceDocumentId,
          activityName: activity.activityName,
          supplierName: activity.supplierName ?? null,
          locationMain: activity.locationMain ?? null,
          activityType: activity.activityType ?? null,
          durationText: activity.durationText ?? null,
          descriptionText: activity.descriptionText ?? null,
          confidenceScore: confidence,
          reviewStatus: "PENDING",
          rates: rates.length > 0 ? { create: rates } : undefined,
          // Las condiciones generales van a TODAS las actividades, no solo a la
          // primera: aplican a cada producto del documento, y quien cotiza una
          // entrada de un dia necesita ver las gratuidades igual que quien
          // cotiza la de tres. Repetirlas es barato; que no aparezcan, no.
          policies: policies.length > 0 ? { create: policies } : undefined,
        },
      });

      activitiesCount += 1;
    }

    const sinDuenyo = activityRateData.filter(
      (rate) =>
        !actividadesACrear.some(
          (activity) => normalizeKey(activity.activityName) === normalizeKey(rate._activityName),
        ),
    );
    if (sinDuenyo.length > 0) {
      warnings.push(
        `${sinDuenyo.length} precio(s) de actividad no encajan con ninguna actividad detectada y se han descartado. Revisa el documento.`,
      );
    }

    return { accommodationsCount, activitiesCount };
  }, BULK_TX_OPTIONS);

  return {
    accommodations: counts.accommodationsCount,
    rates: rateData.length,
    adjustments: adjustmentData.length,
    policies: policyData.length,
    blackoutDates: blackoutData.length,
    activities: counts.activitiesCount,
    activityRates: activityRateData.length,
    warnings,
  };
}

// ----------------------------------------------------------------------------
// Edición de candidatos staging (revisión humana, Bloque 5).
// ----------------------------------------------------------------------------

/** Error de validación de edición de staging; el endpoint lo traduce a HTTP 400. */
export class StagingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StagingValidationError";
  }
}

const VALID_STAGING_REVIEW_STATUS = new Set([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "NEEDS_CHANGES",
]);

interface StagingEntityConfig {
  getDelegate: () => {
    findUnique: (args: { where: { id: string } }) => Promise<Record<string, unknown> | null>;
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<unknown>;
  };
  requiredStringFields: string[];
  optionalStringFields: string[];
  intFields: string[];
  decimalFields: string[];
  dateFields: string[];
  booleanFields: string[];
  /** Campo crítico que no puede quedar vacío al aprobar. */
  nameField?: string;
  /** Campos de precio: basta con que uno tenga valor. Obliga moneda y no permite aprobar sin precio. */
  priceFields?: string[];
  currencyField?: string;
}

const STAGING_ENTITY_REGISTRY: Record<string, StagingEntityConfig> = {
  accommodations: {
    getDelegate: () => prisma.stagingAccommodation,
    requiredStringFields: ["accommodationName"],
    optionalStringFields: [
      "providerName",
      "locality",
      "province",
      "country",
      "categoryType",
      "accommodationType",
    ],
    intFields: [],
    decimalFields: [],
    dateFields: [],
    booleanFields: [],
    nameField: "accommodationName",
  },
  "accommodation-rates": {
    getDelegate: () => prisma.stagingAccommodationRate,
    requiredStringFields: ["currency"],
    optionalStringFields: [
      "seasonName",
      "boardType",
      "unitName",
      "unitType",
      "rateUnit",
      "occupancyLabel",
      "rawText",
    ],
    intFields: ["year", "minNights", "minPax", "minUnits"],
    decimalFields: ["pvpAmount", "netAmount", "costAmount", "commissionPercent"],
    dateFields: ["dateFrom", "dateTo"],
    booleanFields: ["taxIncluded"],
    priceFields: ["pvpAmount", "netAmount"],
    currencyField: "currency",
  },
  "accommodation-adjustments": {
    getDelegate: () => prisma.stagingAccommodationAdjustment,
    requiredStringFields: ["adjustmentType", "concept"],
    optionalStringFields: ["amountType", "appliesPer", "conditionText", "rawText"],
    intFields: [],
    decimalFields: ["amount"],
    dateFields: ["dateFrom", "dateTo"],
    booleanFields: [],
    nameField: "concept",
  },
  "accommodation-policies": {
    getDelegate: () => prisma.stagingAccommodationPolicy,
    requiredStringFields: ["policyType", "policyText"],
    optionalStringFields: [],
    intFields: [],
    decimalFields: [],
    dateFields: [],
    booleanFields: [],
    nameField: "policyText",
  },
  "accommodation-blackout-dates": {
    getDelegate: () => prisma.stagingAccommodationBlackoutDate,
    requiredStringFields: ["availabilityStatus"],
    optionalStringFields: ["reason", "rawText"],
    intFields: [],
    decimalFields: [],
    dateFields: ["dateFrom", "dateTo"],
    booleanFields: [],
  },
  activities: {
    getDelegate: () => prisma.stagingActivity,
    requiredStringFields: ["activityName"],
    optionalStringFields: [
      "supplierName",
      "locationMain",
      "province",
      "country",
      "activityType",
      "durationText",
      "descriptionText",
    ],
    intFields: [],
    decimalFields: [],
    dateFields: [],
    booleanFields: [],
    nameField: "activityName",
  },
  "activity-rates": {
    getDelegate: () => prisma.stagingActivityRate,
    requiredStringFields: ["currency"],
    optionalStringFields: ["seasonName", "ageLabel", "rateUnit", "durationText", "rawText"],
    intFields: ["year", "ageMin", "ageMax", "minPax", "maxPax"],
    decimalFields: ["salePvpAmount", "costNetAmount", "commissionPercent"],
    dateFields: ["dateFrom", "dateTo"],
    booleanFields: [],
    priceFields: ["salePvpAmount"],
    currencyField: "currency",
  },
  "activity-policies": {
    getDelegate: () => prisma.stagingActivityPolicy,
    requiredStringFields: ["policyType", "policyText"],
    optionalStringFields: [],
    intFields: [],
    decimalFields: [],
    dateFields: [],
    booleanFields: [],
    nameField: "policyText",
  },
};

function parseEditableNumber(value: unknown, label: string): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw new StagingValidationError(`El campo ${label} debe ser numérico.`);
  }

  return parsed;
}

function parseEditableInt(value: unknown, label: string): number | null {
  const parsed = parseEditableNumber(value, label);
  if (parsed === null) {
    return null;
  }
  if (!Number.isInteger(parsed)) {
    throw new StagingValidationError(`El campo ${label} debe ser un número entero.`);
  }
  return parsed;
}

function parseEditableDate(value: unknown, label: string): Date | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) {
    throw new StagingValidationError(`La fecha ${label} no es válida.`);
  }

  return parsed;
}

/**
 * Actualiza un candidato staging de cualquier tipo soportado, validando el tipo
 * de entidad, los campos editables y las reglas de revisión. Devuelve null si el
 * candidato no existe. No publica nada al inventario operativo.
 */
export async function updateStagingEntity(
  entityKey: string,
  id: string,
  patch: Record<string, unknown>,
) {
  const config = STAGING_ENTITY_REGISTRY[entityKey];
  if (!config) {
    throw new StagingValidationError("Tipo de candidato staging no válido.");
  }

  const delegate = config.getDelegate();
  const existing = await delegate.findUnique({ where: { id } });
  if (!existing) {
    return null;
  }

  const data: Record<string, unknown> = {};

  for (const field of config.requiredStringFields) {
    if (field in patch) {
      const value = patch[field];
      const normalized = value === null || value === undefined ? "" : String(value).trim();
      if (normalized === "") {
        throw new StagingValidationError(`El campo ${field} no puede quedar vacío.`);
      }
      data[field] = normalized;
    }
  }

  for (const field of config.optionalStringFields) {
    if (field in patch) {
      const value = patch[field];
      const normalized = value === null || value === undefined ? "" : String(value).trim();
      data[field] = normalized === "" ? null : normalized;
    }
  }

  for (const field of config.intFields) {
    if (field in patch) {
      data[field] = parseEditableInt(patch[field], field);
    }
  }

  for (const field of config.decimalFields) {
    if (field in patch) {
      data[field] = parseEditableNumber(patch[field], field);
    }
  }

  for (const field of config.dateFields) {
    if (field in patch) {
      data[field] = parseEditableDate(patch[field], field);
    }
  }

  for (const field of config.booleanFields) {
    if (field in patch) {
      const value = patch[field];
      data[field] = value === null || value === undefined ? null : Boolean(value);
    }
  }

  if ("reviewStatus" in patch) {
    const reviewStatus = String(patch.reviewStatus);
    if (!VALID_STAGING_REVIEW_STATUS.has(reviewStatus)) {
      throw new StagingValidationError("Estado de revisión no válido.");
    }
    data.reviewStatus = reviewStatus;
  }

  const merged = { ...existing, ...data };
  const resultingStatus = String(merged.reviewStatus ?? "PENDING");

  if (config.priceFields && config.priceFields.length > 0) {
    const hasPrice = config.priceFields.some((field) => {
      const value = merged[field];
      return value !== null && value !== undefined;
    });

    if (hasPrice && config.currencyField) {
      const currency = merged[config.currencyField];
      if (!currency || String(currency).trim() === "") {
        throw new StagingValidationError("La moneda es obligatoria cuando la tarifa tiene precio.");
      }
    }

    if (resultingStatus === "APPROVED" && !hasPrice) {
      throw new StagingValidationError("No se puede aprobar una tarifa sin precio (PVP o neto).");
    }
  }

  if (config.nameField && resultingStatus === "APPROVED") {
    const name = merged[config.nameField];
    if (!name || String(name).trim() === "") {
      throw new StagingValidationError("No se puede aprobar un candidato sin nombre o concepto.");
    }
  }

  return delegate.update({ where: { id }, data });
}

/**
 * Cambia el estado de revisión de varios candidatos del mismo tipo a la vez.
 * Aplica la misma validación que la edición individual por cada candidato; si
 * uno no se puede cambiar (p. ej. aprobar una tarifa sin precio), se omite con
 * su motivo y el resto continúa. No publica nada.
 */
/**
 * Copia una tarifa de actividad en revisión para darle otro periodo.
 *
 * Ruth, 08/10/2026: el Tuna Tour de Balfegó vale del 1 de abril al 5 de junio
 * y de septiembre a mediados de octubre, y solo se podía poner un «desde-hasta».
 * La copia sale PENDIENTE y SIN fechas: no se publica hasta que alguien le pone
 * su periodo y la aprueba, así que duplicar nunca cuela una tarifa repetida.
 */
export async function duplicateStagingActivityRate(id: string) {
  const original = await prisma.stagingActivityRate.findUnique({ where: { id } });
  if (!original) return null;
  const { id: _id, dateFrom: _desde, dateTo: _hasta, reviewStatus: _estado, rawText, ...resto } = original;
  const copia = await prisma.stagingActivityRate.create({
    data: {
      ...resto,
      dateFrom: null,
      dateTo: null,
      reviewStatus: "PENDING",
      requiresReview: true,
      rawText: rawText ? `${rawText} · otro periodo` : "Otro periodo",
    },
  });
  return decimalsToNumbers(copia);
}

export async function bulkUpdateStagingReview(
  entityKey: string,
  ids: string[],
  reviewStatus: string,
): Promise<BulkReviewResult> {
  if (!STAGING_ENTITY_REGISTRY[entityKey]) {
    throw new StagingValidationError("Tipo de candidato staging no válido.");
  }
  if (!VALID_STAGING_REVIEW_STATUS.has(reviewStatus)) {
    throw new StagingValidationError("Estado de revisión no válido.");
  }

  let updated = 0;
  let notFound = 0;
  const skipped: { id: string; reason: string }[] = [];

  for (const id of ids) {
    try {
      const result = await updateStagingEntity(entityKey, id, { reviewStatus });
      if (result === null) {
        notFound += 1;
      } else {
        updated += 1;
      }
    } catch (error) {
      if (error instanceof StagingValidationError) {
        skipped.push({ id, reason: error.message });
      } else {
        throw error;
      }
    }
  }

  return { updated, notFound, skipped };
}

/**
 * Borra TODOS los candidatos staging de un documento (alojamientos y
 * actividades; sus hijos caen por onDelete: Cascade). Solo afecta al staging,
 * nunca al inventario operativo. Se usa para regenerar candidatos desde cero.
 */
/**
 * Firma el reparto de un bloque: alguien ha comprobado contra el documento que
 * esas tarifas son de ese alojamiento.
 *
 * Se guarda la fecha, no un booleano, porque lo que importa después es *cuándo*
 * se miró: si el documento se vuelve a leer y cambian los candidatos, la firma
 * anterior ya no vale para lo nuevo.
 */
export async function confirmAccommodationAssignmentDb(
  sourceDocumentId: string,
  accommodationIds: string[],
): Promise<{ confirmed: number }> {
  if (accommodationIds.length === 0) return { confirmed: 0 };

  const result = await prisma.stagingAccommodation.updateMany({
    where: { sourceDocumentId, id: { in: accommodationIds } },
    data: { assignmentConfirmedAt: new Date() },
  });
  return { confirmed: result.count };
}

export async function deleteInventoryDocumentStaging(sourceDocumentId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.stagingAccommodation.deleteMany({ where: { sourceDocumentId } });
    await tx.stagingActivity.deleteMany({ where: { sourceDocumentId } });
  });
}

// ----------------------------------------------------------------------------
// Publicación de candidatos aprobados al inventario operativo (Bloque 6).
// Solo se publica reviewStatus === "APPROVED". Idempotente por sourceDocumentId.
// No toca filas importadas desde Excel (sourceDocumentId null).
// ----------------------------------------------------------------------------

/** Error de validación de publicación; el endpoint lo traduce a HTTP 400. */
export class PublishValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PublishValidationError";
  }
}

export interface PublishApprovedContext {
  controlLocation?: string | null;
  controlYear?: number | null;
  /** Qué precios trae el documento, declarado al subirlo. */
  rateKind?: RateKind;
  /** Margen sobre el coste cuando el documento es de compra. */
  marginPercent?: number | null;
  /** Canal de venta al que pertenece la tarifa cuando el documento es de venta. */
  clientSegment?: string | null;
}

/**
 * Por qué se quedó algo fuera del catálogo, con cuántos casos y qué hacer.
 * Existe porque un recuento de "omitidos: 6" no dice nada accionable: hay que
 * saber si faltaba aprobar un hotel (se arregla en un clic) o si las tarifas no
 * traen moneda (hay que editarlas).
 */
export interface PublishSkipReason {
  /** Clave estable para agrupar; no se enseña al usuario. */
  code:
    | "ACCOMMODATION_NOT_APPROVED"
    /** Falta confirmar que ese bloque de tarifas es de ese alojamiento. */
    | "ASSIGNMENT_NOT_CONFIRMED"
    | "RATE_NOT_APPROVED"
    | "MISSING_PRICE"
    | "MISSING_CURRENCY"
    | "MISSING_YEAR";
  /** Cuántas tarifas o fichas se quedaron fuera por este motivo. */
  count: number;
  /** Explicación en claro, ya con el número dentro. */
  message: string;
  /** Qué hay que hacer para que entren. Null si no hay acción evidente. */
  fix: string | null;
}

export interface PublishApprovedResult {
  accommodations: number;
  accommodationRates: number;
  activities: number;
  activityRates: number;
  skippedAccommodations: number;
  skippedRates: number;
  skippedActivities: number;
  skippedActivityRates: number;
  /** Motivos agrupados de lo que no entró, del más frecuente al menos. */
  skipReasons: PublishSkipReason[];
  warnings: string[];
}

const isApprovedStatus = (status: string) => status === "APPROVED";

/** Un nombre para comparar entre documentos: sin tildes, mayúsculas ni espacios de más. */
function nombreParaCruzar(nombre: unknown): string {
  return String(nombre ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Lo publicado desde OTROS documentos que este documento sustituye.
 *
 * Javier, 19/10/2026: «si subimos el archivo todo el rato actualizado, ¿no va a
 * duplicar productos?». Hasta ahora sí: volver a publicar el MISMO documento
 * sustituía lo suyo, pero un Excel actualizado subido como documento nuevo
 * creaba otra vez cada hotel al lado del viejo, y al cotizar salían los dos.
 *
 * Regla: el más reciente manda. Se sustituye lo publicado con el mismo nombre
 * (sin tildes ni mayúsculas) desde un documento del MISMO cliente (general o
 * cada cliente especial) y del MISMO departamento. Así el Mediterrània del
 * turoperador suizo no pisa al de la venta general, ni una tarifa de Deportivo
 * a la de Grupos. Lo cargado a mano desde Excel (sin documento) no se toca. Las
 * propuestas ya enviadas no pierden nada: guardan su foto.
 */
async function loQueSustituye(
  sourceDocumentId: string,
  alojamientosNuevos: Record<string, unknown>[],
  actividadesNuevas: Record<string, unknown>[],
): Promise<{ accommodationIds: string[]; activityIds: string[]; avisos: string[] }> {
  const vacio = { accommodationIds: [], activityIds: [], avisos: [] };
  const este = await prisma.sourceDocument.findUnique({
    where: { id: sourceDocumentId },
    select: { clientSegment: true, department: true },
  });
  if (!este) return vacio;
  const segmento = (s: string | null | undefined) => (!s || s === "GENERIC" ? "GENERIC" : s);
  const mismos = await prisma.sourceDocument.findMany({
    where: { id: { not: sourceDocumentId } },
    select: { id: true, controlName: true, clientSegment: true, department: true },
  });
  const delMismoCanal = mismos.filter(
    (d) => segmento(d.clientSegment) === segmento(este.clientSegment) && (d.department ?? null) === (este.department ?? null),
  );
  if (delMismoCanal.length === 0) return vacio;
  const nombreDoc = new Map(delMismoCanal.map((d) => [d.id, d.controlName]));
  const ids = [...nombreDoc.keys()];

  const nombresAloj = new Set(alojamientosNuevos.map((a) => nombreParaCruzar(a.accommodationName)).filter(Boolean));
  const nombresAct = new Set(actividadesNuevas.map((a) => nombreParaCruzar(a.activityName)).filter(Boolean));

  const [aloj, act] = await Promise.all([
    nombresAloj.size
      ? prisma.accommodation.findMany({ where: { sourceDocumentId: { in: ids } }, select: { id: true, accommodationName: true, sourceDocumentId: true } })
      : Promise.resolve([]),
    nombresAct.size
      ? prisma.activity.findMany({ where: { sourceDocumentId: { in: ids } }, select: { id: true, activityName: true, sourceDocumentId: true } })
      : Promise.resolve([]),
  ]);
  const alojSust = aloj.filter((a) => nombresAloj.has(nombreParaCruzar(a.accommodationName)));
  const actSust = act.filter((a) => nombresAct.has(nombreParaCruzar(a.activityName)));

  const avisos: string[] = [];
  const resumir = (filas: Array<{ nombre: string; doc: string | null }>, que: string) => {
    if (filas.length === 0) return;
    const porDoc = new Map<string, string[]>();
    for (const f of filas) porDoc.set(f.doc ?? "otro documento", [...(porDoc.get(f.doc ?? "otro documento") ?? []), f.nombre]);
    for (const [doc, nombres] of porDoc) {
      avisos.push(
        `Sustituye ${nombres.length} ${que} ya publicado(s) desde «${doc}» con el mismo nombre (${nombres
          .slice(0, 4)
          .join(", ")}${nombres.length > 4 ? "…" : ""}): el documento más reciente manda y no se duplican.`,
      );
    }
  };
  resumir(alojSust.map((a) => ({ nombre: a.accommodationName, doc: nombreDoc.get(a.sourceDocumentId ?? "") ?? null })), "alojamiento(s)");
  resumir(actSust.map((a) => ({ nombre: a.activityName, doc: nombreDoc.get(a.sourceDocumentId ?? "") ?? null })), "actividad(es)");

  return { accommodationIds: alojSust.map((a) => a.id), activityIds: actSust.map((a) => a.id), avisos };
}

/**
 * Construye el plan de publicación (registros a crear, advertencias y conteos
 * de omisiones) a partir de los candidatos staging aprobados. Es de SOLO
 * LECTURA: no escribe en ninguna tabla. Lo reutilizan tanto la publicación real
 * como la simulación (dry-run).
 */
async function buildPublishPlan(sourceDocumentId: string, context: PublishApprovedContext) {
  const accommodations = await prisma.stagingAccommodation.findMany({
    where: { sourceDocumentId },
    include: { rates: true, adjustments: true, policies: true, blackoutDates: true },
  });
  const activities = await prisma.stagingActivity.findMany({
    where: { sourceDocumentId },
    include: { rates: true, policies: true },
  });

  const anyPublishable =
    accommodations.some((accommodation) => isApprovedStatus(accommodation.reviewStatus)) ||
    activities.some((activity) => isApprovedStatus(activity.reviewStatus));

  const warnings: string[] = [];
  let skippedAccommodations = 0;
  let skippedRates = 0;
  let skippedActivities = 0;
  let skippedActivityRates = 0;

  // Motivos agrupados: se cuentan aquí y se redactan al final, para que la
  // pantalla pueda decir "4 por X, 2 por Y" en vez de un total mudo.
  const skipCounts = new Map<PublishSkipReason["code"], number>();
  const noteSkip = (code: PublishSkipReason["code"], count = 1) => {
    skipCounts.set(code, (skipCounts.get(code) ?? 0) + count);
  };

  const accommodationsToCreate: Record<string, unknown>[] = [];

  // Con varios alojamientos en el mismo documento, el reparto —qué tabla de
  // precios es de qué hotel— lo firma una persona. No es burocracia: en un PDF
  // con la capa de texto desordenada, los nombres salen lejos de sus tablas y
  // en otro orden, así que a qué hotel pertenece cada bloque NO se deduce del
  // texto. Cambiar dos hoteles de sitio cotiza el caro al precio del barato
  // toda la temporada, y los números siguen pareciendo razonables.
  const exigeReparto = accommodations.length > 1;

  for (const accommodation of accommodations) {
    if (exigeReparto && !accommodation.assignmentConfirmedAt) {
      skippedAccommodations += 1;
      const suyas = accommodation.rates.length;
      warnings.push(
        `Falta confirmar que las ${suyas} tarifas del bloque son de "${accommodation.accommodationName}". Hasta entonces no se publica.`,
      );
      if (suyas > 0) {
        skippedRates += suyas;
        noteSkip("ASSIGNMENT_NOT_CONFIRMED", suyas);
      }
      continue;
    }

    if (!isApprovedStatus(accommodation.reviewStatus)) {
      skippedAccommodations += 1;
      const approvedChildRates = accommodation.rates.filter((rate) =>
        isApprovedStatus(rate.reviewStatus),
      ).length;
      const pendingChildRates = accommodation.rates.length - approvedChildRates;

      if (approvedChildRates > 0) {
        warnings.push(
          `El alojamiento "${accommodation.accommodationName}" no está aprobado: no se publican sus ${approvedChildRates} tarifa(s) aprobada(s).`,
        );
        skippedRates += approvedChildRates;
        noteSkip("ACCOMMODATION_NOT_APPROVED", approvedChildRates);
      }
      // Las tarifas que tampoco están aprobadas también se quedan fuera: si no
      // se cuentan, el resultado dice "0 fuera" con el catálogo vacío.
      if (pendingChildRates > 0) {
        skippedRates += pendingChildRates;
        noteSkip("RATE_NOT_APPROVED", pendingChildRates);
      }
      continue;
    }

    const ratePayloads: Record<string, unknown>[] = [];
    for (const rate of accommodation.rates) {
      if (!isApprovedStatus(rate.reviewStatus)) {
        skippedRates += 1;
        noteSkip("RATE_NOT_APPROVED");
        continue;
      }

      const year = rate.year ?? context.controlYear ?? null;
      // El tipo de tarifa lo declara quien sube el documento, no lo deduce la
      // IA: si es de compra se le aplica el margen, y si es de venta se guarda
      // tal cual. Ver `resolveRatePrices` para el porqué.
      const { salePrice, costPrice } = resolveRatePrices(
        {
          pvpAmount: decimalToNumber(rate.pvpAmount),
          netAmount: decimalToNumber(rate.netAmount),
          costAmount: decimalToNumber(rate.costAmount),
        },
        context.rateKind ?? "UNKNOWN",
        context.marginPercent,
      );
      if (salePrice === null || salePrice === undefined) {
        warnings.push(`Tarifa de "${accommodation.accommodationName}" omitida: sin precio (coste ni PVP).`);
        skippedRates += 1;
        noteSkip("MISSING_PRICE");
        continue;
      }
      if (!rate.currency || rate.currency.trim() === "") {
        warnings.push(`Tarifa de "${accommodation.accommodationName}" omitida: sin moneda.`);
        skippedRates += 1;
        noteSkip("MISSING_CURRENCY");
        continue;
      }
      if (year === null) {
        warnings.push(`Tarifa de "${accommodation.accommodationName}" omitida: sin año.`);
        skippedRates += 1;
        noteSkip("MISSING_YEAR");
        continue;
      }

      ratePayloads.push({
        rateSource: `staging:${rate.id}`,
        year,
        seasonName: rate.seasonName,
        dateFrom: rate.dateFrom,
        dateTo: rate.dateTo,
        minNights: rate.minNights,
        boardType: rate.boardType,
        tariffUnit: rate.rateUnit,
        currency: rate.currency,
        // De qué canal es este precio, qué lleva incluido y para qué ocupación:
        // sin los tres, dos tarifas del mismo hotel y régimen son
        // indistinguibles al cotizar. En Fútbol Salou, la misma línea vale 73 €
        // en doble y 92 € en individual.
        clientSegment: context.clientSegment ?? null,
        includedService: rate.includedService ?? null,
        occupancyLabel: rate.occupancyLabel ?? null,
        unitName: rate.unitName ?? null,
        minPax: rate.minPax ?? null,
        rawText: rate.rawText ?? null,
        pvpAmount: salePrice,
        // El coste resuelto, no el campo crudo donde cayó la cifra. En un
        // documento de venta queda a null salvo que el papel traiga su columna
        // de coste aparte (ver `resolveRatePrices`).
        netSaleAmount: costPrice,
        // «Neto azul marino» es el precio pactado con el cliente Azul Marino, no
        // un coste. Aquí iba el coste del documento, y con él las 646 tarifas
        // de «Hoteles Oravia 2027» quedaron con el coste en este campo y el de
        // coste vacío. La lectura no distingue ese precio: queda vacío.
        netAzulmarinoAmount: null,
        sourceDocumentId,
        sourceStagingId: rate.id,
      });
    }

    const approvedPolicies = accommodation.policies.filter((policy) =>
      isApprovedStatus(policy.reviewStatus),
    );
    const approvedAdjustments = accommodation.adjustments.filter((adjustment) =>
      isApprovedStatus(adjustment.reviewStatus),
    );
    const approvedBlackouts = accommodation.blackoutDates.filter((blackout) =>
      isApprovedStatus(blackout.reviewStatus),
    );

    const conditionsText =
      approvedPolicies.map((policy) => `[${policy.policyType}] ${policy.policyText}`).join(" | ") ||
      null;

    const adjustmentsText = approvedAdjustments
      .map((adjustment) =>
        adjustment.amount != null
          ? // Con su unidad: «(38)» a secas llegaba al colegio sin € (Ricard, 07/12/2026).
            `${adjustment.concept} (${adjustment.amount} ${/percent|porcent/i.test(String(adjustment.amountType ?? "")) ? "%" : "€"})`
          : adjustment.concept,
      )
      .join(" | ");
    const blackoutText = approvedBlackouts
      .map((blackout) =>
        blackout.reason
          ? `${blackout.availabilityStatus}: ${blackout.reason}`
          : blackout.availabilityStatus,
      )
      .join(" | ");

    const observations =
      [
        accommodation.providerName ? `Proveedor: ${accommodation.providerName}` : "",
        accommodation.province ? `Provincia: ${accommodation.province}` : "",
        accommodation.country ? `País: ${accommodation.country}` : "",
        adjustmentsText ? `Suplementos: ${adjustmentsText}` : "",
        blackoutText ? `Fechas especiales: ${blackoutText}` : "",
      ]
        .filter(Boolean)
        .join(" | ") || null;

    const freePolicySource = approvedPolicies.find((policy) => /GRAT|FREE/i.test(policy.policyType));
    const freePolicy = freePolicySource ? freePolicySource.policyText : null;


    const locality =
      (accommodation.locality && accommodation.locality.trim()) ||
      (context.controlLocation ?? "") ||
      "";

    accommodationsToCreate.push({
      accommodationName: accommodation.accommodationName,
      locality,
      categoryType: accommodation.categoryType,
      accommodationType: accommodation.accommodationType,
      observations,
      conditionsText,
      // Además del texto —que se conserva porque es lo que lee el colegio en la
      // propuesta—, cada condición se guarda con su tipo, su importe y sus
      // fechas. Aplanarlas impedía que la aplicación las usara para calcular.
      policies:
        approvedPolicies.length > 0
          ? {
              create: approvedPolicies.map((policy) => ({
                policyType: policy.policyType ?? "UNKNOWN",
                policyText: policy.policyText,
                sourceDocumentId,
                sourceStagingId: policy.id,
              })),
            }
          : undefined,
      adjustments:
        approvedAdjustments.length > 0
          ? {
              create: approvedAdjustments.map((adjustment) => ({
                adjustmentType: adjustment.adjustmentType ?? "UNKNOWN",
                concept: adjustment.concept,
                amountType: adjustment.amountType,
                amount: adjustment.amount,
                appliesPer: adjustment.appliesPer,
                conditionText: adjustment.conditionText,
                sourceDocumentId,
                sourceStagingId: adjustment.id,
              })),
            }
          : undefined,
      blackoutDates:
        approvedBlackouts.length > 0
          ? {
              create: approvedBlackouts.map((blackout) => ({
                dateFrom: blackout.dateFrom,
                dateTo: blackout.dateTo,
                availabilityStatus: blackout.availabilityStatus ?? "UNKNOWN",
                reason: blackout.reason,
                sourceDocumentId,
                sourceStagingId: blackout.id,
              })),
            }
          : undefined,
      freePolicy,
      sourceFile: null,
      sourceDocumentId,
      sourceStagingId: accommodation.id,
      rates: { create: ratePayloads },
    });
  }

  const activitiesToCreate: Record<string, unknown>[] = [];

  for (const activity of activities) {
    if (!isApprovedStatus(activity.reviewStatus)) {
      skippedActivities += 1;
      const approvedChildRates = activity.rates.filter((rate) =>
        isApprovedStatus(rate.reviewStatus),
      ).length;
      if (approvedChildRates > 0) {
        warnings.push(
          `La actividad "${activity.activityName}" no está aprobada: no se publican sus ${approvedChildRates} tarifa(s) aprobada(s).`,
        );
        skippedActivityRates += approvedChildRates;
        noteSkip("ACCOMMODATION_NOT_APPROVED", approvedChildRates);
      }
      continue;
    }

    const ratePayloads: Record<string, unknown>[] = [];
    for (const rate of activity.rates) {
      if (!isApprovedStatus(rate.reviewStatus)) {
        skippedActivityRates += 1;
        noteSkip("RATE_NOT_APPROVED");
        continue;
      }

      const year = rate.year ?? context.controlYear ?? null;
      // Mismo criterio que en alojamientos: manda lo declarado al subir, no el
      // campo en el que la IA colocó la cifra.
      const { salePrice: activitySalePrice, costPrice: activityCostPrice } = resolveRatePrices(
        {
          pvpAmount: decimalToNumber(rate.salePvpAmount),
          costAmount: decimalToNumber(rate.costNetAmount),
        },
        context.rateKind ?? "UNKNOWN",
        context.marginPercent,
      );
      if (activitySalePrice === null || activitySalePrice === undefined) {
        warnings.push(`Tarifa de "${activity.activityName}" omitida: sin precio (coste ni PVP).`);
        skippedActivityRates += 1;
        noteSkip("MISSING_PRICE");
        continue;
      }
      if (!rate.currency || rate.currency.trim() === "") {
        warnings.push(`Tarifa de "${activity.activityName}" omitida: sin moneda.`);
        skippedActivityRates += 1;
        noteSkip("MISSING_CURRENCY");
        continue;
      }
      if (year === null) {
        warnings.push(`Tarifa de "${activity.activityName}" omitida: sin año.`);
        skippedActivityRates += 1;
        noteSkip("MISSING_YEAR");
        continue;
      }

      ratePayloads.push({
        year,
        ageLabel: rate.ageLabel,
        ageMin: rate.ageMin,
        ageMax: rate.ageMax,
        rateUnit: rate.rateUnit,
        minPax: rate.minPax,
        maxPax: rate.maxPax,
        currency: rate.currency,
        salePvpAmount: activitySalePrice,
        costNetAmount: activityCostPrice,
        clientSegment: context.clientSegment ?? null,
        // El periodo: venía en la lectura y se perdía aquí, así que cada
        // actividad tenía un solo precio para todo el año.
        seasonName: rate.seasonName,
        dateFrom: rate.dateFrom,
        dateTo: rate.dateTo,
        commissionPercent: rate.commissionPercent,
        durationText: rate.durationText,
        sourceDocumentId,
        sourceStagingId: rate.id,
      });
    }

    // Las condiciones de una actividad se publican como tales.
    //
    // Antes se plegaban dentro de `descriptionText` en una sola cadena, con un
    // aviso reconociendo que se perdia su estructura. En las entradas de grupo
    // de PortAventura eso son las gratuidades (una entrada gratis por profesor
    // cada 10 escolares) y el minimo de 20 personas de pago: datos que cambian
    // el precio de un presupuesto. Metidos en un parrafo no se pueden ni
    // consultar ni razonar, y al cotizar no aparecen.
    const approvedPolicies = activity.policies.filter((policy) =>
      isApprovedStatus(policy.reviewStatus),
    );

    const policyPayloads = approvedPolicies.map((policy) => ({
      policyType: policy.policyType ?? "UNKNOWN",
      policyText: policy.policyText,
      sourceDocumentId,
      sourceStagingId: policy.id,
    }));

    // Dónde OCURRE. Lo que dice la IA suele ser el sitio: «PortAventura Park»,
    // «Caribe Aquatic Park». Eso es lo que se le cuenta al colegio.
    const locationMain =
      (activity.locationMain && activity.locationMain.trim()) ||
      (context.controlLocation ?? "") ||
      null;

    // En qué PUEBLO está, que es por lo que se busca, y no es lo mismo.
    //
    // El primer intento fue rellenar `locationMain` con la ubicación del
    // documento cuando la IA no decía nada. No bastaba: en PortAventura la IA
    // SÍ decía algo —el nombre del parque— así que el respaldo no entraba, y
    // las 386 tarifas seguían sin aparecer. Buscando Salou salían cero
    // actividades teniendo 402 publicadas; solo aparecían escribiendo
    // «PortAventura Park» en el destino, que no lo pide ningún colegio.
    //
    // La ubicación del documento manda aquí, porque es la que puso una persona
    // al registrarlo sabiendo para qué destino se vende.
    const locality =
      (context.controlLocation && context.controlLocation.trim()) ||
      (activity.locationMain && activity.locationMain.trim()) ||
      null;

    activitiesToCreate.push({
      activityName: activity.activityName,
      supplierName: activity.supplierName,
      locationMain,
      locality,
      durationText: activity.durationText,
      descriptionText: activity.descriptionText ?? null,
      sourceFile: null,
      sourceDocumentId,
      sourceStagingId: activity.id,
      rates: { create: ratePayloads },
      policies: policyPayloads.length > 0 ? { create: policyPayloads } : undefined,
    });
  }

  const sustituye = await loQueSustituye(sourceDocumentId, accommodationsToCreate, activitiesToCreate);
  for (const s of sustituye.avisos) warnings.push(s);

  return {
    accommodations,
    activities,
    anyPublishable,
    accommodationsToCreate,
    activitiesToCreate,
    sustituye,
    warnings,
    skippedAccommodations,
    skippedRates,
    skippedActivities,
    skippedActivityRates,
    skipReasons: buildSkipReasons(skipCounts),
  };
}

/**
 * Convierte los recuentos por motivo en frases con su arreglo. El orden es por
 * frecuencia: lo que más tarifas está frenando, primero.
 */
function buildSkipReasons(
  counts: Map<PublishSkipReason["code"], number>,
): PublishSkipReason[] {
  const plural = (count: number, one: string, many: string) =>
    count === 1 ? one : many;

  const describe: Record<
    PublishSkipReason["code"],
    (count: number) => { message: string; fix: string | null }
  > = {
    ACCOMMODATION_NOT_APPROVED: (count) => ({
      message: `${count} ${plural(count, "tarifa aprobada se quedó fuera", "tarifas aprobadas se quedaron fuera")} porque su alojamiento todavía no está aprobado.`,
      fix: "Aprueba el alojamiento y vuelve a publicar: entrarán solas.",
    }),
    ASSIGNMENT_NOT_CONFIRMED: (count) => ({
      message: `${count} ${plural(count, "tarifa espera", "tarifas esperan")} a que se confirme de qué alojamiento son. Este documento trae varios y el reparto no se puede dar por bueno solo.`,
      fix: "En cada alojamiento, comprueba contra el documento que esos precios son suyos y confírmalo.",
    }),
    RATE_NOT_APPROVED: (count) => ({
      message: `${count} ${plural(count, "tarifa sigue", "tarifas siguen")} sin aprobar.`,
      fix: "Revísalas y apruébalas en la pestaña de revisión.",
    }),
    MISSING_PRICE: (count) => ({
      message: `${count} ${plural(count, "tarifa no trae precio", "tarifas no traen precio")} (ni coste ni venta).`,
      fix: "Edita la tarifa y escribe el importe; sin él no se puede cotizar.",
    }),
    MISSING_CURRENCY: (count) => ({
      message: `${count} ${plural(count, "tarifa no dice en qué moneda está", "tarifas no dicen en qué moneda están")}.`,
      fix: "Edita la tarifa e indica la moneda (normalmente EUR).",
    }),
    MISSING_YEAR: (count) => ({
      message: `${count} ${plural(count, "tarifa no tiene temporada", "tarifas no tienen temporada")}.`,
      fix: "Pon el año en la tarifa, o rellena el año de control del documento.",
    }),
  };

  return [...counts.entries()]
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([code, count]) => ({ code, count, ...describe[code](count) }));
}

function countCreatedRates(items: Record<string, unknown>[]): number {
  return items.reduce(
    (total, item) => total + ((item.rates as { create: unknown[] }).create.length ?? 0),
    0,
  );
}

/**
 * Lo que está SIN DECIDIR (pendiente o «requiere cambios») dentro de un
 * alojamiento o una actividad aprobados.
 *
 * Publicar sustituye entero lo publicado con el mismo nombre: lo aprobado
 * entra y lo demás desaparece del cotizador. Una tarifa cambiada que se queda
 * sin revisar dentro de un hotel aprobado se perdía en silencio: su precio
 * viejo se borraba y el nuevo no entraba. Con «ya existente» (25/11/2026)
 * quedan tan pocas pendientes que es fácil publicar sin verlas, así que ahora
 * se para y se dice cuáles son. Lo rechazado no cuenta: eso ya está decidido.
 */
export function sinDecidirEnAprobados(plan: {
  accommodations: Array<{ accommodationName: string; reviewStatus: string; rates: Array<{ reviewStatus: string }>; adjustments: Array<{ reviewStatus: string }>; policies: Array<{ reviewStatus: string }>; blackoutDates: Array<{ reviewStatus: string }> }>;
  activities: Array<{ activityName: string; reviewStatus: string; rates: Array<{ reviewStatus: string }>; policies: Array<{ reviewStatus: string }> }>;
}): Array<{ nombre: string; cuantas: number }> {
  // Una tarifa sin ningún importe no se puede aprobar (se queda pendiente para
  // siempre) ni publicar: no bloquea, porque no hay precio que perder.
  const sinImporte = (f: Record<string, unknown>) =>
    ["pvpAmount", "netAmount", "costAmount", "salePvpAmount", "costNetAmount"].some((k) => k in f) &&
    ["pvpAmount", "netAmount", "costAmount", "salePvpAmount", "costNetAmount"].every((k) => f[k] === null || f[k] === undefined);
  const sinDecidir = (filas: Array<{ reviewStatus: string }>) =>
    filas.filter(
      (f) => (f.reviewStatus === "PENDING" || f.reviewStatus === "NEEDS_CHANGES") && !sinImporte(f as Record<string, unknown>),
    ).length;
  const lista: Array<{ nombre: string; cuantas: number }> = [];
  for (const a of plan.accommodations) {
    if (!isApprovedStatus(a.reviewStatus)) continue;
    const n = sinDecidir([...a.rates, ...a.adjustments, ...a.policies, ...a.blackoutDates]);
    if (n > 0) lista.push({ nombre: a.accommodationName, cuantas: n });
  }
  for (const a of plan.activities) {
    if (!isApprovedStatus(a.reviewStatus)) continue;
    const n = sinDecidir([...a.rates, ...a.policies]);
    if (n > 0) lista.push({ nombre: a.activityName, cuantas: n });
  }
  return lista;
}

function avisoSinDecidir(lista: Array<{ nombre: string; cuantas: number }>): string {
  const total = lista.reduce((s, l) => s + l.cuantas, 0);
  const nombres = lista.slice(0, 5).map((l) => `${l.nombre} (${l.cuantas})`).join(", ");
  return `Hay ${total} fila(s) sin decidir dentro de alojamientos o actividades aprobados: ${nombres}${lista.length > 5 ? "…" : ""}. Si se publica así, desaparecerían del cotizador. Apruébalas o recházalas antes de publicar.`;
}

export async function publishApprovedInventoryDocument(
  sourceDocumentId: string,
  context: PublishApprovedContext,
): Promise<PublishApprovedResult> {
  const plan = await buildPublishPlan(sourceDocumentId, context);

  if (!plan.anyPublishable) {
    throw new PublishValidationError(
      "No hay candidatos aprobados para publicar (se requiere al menos un alojamiento o actividad aprobado).",
    );
  }

  const sinDecidir = sinDecidirEnAprobados(plan);
  if (sinDecidir.length > 0) {
    throw new PublishValidationError(avisoSinDecidir(sinDecidir));
  }

  await prisma.$transaction(async (tx) => {
    // Idempotencia: borrar lo publicado previamente desde ESTE documento y
    // reinsertar. No afecta a filas de Excel (sourceDocumentId null).
    await tx.accommodation.deleteMany({ where: { sourceDocumentId } });
    await tx.activity.deleteMany({ where: { sourceDocumentId } });
    // Lo mismo publicado desde otro documento del mismo cliente y departamento:
    // el más reciente manda (ver `loQueSustituye`).
    if (plan.sustituye.accommodationIds.length > 0) {
      await tx.accommodation.deleteMany({ where: { id: { in: plan.sustituye.accommodationIds } } });
    }
    if (plan.sustituye.activityIds.length > 0) {
      await tx.activity.deleteMany({ where: { id: { in: plan.sustituye.activityIds } } });
    }

    for (const data of plan.accommodationsToCreate) {
      await tx.accommodation.create({ data: data as never });
    }
    for (const data of plan.activitiesToCreate) {
      await tx.activity.create({ data: data as never });
    }
  }, BULK_TX_OPTIONS);

  return {
    accommodations: plan.accommodationsToCreate.length,
    accommodationRates: countCreatedRates(plan.accommodationsToCreate),
    activities: plan.activitiesToCreate.length,
    activityRates: countCreatedRates(plan.activitiesToCreate),
    skippedAccommodations: plan.skippedAccommodations,
    skippedRates: plan.skippedRates,
    skippedActivities: plan.skippedActivities,
    skippedActivityRates: plan.skippedActivityRates,
    skipReasons: plan.skipReasons,
    warnings: plan.warnings,
  };
}

/**
 * Simulación de publicación (dry-run). Reutiliza buildPublishPlan para calcular
 * qué se publicaría/omitiría y qué advertencias surgirían, SIN escribir nada:
 * no hace deleteMany, create, ni cambia el estado del documento, ni crea
 * incidencias. Solo lee.
 */
export async function dryRunPublishApprovedInventoryDocument(
  sourceDocumentId: string,
  context: PublishApprovedContext,
): Promise<DryRunPublishResult> {
  const plan = await buildPublishPlan(sourceDocumentId, context);

  const warnings = [...plan.warnings];
  const sinDecidir = sinDecidirEnAprobados(plan);
  if (sinDecidir.length > 0) warnings.unshift(avisoSinDecidir(sinDecidir));
  if (!plan.anyPublishable) {
    warnings.unshift(
      "No hay candidatos aprobados: al publicar no se crearía ningún registro operativo (se requiere al menos un alojamiento o actividad aprobado).",
    );
  }

  let approvedCandidates = 0;
  let pendingCandidates = 0;
  let rejectedCandidates = 0;
  let needsChangesCandidates = 0;

  const tally = (status: string) => {
    if (status === "APPROVED") approvedCandidates += 1;
    else if (status === "REJECTED") rejectedCandidates += 1;
    else if (status === "NEEDS_CHANGES") needsChangesCandidates += 1;
    else pendingCandidates += 1;
  };

  for (const accommodation of plan.accommodations) {
    tally(accommodation.reviewStatus);
    accommodation.rates.forEach((rate) => tally(rate.reviewStatus));
    accommodation.adjustments.forEach((adjustment) => tally(adjustment.reviewStatus));
    accommodation.policies.forEach((policy) => tally(policy.reviewStatus));
    accommodation.blackoutDates.forEach((blackout) => tally(blackout.reviewStatus));
  }
  for (const activity of plan.activities) {
    tally(activity.reviewStatus);
    activity.rates.forEach((rate) => tally(rate.reviewStatus));
    activity.policies.forEach((policy) => tally(policy.reviewStatus));
  }

  // Lectura: ¿ya existen registros operativos publicados desde este documento?
  const existingAccommodations = await prisma.accommodation.count({
    where: { sourceDocumentId },
  });
  const existingActivities = await prisma.activity.count({ where: { sourceDocumentId } });
  const wouldReplaceExisting = existingAccommodations + existingActivities > 0;

  if (wouldReplaceExisting) {
    warnings.push(
      `Publicar reemplazaría la publicación previa de este documento (${existingAccommodations} alojamiento(s) y ${existingActivities} actividad(es) ya publicados). La operación es idempotente.`,
    );
  }

  return {
    hasPublishableCandidates: plan.anyPublishable,
    accommodationsToPublish: plan.accommodationsToCreate.length,
    accommodationRatesToPublish: countCreatedRates(plan.accommodationsToCreate),
    activitiesToPublish: plan.activitiesToCreate.length,
    activityRatesToPublish: countCreatedRates(plan.activitiesToCreate),
    skipped:
      plan.skippedAccommodations +
      plan.skippedRates +
      plan.skippedActivities +
      plan.skippedActivityRates,
    skippedAccommodations: plan.skippedAccommodations,
    skippedRates: plan.skippedRates,
    skippedActivities: plan.skippedActivities,
    skippedActivityRates: plan.skippedActivityRates,
    skipReasons: plan.skipReasons,
    warnings,
    approvedCandidates,
    pendingCandidates,
    rejectedCandidates,
    needsChangesCandidates,
    wouldReplaceExisting,
  };
}

/** Convierte un Decimal de Prisma (u otro valor) a number, o null si no aplica. */
function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Trazabilidad: devuelve los registros del inventario operativo publicados
 * desde un documento (filtrando por sourceDocumentId). Es de SOLO LECTURA: no
 * escribe ni borra nada. Refleja el estado vivo actual del inventario.
 */
export async function getPublishedInventoryByDocument(
  sourceDocumentId: string,
): Promise<PublishedInventorySummary> {
  const accommodations = await prisma.accommodation.findMany({
    where: { sourceDocumentId },
    include: { rates: true, adjustments: true },
    orderBy: { createdAt: "desc" },
  });
  const activities = await prisma.activity.findMany({
    where: { sourceDocumentId },
    include: { rates: true },
    orderBy: { createdAt: "desc" },
  });

  const mappedAccommodations = accommodations.map((accommodation) => ({
    id: accommodation.id,
    accommodationName: accommodation.accommodationName,
    locality: accommodation.locality,
    categoryType: accommodation.categoryType,
    accommodationType: accommodation.accommodationType,
    sourceStagingId: accommodation.sourceStagingId,
    suplementos: accommodation.adjustments.map((s) => ({
      concepto: s.concept,
      importe: importeDelSuplemento(s.amount === null ? null : Number(s.amount), s.amountType),
      condicion: s.conditionText,
    })),
    rates: accommodation.rates.map((rate) => ({
      id: rate.id,
      year: rate.year,
      seasonName: rate.seasonName,
      dateFrom: rate.dateFrom ? rate.dateFrom.toISOString() : null,
      dateTo: rate.dateTo ? rate.dateTo.toISOString() : null,
      boardType: rate.boardType,
      occupancyLabel: rate.occupancyLabel,
      minNights: rate.minNights,
      currency: rate.currency,
      pvpAmount: decimalToNumber(rate.pvpAmount),
      netSaleAmount: decimalToNumber(rate.netSaleAmount),
      netAzulmarinoAmount: decimalToNumber(rate.netAzulmarinoAmount),
      sourceStagingId: rate.sourceStagingId,
    })),
  }));

  const mappedActivities = activities.map((activity) => ({
    id: activity.id,
    activityName: activity.activityName,
    supplierName: activity.supplierName,
    locationMain: activity.locationMain,
    sourceStagingId: activity.sourceStagingId,
    rates: activity.rates.map((rate) => ({
      id: rate.id,
      year: rate.year,
      ageLabel: rate.ageLabel,
      currency: rate.currency,
      salePvpAmount: decimalToNumber(rate.salePvpAmount),
      costNetAmount: decimalToNumber(rate.costNetAmount),
      sourceStagingId: rate.sourceStagingId,
    })),
  }));

  return {
    accommodations: mappedAccommodations,
    activities: mappedActivities,
    accommodationCount: mappedAccommodations.length,
    accommodationRateCount: mappedAccommodations.reduce(
      (total, accommodation) => total + accommodation.rates.length,
      0,
    ),
    activityCount: mappedActivities.length,
    activityRateCount: mappedActivities.reduce(
      (total, activity) => total + activity.rates.length,
      0,
    ),
  };
}

/**
 * Simulación de retirada (dry-run): cuántos registros operativos se eliminarían
 * del inventario para este documento. Solo lectura; reutiliza la consulta de
 * trazabilidad. No borra nada.
 */
export async function dryRunUnpublishInventoryDocument(
  sourceDocumentId: string,
): Promise<DryRunUnpublishResult> {
  const published = await getPublishedInventoryByDocument(sourceDocumentId);

  return {
    hasPublishedRecords: published.accommodationCount + published.activityCount > 0,
    accommodationsToRemove: published.accommodationCount,
    accommodationRatesToRemove: published.accommodationRateCount,
    activitiesToRemove: published.activityCount,
    activityRatesToRemove: published.activityRateCount,
  };
}

/**
 * Retira del inventario operativo lo publicado desde un documento. Borra SOLO
 * las filas vinculadas a ESTE documento (por sourceDocumentId); nunca toca las
 * filas de Excel (sourceDocumentId null). Las tarifas caen por onDelete:
 * Cascade. Idempotente: si no hay nada publicado, no borra nada y devuelve 0.
 * Recuperable: se puede volver a publicar desde el staging aprobado.
 */
export async function unpublishInventoryDocument(
  sourceDocumentId: string,
): Promise<UnpublishResult> {
  // Conteo previo (para el resultado) reutilizando la trazabilidad.
  const published = await getPublishedInventoryByDocument(sourceDocumentId);

  await prisma.$transaction(async (tx) => {
    await tx.accommodation.deleteMany({ where: { sourceDocumentId } });
    await tx.activity.deleteMany({ where: { sourceDocumentId } });
  });

  return {
    accommodationsRemoved: published.accommodationCount,
    accommodationRatesRemoved: published.accommodationRateCount,
    activitiesRemoved: published.activityCount,
    activityRatesRemoved: published.activityRateCount,
  };
}

/** Error de validación al borrar un documento (p. ej. tiene publicados vivos). */
export class DeleteDocumentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeleteDocumentValidationError";
  }
}

/**
 * Simulación de borrado de un documento (solo lectura): cuántos candidatos
 * staging se eliminarían y si está bloqueado por tener registros publicados en
 * el inventario operativo (en cuyo caso primero hay que retirarlos).
 */
export async function dryRunDeleteInventoryDocument(
  sourceDocumentId: string,
): Promise<DryRunDeleteDocumentResult> {
  const staging = await countInventoryDocumentStaging(sourceDocumentId);
  const published = await getPublishedInventoryByDocument(sourceDocumentId);
  const blockedByPublished = published.accommodationCount + published.activityCount > 0;

  return {
    stagingAccommodations: staging.accommodations,
    stagingActivities: staging.activities,
    stagingTotal: staging.total,
    publishedAccommodations: published.accommodationCount,
    publishedActivities: published.activityCount,
    blockedByPublished,
  };
}

/**
 * Borra un documento registrado y sus candidatos staging (extracciones,
 * incidencias y staging caen por onDelete: Cascade). NO toca el inventario
 * operativo: si el documento tiene registros publicados, lanza un error y exige
 * retirarlos primero (los Accommodation/Activity referencian el documento por id
 * suelto, no por FK con cascade, así que nunca se borran sin querer).
 *
 * No elimina el archivo físico subido (en storage/): se deja tal cual.
 */
export async function deleteInventoryDocument(
  sourceDocumentId: string,
): Promise<DeleteDocumentResult> {
  const published = await getPublishedInventoryByDocument(sourceDocumentId);
  if (published.accommodationCount + published.activityCount > 0) {
    throw new DeleteDocumentValidationError(
      "El documento tiene registros publicados en el inventario. Retíralos primero (pestaña Publicados) y vuelve a intentarlo.",
    );
  }

  const staging = await countInventoryDocumentStaging(sourceDocumentId);

  await prisma.sourceDocument.delete({ where: { id: sourceDocumentId } });

  return {
    stagingAccommodationsRemoved: staging.accommodations,
    stagingActivitiesRemoved: staging.activities,
  };
}

/**
 * Retirada granular: elimina del inventario operativo UN registro publicado
 * concreto por su id. Soporta quitar un alojamiento o actividad completo (sus
 * tarifas caen por onDelete: Cascade) o una sola tarifa. Devuelve null si el id
 * no existe (la ruta responde 404). Solo borra el registro indicado; el resto
 * del inventario y los candidatos staging se conservan.
 */
export async function unpublishPublishedItem(
  kind: PublishedItemKind,
  id: string,
): Promise<UnpublishItemResult | null> {
  if (kind === "accommodation") {
    const existing = await prisma.accommodation.findUnique({
      where: { id },
      include: { rates: true },
    });
    if (!existing) return null;
    await prisma.accommodation.delete({ where: { id } });
    return {
      kind,
      removedAccommodations: 1,
      removedAccommodationRates: existing.rates.length,
      removedActivities: 0,
      removedActivityRates: 0,
    };
  }

  if (kind === "activity") {
    const existing = await prisma.activity.findUnique({
      where: { id },
      include: { rates: true },
    });
    if (!existing) return null;
    await prisma.activity.delete({ where: { id } });
    return {
      kind,
      removedAccommodations: 0,
      removedAccommodationRates: 0,
      removedActivities: 1,
      removedActivityRates: existing.rates.length,
    };
  }

  if (kind === "accommodation-rate") {
    const existing = await prisma.accommodationRate.findUnique({ where: { id } });
    if (!existing) return null;
    await prisma.accommodationRate.delete({ where: { id } });
    return {
      kind,
      removedAccommodations: 0,
      removedAccommodationRates: 1,
      removedActivities: 0,
      removedActivityRates: 0,
    };
  }

  // activity-rate
  const existing = await prisma.activityRate.findUnique({ where: { id } });
  if (!existing) return null;
  await prisma.activityRate.delete({ where: { id } });
  return {
    kind,
    removedAccommodations: 0,
    removedAccommodationRates: 0,
    removedActivities: 0,
    removedActivityRates: 1,
  };
}

/** Periodo legible de una tarifa operativa (rango de fechas o temporada). */
function catalogPeriod(rate: {
  dateFrom: Date | null;
  dateTo: Date | null;
  seasonName?: string | null;
}): string | null {
  const fmt = (date: Date | null) =>
    date ? date.toISOString().slice(0, 10) : null;
  const from = fmt(rate.dateFrom);
  const to = fmt(rate.dateTo);
  if (from && to) return `${from} → ${to}`;
  if (from) return `desde ${from}`;
  return rate.seasonName ?? null;
}

/**
 * Catálogo global del inventario operativo publicado: TODOS los alojamientos y
 * actividades (incluidas filas heredadas de Excel sin documento), con sus
 * tarifas y el nombre del documento de origen resuelto. Solo lectura.
 */
/** «75» + «porcentaje» → «+75 %»; «9» + «importe» → «+9,00 €». */
function importeDelSuplemento(cantidad: number | null, tipo: string | null): string | null {
  if (cantidad === null || !Number.isFinite(cantidad)) return null;
  const t = (tipo ?? "").toLowerCase();
  if (/porc|percent|%|pct/.test(t)) return `+${String(cantidad).replace(".", ",")} %`;
  return `+${cantidad.toFixed(2).replace(".", ",")} €`;
}

export async function getPublishedInventoryCatalog(): Promise<PublishedInventoryCatalog> {
  const [accommodations, activities] = await Promise.all([
    prisma.accommodation.findMany({
      include: { rates: { orderBy: [{ year: "asc" }] }, adjustments: true },
      orderBy: [{ locality: "asc" }, { accommodationName: "asc" }],
    }),
    prisma.activity.findMany({
      include: { rates: { orderBy: [{ year: "asc" }] }, policies: true },
      orderBy: [{ locationMain: "asc" }, { activityName: "asc" }],
    }),
  ]);

  // Resolver nombres de los documentos de origen en una sola consulta.
  const documentIds = [
    ...new Set(
      [...accommodations, ...activities]
        .map((item) => item.sourceDocumentId)
        .filter((value): value is string => Boolean(value)),
    ),
  ];
  const documents = documentIds.length
    ? await prisma.sourceDocument.findMany({
        where: { id: { in: documentIds } },
        select: { id: true, controlName: true, department: true },
      })
    : [];
  const documentNames = new Map(documents.map((doc) => [doc.id, doc.controlName]));
  // El departamento se lee del documento, como al cotizar: cambiarlo en
  // «Editar» vale al momento también aquí.
  const documentDepartments = new Map(
    documents.map((doc) => [doc.id, (doc.department as "GROUPS" | "SPORTS" | null) ?? null]),
  );

  const mappedAccommodations = accommodations.map((accommodation) => ({
    id: accommodation.id,
    accommodationName: accommodation.accommodationName,
    locality: accommodation.locality,
    categoryType: accommodation.categoryType,
    conditionsText: accommodation.conditionsText,
    observations: accommodation.observations,
    freePolicy: accommodation.freePolicy,
    suplementos: accommodation.adjustments.map((s) => ({
      concepto: s.concept,
      importe: importeDelSuplemento(s.amount === null ? null : Number(s.amount), s.amountType),
      condicion: s.conditionText,
    })),
    sourceDocumentId: accommodation.sourceDocumentId,
    sourceDocumentName: accommodation.sourceDocumentId
      ? documentNames.get(accommodation.sourceDocumentId) ?? null
      : null,
    sourceDocumentDepartment: accommodation.sourceDocumentId
      ? documentDepartments.get(accommodation.sourceDocumentId) ?? null
      : null,
    rates: accommodation.rates.map((rate) => ({
      id: rate.id,
      year: rate.year,
      label: rate.boardType,
      period: catalogPeriod(rate),
      currency: rate.currency,
      amount: decimalToNumber(rate.pvpAmount) ?? decimalToNumber(rate.netSaleAmount),
      // Las dimensiones que distinguen una tarifa de otra del mismo hotel y
      // régimen. Sin ellas el catálogo enseñaba treinta líneas iguales salvo
      // el precio, y el espejo local —que se construye desde aquí— cotizaba a
      // los profesores al precio de los alumnos por no saber cuál era cuál.
      seasonName: rate.seasonName,
      dateFrom: rate.dateFrom ? rate.dateFrom.toISOString().slice(0, 10) : null,
      dateTo: rate.dateTo ? rate.dateTo.toISOString().slice(0, 10) : null,
      boardType: rate.boardType,
      occupancyLabel: rate.occupancyLabel,
      includedService: rate.includedService,
      clientSegment: rate.clientSegment,
      minNights: rate.minNights,
      tariffUnit: rate.tariffUnit,
    })),
  }));

  const mappedActivities = activities.map((activity) => ({
    id: activity.id,
    activityName: activity.activityName,
    supplierName: activity.supplierName,
    locationMain: activity.locationMain,
    sourceDocumentId: activity.sourceDocumentId,
    sourceDocumentName: activity.sourceDocumentId
      ? documentNames.get(activity.sourceDocumentId) ?? null
      : null,
    sourceDocumentDepartment: activity.sourceDocumentId
      ? documentDepartments.get(activity.sourceDocumentId) ?? null
      : null,
    rates: activity.rates.map((rate) => ({
      id: rate.id,
      year: rate.year,
      label: rate.ageLabel,
      period: catalogPeriod({ dateFrom: rate.dateFrom, dateTo: rate.dateTo, seasonName: rate.seasonName }),
      dateFrom: rate.dateFrom ? rate.dateFrom.toISOString().slice(0, 10) : null,
      dateTo: rate.dateTo ? rate.dateTo.toISOString().slice(0, 10) : null,
      currency: rate.currency,
      amount: decimalToNumber(rate.salePvpAmount),
      ageLabel: rate.ageLabel,
      clientSegment: rate.clientSegment,
      durationText: rate.durationText,
    })),
    policies: activity.policies.map((policy) => ({
      id: policy.id,
      policyType: policy.policyType,
      policyText: policy.policyText,
    })),
  }));

  return {
    accommodations: mappedAccommodations,
    activities: mappedActivities,
    accommodationCount: mappedAccommodations.length,
    activityCount: mappedActivities.length,
    accommodationRateCount: mappedAccommodations.reduce((t, a) => t + a.rates.length, 0),
    activityRateCount: mappedActivities.reduce((t, a) => t + a.rates.length, 0),
  };
}
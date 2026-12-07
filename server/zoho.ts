import { CAMPOS_QUE_SE_PIDEN } from "./camposDelTrato";
import "./loadEnv";
import { departamentoDesdeCrm, type DepartamentoDelTrato } from "./tratosPorDepartamento";
// El embudo vive en `crmPipeline`, que a su vez importa de aquí dos funciones.
// El ciclo es inocuo: ninguno de los dos módulos LEE lo del otro mientras se
// evalúa, solo dentro de funciones que se llaman después. Si algún día uno de
// los dos usa lo importado en su cuerpo, habrá que sacar el embudo a su propio
// módulo.
import { FASES } from "./crmPipeline";
import {
  datosDeLaTransicion,
  elegirTransicion,
  leerRespuestaDeBlueprint,
  mismaFase,
  transicionesPosibles,
  type BlueprintDelTrato,
} from "./faseEnBlueprint";
type ZohoTokenResponse = {
  access_token: string;
  refresh_token?: string;
  api_domain?: string;
  token_type: string;
  expires_in: number;
  error?: string;
};

type ZohoRecordResponse<T> = {
  data?: T[];
  message?: string;
  code?: string;
};

type CachedAuth = {
  accessToken: string;
  expiresAt: number;
  apiDomain: string;
};

const zohoConfig = {
  apiDomain: process.env.ZOHO_API_DOMAIN ?? "https://www.zohoapis.eu",
  accountsDomain: process.env.ZOHO_ACCOUNTS_DOMAIN ?? "https://accounts.zoho.eu",
  clientId: process.env.ZOHO_CLIENT_ID ?? "",
  clientSecret: process.env.ZOHO_CLIENT_SECRET ?? "",
  refreshToken: process.env.ZOHO_REFRESH_TOKEN ?? "",
  redirectUri: process.env.ZOHO_REDIRECT_URI ?? "http://localhost:5173/callback",
  contactsModule: process.env.ZOHO_CONTACTS_MODULE ?? "Contacts",
  accountsModule: process.env.ZOHO_ACCOUNTS_MODULE ?? "Accounts",
  dealsModule: process.env.ZOHO_DEALS_MODULE ?? "Deals",
  // Primera fase del embudo de Oravia. Antes ponía «Nueva», que NO existe en su
  // picklist: los tratos nacían con una fase inventada y se quedaban ahí.
  // El resto del recorrido lo mueve `crmPipeline.ts`.
  dealStage: process.env.ZOHO_DEAL_STAGE ?? "Preparando Presupuesto",
  dealOptionsField: process.env.ZOHO_DEAL_OPTIONS_FIELD ?? "Description",
  approvedOptionField: process.env.ZOHO_APPROVED_OPTION_FIELD ?? ""
};

let runtimeRefreshToken = zohoConfig.refreshToken;
let cachedAuth: CachedAuth | null = null;

export class ZohoReauthRequiredError extends Error {
  authUrl: string;

  constructor(message: string) {
    super(message);
    this.name = "ZohoReauthRequiredError";
    this.authUrl = getZohoAuthUrl();
  }
}

function ensureZohoConfig() {
  const required = [
    ["ZOHO_CLIENT_ID", zohoConfig.clientId],
    ["ZOHO_CLIENT_SECRET", zohoConfig.clientSecret],
    ["ZOHO_REDIRECT_URI", zohoConfig.redirectUri]
  ];

  const missing = required.filter(([, value]) => !value).map(([key]) => key);
  if (missing.length > 0) {
    throw new Error(`Faltan variables de entorno Zoho: ${missing.join(", ")}`);
  }
}

function currentRefreshToken() {
  return runtimeRefreshToken || zohoConfig.refreshToken;
}

export function getZohoAuthUrl() {
  ensureZohoConfig();

  /**
   * Los permisos que pedimos sobre su CRM.
   *
   * Products y Vendors son de LECTURA y hacen falta para el subformulario
   * «Servicios Contratados» de la Oportunidad: sus columnas Servicio y
   * Proveedor no son texto, son enlaces a esos dos modulos, asi que para
   * escribir una linea hay que poder buscar antes el registro y quedarse con
   * su id. Sin esto, la lectura devuelve «la autenticacion ha expirado», que
   * es lo que Zoho contesta cuando el token no alcanza.
   *
   * Se piden en lectura y no en ALL a proposito: la app no tiene por que
   * poder crear ni borrar productos ni proveedores del cliente.
   *
   * Cambiar esta lista NO basta: hay que volver a autorizar y cambiar el
   * refresh token del .env, porque el que hay se emitio con los permisos
   * viejos y los tokens no se amplian solos.
   */
  const scopes = [
    "ZohoCRM.modules.contacts.ALL",
    "ZohoCRM.modules.accounts.ALL",
    "ZohoCRM.modules.deals.ALL",
    // ALL, no READ: para rellenar «Servicios Contratados» del trato hay que
    // enlazar Productos y Proveedores, y crear los que falten.
    "ZohoCRM.modules.products.ALL",
    "ZohoCRM.modules.vendors.ALL",
    // Consultas COQL: buscar un producto o proveedor por nombre sin paginar.
    "ZohoCRM.coql.READ",
    // Leer sus reglas de flujo. El CÓDIGO de sus funciones no se puede leer
    // con este cliente: «functions.READ» y «functions.ALL» dan «Ámbito de
    // OAuth no válido» y settings.functions sola da OAUTH_SCOPE_MISMATCH
    // (probado el 13/10/2026). Las dos que tocan «Servicios Contratados» nos
    // las pasó Anthony a mano: ver server/serviciosContratados.ts.
    // (Sin «settings.functions.READ»: Zoho lo rechaza con «Ámbito de OAuth no válido»
    // para este cliente; probado el 13/10 y otra vez el 11/11/2026 al reautorizar.)
    "ZohoCRM.settings.workflow_rules.READ",
    "ZohoCRM.settings.modules.READ",
    "ZohoCRM.settings.fields.READ",
    // Lo que la ficha de Oportunidades tiene que poder ver del trato para actuar y
    // corregir (Anthony, 11/11/2026): el historial de fases, las notas, los archivos
    // adjuntos (el presupuesto subido a mano) y los correos asociados. Solo LECTURA.
    // Sin esto, esas listas dan OAUTH_SCOPE_MISMATCH (comprobado el 11/11/2026).
    // Cambiar esta lista no amplía el token que ya hay: hay que volver a autorizar.
    "ZohoCRM.modules.READ",
    "ZohoCRM.modules.notes.READ",
    "ZohoCRM.modules.attachments.READ",
    "ZohoCRM.modules.emails.READ"
  ].join(",");

  const params = new URLSearchParams({
    scope: scopes,
    client_id: zohoConfig.clientId,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    redirect_uri: zohoConfig.redirectUri
  });

  return `${zohoConfig.accountsDomain}/oauth/v2/auth?${params.toString()}`;
}

export function getZohoAuthStatus() {
  return {
    configured: Boolean(zohoConfig.clientId && zohoConfig.clientSecret),
    hasRefreshToken: Boolean(currentRefreshToken()),
    redirectUri: zohoConfig.redirectUri,
    authUrl: getZohoAuthUrl()
  };
}

function clearCachedAuth() {
  cachedAuth = null;
}

async function requestToken(body: URLSearchParams) {
  const response = await fetch(`${zohoConfig.accountsDomain}/oauth/v2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  const json = (await response.json()) as ZohoTokenResponse;
  if (!response.ok || json.error) {
    throw new ZohoReauthRequiredError(
      `No se pudo autenticar con Zoho: ${json.error ?? response.statusText}`
    );
  }

  return json;
}

export async function exchangeZohoAuthCode(code: string) {
  ensureZohoConfig();

  const token = await requestToken(
    new URLSearchParams({
      grant_type: "authorization_code",
      client_id: zohoConfig.clientId,
      client_secret: zohoConfig.clientSecret,
      redirect_uri: zohoConfig.redirectUri,
      code
    })
  );

  if (!token.refresh_token) {
    throw new Error("Zoho no devolvió un refresh token nuevo.");
  }

  runtimeRefreshToken = token.refresh_token;
  cachedAuth = {
    accessToken: token.access_token,
    expiresAt: Date.now() + Math.max(0, token.expires_in - 60) * 1000,
    apiDomain: token.api_domain || zohoConfig.apiDomain
  };

  return {
    refreshToken: token.refresh_token,
    apiDomain: token.api_domain || zohoConfig.apiDomain
  };
}

async function refreshAccessToken() {
  ensureZohoConfig();

  const refreshToken = currentRefreshToken();
  if (!refreshToken) {
    throw new ZohoReauthRequiredError("No hay refresh token disponible para Zoho.");
  }

  const token = await requestToken(
    new URLSearchParams({
      refresh_token: refreshToken,
      client_id: zohoConfig.clientId,
      client_secret: zohoConfig.clientSecret,
      grant_type: "refresh_token",
      redirect_uri: zohoConfig.redirectUri
    })
  );

  cachedAuth = {
    accessToken: token.access_token,
    expiresAt: Date.now() + Math.max(0, token.expires_in - 60) * 1000,
    apiDomain: token.api_domain || zohoConfig.apiDomain
  };

  return cachedAuth;
}

async function getAccessToken() {
  if (cachedAuth && cachedAuth.expiresAt > Date.now()) {
    return cachedAuth;
  }

  return refreshAccessToken();
}

async function zohoRequest<T>(path: string, init?: RequestInit, retry = true): Promise<T> {
  const auth = await getAccessToken();
  const response = await fetch(`${auth.apiDomain}/crm/v8/${path}`, {
    ...init,
    headers: {
      Authorization: `Zoho-oauthtoken ${auth.accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  const json = (await response.json().catch(() => ({}))) as T & {
    message?: string;
    code?: string;
  };

  const tokenRejected =
    response.status === 401 ||
    json.code === "INVALID_TOKEN" ||
    json.code === "AUTHENTICATION_FAILURE";

  if (tokenRejected && retry) {
    clearCachedAuth();
    return zohoRequest<T>(path, init, false);
  }

  if (!response.ok) {
    if (tokenRejected) {
      throw new ZohoReauthRequiredError("La autenticación con Zoho ha expirado.");
    }

    // Zoho mete el motivo de verdad en data[0] («INVALID_DATA», con el campo
    // que rechaza); el mensaje de arriba es genérico. Se enseña todo: el 400
    // de Ricard (29/09/2026) llegó a pantalla como «Zoho devolvió 400» y nada más.
    // En las transiciones del blueprint el motivo viene en blueprint[0] (07/12/2026).
    type Motivo = { code?: string; message?: string; details?: unknown };
    const primero = (json as { data?: Motivo[]; blueprint?: Motivo[] }).data?.[0] ?? (json as { blueprint?: Motivo[] }).blueprint?.[0];
    const detalle = primero
      ? ` · ${primero.code ?? ""} ${primero.message ?? ""}${primero.details ? " " + JSON.stringify(primero.details) : ""}`.trimEnd()
      : "";
    throw new Error(`${json.message ?? json.code ?? `Zoho devolvió ${response.status}`}${detalle}`);
  }

  return json;
}

// ── Productos, proveedores y el subformulario de servicios ───────────────────

/**
 * Un texto dentro de las comillas simples de una consulta COQL.
 *
 * El apóstrofo se dobla (''), como en SQL. Con la barra (\') Zoho contesta
 * «error occured while parsing the query»: comprobado el 20/11/2026 con
 * «Excursión en bicicleta por el Delta de l'Ebre», y con '' encuentra el
 * suyo «Fútbol en Cambrils (Platja de l'Arcadia)». Ese error tiraba entero
 * el volcado a «Servicios Contratados» de la opción que llevara la actividad.
 */
export function literalCoql(texto: string): string {
  return texto.replace(/'/g, "''");
}

/** El id de un registro por su nombre exacto, o null. Consulta COQL. */
export async function buscarIdPorNombre(
  modulo: "Vendors" | "Products",
  campo: "Vendor_Name" | "Product_Name",
  nombre: string,
): Promise<string | null> {
  const escapado = literalCoql(nombre);
  const result = await zohoRequest<{ data?: Array<{ id: string }> }>("coql", {
    method: "POST",
    body: JSON.stringify({
      select_query: `select id from ${modulo} where ${campo} = '${escapado}' limit 1`,
    }),
  });
  return result.data?.[0]?.id ?? null;
}

/** Los registros cuyo nombre contiene un fragmento (sin distinguir mayúsculas en Zoho). */
export async function buscarPorNombreParecido(
  modulo: "Vendors" | "Products",
  campo: "Vendor_Name" | "Product_Name",
  fragmento: string,
): Promise<Array<{ id: string; nombre: string }>> {
  const escapado = literalCoql(fragmento.replace(/%/g, ""));
  const result = await zohoRequest<{ data?: Array<{ id: string } & Record<string, unknown>> }>("coql", {
    method: "POST",
    body: JSON.stringify({
      select_query: `select ${campo} from ${modulo} where ${campo} like '%${escapado}%' limit 20`,
    }),
  });
  return (result.data ?? []).map((r) => ({ id: r.id, nombre: String(r[campo] ?? "") }));
}

/** Crea un registro y devuelve su id. */
export async function crearRegistro(modulo: "Vendors" | "Products", record: Record<string, unknown>): Promise<string> {
  const result = await zohoRequest<ZohoRecordResponse<{ details?: { id?: string }; status?: string; message?: string }>>(
    modulo,
    { method: "POST", body: JSON.stringify({ data: [record] }) },
  );
  const id = result.data?.[0]?.details?.id;
  if (!id) {
    throw new Error(`Zoho no devolvió el id del ${modulo === "Vendors" ? "proveedor" : "producto"} creado: ${JSON.stringify(result).slice(0, 300)}`);
  }
  return id;
}

/** Una fila que ya está en «Servicios Contratados»: lo justo para decidir si se queda. */
export interface FilaExistente {
  id: string;
  comentarios: string | null;
  numero: number | null;
}

export async function leerServiciosContratados(dealId: string): Promise<FilaExistente[]> {
  const result = await zohoRequest<ZohoRecordResponse<{ Servicios_Contratados?: Array<Record<string, unknown>> | null }>>(
    `${zohoConfig.dealsModule}/${dealId}?fields=Servicios_Contratados`,
    { method: "GET" },
  );
  return (result.data?.[0]?.Servicios_Contratados ?? []).map((fila) => ({
    id: String(fila.id),
    comentarios: typeof fila.Comentarios === "string" ? fila.Comentarios : null,
    numero: typeof fila.N_Presupuesto === "number" ? fila.N_Presupuesto : null,
  }));
}

/**
 * Sustituye las filas de «Servicios Contratados» del trato, elige el
 * presupuesto que cuenta y pone el Importe (que su función recalcula).
 *
 * En la API v8 las filas que se mandan sin id se crean, las que llevan id se
 * actualizan, las que llevan `_delete: null` se borran y las que no vienen se
 * QUEDAN como estaban.
 */
export async function escribirServiciosContratados(
  dealId: string,
  filas: Array<Record<string, unknown>>,
  presupuesto: number,
  amount: number | null,
): Promise<void> {
  const record: Record<string, unknown> = {
    Servicios_Contratados: filas,
    N_Presupuesto_Subformulario: presupuesto,
  };
  if (amount !== null && Number.isFinite(amount)) record.Amount = amount;
  await zohoRequest(`${zohoConfig.dealsModule}/${dealId}`, {
    method: "PUT",
    body: JSON.stringify({ data: [record] }),
  });
}

/**
 * Busca un contacto por su correo, mirando también el secundario.
 *
 * `search?email=` de Zoho solo mira el campo Email. Un colegio que tenga la
 * dirección buena en «Correo secundario» no se encontraba, y el contacto se
 * creaba otra vez. Por eso se reintenta por criterio explícito sobre los dos
 * campos.
 */
async function searchContactByEmail(email: string) {
  const limpio = email.trim();
  if (!limpio) return null;

  const porEmail = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
    `${zohoConfig.contactsModule}/search?email=${encodeURIComponent(limpio)}`,
    { method: "GET" }
  );
  if (porEmail.data?.[0]) return porEmail.data[0];

  const criteria = `((Email:equals:${limpio})or(Secondary_Email:equals:${limpio}))`;
  const porCriterio = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
    `${zohoConfig.contactsModule}/search?criteria=${encodeURIComponent(criteria)}`,
    { method: "GET" }
  );
  return porCriterio.data?.[0] ?? null;
}

export interface ContactoDelCrm {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  accountName: string;
  phone: string;
  /** Tratos abiertos de ese contacto, para no crear uno repetido. */
  deals: { id: string; dealName: string; stage: string }[];
}

/**
 * El contacto tal y como está en el CRM, con sus tratos.
 *
 * Oravia pidió no volver a teclear el contacto en cada solicitud: si el colegio
 * ya está en Zoho, sus datos son los buenos y escribirlos a mano solo sirve
 * para crear una segunda ficha con el nombre puesto de otra manera.
 *
 * Devuelve null si no está, que no es un error: es un colegio nuevo.
 */
export async function buscarContactoEnCrm(email: string): Promise<ContactoDelCrm | null> {
  const contacto = await searchContactByEmail(email);
  if (!contacto?.id) return null;

  const id = String(contacto.id);
  const firstName = String(contacto.First_Name ?? "").trim();
  const lastName = String(contacto.Last_Name ?? "").trim();

  const cuenta = contacto.Account_Name as { name?: string } | undefined;

  let deals: ContactoDelCrm["deals"] = [];
  try {
    const criteria = `(Contact_Name.id:equals:${id})`;
    const result = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
      `${zohoConfig.dealsModule}/search?criteria=${encodeURIComponent(criteria)}`,
      { method: "GET" }
    );
    deals =
      result.data?.map((deal) => ({
        id: String(deal.id),
        dealName: String(deal.Deal_Name ?? ""),
        stage: String(deal.Stage ?? ""),
      })) ?? [];
  } catch {
    // Que no se puedan leer los tratos no invalida el contacto, que es lo que
    // se ha venido a buscar.
  }

  return {
    id,
    email: String(contacto.Email ?? email),
    firstName,
    lastName,
    fullName: String(contacto.Full_Name ?? `${firstName} ${lastName}`).trim(),
    accountName: String(cuenta?.name ?? "").trim(),
    phone: String(contacto.Phone ?? contacto.Mobile ?? "").trim(),
    deals,
  };
}

async function createContact(payload: {
  email: string;
  firstName: string;
  lastName: string;
}) {
  const result = await zohoRequest<ZohoRecordResponse<{ details?: { id?: string } }>>(
    `${zohoConfig.contactsModule}`,
    {
      method: "POST",
      body: JSON.stringify({
        data: [
          {
            Email: payload.email,
            First_Name: payload.firstName,
            Last_Name: payload.lastName
          }
        ]
      })
    }
  );

  return result.data?.[0]?.details?.id ?? null;
}

async function upsertContact(payload: {
  email: string;
  firstName: string;
  lastName: string;
}) {
  // Antes esto era `.catch(() => null)`: si la busqueda fallaba por cualquier
  // motivo -un limite de peticiones de Zoho, un corte de un segundo- se tomaba
  // por "no existe" y se creaba un contacto nuevo. Un error tragado se
  // convertia en un duplicado en el CRM del cliente, y nadie se enteraba.
  //
  // Ahora un fallo de busqueda para la operacion. Es preferible que quien
  // cotiza lo reintente a ensuciar su base de contactos.
  let existing: Record<string, unknown> | null;
  try {
    existing = await searchContactByEmail(payload.email);
  } catch (error) {
    const motivo = error instanceof Error ? error.message : String(error);
    throw new Error(
      `No se ha podido comprobar si ${payload.email} ya está en el CRM, así que no se crea ` +
        `nada para no duplicarlo. Vuelve a intentarlo. (${motivo})`,
    );
  }

  if (existing?.id) {
    return String(existing.id);
  }
  return createContact(payload);
}

async function searchAccountByName(name: string) {
  if (!name.trim()) {
    return null;
  }

  const criteria = `(Account_Name:equals:${name.replace(/[()]/g, "")})`;
  const result = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
    `${zohoConfig.accountsModule}/search?criteria=${encodeURIComponent(criteria)}`,
    { method: "GET" }
  );
  return result.data?.[0] ?? null;
}

async function createAccount(name: string) {
  if (!name.trim()) {
    return null;
  }

  const result = await zohoRequest<ZohoRecordResponse<{ details?: { id?: string } }>>(
    `${zohoConfig.accountsModule}`,
    {
      method: "POST",
      body: JSON.stringify({
        data: [
          {
            Account_Name: name
          }
        ]
      })
    }
  );

  return result.data?.[0]?.details?.id ?? null;
}

/**
 * Si la cuenta que la app tenía guardada sigue viva en el CRM.
 *
 * La app guarda el id de la cuenta en la ficha del cliente para no duplicarla,
 * pero en Zoho una cuenta se puede borrar. Le pasó a Ruth el 23/10/2026: borró
 * «AMA GUADALUPEKOA 2027» el 19/10 y al cerrar la siguiente cotización Zoho
 * rechazó el trato entero con «INVALID_DATA … Account_Name.id». Un id que ya no
 * existe se descarta y la cuenta se resuelve por el nombre del centro.
 *
 * Zoho contesta 204 sin cuerpo a un id borrado y INVALID_DATA a uno que nunca
 * fue suyo; los dos significan «no está». Cualquier otro fallo se propaga: no
 * poder comprobarlo no es lo mismo que saber que no existe.
 */
export async function cuentaSigueEnElCrm(id: string): Promise<boolean> {
  // Los ids de Zoho son números largos. Uno que no lo es («ZOHO-ACCOUNT-015»,
  // de la semilla de pruebas) no puede ser una cuenta suya.
  if (!/^\d{6,}$/.test(id)) return false;
  try {
    const result = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
      `${zohoConfig.accountsModule}/${encodeURIComponent(id)}?fields=Account_Name`,
      { method: "GET" },
    );
    return (result.data?.length ?? 0) > 0;
  } catch (error) {
    const motivo = error instanceof Error ? error.message : String(error);
    if (/INVALID_DATA|INVALID_URL_PATTERN|RECORD_NOT_FOUND|NOT_FOUND|URL trying to access/i.test(motivo)) return false;
    throw error;
  }
}

async function upsertAccount(name: string) {
  if (!name.trim()) return null;

  // Mismo criterio que con el contacto: un error de busqueda NO puede leerse
  // como "no existe", porque entonces se crea un duplicado en el CRM del
  // cliente y nadie se entera hasta que mira la lista de cuentas.
  let existing: Record<string, unknown> | null;
  try {
    existing = await searchAccountByName(name);
  } catch (error) {
    const motivo = error instanceof Error ? error.message : String(error);
    throw new Error(
      `No se ha podido comprobar si «${name}» ya es una cuenta del CRM, así que no se crea ` +
        `nada para no duplicarla. Vuelve a intentarlo. (${motivo})`,
    );
  }

  if (existing?.id) {
    return String(existing.id);
  }
  return createAccount(name);
}

/**
 * Cómo se llama en su CRM cada departamento nuestro.
 *
 * Los valores son los de su lista, tal cual: «Grupos» y «Turismo Deportivo».
 * De sus 1.000 tratos, 542 son de Grupos y 427 de Turismo Deportivo, así que
 * son los dos que importan; los otros tres valores de la lista —Familiar,
 * Congresos, Agencia— no los produce esta app.
 */
const DEPARTAMENTO_EN_CRM: Record<string, string> = {
  GROUPS: "Grupos",
  SPORTS: "Turismo Deportivo",
};

/**
 * El idioma, con el nombre exacto de su lista.
 *
 * Su picklist solo tiene Español, Inglés y Francés. El catalán NO está, así
 * que un mensaje en catalán se queda sin idioma en el trato en vez de inventar
 * un valor que su CRM rechazaría. Hay que pedirles que lo añadan.
 *
 * Se aceptan códigos y nombres porque el dato llega de la lectura del mensaje y
 * hoy unas veces es «es» y otras «Español». En sus propios tratos conviven las
 * dos formas: 557 dicen «Español» y 79 dicen «es», que es basura que ya tienen.
 */
function idiomaEnCrm(valor?: string | null): string | null {
  const limpio = String(valor ?? "").trim().toLowerCase();
  if (!limpio) return null;
  if (/^(es|spa|cas|español|espanol|castellano)/.test(limpio)) return "Español";
  if (/^(en|eng|ingl)/.test(limpio)) return "Inglés";
  if (/^(fr|fra|franc)/.test(limpio)) return "Francés";
  return null;
}

/**
 * El depósito acordado con Oravia en junio: 30% al aceptar la propuesta.
 *
 * Es el mismo número que usa la mesa de propuestas para el reloj de los 40
 * días. Vive aquí porque es lo que se escribe en el trato.
 */
const DEPOSITO_PORCENTAJE = 30;
const FORMA_DE_COBRO = "Deposito 30%";

/**
 * La fase con la que nace un trato.
 *
 * Se valida contra el embudo real porque el `.env` traía `ZOHO_DEAL_STAGE=Nueva`
 * y «Nueva» NO es una de sus fases: siete tratos acabaron ahí, fuera del embudo,
 * sin que nadie lo viera hasta leer el CRM entero. Un valor que no existe se
 * ignora y se usa la primera fase de verdad.
 */
function faseInicial(): string {
  const pedida = (zohoConfig.dealStage ?? "").trim();
  const existe = FASES.some((f) => f.trim().toLowerCase() === pedida.toLowerCase());
  if (pedida && existe) return pedida;

  if (pedida) {
    console.warn(
      `[crm] «${pedida}» no es una fase del embudo. Se usa «${FASES[0]}». Revisa ZOHO_DEAL_STAGE.`,
    );
  }
  return FASES[0];
}

/** Quién es quién en el CRM, ya resuelto, para poder montar el trato. */
export interface VinculosDelTrato {
  dealName: string;
  contactId?: string | null;
  accountId?: string | null;
}

/**
 * El registro que se le manda a Zoho al crear un trato.
 *
 * Va aparte de la llamada para poder comprobarlo sin hablar con el CRM: es
 * donde vive todo el mapeo y donde estaría el fallo si un campo se quedara
 * vacío. Que es justo lo que pasaba.
 */
export function construirTratoParaElCrm(
  payload: PayloadDeOportunidad,
  vinculos: VinculosDelTrato,
): Record<string, unknown> {
  const { dealName, contactId, accountId } = vinculos;
  const record: Record<string, unknown> = {
    Deal_Name: dealName,
    Stage: faseInicial()
  };

  if (contactId) {
    record.Contact_Name = { id: contactId };
  }
  if (accountId) {
    record.Account_Name = { id: accountId };
  }
  if (typeof payload.opportunity.amount === "number" && payload.opportunity.amount > 0) {
    record.Amount = payload.opportunity.amount;
  }

  // ── Los campos del viaje ────────────────────────────────────────────────────
  //
  // Hasta ahora TODO esto se quedaba dentro del texto de la descripción, y el
  // trato salía con sus campos vacíos. Lo reportó Ruth: «no rellena ningún
  // campo de la oportunidad como fecha entrada y salida, número de pasajeros,
  // importe depósito, tipo de pago y forma de cobro. Lo pone todo en la
  // descripción».
  //
  // Los campos existían desde siempre. Leídos sus 1.000 tratos, los rellenan
  // ellos a mano casi siempre: Departamento e Idioma en el 99%, Forma de Cobro
  // en el 97%, Número de personas en el 96%, fecha de llegada en el 93%. Un
  // trato nuestro con todo eso vacío se distinguía de los suyos a simple vista.

  const { date_from: entrada, date_to: salida } = payload.opportunity;

  if (entrada) record.Fecha_llegada_actividad = entrada;
  if (salida) {
    record.Fecha_salida_actividad = salida;
    // La fecha de cierre sigue siendo la de salida, como hasta ahora.
    record.Closing_Date = salida;
  }

  if (typeof payload.opportunity.participants === "number" && payload.opportunity.participants > 0) {
    record.N_mero_de_personas = payload.opportunity.participants;
  }
  if (typeof payload.opportunity.teachers === "number" && payload.opportunity.teachers > 0) {
    record.Profesor_entrenador = payload.opportunity.teachers;
  }

  const departamento = DEPARTAMENTO_EN_CRM[payload.opportunity.department ?? ""];
  if (departamento) record.Departamento = departamento;

  const idioma = idiomaEnCrm(payload.opportunity.language);
  if (idioma) record.Idioma = idioma;

  const edades = payload.opportunity.age_range_text?.trim();
  if (edades) record.Edad_participantes = edades;

  const responsable = payload.opportunity.contact_name?.trim();
  if (responsable) record.Contacto_grupo = responsable;

  // El cobro, que es acuerdo nuestro y no dato del colegio: depósito del 30% al
  // aceptar. Es el valor que llevan 735 de sus 1.000 tratos.
  record.Forma_de_Cobro = FORMA_DE_COBRO;
  if (typeof payload.opportunity.amount === "number" && payload.opportunity.amount > 0) {
    record.Importe_Dep_sito_New =
      Math.round(payload.opportunity.amount * (DEPOSITO_PORCENTAJE / 100) * 100) / 100;
  }

  // `Tipo_de_Pago` (Crédito / Prepago) NO se rellena a propósito: es una
  // condición que se pacta con cada colegio y aquí no se sabe. Ponerlo por
  // defecto llenaría 900 tratos de un dato que nadie ha decidido.

  // El detalle de las opciones, en su campo. Antes iba a la Descripción, que es
  // donde ellos escriben a mano y donde la app deja después las notas y la
  // opción elegida: el texto largo tapaba ambas cosas.
  if (zohoConfig.dealOptionsField) {
    record[zohoConfig.dealOptionsField] =
      payload.opportunity.description?.trim() || JSON.stringify(payload.proposalOptions, null, 2);
  }

  return record;
}
/** Lo que la app sabe del viaje cuando abre la oportunidad en el CRM. */
export interface PayloadDeOportunidad {
  contact: {
    email: string;
    first_name: string;
    last_name: string;
    full_name: string;
  };
  account: {
    crm_account_id?: string | null;
    /** El centro. Es lo que da nombre a la cuenta en Zoho. */
    name?: string | null;
  };
  opportunity: {
    opportunity_name?: string;
    destination?: string;
    destination_country?: string;
    date_from?: string;
    date_to?: string;
    participants?: number | null;
    teachers?: number | null;
    group_type?: string;
    amount?: number | null;
    description?: string;
    /** Idioma de la solicitud, para el campo «Idioma» del trato. */
    language?: string | null;
    /** «15-17 años», tal como venía en el mensaje. */
    age_range_text?: string | null;
    /** Groups o Sports. Lo pone el servidor desde la sesión, no el navegador. */
    department?: "GROUPS" | "SPORTS" | null;
    /** El responsable del grupo, en texto: su CRM lo tiene aparte del contacto. */
    contact_name?: string | null;
  };
  proposalOptions: unknown;
}

export async function createZohoOpportunity(payload: PayloadDeOportunidad) {
  const contactId = await upsertContact({
    email: payload.contact.email,
    firstName: payload.contact.first_name,
    lastName: payload.contact.last_name
  });

  // La CUENTA es el centro, no la persona.
  //
  // Antes se resolvía con `payload.contact.full_name` y en el CRM de Oravia
  // quedaron cuentas llamadas «Marta Ferrer», tres iguales. Sus cuentas de
  // verdad son «CENTRE D'ESTUDIS JAUME BALMES», «ETAPSPORT», «Tot Turisme».
  //
  // Si no se sabe el centro NO se inventa una cuenta: es preferible un trato
  // sin cuenta, que se ve y se corrige, que otra cuenta basura con nombre de
  // persona, que no se ve hasta que alguien mira la lista.
  const nombreDeCuenta = payload.account.name?.trim() ?? "";
  const guardada = payload.account.crm_account_id?.trim() || null;
  const accountId =
    guardada && (await cuentaSigueEnElCrm(guardada)) ? guardada : await upsertAccount(nombreDeCuenta);

  const dealName =
    payload.opportunity.opportunity_name ||
    `${payload.opportunity.destination ?? "Viaje"} ${payload.contact.full_name}`;

  const record = construirTratoParaElCrm(payload, { dealName, contactId, accountId });

  const result = await zohoRequest<ZohoRecordResponse<{ details?: { id?: string } }>>(
    `${zohoConfig.dealsModule}`,
    {
      method: "POST",
      body: JSON.stringify({
        data: [record]
      })
    }
  );

  const dealId = result.data?.[0]?.details?.id ?? null;
  // URL web del trato (deep link). Deriva la base web del dominio de API:
  // www.zohoapis.eu → crm.zoho.eu.
  const webBase = zohoConfig.apiDomain.replace(/(www\.)?zohoapis/, "crm.zoho");
  const dealUrl = dealId ? `${webBase}/crm/tab/${zohoConfig.dealsModule}/${dealId}` : null;

  return {
    dealId,
    dealUrl,
    dealName,
    amount: typeof payload.opportunity.amount === "number" ? payload.opportunity.amount : null,
    contactId,
    accountId
  };
}

export async function searchZohoOpportunitiesByEmail(email: string) {
  const contact = await searchContactByEmail(email);
  if (!contact?.id) {
    return [];
  }

  const criteria = `(Contact_Name.id:equals:${String(contact.id)})`;
  const result = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
    `${zohoConfig.dealsModule}/search?criteria=${encodeURIComponent(criteria)}`,
    { method: "GET" }
  );

  return (
    result.data?.map((deal) => ({
      id: String(deal.id),
      dealName: String(deal.Deal_Name ?? ""),
      stage: String(deal.Stage ?? ""),
      raw: deal
    })) ?? []
  );
}

export async function approveZohoOpportunityOption(payload: {
  dealId: string;
  approvedOptionNumber: number;
}) {
  const update: Record<string, unknown> = {};

  if (zohoConfig.approvedOptionField) {
    update[zohoConfig.approvedOptionField] = payload.approvedOptionNumber;
  } else if (zohoConfig.dealOptionsField) {
    update[zohoConfig.dealOptionsField] = `approved_option_number=${payload.approvedOptionNumber}`;
  }

  await zohoRequest(`${zohoConfig.dealsModule}/${payload.dealId}`, {
    method: "PUT",
    body: JSON.stringify({
      data: [update]
    })
  });

  return {
    dealId: payload.dealId,
    approvedOptionNumber: payload.approvedOptionNumber
  };
}

/** URL web (deep link) de un trato: www.zohoapis.eu → crm.zoho.eu. */
function dealWebUrl(dealId: string): string {
  const webBase = zohoConfig.apiDomain.replace(/(www\.)?zohoapis/, "crm.zoho");
  return `${webBase}/crm/tab/${zohoConfig.dealsModule}/${dealId}`;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return null;
}

function lookupName(value: unknown): string {
  if (value && typeof value === "object" && "name" in value) {
    return String((value as { name?: unknown }).name ?? "");
  }
  return value ? String(value) : "";
}

export type ZohoDealSummary = {
  id: string;
  dealName: string;
  stage: string;
  /** Llegada y salida del grupo (`Fecha_llegada_actividad` / `Fecha_salida_actividad`). AAAA-MM-DD o vacío. */
  arrivalDate: string;
  departureDate: string;
  amount: number | null;
  closingDate: string;
  accountName: string;
  contactName: string;
  /** El propietario del trato en el CRM. Vacío si Zoho no lo devuelve. */
  ownerName?: string;
  description: string;
  nextStep: string;
  /** El detalle de las tres opciones, tal como se escribió en el CRM. */
  opcionesTexto: string;
  createdTime: string;
  modifiedTime: string;
  dealUrl: string;
  /**
   * El departamento del trato, leído del campo `Departamento` de Zoho. Es lo
   * que decide quién lo ve en la pantalla de Viajes. `null` = el trato no lo
   * tiene puesto, y entonces lo ven los dos departamentos; OTRO = uno de los
   * otros departamentos de su CRM, que solo se ve mirando «Todos».
   */
  department: DepartamentoDelTrato;
};

/** Lista los tratos del módulo Deals (los más recientes primero). */
// `Opciones_de_Presupuesto` va aquí porque el detalle del presupuesto se
// escribe ahí desde el 25/09/2026, no en la Descripción. La pantalla de
// Viajes lee de ese texto las tres opciones y las fechas del viaje: sin
// pedirlo, se quedaría en blanco para todo trato creado a partir de ahora.
const CAMPOS_DE_VIAJES = [
  "Deal_Name", "Stage", "Amount", "Closing_Date", "Account_Name", "Contact_Name",
  "Description", "Opciones_de_Presupuesto", "Next_Step", "Created_Time", "Modified_Time",
  // El departamento es lo que filtra la pantalla de Viajes por usuario.
  "Departamento",
  // Las fechas del grupo. El calendario las sacaba del texto que escribe la
  // app, así que un trato hecho a mano en el CRM no salía (Javier, 08/10/2026).
  "Fecha_llegada_actividad", "Fecha_salida_actividad",
  // El propietario: la lista de Oportunidades lo enseña en su columna, como el CRM (16/11/2026).
  "Owner",
].join(",");

/** Lista los tratos del módulo Deals (los más recientes primero). */
export async function listZohoDeals(limit = 200): Promise<ZohoDealSummary[]> {
  const perPage = Math.min(Math.max(limit, 1), 200);
  const result = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
    `${zohoConfig.dealsModule}?fields=${CAMPOS_DE_VIAJES}&per_page=${perPage}&sort_by=Modified_Time&sort_order=desc`,
    { method: "GET" }
  );
  return (result.data ?? []).map(resumenDeTrato);
}

/**
 * Los tratos cuyo grupo llega entre dos fechas (AAAA-MM-DD, ambas incluidas).
 * Si un trato no tiene fecha de llegada, cuenta su fecha de cierre.
 *
 * Es lo que pidió Javier para Viajes (07 y 08/10/2026): ver los importes de un
 * periodo, por defecto el año que viene. Son TODOS los del periodo, no los 200
 * últimos modificados: en 2027 son unos 300. La búsqueda de Zoho devuelve como
 * mucho 2.000 resultados; con más se avisa en el registro.
 */
export async function listZohoDealsEntre(desde: string, hasta: string): Promise<ZohoDealSummary[]> {
  const criterio =
    `((Fecha_llegada_actividad:between:${desde},${hasta})` + `or(Closing_Date:between:${desde},${hasta}))`;
  const tratos: Record<string, unknown>[] = [];
  for (let pagina = 1; pagina <= 10; pagina += 1) {
    const result = await zohoRequest<
      ZohoRecordResponse<Record<string, unknown>> & { info?: { more_records?: boolean } }
    >(
      `${zohoConfig.dealsModule}/search?criteria=${encodeURIComponent(criterio)}&fields=${CAMPOS_DE_VIAJES}&per_page=200&page=${pagina}`,
      { method: "GET" }
    );
    const lote = result.data ?? [];
    tratos.push(...lote);
    if (!result.info?.more_records || lote.length === 0) break;
    if (pagina === 10) console.warn(`[crm] Viajes ${desde}→${hasta}: más de 2.000 tratos, se enseñan los primeros.`);
  }
  return tratos.map(resumenDeTrato);
}

function fechaDeZoho(valor: unknown): string {
  const texto = String(valor ?? "");
  return /^\d{4}-\d{2}-\d{2}/.test(texto) ? texto.slice(0, 10) : "";
}

function resumenDeTrato(deal: Record<string, unknown>): ZohoDealSummary {
  return {
      id: String(deal.id),
      dealName: String(deal.Deal_Name ?? ""),
      stage: String(deal.Stage ?? ""),
      arrivalDate: fechaDeZoho(deal.Fecha_llegada_actividad),
      departureDate: fechaDeZoho(deal.Fecha_salida_actividad),
      amount: toNumber(deal.Amount),
      closingDate: String(deal.Closing_Date ?? ""),
      accountName: lookupName(deal.Account_Name),
      contactName: lookupName(deal.Contact_Name),
      ownerName: lookupName(deal.Owner),
      description: String(deal.Description ?? ""),
      // El detalle del presupuesto. Los tratos anteriores al 25/09/2026 lo
      // tienen dentro de la Descripción, así que se cae ahí cuando falta.
      opcionesTexto: String(deal.Opciones_de_Presupuesto ?? deal.Description ?? ""),
      nextStep: String(deal.Next_Step ?? ""),
      createdTime: String(deal.Created_Time ?? ""),
      modifiedTime: String(deal.Modified_Time ?? ""),
      dealUrl: dealWebUrl(String(deal.id)),
      department: departamentoDesdeCrm(deal.Departamento),
  };
}

/**
 * Los campos de un modulo, tal y como estan configurados en su CRM.
 *
 * Solo lectura. Hace falta para saber que hay de verdad en su Oportunidad -no
 * lo que suponemos-: que campos existen, cuales son subformularios y que
 * columnas tiene cada uno.
 */
export async function getZohoModuleFields(modulo: string): Promise<Record<string, unknown>[]> {
  const result = await zohoRequest<{ fields?: Record<string, unknown>[] }>(
    `settings/fields?module=${encodeURIComponent(modulo)}`,
    { method: "GET" },
  );
  return result.fields ?? [];
}

/** Lectura cruda de registros, para inspeccionar lo que de verdad tienen. */
export async function getZohoRecords(
  modulo: string,
  campos: string[],
  cuantos = 20,
): Promise<Record<string, unknown>[]> {
  const result = await zohoRequest<{ data?: Record<string, unknown>[] }>(
    `${modulo}?fields=${campos.join(",")}&per_page=${cuantos}&sort_by=Modified_Time&sort_order=desc`,
    { method: "GET" },
  );
  return result.data ?? [];
}

/** Una fase del embudo tal y como la tiene configurada Oravia. */
export interface FaseDelCrm {
  /** El nombre que se ve, no el valor interno: pueden ser distintos. */
  nombre: string;
  /** El color que le pusieron en Zoho, en hexadecimal («#4ca6f7»). */
  color: string | null;
}

/**
 * Las fases del embudo con su color.
 *
 * Los colores no son decoración: son los que Oravia ve todos los días en su
 * CRM, y pintar las mismas fases de otro color en nuestra pantalla obliga a
 * traducir mentalmente entre dos sitios que dicen lo mismo.
 *
 * Zoho los guarda en `colour_code` de cada valor del picklist, sin almohadilla
 * y a veces vacío -una fase sin color asignado-. Se devuelve tal cual: el que
 * no tenga color se pinta con el nuestro, que es lo honesto.
 */
export async function getZohoDealStagesConColor(): Promise<FaseDelCrm[]> {
  const result = await zohoRequest<{
    fields?: {
      api_name?: string;
      pick_list_values?: { display_value?: string; colour_code?: string | null }[];
    }[];
  }>(`settings/fields?module=${zohoConfig.dealsModule}`, { method: "GET" });

  const stageField = result.fields?.find((f) => f.api_name === "Stage");
  return (stageField?.pick_list_values ?? [])
    .map((p) => {
      const crudo = String(p.colour_code ?? "").trim();
      return {
        nombre: String(p.display_value ?? "").trim(),
        // Zoho lo manda sin almohadilla; y si no hay color, viene vacío.
        color: /^#?[0-9a-fA-F]{6}$/.test(crudo) ? (crudo.startsWith("#") ? crudo : `#${crudo}`) : null,
      };
    })
    .filter((f) => f.nombre);
}

/** Fases válidas del pipeline (para validar el avance de fase). */
export async function getZohoDealStages(): Promise<string[]> {
  return (await getZohoDealStagesConColor()).map((f) => f.nombre);
}

/**
 * La fase en la que está HOY un trato.
 *
 * Hace falta para no moverlo hacia atrás: sin leer antes, reenviar una
 * propuesta de un viaje ya ganado lo devolvería a «Presupuesto Enviado».
 * Devuelve cadena vacía si el trato no tiene fase o ya no existe.
 */
/**
 * El trato con los campos que enseña la ficha.
 *
 * Solo lectura, y solo los campos del viaje y del cobro: es lo que Ruth echó
 * en falta -«no rellena ningún campo de la oportunidad»- y lo que hay que
 * poder comprobar sin abrir Zoho. Devuelve null si el trato ya no existe.
 */
export async function getZohoDealDetalle(dealId: string): Promise<Record<string, unknown> | null> {
  const result = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
    `${zohoConfig.dealsModule}/${dealId}?fields=${CAMPOS_QUE_SE_PIDEN.join(",")}`,
    { method: "GET" },
  );
  return result.data?.[0] ?? null;
}

/**
 * El trato ENTERO tal cual está en Zoho (todos sus campos, también el subformulario
 * «Servicios Contratados»). La ficha de Oportunidades tiene que enseñar lo que de
 * verdad hay, no una selección: con una lista fija se perdían Proveedores, el nº de
 * oportunidad o el país (Anthony, 11/11/2026). Solo LEE.
 */
export async function getZohoDealParaFicha(dealId: string): Promise<Record<string, unknown> | null> {
  const result = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
    `${zohoConfig.dealsModule}/${dealId}`,
    { method: "GET" },
  );
  return result.data?.[0] ?? null;
}

/** Las listas del trato que la ficha enseña para poder actuar y corregir (Anthony, 11/11/2026). */
export type ListaDelTrato = "Stage_History" | "Notes" | "Attachments" | "Emails";

export interface LecturaDeLista {
  lista: ListaDelTrato;
  /** ok = leída · sin_permiso = el token no tiene el permiso (OAUTH_SCOPE_MISMATCH) · error = otra cosa */
  estado: "ok" | "sin_permiso" | "error";
  registros: Record<string, unknown>[];
  /** Lo que dijo Zoho cuando no es ok, para poder arreglarlo. */
  detalle?: string;
}

/** Qué campos se piden de cada lista: Zoho exige `fields` en las listas relacionadas. */
const CAMPOS_DE_LISTA: Record<ListaDelTrato, string> = {
  Stage_History: "Stage,Modified_By,Modified_Time,Duration,Moved_To",
  Notes: "Note_Title,Note_Content,Created_By,Created_Time",
  Attachments: "File_Name,Size,Created_By,Created_Time",
  Emails: "",
};

/**
 * Lee UNA lista relacionada del trato (historial de fases, notas, adjuntos o correos).
 * Solo LEE. No usa `zohoRequest` a propósito: ahí un 401 por falta de permiso se
 * convierte en «la autenticación ha expirado» y no se ve cuál es el problema real.
 * Nunca lanza: devuelve el estado para que la ficha diga «sin permiso» en vez de romperse.
 */
export async function leerListaDelTrato(dealId: string, lista: ListaDelTrato): Promise<LecturaDeLista> {
  try {
    const auth = await getAccessToken();
    const campos = CAMPOS_DE_LISTA[lista];
    const url = `${auth.apiDomain}/crm/v8/${zohoConfig.dealsModule}/${encodeURIComponent(dealId)}/${lista}${campos ? `?fields=${campos}&per_page=200` : "?per_page=200"}`;
    const response = await fetch(url, { headers: { Authorization: `Zoho-oauthtoken ${auth.accessToken}` } });
    if (response.status === 204) return { lista, estado: "ok", registros: [] };
    const json = (await response.json().catch(() => ({}))) as { data?: Record<string, unknown>[]; code?: string; message?: string };
    if (response.ok) return { lista, estado: "ok", registros: json.data ?? [] };
    const detalle = `${json.code ?? response.status} ${json.message ?? ""}`.trim();
    return { lista, estado: json.code === "OAUTH_SCOPE_MISMATCH" ? "sin_permiso" : "error", registros: [], detalle };
  } catch (error) {
    return { lista, estado: "error", registros: [], detalle: error instanceof Error ? error.message : "No se pudo leer." };
  }
}

/**
 * La cuenta y el contacto de un trato, y cuántos tratos tiene esa cuenta en cada
 * fase (16/11/2026). Solo lectura. Cada lectura va por su cuenta: si una falla
 * (permiso, registro borrado), devuelve null en ese hueco y la ficha enseña el resto.
 */
export async function leerClienteDelTrato(trato: Record<string, unknown>): Promise<{
  contacto: Record<string, unknown> | null;
  cuenta: Record<string, unknown> | null;
  porFase: { fase: string; n: number }[] | null;
}> {
  const idDe = (v: unknown) => (v && typeof v === "object" && "id" in v ? String((v as { id: unknown }).id) : "");
  const idContacto = idDe(trato.Contact_Name);
  const idCuenta = idDe(trato.Account_Name);
  const auth = await getAccessToken();
  const cabeceras = { Authorization: `Zoho-oauthtoken ${auth.accessToken}` };
  const registro = async (modulo: string, id: string): Promise<Record<string, unknown> | null> => {
    if (!/^\d+$/.test(id)) return null;
    try {
      const r = await fetch(`${auth.apiDomain}/crm/v8/${modulo}/${id}`, { headers: cabeceras });
      if (!r.ok || r.status === 204) return null;
      const j = (await r.json().catch(() => ({}))) as { data?: Record<string, unknown>[] };
      return j.data?.[0] ?? null;
    } catch {
      return null;
    }
  };
  const contar = async (): Promise<{ fase: string; n: number }[] | null> => {
    if (!/^\d+$/.test(idCuenta)) return null;
    try {
      const r = await fetch(`${auth.apiDomain}/crm/v8/coql`, {
        method: "POST",
        headers: { ...cabeceras, "Content-Type": "application/json" },
        body: JSON.stringify({ select_query: `select Stage, COUNT(id) from ${zohoConfig.dealsModule} where Account_Name = ${idCuenta} group by Stage` }),
      });
      if (r.status === 204) return [];
      if (!r.ok) return null;
      const j = (await r.json().catch(() => ({}))) as { data?: Record<string, unknown>[] };
      return (j.data ?? []).map((x) => ({ fase: String(x.Stage ?? ""), n: Number(x["COUNT(id)"] ?? 0) }));
    } catch {
      return null;
    }
  };
  const [contacto, cuenta, porFase] = await Promise.all([
    registro(zohoConfig.contactsModule, idContacto),
    registro(zohoConfig.accountsModule, idCuenta),
    contar(),
  ]);
  return { contacto, cuenta, porFase };
}

/** Un archivo adjunto de un trato, tal como lo guarda Zoho. Solo LEE. */
export async function descargarAdjuntoDelTrato(
  dealId: string,
  adjuntoId: string,
): Promise<{ datos: Buffer; tipo: string; nombre: string }> {
  const MAXIMO = 25 * 1024 * 1024;
  const auth = await getAccessToken();
  const url = `${auth.apiDomain}/crm/v8/${zohoConfig.dealsModule}/${encodeURIComponent(dealId)}/Attachments/${encodeURIComponent(adjuntoId)}`;
  const response = await fetch(url, { headers: { Authorization: `Zoho-oauthtoken ${auth.accessToken}` } });
  if (!response.ok) {
    const json = (await response.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new Error(`No se pudo descargar el archivo de Zoho (${json.code ?? response.status}).`);
  }
  const datos = Buffer.from(await response.arrayBuffer());
  if (datos.length > MAXIMO) throw new Error("El archivo es demasiado grande para abrirlo desde la app (más de 25 MB).");
  const disposicion = response.headers.get("content-disposition") ?? "";
  const nombre = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposicion)?.[1] ?? "archivo";
  return { datos, tipo: response.headers.get("content-type") ?? "application/octet-stream", nombre: decodeURIComponent(nombre) };
}

export async function getZohoDealStage(dealId: string): Promise<string> {
  const result = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
    `${zohoConfig.dealsModule}/${dealId}?fields=Stage`,
    { method: "GET" }
  );
  return String(result.data?.[0]?.Stage ?? "");
}

/**
 * Qué poner cuando un paso del proceso pide un dato que el trato no tiene.
 *
 * «Pendiente de Depósito» exige «Tipo de pago» (prueba real del 07/12/2026). En
 * su CRM, 1.600 de 1.652 tratos son «Prepago» (97 %); Anthony decidió ponerlo
 * por defecto. Solo se usa si el trato no lo tiene ya: un «Crédito» puesto a
 * mano se respeta. ZOHO_BLUEPRINT_DEFECTOS (JSON) añade o cambia valores.
 */
function defectosDelBlueprint(): Record<string, unknown> {
  const base: Record<string, unknown> = { Tipo_de_Pago: "Prepago" };
  try {
    const v = JSON.parse(process.env.ZOHO_BLUEPRINT_DEFECTOS || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? { ...base, ...(v as Record<string, unknown>) } : base;
  } catch {
    return base;
  }
}

/** Los campos que Zoho dice que faltan («mandatory param missing»), por su nombre de API. */
function camposQueFaltan(error: unknown): string[] {
  const texto = String(error instanceof Error ? error.message : error);
  return [...texto.matchAll(/"api_name":"([^"]+)","message":"mandatory param missing"/g)].map((m) => m[1]);
}

/** El proceso guiado en que está el trato, o null si no está en ninguno. */
async function leerBlueprintDelTrato(dealId: string): Promise<BlueprintDelTrato | null> {
  try {
    const respuesta = await zohoRequest<unknown>(`${zohoConfig.dealsModule}/${dealId}/actions/blueprint`, {
      method: "GET",
    });
    return leerRespuestaDeBlueprint(respuesta);
  } catch (error) {
    // Un trato fuera de cualquier proceso (los de Sports) responde así.
    if (error instanceof Error && /RECORD_NOT_IN_PROCESS|not in (?:any )?(?:blueprint|process)/i.test(error.message)) {
      return null;
    }
    throw error;
  }
}

/**
 * Pone el trato en la fase `destino`, esté o no en un proceso guiado.
 *
 * Fuera de proceso (Sports), se escribe el campo como siempre. Dentro (Grupos,
 * blueprint «Gestión comercial»), se ejecutan las transiciones del proceso una a
 * una hasta llegar, marcando la lista de comprobación y dejando la nota que
 * pida cada paso (ver `faseEnBlueprint.ts`). Tras cada paso se vuelve a leer la
 * fase: Zoho responde «transition saved partially» sin moverla si falta algo, y
 * dar por hecho un paso que no se hizo es justo el error que hay que evitar.
 *
 * Lanza un error que se entiende si el proceso no deja llegar a esa fase.
 */
export async function cambiarFaseDelTrato(
  dealId: string,
  destino: string,
  nota = "",
): Promise<{ via: "campo" | "blueprint"; pasos: string[] }> {
  let bp = await leerBlueprintDelTrato(dealId);
  if (!bp) {
    await zohoRequest(`${zohoConfig.dealsModule}/${dealId}`, {
      method: "PUT",
      body: JSON.stringify({ data: [{ Stage: destino }] }),
    });
    return { via: "campo", pasos: [destino] };
  }

  const pasos: string[] = [];
  // Los proveedores del trato, por si un paso los pide y el trato no tiene
  // ninguno: «Presupuesto Enviado» los exige (prueba real del 07/12/2026). Se
  // leen una vez y solo si hacen falta.
  let proveedores: string[] | null = null;
  const proveedoresDelTrato = async () => {
    if (proveedores) return proveedores;
    const r = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
      `${zohoConfig.dealsModule}/${dealId}?fields=Servicios_Contratados`,
      { method: "GET" },
    );
    const filas = (r.data?.[0]?.Servicios_Contratados as Array<{ Proveedor?: { id?: string } | null }> | undefined) ?? [];
    proveedores = filas.map((f) => f.Proveedor?.id ?? "").filter(Boolean);
    return proveedores;
  };
  for (let vuelta = 0; vuelta < 6; vuelta += 1) {
    if (mismaFase(bp.actual, destino)) return { via: "blueprint", pasos };

    const transicion = elegirTransicion(bp.actual, destino, bp.transiciones);
    if (!transicion) {
      throw new Error(
        `El proceso «${bp.proceso}» de vuestro CRM no deja pasar de «${bp.actual}» a «${destino}». ` +
          `Desde «${bp.actual}» solo permite: ${transicionesPosibles(bp)}.`,
      );
    }

    const datos: Record<string, unknown> = datosDeLaTransicion(
      transicion,
      nota,
      transicion.campos.some((c) => c.api_name === "Proveedores") ? await proveedoresDelTrato() : [],
    );
    const darElPaso = () =>
      zohoRequest(`${zohoConfig.dealsModule}/${dealId}/actions/blueprint`, {
        method: "PUT",
        body: JSON.stringify({ blueprint: [{ transition_id: transicion.id, data: datos }] }),
      });
    try {
      await darElPaso();
    } catch (error) {
      let faltan = camposQueFaltan(error);
      if (faltan.length === 0) throw error;
      // Lo que falte se completa con lo que ya tiene el trato y, si no tiene
      // nada, con el valor por defecto (Tipo de pago → Prepago). Una sola vez.
      const defectos = defectosDelBlueprint();
      const r = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
        `${zohoConfig.dealsModule}/${dealId}?fields=${faltan.join(",")}`,
        { method: "GET" },
      );
      const delTrato = r.data?.[0] ?? {};
      for (const campo of faltan) {
        const suyo = delTrato[campo];
        const valor = suyo !== null && suyo !== undefined && suyo !== "" ? suyo : defectos[campo];
        if (valor !== undefined) datos[campo] = valor;
      }
      try {
        if (faltan.some((c) => datos[c] === undefined)) throw error;
        await darElPaso();
        faltan = [];
      } catch (otro) {
        const siguen = camposQueFaltan(otro).map((c) => `«${c.replace(/_/g, " ")}»`);
        if (siguen.length === 0) throw otro;
        throw new Error(
          `Vuestro CRM pide rellenar ${siguen.join(", ")} para pasar a «${transicion.destino}». ` +
            `El trato se ha quedado en «${bp.actual}»${pasos.length ? ` (la app ya dio: ${pasos.join(" → ")})` : ""}: ` +
            "rellénalo en el CRM y da el paso desde allí.",
        );
      }
    }
    pasos.push(transicion.nombre);

    const antes = bp.actual;
    bp = await leerBlueprintDelTrato(dealId);
    const ahora = bp ? bp.actual : await getZohoDealStage(dealId);
    if (mismaFase(ahora, antes) && !mismaFase(transicion.destino, antes)) {
      throw new Error(
        `Zoho no completó el paso «${transicion.nombre}» del proceso «${bp?.proceso ?? ""}»: el trato sigue en «${ahora}». ` +
          "Puede que esa transición pida un dato más; hay que darla a mano en el CRM.",
      );
    }
    if (!bp) {
      // Ha salido del proceso: lo que quede se escribe como siempre.
      if (!mismaFase(ahora, destino)) {
        await zohoRequest(`${zohoConfig.dealsModule}/${dealId}`, {
          method: "PUT",
          body: JSON.stringify({ data: [{ Stage: destino }] }),
        });
      }
      return { via: "blueprint", pasos };
    }
  }
  throw new Error(`No se pudo llevar el trato a «${destino}»: el proceso no llega en seis pasos.`);
}

const CHOSEN_OPTION_PREFIX = "▸ Opción elegida por el cliente:";

/**
 * Actualiza un trato sin destruir su Descripción: cambia la fase, registra la
 * opción elegida y/o añade una nota fechada, conservando el resto del texto.
 */
export async function updateZohoDeal(payload: {
  dealId: string;
  stage?: string;
  chosenOption?: number | null;
  note?: string;
  noteDate?: string; // YYYY-MM-DD (lo pone el backend)
  /** El nombre del grupo, cuando se cambia desde la ficha (19/10/2026). */
  dealName?: string;
}): Promise<{ dealId: string; stage?: string; chosenOption?: number | null }> {
  const needsDescription = payload.chosenOption != null || (payload.note && payload.note.trim());

  let description = "";
  if (needsDescription) {
    const current = await zohoRequest<ZohoRecordResponse<Record<string, unknown>>>(
      `${zohoConfig.dealsModule}/${payload.dealId}?fields=Description`,
      { method: "GET" }
    );
    description = String(current.data?.[0]?.Description ?? "");
  }

  if (payload.chosenOption != null) {
    // Quita cualquier línea previa de opción elegida y añade la nueva.
    description = description
      .split("\n")
      .filter((line) => !line.startsWith(CHOSEN_OPTION_PREFIX))
      .join("\n")
      .trimEnd();
    description += `\n\n${CHOSEN_OPTION_PREFIX} Opción ${payload.chosenOption}`;
  }

  if (payload.note && payload.note.trim()) {
    const stamp = payload.noteDate ? ` [${payload.noteDate}]` : "";
    description = `${description.trimEnd()}\n▸ Nota${stamp}: ${payload.note.trim()}`;
  }

  // La fase va aparte: en los tratos de Grupos solo se mueve con las
  // transiciones del proceso guiado (04/12/2026). Si no se puede, lanza y no se
  // escribe la nota de un cambio que no ha pasado.
  if (payload.stage) {
    const actual = await getZohoDealStage(payload.dealId);
    if (!mismaFase(actual, payload.stage)) {
      await cambiarFaseDelTrato(payload.dealId, payload.stage, payload.note ?? "");
    }
  }

  const update: Record<string, unknown> = {};
  if (payload.dealName && payload.dealName.trim()) update.Deal_Name = payload.dealName.trim();
  if (needsDescription) update.Description = description.trim();

  if (Object.keys(update).length > 0) {
    await zohoRequest(`${zohoConfig.dealsModule}/${payload.dealId}`, {
      method: "PUT",
      body: JSON.stringify({ data: [update] })
    });
  }

  return { dealId: payload.dealId, stage: payload.stage, chosenOption: payload.chosenOption };
}


/**
 * Borra en el CRM el trato de una solicitud.
 *
 * Hace falta porque las pruebas dejan tratos reales en el Zoho de Oravia: el
 * `.env` apunta a su CRM de verdad, no a un entorno de juguete, y cada recorrido
 * de prueba creaba una oportunidad que luego habia que ir a buscar y borrar a
 * mano.
 *
 * Zoho no destruye el registro: lo manda a su papelera, donde se queda 60 dias
 * y se puede restaurar. Eso lo dice la pantalla que pide la confirmacion,
 * porque cambia lo que se esta decidiendo.
 *
 * Solo el trato. El contacto y la cuenta se quedan: un colegio que ha pedido un
 * presupuesto de prueba sigue siendo un colegio, y borrarlo se llevaria por
 * delante el historial de sus otras oportunidades.
 *
 * Se usa el borrado por `ids=`, que responde 200 con el resultado de cada
 * registro, en vez de `Deals/{id}`, que responde 404 a secas: con el 404 no se
 * puede distinguir «ya no estaba» de «no tengo permiso», y son cosas distintas.
 */
export async function eliminarTratoEnCrm(dealId: string): Promise<"BORRADO" | "NO_ESTABA"> {
  const id = String(dealId ?? "").trim();
  if (!id) return "NO_ESTABA";

  try {
    const resultado = await zohoRequest<ZohoRecordResponse<{ code?: string; message?: string }>>(
      `${zohoConfig.dealsModule}?ids=${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );

    const codigo = String(resultado.data?.[0]?.code ?? "");
    if (codigo === "SUCCESS") return "BORRADO";
    if (/NOT_FOUND|INVALID_DATA/i.test(codigo)) return "NO_ESTABA";

    throw new Error(
      `Zoho no borro el trato ${id}: ${resultado.data?.[0]?.message ?? codigo ?? "sin motivo"}`,
    );
  } catch (error) {
    // Un trato ya borrado a mano no es un fallo: lo que se queria es que no
    // estuviera, y no esta.
    if (error instanceof Error && /RESOURCE_NOT_FOUND|devolvio 404|devolvió 404/i.test(error.message)) {
      return "NO_ESTABA";
    }
    throw error;
  }
}

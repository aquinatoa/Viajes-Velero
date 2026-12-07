import { leerRango } from "../domain/fechas";
import { z } from "zod";
import type {
  Client,
  FindCandidateOpportunitiesResult,
  MissingField,
  NormalizedRequestDraft,
  ParseTripRequestInput,
  ParseTripRequestResult,
  TripRequest,
  ValidateTripRequestInput,
  ValidateTripRequestResult,
  WarningItem
} from "../domain/types";
import {
  getClientTripRequestsApi,
  saveTripRequestApi,
  upsertClientApi,
} from "./apiClient";

const intakeSchema = z.object({
  clientType: z.enum(["new", "existing"]),
  email: z.string().trim().min(1, "El email es obligatorio."),
  firstName: z.string().trim().min(1, "El nombre es obligatorio."),
  lastName: z.string().trim().min(1, "Los apellidos son obligatorios."),
  opportunityName: z.string().optional(),
  rawTripRequestText: z.string().trim().min(20, "Describe mejor la solicitud del viaje.")
});

const destinationCatalog = [
  { city: "Valencia", country: "España", aliases: ["valencia"] },
  { city: "Gandia", country: "España", aliases: ["gandia", "gandía"] },
  { city: "Madrid", country: "España", aliases: ["madrid"] },
  { city: "Barcelona", country: "España", aliases: ["barcelona"] },
  { city: "Salou", country: "España", aliases: ["salou"] },
  // MSH (Mediterranean Sports Hub) es el complejo deportivo de Cambrils Park:
  // «got a new request from FC Sins in MSH» se quedaba sin destino (27/10/2026).
  { city: "Cambrils", country: "España", aliases: ["cambrils", "msh", "mediterranean sports hub", "cambrils park"] },
  { city: "La Pineda", country: "España", aliases: ["la pineda", "pineda"] },
  { city: "Tarragona", country: "España", aliases: ["tarragona"] },
  { city: "Costa Daurada", country: "España", aliases: ["costa daurada", "costa dorada"] }
];

const categoryAliases = ["2*", "3*", "4*", "5*", "hostal", "hotel", "residencia"];
const boardAliases = ["pensión completa", "media pensión", "alojamiento y desayuno", "solo alojamiento"];

function emptyDraft(): NormalizedRequestDraft {
  return {
    language: "",
    destinationText: "",
    destinationCountry: "",
    dateFrom: "",
    dateTo: "",
    participants: null,
    teachers: null,
    ageRangeText: "",
    averageAgeText: "",
    groupType: "",
    regimeRequested: "",
    categoryRequested: "",
    requirementsText: ""
  };
}

/**
 * El idioma en que escribe el cliente: castellano, catalán, inglés o francés.
 *
 * Hasta el 17/11/2026 solo distinguía castellano de inglés, y un correo en catalán
 * («Hola, som un grup de…») salía como castellano por el «hola». Ahora cuenta las
 * palabras propias de cada idioma y gana el que más tiene; con empate, castellano.
 * De aquí sale el idioma del presupuesto, que se puede corregir en la ventana
 * «Lo que hemos entendido».
 */
export function detectLanguage(text: string) {
  const lower = text.toLowerCase();
  const cuenta = (palabras: string[]) =>
    palabras.filter((p) => new RegExp(`(?<!\\p{L})${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "u").test(lower)).length;
  const puntos: Array<[string, number]> = [
    ["Español", cuenta(["necesitamos", "somos", "colegio", "alumnos", "profesores", "pensión", "noches", "gracias", "quisiéramos", "queremos", "buenos días", "un saludo", "estamos", "presupuesto"])],
    // Lo que escriben los clubes y turoperadores de Deportivo (27/10/2026).
    ["Inglés", cuenta(["hello", "dear", "school", "teachers", "students", "half board", "request", "players", "team", "coaches", "please", "full board", "we are", "nights", "regards", "would like", "thank you", "quote"])],
    ["Catalán", cuenta(["bon dia", "bona tarda", "som", "necessitem", "voldríem", "volem", "alumnes", "professors", "pensió", "nits", "gràcies", "amb", "estem", "pressupost", "salutacions", "escola", "institut", "dies"])],
    ["Francés", cuenta(["bonjour", "nous", "sommes", "élèves", "professeurs", "enseignants", "pension complète", "demi-pension", "nuits", "merci", "séjour", "devis", "cordialement", "voudrions", "souhaitons", "s'il vous plaît", "joueurs", "équipe"])],
  ];
  const mejor = puntos.reduce((a, b) => (b[1] > a[1] ? b : a));
  return mejor[1] > 0 ? mejor[0] : "";
}

function findDestination(text: string) {
  const lower = text.toLowerCase();
  // Palabra entera: con «msh» entre los alias, un `includes` lo encontraría
  // dentro de cualquier otra palabra.
  const esta = (alias: string) =>
    new RegExp(`(?<!\\p{L})${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "u").test(lower);
  const present = destinationCatalog.filter((candidate) => candidate.aliases.some(esta));

  if (present.length <= 1) {
    return present[0];
  }

  // Si hay varias ciudades en el texto, preferir la que va tras una preposición de
  // DESTINO ("a/en/hacia Salou", "destino: Salou") y penalizar la de ORIGEN
  // ("de Madrid", "colegio de Madrid"), para no confundir el origen con el destino.
  const scored = present.map((candidate) => {
    let score = 0;
    for (const alias of candidate.aliases) {
      const a = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b(?:a|en|hacia|hasta|destino:?)\\s+${a}\\b`).test(lower)) score += 2;
      if (new RegExp(`\\b(?:de|del|desde)\\s+${a}\\b`).test(lower)) score -= 2;
    }
    return { candidate, score };
  });

  scored.sort((x, y) => y.score - x.score);
  return scored[0].candidate;
}

function stripAccents(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * El rango de fechas del mensaje.
 *
 * La lectura entera vive ahora en `domain/fechas`: la usa este lector y la usa
 * el chat de la petición cuando alguien contesta una fecha escribiéndola. Antes
 * estaba aquí dentro y solo entendía el orden «día primero», así que «el viaje
 * para mayo de 2027, del 12 al 16» —con el mes delante— devolvía dos fechas
 * vacías. Dos lecturas distintas de la misma frase en la misma pantalla era
 * cuestión de tiempo que discreparan.
 *
 * `hoy` sigue recibiéndose en vez de mirar el reloj: una fecha sin año se lee
 * como la próxima vez que llegue, y eso hay que poder comprobarlo.
 */
function extractDates(text: string, hoy: Date) {
  const { desde, hasta } = leerRango(text, hoy);
  return { dateFrom: desde, dateTo: hasta };
}

/**
 * Las líneas que hablan de un transporte: «Bus Aeropuerto de Barcelona a Cambrils
 * para 55 pax». Esa cifra son las PLAZAS del autocar, no el tamaño del grupo.
 *
 * Ricard, 07/12/2026: el grupo era de 26 («for around 26 Pax») y, al pedir en un
 * segundo mensaje un bus de 55 plazas, la app pasó a 55 alumnos. Cada mensaje se
 * lee por separado y el último manda, así que el «55 pax» del bus pisaba al grupo.
 */
// Ni «coach» ni «van»: «24 players and 3 coaches» son entrenadores y «van 3
// profesores» es el verbo.
const LINEA_DE_TRANSPORTE =
  /\b(?:bus|buses|autobus|autobuses|autocar|autocares|minibus|microbus|transfer|transfers|traslado|traslados|trasllat|trasllats|shuttle|furgoneta)\b|\bplazas\b|\bseats?\b|\bseater\b/;

/**
 * En las líneas de transporte se borran solo las cifras de PLAZAS («55 pax»,
 * «55 plazas», «55 seats», «55-seater»). Lo que diga de personas con nombre
 * («50 alumnos y 4 profesores, necesitamos autobús») se sigue leyendo.
 */
function sinLineasDeTransporte(lower: string): string {
  return lower
    .split(/\r?\n/)
    .map((linea) =>
      LINEA_DE_TRANSPORTE.test(linea)
        ? linea.replace(/\b\d{1,3}\s*(?:-\s*)?(?:pax|personas|persones|plazas|places|seats?|seater|persons|people|plazas)\b/g, " ")
        : linea,
    )
    .join("\n");
}

function extractParticipants(text: string) {
  const lower = sinLineasDeTransporte(stripAccents(text.toLowerCase()));
  const match =
    lower.match(
      // Los de Deportivo escriben «21 players», «21 jugadores», «21 Spieler»
      // (Oravia Sports, 27/10/2026). En catalán, «30 alumnes» (Javier,
      // 04/12/2026: lo escribió así y la app le volvió a preguntar cuántos eran).
      /(\d{1,3})\s+(estudiantes|alumnos|alumnas|alumnes|estudiants|escolares|participantes|participants|ninos|ninas|nens|nenes|chicos|chicas|chavales|jovenes|joves|jugadores|jugadoras|jugadors|deportistas|esportistes|students|pupils|players|athletes|kids|children|spieler|spielerinnen|joueurs|joueuses|eleves|pax)\b/
    ) ??
    lower.match(/\b(?:somos|seriamos|iriamos|vamos)\s+(\d{1,3})\b/) ??
    lower.match(/grupo\s+de\s+(\d{1,3})/) ??
    lower.match(/(?:for|of)\s+(\d{1,3})\s+(students|participants|pupils)/);

  return match ? Number(match[1]) : null;
}

/**
 * Los acompañantes. La lista corta se quedaba fuera de lo que escribe un
 * colegio: «4 profes» y «3 acompañantes» no se reconocían, y sin ellos la
 * solicitud se queda con un hueco crítico aunque el dato esté en el correo.
 */
function extractTeachers(text: string) {
  const lower = sinLineasDeTransporte(stripAccents(text.toLowerCase()));
  const match =
    lower.match(
      // En un equipo, los acompañantes son entrenadores y delegados. En catalán,
      // «3 professors», «2 mestres», «acompanyants» (Javier, 04/12/2026).
      /(\d{1,2})\s+(profesores|profesoras|professors|professores|profes|docentes|docents|maestros|maestras|mestres|tutores|tutors|monitores|monitoras|monitors|acompanantes|acompanyants|adultos|adults|entrenadores|entrenadoras|entrenadors|delegados|delegats|teachers|staff|chaperones|coaches|trainers|betreuer|trainer|accompagnateurs|entraineurs|enseignants|professeurs)\b/
    ) ??
    lower.match(/\b(?:van|vamos|iran|iriamos|mas)\s+(\d{1,2})\s+(?:profes|profesores|adultos)\b/) ??
    // «profesores: 2», «coaches: 3», como lo escribió Ricard.
    lower.match(/\b(?:profesores|profes|acompanantes|entrenadores|teachers|coaches|staff)\s*:\s*(\d{1,2})\b/);

  return match ? Number(match[1]) : null;
}

/**
 * La edad, que es campo crítico: sin ella no se pueden filtrar las actividades.
 *
 * Se reconocen tres formas, por orden de preferencia:
 *   rango    "de 15 a 17 años", "14-17 años", "aged 14 to 16"
 *   media    "media de 15 años", "average age 15"
 *   una sola "50 alumnos de 15 años", "tienen 14 años", "15 years old"
 *
 * La edad única iba sin reconocer y es la forma más común: de seis correos
 * reales, cuatro se quedaban sin edad y por tanto sin poder buscar actividades.
 * Se rellenan los DOS campos a propósito: `ageRangeText` es lo que se ve y lo
 * que viaja al CRM, y `averageAgeText` es de donde `parseAgeRange` saca el
 * número cuando no hay guion, que es justo este caso.
 *
 * También estaba mal `ages?`, que no casa con «aged» y dejaba sin edad todos
 * los correos en inglés.
 */
function extractAgeInfo(text: string) {
  const lower = stripAccents(text.toLowerCase());

  const range =
    lower.match(/(\d{1,2})\s*(?:-|–|a|y|hasta)\s*(\d{1,2})\s*anos/) ??
    lower.match(/\bage[ds]?\s+(?:from\s+)?(\d{1,2})\s*(?:-|–|to|and)\s*(\d{1,2})/);
  if (range) {
    return { ageRangeText: `${range[1]}-${range[2]}`, averageAgeText: "" };
  }

  const average =
    lower.match(/media\s+de\s+(\d{1,2})\s*anos/) ?? lower.match(/average\s+age\s+(?:of\s+)?(\d{1,2})/);
  if (average) {
    return { ageRangeText: "", averageAgeText: `${average[1]} años` };
  }

  const single =
    lower.match(/\b(?:de|con|tienen|edad(?:es)?\s+de)\s+(\d{1,2})\s*anos\b/) ??
    lower.match(/\b(\d{1,2})\s*anos\s+de\s+edad\b/) ??
    lower.match(/\b(\d{1,2})\s+years\s+old\b/) ??
    lower.match(/\bage[ds]?\s+(\d{1,2})\b/);
  if (single) {
    return { ageRangeText: single[1], averageAgeText: `${single[1]} años` };
  }

  // Sin años, el curso: «80 alumnos de secundaria» (ESCOLA ULL, 26/10/2026)
  // se quedaba sin edad y PortAventura salía con la entrada de Primaria.
  const tramos: Array<[RegExp, number, number]> = [
    [/\b(?:educacion\s+)?infantil\b/, 3, 6],
    [/\bprimaria\b/, 6, 12],
    [/\bsecundaria\b/, 12, 16],
    [/\bbachiller(?:ato)?\b|\bbatxillerat\b/, 16, 18],
    [/\bciclos?\s+formativos?\b|\bformacion\s+profesional\b/, 16, 20],
  ];
  const cursos = tramos.filter(([re]) => re.test(lower));
  // «ESO» y «FP» solo en mayúsculas: en minúsculas «eso» es «por eso».
  if (/\bESO\b/.test(text)) cursos.push([/ESO/, 12, 16]);
  if (/\bFP\b/.test(text)) cursos.push([/FP/, 16, 20]);
  if (cursos.length) {
    const min = Math.min(...cursos.map(([, a]) => a));
    const max = Math.max(...cursos.map(([, , b]) => b));
    return { ageRangeText: `${min}-${max}`, averageAgeText: "" };
  }

  return { ageRangeText: "", averageAgeText: "" };
}

/**
 * El régimen. Se devuelve siempre con la etiqueta española, que es la que
 * entiende la búsqueda, venga el correo en el idioma que venga: el turoperador
 * suizo escribe «half board» y antes eso se quedaba en blanco.
 */
function extractBoardType(text: string) {
  const lower = stripAccents(text.toLowerCase());

  const enIngles: [RegExp, string][] = [
    [/\bfull board\b|\ball[- ]inclusive\b/, "pensión completa"],
    [/\bhalf board\b/, "media pensión"],
    [/\bbed and breakfast\b|\bb&b\b|\bbreakfast included\b/, "alojamiento y desayuno"],
    [/\broom only\b|\bself[- ]catering\b/, "solo alojamiento"],
  ];
  for (const [patron, etiqueta] of enIngles) {
    if (patron.test(lower)) return etiqueta;
  }

  return boardAliases.find((alias) => lower.includes(stripAccents(alias))) ?? "";
}

function extractCategory(text: string) {
  const lower = text.toLowerCase();
  // "4 estrellas" / "de 4*" / "3-star" → "4*" (prioriza las estrellas sobre "hotel",
  // que si no se llevaba la categoría en todo correo en inglés).
  const stars = lower.match(/(\d)\s*[-–\s]?\s*(?:\*|estrellas?|stars?\b)/);
  if (stars) {
    return `${stars[1]}*`;
  }
  return categoryAliases.find((alias) => lower.includes(alias.toLowerCase())) ?? "";
}

export interface ExtractedClientInfo {
  email: string;
  firstName: string;
  lastName: string;
  /** El colegio, el club o la agencia. En el CRM de Oravia es la CUENTA. */
  centreName: string;
  opportunityName: string;
}

/** Cómo empieza el nombre de un centro. Se conserva tal cual para el CRM. */
const TIPOS_DE_CENTRO = [
  "IES",
  "CEIP",
  "CPI",
  "Instituto",
  "Institut",
  "Colegio",
  "Col·legi",
  "Collegi",
  "Escuela",
  "Escola",
  "Centre d'Estudis",
  "Centro de Estudios",
  "Fundació",
  "Fundacion",
  "Fundación",
  "Universidad",
  "Universitat",
  "Club",
  "Asociación",
  "Associació",
  "AMPA",
  "AFA",
  // Clubes deportivos (Oravia Sports, 27/10/2026): «got a new request from
  // FC Sins» se quedaba sin centro. Siglas habituales en España, Suiza,
  // Alemania y el Reino Unido.
  "FC",
  "CF",
  "CD",
  "UD",
  "SD",
  "CE",
  "UE",
  "AD",
  "SC",
  "SV",
  "TSV",
  "VfB",
  "VfL",
  "Football Club",
  "Futbol Club",
  "Fútbol Club",
  "Club Deportivo",
];

/**
 * El centro que escribe, sacado del propio mensaje.
 *
 * En el CRM de Oravia la cuenta es el centro —«CENTRE D'ESTUDIS JAUME BALMES»,
 * «ETAPSPORT»— y no la persona. Como la app no guardaba el centro, creaba la
 * cuenta con el nombre de quien escribía: en su CRM quedaron tres cuentas
 * llamadas «Marta Ferrer». Esto es lo que lo evita.
 *
 * Se corta en la preposición siguiente para no arrastrar la ciudad: de «del IES
 * Ramón y Cajal de Madrid» sale «IES Ramón y Cajal», no el centro con Madrid
 * pegado detrás.
 */
/**
 * Palabras que, en medio de una frase, ya no son parte del nombre del centro.
 *
 * «de» y «del» están aquí porque introducen la ciudad: de «IES Ramón y Cajal de
 * Madrid» queremos el centro, no el centro con Madrid pegado detrás.
 *
 * «y» e «i» NO están, y es a propósito: unen dos partes de un mismo nombre.
 * Cortando ahí, «IES Ramón y Cajal» se quedaba en «IES Ramón», y con ese nombre
 * se creaba la cuenta en el CRM.
 */
const CORTA_EL_NOMBRE = ["de", "del", "en", "desde", "para", "que", "con", "a"];

/** Conectores que unen dos partes del nombre: «Ramón y Cajal», «Sant Pere i Sant Pau». */
const UNE_EL_NOMBRE = ["y", "i", "&"];

export function extractCentreName(text: string): string {
  // El tipo se acepta en mayúscula o minúscula («del colegio Sagrado Corazón»),
  // pero SOLO en su primera letra. Un modificador `i` global haría que
  // `\p{Lu}` de abajo aceptara minúsculas, y entonces el nombre se comería la
  // frase entera: «Institut Vedruna Balaguer i volem».
  const tipos = TIPOS_DE_CENTRO.map((tipo) => {
    const escapado = tipo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const inicial = escapado[0];
    return `[${inicial.toUpperCase()}${inicial.toLowerCase()}]${escapado.slice(1)}`;
  }).join("|");

  const corte = CORTA_EL_NOMBRE.join("|");

  // Se evita `\b` alrededor del tipo: en JavaScript la frontera de palabra es
  // ASCII, y detrás de «Fundació» no hay ninguna, así que `\bFundació\b` no
  // casaba nunca. Con `\p{L}` y el modificador `u` sí.
  const une = UNE_EL_NOMBRE.map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");

  const patron = new RegExp(
    `(?<!\\p{L})(${tipos})(?!\\p{L})` +
      // Hasta seis palabras más. Cada una empieza por mayúscula, o es un
      // conector —«y», «i»— seguido de una que sí. Los puntos quedan fuera a
      // propósito: son el final de la frase, no del nombre.
      `((?:\\s+(?:(?:${une})\\s+)?(?!(?:${corte})(?!\\p{L}))\\p{Lu}[\\p{L}\\p{N}'’·-]*){0,6})`,
    "u",
  );

  const encontrado = text.match(patron);
  if (!encontrado) return "";

  const nombre = `${encontrado[1]}${encontrado[2] ?? ""}`.replace(/\s+/g, " ").trim();
  // Un tipo suelto («Colegio») no identifica a nadie.
  return nombre.split(/\s+/).length >= 2 ? nombre.replace(/[.,;:]+$/, "") : "";
}

/** Palabras que aparecen en una firma pero no son el nombre de nadie. */
const NO_ES_NOMBRE =
  /^(?:gracias|saludos|atentamente|cordialmente|colegio|instituto|escuela|departamento|secretar|direcci|ampa|tel|m[oó]vil|movil|www|http)/i;

/**
 * El nombre de quien firma, tomado de alrededor de la dirección de correo.
 *
 * Los patrones de presentación («soy X», «me llamo X») cubren un correo de
 * cada tres. El resto firma como se firma de verdad, con el nombre pegado a la
 * dirección: «Luis Peña, lpena@carmen.es» o el nombre en la línea de encima.
 * Sin esto el operador tenía que teclear el contacto a mano casi siempre.
 */
function nombreDeLaFirma(text: string): string {
  const lineas = text.split(/\r?\n/);
  const indice = lineas.findIndex((linea) => /[\w.+-]+@[\w-]+\.[\w.-]+/.test(linea));
  if (indice < 0) return "";

  const enLaMismaLinea = lineas[indice].split(/[\w.+-]+@[\w-]+\.[\w.-]+/)[0];
  // También la línea de DEBAJO: «correo@colegio.es / Luis Peña» es tan normal
  // como la firma encima (Anthony, 05/11/2026, contestando en el chat).
  const candidatos = [enLaMismaLinea, lineas[indice - 1] ?? "", lineas[indice + 1] ?? ""];

  for (const candidato of candidatos) {
    const limpio = candidato.replace(/[<(\[]/g, " ").replace(/[-–—,;:|]+\s*$/, "").trim();
    if (!limpio || NO_ES_NOMBRE.test(limpio)) continue;

    // Dos a cuatro palabras que empiezan por mayúscula: un nombre y sus
    // apellidos. Con una sola no se arriesga: «Gracias» también lo cumpliría.
    const nombre = limpio.match(
      /\b([A-ZÁÉÍÓÚÑ][a-záéíóúñ'’-]+(?:\s+(?:de|del|la|las|los)\s+)?(?:\s*[A-ZÁÉÍÓÚÑ][a-záéíóúñ'’-]+){1,3})\s*$/
    );
    if (nombre) return nombre[1].trim();
  }

  return "";
}

/**
 * Primer análisis del mensaje del cliente para AUTORRELLENAR los datos de contacto
 * en el paso 1. Heurístico (sin IA, instantáneo). Extrae lo que detecte; lo que no
 * aparezca queda vacío para que el usuario lo complete.
 */
/**
 * El nombre del viaje cuando alguien lo dice con su etiqueta: «nombre grupo: jose
 * luis capitan», «teams Name: Muothathal 2027», «nom del grup: …», «group name: …».
 *
 * Javier (04/12/2026) escribió en el chat «nombre grupo: jose luis capitan» y el
 * trato salió como «Salou 2027»; Ricard (07/12/2026) puso «teams Name: Muothathal
 * 2027» en el mensaje y el nombre se quedó en «2027». El nombre solo salía del
 * centro, y aquí no había centro. Lo dicho con etiqueta manda: es la forma más
 * explícita que hay de decirlo.
 *
 * Devuelve el nombre como lo escribe Oravia en su CRM: en mayúsculas y con el año
 * del viaje si no lo trae («JOSE LUIS CAPITAN 2027»).
 */
const ETIQUETA_DE_NOMBRE =
  /(?:^|\n)[ \t]*(?:[-•*][ \t]*)?(?:nombre\s+(?:del?\s+)?(?:grupo|viaje|equipo|oportunidad)|nom\s+(?:del?\s+)?(?:grup|viatge|equip)|teams?['’]?s?\s+name|group['’]?s?\s+name|trip\s+name|name\s+of\s+the\s+(?:team|group|trip)|nom\s+(?:de\s+l['’])?(?:equipe|groupe))[ \t]*[:=\-–][ \t]*([^\n]{2,80})/i;

export function nombreDelViajeEscrito(text: string, anio?: string | number | null): string {
  const encontrado = (text ?? "").match(ETIQUETA_DE_NOMBRE);
  if (!encontrado) return "";
  const nombre = encontrado[1]
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, " ")
    .replace(/[.,;:]+\s*$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
  if (!nombre || !/\p{L}/u.test(nombre)) return "";
  const a = anio ? String(anio) : "";
  return a && !/\b20\d{2}\b/.test(nombre) ? `${nombre} ${a}` : nombre;
}

/**
 * ¿Es un nombre que puso la app sola, y que por tanto se puede sustituir?
 * Vacío, solo el año, o «[Viaje …] [destino] año» («Salou 2027»). Uno escrito
 * a mano por quien cotiza no lo es, y no se toca.
 */
export function pareceNombreDeducido(nombre: string | null | undefined): boolean {
  const n = stripAccents((nombre ?? "").trim().toLowerCase());
  if (!n || /^\d{4}$/.test(n)) return true;
  const destinos = destinationCatalog.flatMap((d) => d.aliases.map((a) => stripAccents(a)));
  const destino = destinos.map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return new RegExp(
    `^(?:viaje(?:\\s+(?:fin de curso|de estudios?|cultural|escolar))?\\s*)?(?:(?:${destino})\\s*)?(?:20\\d{2})?$`,
  ).test(n);
}

export function extractClientInfo(text: string): ExtractedClientInfo {
  const email = (text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] ?? "").replace(/[.,;:]+$/, "");

  let firstName = "";
  let lastName = "";
  const nameMatch = text.match(
    /\b(?:[Ss]oy|[Mm]e llamo|[Mm]i nombre es|[Ll]e saluda|[Aa]tentamente,?)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ'’-]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ'’-]+){0,3})/,
  );
  const nombre = nameMatch ? nameMatch[1] : nombreDeLaFirma(text);
  if (nombre) {
    const parts = nombre.trim().split(/\s+/);
    firstName = parts[0] ?? "";
    lastName = parts.slice(1).join(" ");
  }

  const centreName = extractCentreName(text);

  // Si el destino no está en el catálogo se usa el que diga el correo: el
  // nombre de la oportunidad es para que una persona la reconozca en el CRM,
  // no para buscar inventario.
  const destination = findDestination(text)?.city ?? destinoFueraDeCatalogo(text);
  const year = text.match(/\b(20\d{2})\b/)?.[1] ?? "";

  // Dicho con su etiqueta («nombre grupo: …», «teams name: …»), manda sobre
  // cualquier nombre deducido.
  const escrito = nombreDelViajeEscrito(text, year);
  if (escrito) {
    return { email, firstName, lastName, centreName, opportunityName: escrito };
  }

  // El nombre de la oportunidad, como los nombra Oravia: CENTRO y año, en
  // mayúsculas. Los suyos son «JAUME BALMES 3er ESO 2027», «VEDRUNA BALAGUER
  // 2027», «FUNDACIÓ LLOR 2027». Antes salía «Viaje fin de curso Salou 2027»,
  // que describe el viaje pero no dice de quién es, y en una lista de doscientas
  // oportunidades eso no sirve para encontrarla.
  //
  // El curso («3er ESO») no se puede adivinar del mensaje, así que queda para
  // que lo añada quien cotiza. El campo es editable.
  if (centreName) {
    // Sin centro, nada: un nombre que es solo «2027» no dice qué grupo es y
    // no seguía al centro cuando se escribía después (Ruth, 19/10/2026).
    const opportunityName = centreName ? [centreName.toUpperCase(), year].filter(Boolean).join(" ").trim() : "";
    return { email, firstName, lastName, centreName, opportunityName };
  }

  // Sin centro, el respaldo de siempre: describir el viaje es mejor que nada.
  const lower = text.toLowerCase();
  let base = "";
  if (lower.includes("fin de curso")) base = "Viaje fin de curso";
  else if (lower.includes("viaje de estudios") || lower.includes("viaje de estudio")) base = "Viaje de estudios";
  else if (lower.includes("viaje cultural")) base = "Viaje cultural";
  else if (lower.includes("viaje escolar") || lower.includes("viaje")) base = "Viaje escolar";

  const opportunityName = [base, destination, year].filter(Boolean).join(" ").trim();

  return { email, firstName, lastName, centreName, opportunityName };
}

export interface DepartamentoSugerido {
  departamento: "GROUPS" | "SPORTS";
  /** Lo que lo delata, dicho como se lo diríamos a una persona. */
  motivo: string;
}

/**
 * ¿Es una solicitud de Grupos (colegios) o de Turismo Deportivo (clubes)?
 *
 * Hasta ahora lo decidía una persona en el último campo de «Lo que hemos
 * entendido», y para un administrador venía en «Sin elegir» (05/11/2026: un
 * correo de un club suizo —«FC Weinfelden», «24 pax», «Natural Grass», «MSH»—
 * seguía sin departamento). Importa: el departamento filtra las tarifas de hotel,
 * clasifica el trato en el CRM y elige desde qué buzón sale el correo.
 *
 * Solo sugiere cuando las señales son claras. Con señales de los dos lados, o
 * con ninguna, no dice nada: equivocarse en silencio es peor que preguntar.
 */
export function sugerirDepartamento(texto: string): DepartamentoSugerido | null {
  const t = texto ?? "";
  const deporte: [RegExp, string][] = [
    // Las siglas de club, en mayúscula y como palabra: «FC», no «fc» dentro de otra.
    [/(?<![\p{L}])(?:FC|CF|CD|UD|SD|SC|SV|TSV|VfB|VfL)(?![\p{L}])/u, "un club (FC, CF…)"],
    [/\bpax\b/i, "«pax»"],
    [/natural\s+grass|artificial\s+(?:grass|turf)|césped|cesped/i, "el tipo de césped"],
    [/\b(?:MSH|Mediterranean Sports Hub)\b/i, "MSH"],
    [/\b(?:football|soccer|fútbol|futbol|torneo|tournament|jugadores|players|coaches|entrenadores?)\b/i, "deporte"],
  ];
  const grupos: [RegExp, string][] = [
    [/\b(?:IES|CEIP|CPI|colegio|instituto|institut|escuela|escola|school|schule)\b/i, "un colegio o instituto"],
    [/\b(?:alumnos|alumnes|estudiantes|students|schüler)\b/i, "alumnos"],
    [/\bprofesores|profesors|teachers|lehrer\b/i, "profesores"],
    [/fin de curso|viaje de estudios|\bESO\b|bachillerato/i, "viaje de curso"],
  ];

  const señalesDeporte = deporte.filter(([re]) => re.test(t));
  const señalesGrupos = grupos.filter(([re]) => re.test(t));

  if (señalesDeporte.length >= 2 && señalesDeporte.length > señalesGrupos.length) {
    return { departamento: "SPORTS", motivo: señalesDeporte.map(([, m]) => m).slice(0, 3).join(", ") };
  }
  if (señalesGrupos.length >= 2 && señalesGrupos.length > señalesDeporte.length) {
    return { departamento: "GROUPS", motivo: señalesGrupos.map(([, m]) => m).slice(0, 3).join(", ") };
  }
  return null;
}

/**
 * ¿Es el texto SOLO un nombre y apellidos («Anthony Quinatoa», «Marta de la Fuente»)?
 *
 * Dos a cuatro palabras que empiezan por mayúscula, sin cifras ni signos, y que
 * no son un sitio del catálogo ni una despedida. Es deliberadamente estricto: se
 * usa para decidir que una respuesta suelta es el contacto, y equivocarse
 * convertiría «La Pineda» en una persona.
 */
export function parecenSoloNombreYApellidos(texto: string): boolean {
  const limpio = (texto ?? "").trim();
  if (limpio.length < 5 || limpio.length > 50 || /[\d@:;,.!?¿¡()/]/.test(limpio)) return false;
  if (NO_ES_NOMBRE.test(limpio) || findDestination(limpio)) return false;
  return /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ'’-]+(?:\s+(?:de|del|la|las|los|i|y)){0,2}(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ'’-]+){1,3}$/.test(
    limpio,
  );
}

/** Lo que del formulario de la solicitud se puede completar leyendo un mensaje. */
export interface DatosDeContacto {
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  centreName?: string | null;
  opportunityName?: string | null;
}

/**
 * Completa los datos de contacto con lo que diga un mensaje POSTERIOR al primero.
 *
 * Reunión con Oravia, 05/11/2026: «el extractor del chat no recoge el contacto
 * ni el email si no vienen en el primer mensaje». Lo que se escribe en el chat
 * mientras hay una pregunta abierta es una respuesta, y las respuestas solo se
 * leían para destino, fechas y alumnos. El correo y el nombre que llegaban en
 * ese segundo mensaje se perdían y el operador tenía que teclearlos.
 *
 * Solo rellena HUECOS: lo que ya hay —escrito a mano o leído del primer
 * mensaje— no se toca. El nombre y el apellido se completan juntos o ninguno,
 * para no mezclar un nombre tecleado con un apellido de la firma de otra persona.
 *
 * El nombre de la oportunidad solo se completa si el mensaje trae el centro. Sin
 * él, `extractClientInfo` cae en el respaldo «Viaje escolar Salou»: con una
 * respuesta corta como «Salou» eso dejaría el nombre de la oportunidad en
 * «Salou».
 *
 * Devuelve el MISMO objeto si no hay nada que completar, para no provocar un
 * pintado de más.
 */
export function completarDatosDeContacto<T extends DatosDeContacto>(
  actual: T,
  texto: string,
  opciones: { nombreSuelto?: boolean; anio?: string | number | null } = {},
): T {
  const leido = extractClientInfo(texto);
  const vacio = (valor?: string | null) => !valor || !valor.trim();
  const cambios: DatosDeContacto = {};

  // «nombre grupo: jose luis capitan» escrito en el chat (Javier, 04/12/2026):
  // es una orden explícita y manda sobre el nombre que hubiera, con el año del
  // viaje si no lo trae.
  const escrito = nombreDelViajeEscrito(texto, opciones.anio ?? texto.match(/\b(20\d{2})\b/)?.[1] ?? null);
  if (escrito && escrito !== (actual.opportunityName ?? "").trim()) {
    cambios.opportunityName = escrito;
  }

  if (vacio(actual.email) && leido.email) cambios.email = leido.email;
  if (vacio(actual.firstName) && vacio(actual.lastName) && leido.firstName) {
    cambios.firstName = leido.firstName;
    cambios.lastName = leido.lastName;
  } else if (
    // Alguien que contesta con solo su nombre («Anthony Quinatoa»): si la
    // respuesta no ha servido para nada más y ya hay un correo, es el contacto.
    opciones.nombreSuelto &&
    vacio(actual.firstName) &&
    vacio(actual.lastName) &&
    (!vacio(actual.email) || leido.email) &&
    parecenSoloNombreYApellidos(texto)
  ) {
    const partes = texto.trim().split(/\s+/);
    cambios.firstName = partes[0];
    cambios.lastName = partes.slice(1).join(" ");
  }
  if (vacio(actual.centreName) && leido.centreName) {
    cambios.centreName = leido.centreName;
    if (!cambios.opportunityName && vacio(actual.opportunityName) && leido.opportunityName) {
      cambios.opportunityName = leido.opportunityName;
    }
  }

  return Object.keys(cambios).length === 0 ? actual : { ...actual, ...cambios };
}

export interface RequestExtras {
  /** Presupuesto por alumno detectado (€), o null. */
  budgetPerStudent: number | null;
  /** Requisitos especiales a confirmar con el alojamiento. */
  specialRequirements: string[];
}

/**
 * Variables adicionales del mensaje útiles para decidir en el paso 3:
 * presupuesto por alumno y requisitos especiales (dietas, accesibilidad…).
 * Heurístico; no condiciona la búsqueda, solo informa al operador.
 */
export function extractRequestExtras(text: string): RequestExtras {
  const lower = stripAccents(text.toLowerCase());

  // Presupuesto por alumno: "350 € por alumno", "presupuesto de 350 €", "350€/pax".
  const perPax = lower.match(/(\d{2,4})\s*(?:€|eur(?:os)?)\s*(?:\/|por)\s*(?:alumno|persona|pax|estudiante|nino)/);
  const general = lower.match(/presupuesto[^.\n]*?(\d{2,4})\s*(?:€|eur(?:os)?)/);
  const m = perPax ?? general;
  const budgetPerStudent = m ? Number(m[1]) : null;

  const specialRequirements: string[] = [];
  const add = (re: RegExp, label: string) => {
    if (re.test(lower) && !specialRequirements.includes(label)) specialRequirements.push(label);
  };
  add(/alergi|sin gluten|sin lactosa|celiac|intoleran|vegetarian|vegan|halal|dieta/, "Alergias / dietas especiales");
  add(/movilidad reducida|accesibl|adaptad|silla de ruedas|discapacidad/, "Habitación adaptada / accesibilidad");
  add(/(habitacion|cuarto)[^.\n]*(cercan|junt|proxim)|profesor[^.\n]*(cercan|junt|proxim)/, "Habitaciones de profesores cercanas");
  add(/picnic|para llevar/, "Picnic / comida para llevar");
  add(/autobus|autocar|transporte|bus\b/, "Transporte / autocar");

  return { budgetPerStudent, specialRequirements };
}

/**
 * Los centros españoles se llaman de muchas formas y solo se miraba «colegio».
 * El propio correo de ejemplo de la demo, que empieza por «IES», se quedaba sin
 * tipo de grupo.
 */
function extractGroupType(text: string) {
  const lower = stripAccents(text.toLowerCase());

  if (/\buniversidad\b|\buniversitari|\buniversity\b|\bfacultad\b/.test(lower)) {
    return "Grupo universitario";
  }

  if (
    /\bcolegio\b|\binstituto\b|\bies\b|\bceip\b|\bcpi\b|\bescuela\b|\bescola\b|\bcentro educativo\b|\bschool\b|\bschule\b|\balumn|\bescolar/.test(
      lower
    )
  ) {
    return "Grupo escolar";
  }

  return "";
}

/** Fórmulas de cierre: lo que va detrás es la firma, no la petición. */
const CIERRES =
  /^\s*(?:un\s+)?(?:saludos?|cordiales\s+saludos|muchas\s+gracias|gracias|atentamente|atte\.?|un\s+abrazo|best\s+regards|kind\s+regards|regards|thanks|thank\s+you|sincerely)\b/i;

/**
 * Quita la firma del final del mensaje.
 *
 * Se corta en la fórmula de cierre y, si no hay ninguna, se descartan las
 * últimas líneas que solo son nombre y dirección de correo. Sin esto el texto
 * de requisitos acababa siendo la firma: la solicitud guardada de un correo
 * real decía «Marta Sanz, msanz@colegio. cat».
 */
function quitarFirma(text: string): string {
  const lineas = text.split(/\r?\n/);

  const cierre = lineas.findIndex((linea) => CIERRES.test(linea));
  const utiles = cierre >= 0 ? lineas.slice(0, cierre) : [...lineas];

  while (utiles.length > 0) {
    const ultima = utiles[utiles.length - 1].trim();
    // Una línea corta con un correo dentro es la firma, no un requisito.
    if (ultima === "" || (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(ultima) && ultima.length <= 90)) {
      utiles.pop();
      continue;
    }
    break;
  }

  return utiles.join("\n").trim();
}

/** Saludos de apertura: no son parte de la petición. */
const SALUDOS =
  /^\s*(?:hola|buenas|buenos\s+d[ií]as|buenas\s+tardes|estimad[oa]s?|estimad[oa]s?\s+se[ñn]ores|apreciad[oa]s?|hello|hi|dear\s+\w+|good\s+morning)\b/i;

/**
 * El resto del mensaje, que es lo que el operador tiene que leer con sus ojos.
 *
 * Antes era «todas las frases menos la primera», partiendo por cualquier punto.
 * Eso metía la firma dentro y rompía las direcciones de correo por su punto
 * («colegio. cat»). Ahora se quita la firma, se parte solo donde una frase
 * termina de verdad —punto y mayúscula— y se descarta la primera únicamente si
 * es un saludo.
 */
function extractRequirements(text: string) {
  const cuerpo = quitarFirma(text);
  if (!cuerpo) return "";

  const frases = cuerpo
    .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/)
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  if (frases.length === 0) return "";

  const sinSaludo = SALUDOS.test(frases[0]) ? frases.slice(1) : frases;
  return sinSaludo.join(" ").trim();
}

/**
 * El sitio al que dicen que quieren ir, aunque no lo operemos.
 *
 * El catálogo de destinos son nueve ciudades escritas a mano. Si un colegio
 * pide Benidorm, el destino se quedaba vacío y el aviso decía «no se detectó un
 * destino», que es falso y no ayuda: el destino está en el correo, lo que pasa
 * es que no está en la lista. Nombrarlo convierte el aviso en una decisión.
 */
function destinoFueraDeCatalogo(text: string): string {
  const match = text.match(
    /\b(?:a|hacia|hasta|destino:?|trip to|travel to)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ'’-]+(?:\s+(?:de|del|la|las|los)\s+[A-ZÁÉÍÓÚÑa-záéíóúñ'’-]+)?)/
  );
  return match ? match[1].trim() : "";
}

function buildMissingFields(normalized: NormalizedRequestDraft, rawText = ""): MissingField[] {
  const missing: MissingField[] = [];

  const add = (field: string, label: string, reason: string, severity: "critical" | "warning") => {
    missing.push({ field, label, reason, severity });
  };

  if (!normalized.destinationText) {
    const mencionado = destinoFueraDeCatalogo(rawText);
    add(
      "destinationText",
      "Destino",
      mencionado
        ? `Se pide «${mencionado}», que no está entre los destinos que operamos. Confírmalo o cámbialo.`
        : "No se detectó un destino de forma fiable.",
      "critical",
    );
  }

  if (!normalized.dateFrom) {
    add("dateFrom", "Fecha inicio", "Falta la fecha de inicio del viaje.", "critical");
  }

  if (!normalized.dateTo) {
    add("dateTo", "Fecha fin", "Falta la fecha de fin del viaje.", "critical");
  }

  if (normalized.participants === null) {
    add("participants", "Participantes", "No se pudo identificar el número de participantes.", "critical");
  }

  if (normalized.teachers === null) {
    add("teachers", "Profesores", "No se pudo identificar el número de profesores o acompañantes.", "critical");
  }

  if (!normalized.ageRangeText && !normalized.averageAgeText) {
    // Aviso, no bloqueo: muchas veces el colegio pide precio antes de tener
    // cerrado qué curso viaja. Sin edad se puede cotizar igual, solo que las
    // actividades salen todas y hay que descartar a mano.
    add(
      "ageRangeText",
      "Edad o rango de edad",
      "Sin edad no se pueden descartar las actividades que no correspondan.",
      "warning",
    );
  }

  if (!normalized.regimeRequested) {
    add("regimeRequested", "Régimen solicitado", "No se detectó el régimen solicitado.", "warning");
  }

  if (!normalized.categoryRequested) {
    add("categoryRequested", "Categoría solicitada", "No se detectó la categoría preferida.", "warning");
  }

  return missing;
}

function buildWarnings(normalized: NormalizedRequestDraft): WarningItem[] {
  const warnings: WarningItem[] = [];
  const parsedDates = normalized.dateFrom && normalized.dateTo;

  if (!normalized.language) {
    warnings.push({
      code: "language_unknown",
      message: "No se pudo identificar el idioma del mensaje con suficiente confianza."
    });
  }

  if (parsedDates) {
    const start = new Date(normalized.dateFrom);
    const end = new Date(normalized.dateTo);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      warnings.push({
        code: "date_parse_warning",
        message: "Se detectaron fechas, pero conviene revisarlas manualmente."
      });
    } else if (end <= start) {
      warnings.push({
        code: "date_order_warning",
        message: "La fecha fin no es posterior a la fecha inicio."
      });
    }
  }

  return warnings;
}

/**
 * Lee el mensaje del cliente y saca lo que se entiende, SIN exigir datos de
 * contacto. Entender la petición y saber a quién responder son dos cosas
 * distintas: el correo hace falta para enviar la propuesta, no para leer un
 * texto. El lienzo usa esta función; el asistente antiguo sigue validando el
 * alta completa con `parseTripRequest`.
 */
export const readTripMessage = (
  rawTripRequestText: string,
  hoy: Date = new Date(),
): ParseTripRequestResult => {
  const normalized = emptyDraft();
  const destination = findDestination(rawTripRequestText);
  const dates = extractDates(rawTripRequestText, hoy);
  const ages = extractAgeInfo(rawTripRequestText);

  normalized.language = detectLanguage(rawTripRequestText);
  normalized.destinationText = destination?.city ?? "";
  normalized.destinationCountry = destination?.country ?? "";
  normalized.dateFrom = dates.dateFrom;
  normalized.dateTo = dates.dateTo;
  normalized.participants = extractParticipants(rawTripRequestText);
  normalized.teachers = extractTeachers(rawTripRequestText);
  normalized.ageRangeText = ages.ageRangeText;
  normalized.averageAgeText = ages.averageAgeText;
  normalized.groupType = extractGroupType(rawTripRequestText);
  normalized.regimeRequested = extractBoardType(rawTripRequestText);
  normalized.categoryRequested = extractCategory(rawTripRequestText);
  normalized.requirementsText = extractRequirements(rawTripRequestText);

  return resultadoDeUnaLectura(normalized, rawTripRequestText);
};

/**
 * Lo que falta y los avisos de una petición YA entendida.
 *
 * Sale de `readTripMessage` para poder aplicarlo también a una petición fundida
 * de varios mensajes y respuestas del chat (`lecturaDeLaSolicitud`): si los
 * huecos se calcularan sobre una lectura y se mostrara otra, la pantalla
 * pediría datos que ya están.
 */
export function resultadoDeUnaLectura(
  normalized: NormalizedRequestDraft,
  rawTripRequestText: string,
): ParseTripRequestResult {
  const missingFields = buildMissingFields(normalized, rawTripRequestText);
  const warnings = buildWarnings(normalized);

  return {
    normalized,
    missingFields,
    warnings,
    requestStatus: missingFields.some((item) => item.severity === "critical")
      ? "PARSED_WITH_GAPS"
      : "READY_FOR_SEARCH"
  };
}

export const parseTripRequest = (input: ParseTripRequestInput): ParseTripRequestResult => {
  intakeSchema.parse(input);
  return readTripMessage(input.rawTripRequestText);
};

export const validateTripRequest = (
  input: ValidateTripRequestInput
): ValidateTripRequestResult => {
  const issues: ValidateTripRequestResult["issues"] = [];
  const emailResult = z.string().email("El email no es válido.").safeParse(input.email);

  if (!emailResult.success) {
    issues.push({
      field: "email",
      label: "Email",
      message: "Introduce un email válido antes de continuar.",
      severity: "error"
    });
  }

  if (!input.clientType) {
    issues.push({
      field: "clientType",
      label: "Tipo de cliente",
      message: "Selecciona si el cliente es nuevo o existente.",
      severity: "error"
    });
  }

  if (input.clientType === "new") {
    if (!input.firstName.trim()) {
      issues.push({
        field: "firstName",
        label: "Nombre",
        message: "El nombre es obligatorio para clientes nuevos.",
        severity: "error"
      });
    }

    if (!input.lastName.trim()) {
      issues.push({
        field: "lastName",
        label: "Apellidos",
        message: "Los apellidos son obligatorios para clientes nuevos.",
        severity: "error"
      });
    }
  }

  if (!input.normalized.destinationText.trim()) {
    issues.push({
      field: "destinationText",
      label: "Destino",
      message: "El destino es obligatorio para buscar inventario.",
      severity: "error"
    });
  }

  if (!input.normalized.dateFrom.trim()) {
    issues.push({
      field: "dateFrom",
      label: "Fecha inicio",
      message: "La fecha de inicio es obligatoria.",
      severity: "error"
    });
  }

  if (!input.normalized.dateTo.trim()) {
    issues.push({
      field: "dateTo",
      label: "Fecha fin",
      message: "La fecha de fin es obligatoria.",
      severity: "error"
    });
  }

  if (input.normalized.participants === null || input.normalized.participants <= 0) {
    issues.push({
      field: "participants",
      label: "Participantes",
      message: "Indica el número de participantes.",
      severity: "error"
    });
  }

  if (input.normalized.teachers === null || input.normalized.teachers < 0) {
    issues.push({
      field: "teachers",
      label: "Profesores",
      message: "Indica el número de profesores o acompañantes.",
      severity: "error"
    });
  }

  // La edad NO impide enviar una propuesta. Este mensaje en rojo, con
  // `severity: "error"`, era lo que dejaba la solicitud parada por un dato que
  // el colegio muchas veces todavía no tiene decidido.
  if (!input.normalized.ageRangeText.trim() && !input.normalized.averageAgeText.trim()) {
    issues.push({
      field: "ageRangeText",
      label: "Edad o rango de edad",
      message: "Sin edad, las actividades salen todas: revisa que encajen antes de enviar.",
      severity: "warning"
    });
  }

  if (input.normalized.dateFrom && input.normalized.dateTo) {
    const start = new Date(input.normalized.dateFrom);
    const end = new Date(input.normalized.dateTo);

    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end <= start) {
      issues.push({
        field: "dateTo",
        label: "Fechas",
        message: "La fecha fin debe ser posterior a la fecha inicio.",
        severity: "error"
      });
    }
  }

  const criticalMissingFields = issues
    .filter((issue) => issue.severity === "error")
    .map((issue) => issue.field);

  return {
    isValid: criticalMissingFields.length === 0,
    issues,
    criticalMissingFields
  };
};

export const upsertClientFromRequest = (input: ParseTripRequestInput): Promise<Client> => {
  return upsertClientApi({
    email: input.email,
    firstName: input.firstName,
    lastName: input.lastName,
    clientType: input.clientType,
    centreName: input.centreName ?? null,
  });
};

/**
 * Guarda la solicitud. Con `existingId` la actualiza en vez de crear otra: es lo
 * que hace que reintentar el cierre del lienzo no deje solicitudes (ni tratos)
 * duplicados.
 */
/**
 * El cuerpo con el que se guarda una solicitud.
 *
 * `normalized` es la petición TAL Y COMO ESTÁ AHORA, no la primera lectura del
 * mensaje. Es la corrección de un fallo que se llevaba por delante todo lo que
 * se hubiera arreglado a mano o contestado en el chat: se guardaba
 * `parseResult.normalized`, que es lo que se entendió la primera vez y ya no
 * se vuelve a tocar.
 *
 * Se veía en el documento. En una petición cuyo correo no decía cuántos
 * alumnos eran —se contestó «48» en el chat— el PDF salía con «para 0 alumnos»
 * y el resumen del viaje no sumaba ninguna actividad, porque las actividades se
 * multiplican por el número de personas y ese número era cero.
 */
export function payloadDeLaSolicitud(
  clientId: string,
  source: ParseTripRequestInput,
  parseResult: ParseTripRequestResult,
  normalized: NormalizedRequestDraft,
  existingId?: string | null,
  department?: "GROUPS" | "SPORTS" | null,
  rehaceEntrega?: string | null,
) {
  return {
    id: existingId ?? null,
    // Rehacer una propuesta enviada sigue la misma solicitud (26/10/2026).
    rehaceEntrega: rehaceEntrega ?? null,
    clientId,
    // De aquí salen el campo «Departamento» del trato y el buzón desde el que
    // se envía. Sin esto el servidor caía al del usuario, y un ADMIN no tiene:
    // el trato se quedaba sin clasificar y el correo salía igual por Grupos.
    department: department ?? null,
    centreName: source.centreName ?? null,
    opportunityName: source.opportunityName ?? null,
    originalMessage: source.rawTripRequestText,
    requestStatus: parseResult.requestStatus,
    ...normalized,
  };
}

export const saveNormalizedTripRequest = (
  clientId: string,
  source: ParseTripRequestInput,
  parseResult: ParseTripRequestResult,
  normalized: NormalizedRequestDraft,
  existingId?: string | null,
  department?: "GROUPS" | "SPORTS" | null,
  rehaceEntrega?: string | null,
): Promise<TripRequest> => {
  return saveTripRequestApi(
    payloadDeLaSolicitud(clientId, source, parseResult, normalized, existingId, department, rehaceEntrega),
  );
};

/**
 * Oportunidades candidatas basadas en datos REALES: las solicitudes previas del
 * mismo cliente en la BD. Si no hay ninguna, se recomienda crear una nueva.
 */
export const findCandidateOpportunities = async (
  client: Client,
  request: NormalizedRequestDraft
): Promise<FindCandidateOpportunitiesResult> => {
  let priorRequests: {
    id: string;
    opportunityName: string | null;
    destinationText: string | null;
    createdAt: string;
  }[] = [];

  try {
    priorRequests = (await getClientTripRequestsApi(client.id)).requests;
  } catch {
    // Si falla la consulta, se trata como cliente sin historial (crear nueva).
  }

  if (priorRequests.length === 0) {
    return {
      recommendation: "create_new",
      opportunities: [],
      rationale: "El cliente no tiene solicitudes previas: se crea una oportunidad nueva.",
    };
  }

  const opportunities = priorRequests.slice(0, 5).map((prior) => {
    const sameDestination =
      !!prior.destinationText &&
      !!request.destinationText &&
      prior.destinationText.toLowerCase() === request.destinationText.toLowerCase();
    return {
      id: prior.id,
      name: prior.opportunityName || `Solicitud previa ${prior.destinationText ?? ""}`.trim(),
      reason: sameDestination
        ? `Solicitud previa del mismo cliente al mismo destino (${prior.destinationText}).`
        : "Solicitud previa del mismo cliente.",
      score: sameDestination ? 80 : 50,
      status: "open" as const,
    };
  });

  return {
    recommendation: "ask_user",
    opportunities,
    rationale:
      "El cliente tiene solicitudes previas. Confirma si actualizar una oportunidad existente o crear una nueva.",
  };
};

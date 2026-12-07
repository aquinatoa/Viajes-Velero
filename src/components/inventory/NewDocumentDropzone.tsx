import { useEffect, useMemo, useRef, useState } from "react";
import type {
  ClientSegment,
  InventoryTargetType,
  RateKind,
  TariffDepartment,
} from "../../domain/documentImportTypes";
import { DEFAULT_MARGIN_PERCENT } from "../../domain/documentImportTypes";
import { pareceElMismo } from "../../domain/clientesEspeciales";
import {
  analyzeInventoryDocumentApi,
  crearClienteEspecialApi,
  createInventoryDocumentApi,
  detectarClienteEspecialApi,
  esperarLecturaDeDocumento,
  meApi,
  createInventoryDocumentStagingApi,
  uploadInventoryDocumentFileApi,
} from "../../services/apiClient";
import { getErrorMessage } from "./inventoryFormatting";
import { recargarClientesEspeciales, useClientesEspeciales } from "../useClientesEspeciales";

/** El valor del desplegable para dar de alta un cliente que aún no existe. */
const NUEVO = "__nuevo__";

/**
 * Alta de un documento de tarifas: el archivo primero.
 *
 * El orden anterior era al revés —rellenar una ficha de siete campos, guardar,
 * y solo entonces subir el PDF y acertar con tres botones en el orden correcto—.
 * Aquí sueltas el archivo, la aplicación deduce lo que puede de su nombre, y
 * solo pregunta lo que de verdad no puede saber: si los precios son de compra o
 * de venta. Un botón hace el resto de la cadena.
 */

const PASOS = [
  { key: "creando", label: "Registrando el documento" },
  { key: "subiendo", label: "Subiendo el archivo" },
  { key: "texto", label: "Sacando el texto" },
  { key: "revision", label: "Entendiendo las tarifas y preparando la revisión" },
] as const;

type PasoKey = (typeof PASOS)[number]["key"];

/** Ejemplo con el que se enseña la consecuencia de elegir compra o venta. */
const COSTE_EJEMPLO = 65;

/**
 * Saca del nombre del archivo lo que se pueda: la temporada y un nombre legible.
 * No adivina precios ni tipos de tarifa — eso lo decide siempre una persona.
 */
function deducirDelNombre(fileName: string) {
  const sinExtension = fileName.replace(/\.[a-z0-9]+$/i, "");

  // Temporada: un año de 4 cifras entre 2020 y 2039 en cualquier parte del nombre.
  const año = sinExtension.match(/\b(20[2-3]\d)\b/);

  // Nombre legible: se quitan separadores, el año y el ruido típico de descarga.
  const nombre = sinExtension
    .replace(/[_\-]+/g, " ")
    .replace(/\b20[2-3]\d\b/g, "")
    .replace(/\[\d+\]|\(\d+\)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  // Departamento: solo cuando el nombre lo dice sin duda. Si no, los dos, y
  // quien sube lo cambia con un clic.
  const departamento: TariffDepartment | "" = /futbol|fútbol|sport|deportiv/i.test(sinExtension)
    ? "SPORTS"
    : "";

  return {
    año: año ? Number(año[1]) : null,
    nombre: nombre.length > 2 ? nombre : sinExtension,
    departamento,
  };
}

function formatearEuros(valor: number) {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(valor);
}

interface Props {
  /** Se llama al terminar, para refrescar la lista. */
  onDone: (documentId: string) => void | Promise<void>;
  onCancel: () => void;
}

export function NewDocumentDropzone({ onDone, onCancel }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [arrastrando, setArrastrando] = useState(false);

  const [nombre, setNombre] = useState("");
  const [ubicacion, setUbicacion] = useState("");
  const [año, setAño] = useState<number | null>(null);
  const [tipo, setTipo] = useState<InventoryTargetType>("ACCOMMODATION");

  const [rateKind, setRateKind] = useState<RateKind>("PURCHASE");
  const [margen, setMargen] = useState<number>(DEFAULT_MARGIN_PERCENT);
  const [cliente, setCliente] = useState<ClientSegment>("GENERIC");
  // Anthony, 19/10/2026: «cualquier cliente, cliente especial, y pedir los
  // datos del cliente especial o tomarlos del documento». Antes había un botón
  // por cliente fijo en el código.
  const clientesEspeciales = useClientesEspeciales();
  const [esEspecial, setEsEspecial] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoDetalle, setNuevoDetalle] = useState("");
  const [nuevoPorcentaje, setNuevoPorcentaje] = useState("");
  const [leyendoCliente, setLeyendoCliente] = useState(false);
  const [lecturaCliente, setLecturaCliente] = useState<string | null>(null);
  // Javier, 08/10/2026: el mismo hotel vale distinto para Grupos y para
  // Turismo Deportivo. "" = vale para los dos.
  const [departamento, setDepartamento] = useState<TariffDepartment | "">("");
  // Por defecto, el de quien sube: lo que sube Ricard es de Sports y lo que sube
  // Ruth, de Grupos (Ricard, 07/12/2026). Así las actividades y extras de uno no
  // salen al otro. Quien no tiene departamento (administración) elige.
  const departamentoDeQuienSube = useRef<TariffDepartment | "">("");
  useEffect(() => {
    let vivo = true;
    meApi()
      .then(({ user }) => {
        if (vivo && user.department) departamentoDeQuienSube.current = user.department as TariffDepartment;
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  const [paso, setPaso] = useState<PasoKey | null>(null);
  const [segundosLeyendo, setSegundosLeyendo] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const trabajando = paso !== null;

  function aceptarArchivo(elegido: File | undefined) {
    if (!elegido) return;
    const deducido = deducirDelNombre(elegido.name);
    setFile(elegido);
    setNombre(deducido.nombre);
    setAño(deducido.año);
    setDepartamento(deducido.departamento || departamentoDeQuienSube.current);
    setError(null);
  }

  function quitarArchivo() {
    setFile(null);
    setNombre("");
    setAño(null);
    setDepartamento("");
    setUbicacion("");
    if (inputRef.current) inputRef.current.value = "";
  }

  // Consecuencia de la elección. En un documento de compra hay una cuenta que
  // enseñar; en uno de venta no la hay, y decir "65 € se guardará como 65 €" es
  // una perogrullada. Ahí lo que importa es a quién se le ofrecerá el precio.
  const ejemplo = useMemo(() => {
    if (rateKind === "PURCHASE") {
      const venta = Math.round(COSTE_EJEMPLO * (1 + margen / 100) * 100) / 100;
      return `Un coste de ${formatearEuros(COSTE_EJEMPLO)} entrará al catálogo como ${formatearEuros(
        venta,
      )} de venta. El comercial podrá ajustarlo en cada presupuesto.`;
    }
    if (esEspecial) {
      const especial =
        cliente === NUEVO ? nuevoNombre.trim() : clientesEspeciales.find((c) => c.codigo === cliente)?.nombre ?? "";
      return especial
        ? `Los precios entran tal cual, sin margen. Y solo se ofrecerán a ${especial}: no aparecerán al cotizar para ningún otro cliente.`
        : "Los precios entran tal cual, sin margen. Elige para qué cliente especial son, o sácalo del documento.";
    }
    return "Los precios entran tal cual, sin margen. Se ofrecerán al cotizar para colegios, clubes y agencias.";
  }, [rateKind, margen, cliente, esEspecial, nuevoNombre, clientesEspeciales]);

  // Javier, 19/10/2026: «indica aquí que el importe lo coge del Excel». Y su
  // duda: en uno de venta, ¿hay que poner también el coste? No hace falta, pero
  // si viene, se guarda: es lo que dice el margen en el CRM.
  const notaDeVenta =
    "El precio de venta se toma de la columna de venta del documento. Si trae también el coste (compra, «Cost», neto), se guarda como coste para saber el margen; si no, no pasa nada.";

  // Con «cliente especial» hay que saber cuál: uno que exista o el nombre del nuevo.
  const clienteListo =
    rateKind !== "SALE" ||
    !esEspecial ||
    (cliente === NUEVO ? nuevoNombre.trim().length > 0 : clientesEspeciales.some((c) => c.codigo === cliente));
  const puedeEnviar = Boolean(file) && nombre.trim().length > 0 && !trabajando && clienteListo;

  function elegirTipoDeCliente(especial: boolean) {
    setEsEspecial(especial);
    setLecturaCliente(null);
    setCliente(especial ? "" : "GENERIC");
  }

  /** Lee el documento elegido y dice para qué cliente es. */
  async function sacarClienteDelDocumento() {
    if (!file) return;
    setLeyendoCliente(true);
    setLecturaCliente(null);
    setError(null);
    try {
      const r = await detectarClienteEspecialApi(file);
      const existente =
        r.existente ?? (r.nombre ? clientesEspeciales.find((c) => pareceElMismo(c, r.nombre)) ?? null : null);
      const cita = r.cita ? ` Sale de: «${r.cita}».` : "";
      const aviso = r.aviso ? ` Ojo: ${r.aviso}` : "";
      if (existente) {
        setCliente(existente.codigo);
        setLecturaCliente(`El documento es para ${existente.nombre}, que ya está dado de alta.${cita}${aviso}`);
      } else if (r.nombre) {
        setCliente(NUEVO);
        setNuevoNombre(r.nombre);
        setNuevoDetalle(r.detalle);
        setLecturaCliente(`El documento es para «${r.nombre}», que aún no está: revisa sus datos abajo.${cita}${aviso}`);
      } else {
        setLecturaCliente(`El documento no dice para qué cliente es: elígelo o escribe sus datos.${aviso}`);
      }
    } catch (caught) {
      setLecturaCliente(getErrorMessage(caught, "No se pudo leer el cliente del documento. Escríbelo a mano."));
    } finally {
      setLeyendoCliente(false);
    }
  }

  async function handleSubmit() {
    if (!file || !nombre.trim()) return;
    setError(null);

    try {
      setPaso("creando");
      // Un cliente especial nuevo se da de alta antes que su documento: sus
      // tarifas llevan su código. Si ya existía uno con ese nombre, se usa ese.
      let segmento = cliente;
      if (rateKind === "SALE" && esEspecial && cliente === NUEVO) {
        const porcentaje = nuevoPorcentaje.trim() ? Number(nuevoPorcentaje.replace(",", ".")) : null;
        const alta = await crearClienteEspecialApi({
          nombre: nuevoNombre.trim(),
          detalle: nuevoDetalle.trim(),
          porcentajeSobrePvp: porcentaje !== null && Number.isFinite(porcentaje) ? porcentaje : null,
        });
        segmento = alta.cliente.codigo;
        setCliente(segmento);
        await recargarClientesEspeciales();
      }
      const documento = await createInventoryDocumentApi({
        targetType: tipo,
        controlName: nombre.trim(),
        controlLocation: ubicacion.trim() || undefined,
        controlYear: año,
        rateKind,
        marginPercent: rateKind === "PURCHASE" ? margen : null,
        clientSegment: rateKind === "SALE" ? (esEspecial ? segmento : "GENERIC") : null,
        department: departamento || null,
      });

      setPaso("subiendo");
      await uploadInventoryDocumentFileApi(documento.id, file);

      setPaso("texto");
      await analyzeInventoryDocumentApi(documento.id);

      // Una sola lectura con IA. Antes se llamaba también a `ai-analyze`, que
      // hace exactamente el mismo análisis y no guarda nada: solo deja una nota
      // de que se ejecutó. Cada lectura de un documento de tarifas son varios
      // minutos y decenas de miles de tokens, así que hacerla dos veces
      // duplicaba la espera y la factura para no obtener nada.
      setPaso("revision");
      await createInventoryDocumentStagingApi(documento.id);

      // La lectura sigue en el servidor: aquí solo se espera preguntando. Son
      // varios minutos y ninguna petición HTTP aguanta abierta tanto rato.
      await esperarLecturaDeDocumento(documento.id, setSegundosLeyendo);

      await onDone(documento.id);
    } catch (caught) {
      setError(
        getErrorMessage(
          caught,
          "No se pudo completar el alta. El documento puede haber quedado a medias: búscalo en la lista.",
        ),
      );
    } finally {
      setPaso(null);
    }
  }

  const pasoActual = PASOS.findIndex((p) => p.key === paso);

  return (
    <section className="alta" aria-label="Subir tarifas">
      {/* ---------- 1 · el archivo ---------- */}
      {!file ? (
        <div
          className={`alta__drop${arrastrando ? " is-over" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setArrastrando(true);
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(event) => {
            event.preventDefault();
            setArrastrando(false);
            aceptarArchivo(event.dataTransfer.files?.[0]);
          }}
        >
          <span className="alta__drop-ico" aria-hidden="true">
            <svg viewBox="0 0 48 48" width="44" height="44" fill="none" aria-hidden="true">
              <path
                d="M14 40a8 8 0 0 1-.6-16A12 12 0 0 1 36 21.5a7.5 7.5 0 0 1-.5 18.5H14Z"
                fill="currentColor"
                opacity=".16"
              />
              <path
                d="M24 33V17m0 0-6 6m6-6 6 6"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <p className="alta__drop-title">Suelta aquí el PDF de tarifas</p>
          <p className="alta__drop-sub">o elígelo de tu ordenador · PDF y Excel, hasta 25 MB</p>
          <button type="button" className="alta__drop-btn" onClick={() => inputRef.current?.click()}>
            Elegir archivo
          </button>
          <input
            ref={inputRef}
            type="file"
            className="alta__file"
            accept=".pdf,.xls,.xlsx,.xlsm,.csv,.txt,.md,image/*"
            onChange={(event) => aceptarArchivo(event.target.files?.[0])}
          />
        </div>
      ) : (
        <>
          <div className="alta__file-card">
            <span className="alta__file-ico" aria-hidden="true">
              {file.name.toLowerCase().endsWith(".pdf") ? "PDF" : "DOC"}
            </span>
            <span className="alta__file-txt">
              <b>{file.name}</b>
              <small>{Math.max(1, Math.round(file.size / 1024))} KB</small>
            </span>
            <button
              type="button"
              className="alta__file-x"
              disabled={trabajando}
              onClick={quitarArchivo}
            >
              Cambiar
            </button>
          </div>

          {/* ---------- 2 · lo que se ha deducido ---------- */}
          <div className="alta__auto">
            <span className="alta__auto-tag">Sacado del nombre del archivo</span>
            <div className="alta__auto-fields">
              <label>
                <span>Nombre</span>
                <input
                  value={nombre}
                  disabled={trabajando}
                  onChange={(event) => setNombre(event.target.value)}
                />
              </label>
              <label>
                <span>Temporada</span>
                <input
                  type="number"
                  value={año ?? ""}
                  disabled={trabajando}
                  placeholder="2027"
                  onChange={(event) =>
                    setAño(event.target.value ? Number(event.target.value) : null)
                  }
                />
              </label>
              <label>
                <span>Dónde está</span>
                <input
                  value={ubicacion}
                  disabled={trabajando}
                  placeholder="Salou, Cambrils…"
                  onChange={(event) => setUbicacion(event.target.value)}
                />
              </label>
              <label>
                <span>Qué es</span>
                <select
                  value={tipo}
                  disabled={trabajando}
                  onChange={(event) => setTipo(event.target.value as InventoryTargetType)}
                >
                  <option value="ACCOMMODATION">Alojamiento</option>
                  <option value="ACTIVITY">Actividad</option>
                  <option value="MIXED">Las dos cosas</option>
                </select>
              </label>
            </div>
          </div>

          {/* ---------- 3 · la única pregunta que importa ---------- */}
          <div className="alta__ask">
            <h4>¿Qué precios trae este documento?</h4>
            <div className="alta__cards" role="radiogroup" aria-label="Qué precios trae">
              <button
                type="button"
                role="radio"
                aria-checked={rateKind === "PURCHASE"}
                className={`alta__card${rateKind === "PURCHASE" ? " on" : ""}`}
                disabled={trabajando}
                onClick={() => setRateKind("PURCHASE")}
              >
                <span className="alta__card-k">De compra</span>
                <span className="alta__card-d">
                  Lo que os cuesta a vosotros. La aplicación le añadirá vuestro margen.
                </span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={rateKind === "SALE"}
                className={`alta__card${rateKind === "SALE" ? " on" : ""}`}
                disabled={trabajando}
                onClick={() => setRateKind("SALE")}
              >
                <span className="alta__card-k">De venta</span>
                <span className="alta__card-d">
                  Lo que cobráis al cliente. El importe se toma del documento tal cual, sin margen.
                </span>
              </button>
            </div>

            {rateKind === "PURCHASE" ? (
              <div className="alta__sub">
                <span className="alta__sub-q">¿Qué margen le aplicamos?</span>
                <div className="alta__chips">
                  {[8, 12].map((valor) => (
                    <button
                      key={valor}
                      type="button"
                      className={`alta__chip${margen === valor ? " on" : ""}`}
                      disabled={trabajando}
                      onClick={() => setMargen(valor)}
                    >
                      {valor}&nbsp;%
                      <em>{valor === 8 ? "el habitual" : "Deportivo"}</em>
                    </button>
                  ))}
                  <label className="alta__chip alta__chip--free">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={margen === 8 || margen === 12 ? "" : margen}
                      disabled={trabajando}
                      placeholder="Otro"
                      onChange={(event) =>
                        setMargen(event.target.value ? Number(event.target.value) : 0)
                      }
                    />
                    <span>%</span>
                  </label>
                </div>
              </div>
            ) : (
              <div className="alta__sub">
                <span className="alta__sub-q">¿Para qué cliente es esta tarifa?</span>
                <div className="alta__chips">
                  <button
                    type="button"
                    className={`alta__chip${!esEspecial ? " on" : ""}`}
                    disabled={trabajando}
                    onClick={() => elegirTipoDeCliente(false)}
                  >
                    Cualquier cliente
                    <em>colegios, clubes, agencias</em>
                  </button>
                  <button
                    type="button"
                    className={`alta__chip${esEspecial ? " on" : ""}`}
                    disabled={trabajando}
                    onClick={() => elegirTipoDeCliente(true)}
                  >
                    Cliente especial
                    <em>con precio propio pactado</em>
                  </button>
                </div>

                {esEspecial ? (
                  <div className="alta__especial">
                    <div className="alta__auto-fields">
                      <label>
                        ¿Qué cliente?
                        <select value={cliente} disabled={trabajando} onChange={(e) => setCliente(e.target.value)}>
                          <option value="">Elige…</option>
                          {clientesEspeciales.map((c) => (
                            <option key={c.codigo} value={c.codigo}>
                              {c.nombre}
                              {c.detalle ? ` · ${c.detalle}` : ""}
                            </option>
                          ))}
                          <option value={NUEVO}>＋ Uno nuevo…</option>
                        </select>
                      </label>
                    </div>
                    <button
                      type="button"
                      className="alta__leer"
                      disabled={trabajando || leyendoCliente || !file}
                      onClick={() => void sacarClienteDelDocumento()}
                    >
                      {leyendoCliente ? "Leyendo el documento…" : "Sacarlo del documento"}
                    </button>
                    {lecturaCliente ? <p className="alta__leido">{lecturaCliente}</p> : null}

                    {cliente === NUEVO ? (
                      <div className="alta__auto-fields">
                        <label>
                          Nombre del cliente
                          <input
                            value={nuevoNombre}
                            disabled={trabajando}
                            onChange={(e) => setNuevoNombre(e.target.value)}
                            placeholder="Turoperador suizo"
                          />
                        </label>
                        <label>
                          Quién es (opcional)
                          <input
                            value={nuevoDetalle}
                            disabled={trabajando}
                            onChange={(e) => setNuevoDetalle(e.target.value)}
                            placeholder="Destination · Travelclub"
                          />
                        </label>
                        <label>
                          % sobre el PVP general (opcional)
                          <input
                            inputMode="decimal"
                            value={nuevoPorcentaje}
                            disabled={trabajando}
                            onChange={(e) => setNuevoPorcentaje(e.target.value)}
                            placeholder="−10 = un 10 % menos"
                          />
                        </label>
                      </div>
                    ) : null}
                    {cliente === NUEVO ? (
                      <p className="alta__leido alta__leido--nota">
                        El porcentaje se usa al cotizarle un hotel o una actividad del que no tenga tarifa propia. Si no
                        lo sabes, déjalo vacío: se le cotizará el precio general.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}

            <div className="alta__sub">
              <span className="alta__sub-q">¿Para qué departamento?</span>
              <div className="alta__chips">
                {(
                  [
                    ["", "Los dos", "Grupos y Turismo Deportivo"],
                    ["GROUPS", "Grupos", "colegios y agencias"],
                    ["SPORTS", "Turismo Deportivo", "clubes y torneos"],
                  ] as const
                ).map(([valor, etiqueta, detalle]) => (
                  <button
                    key={valor || "los-dos"}
                    type="button"
                    className={`alta__chip${departamento === valor ? " on" : ""}`}
                    disabled={trabajando}
                    onClick={() => setDepartamento(valor)}
                  >
                    {etiqueta}
                    <em>{detalle}</em>
                  </button>
                ))}
              </div>
            </div>

            {/* La consecuencia, en dinero. Explica el margen sin explicarlo. */}
            <p className="alta__example">{ejemplo}</p>
            {rateKind === "SALE" ? <p className="alta__example alta__example--nota">{notaDeVenta}</p> : null}
          </div>

          {/* ---------- 4 · una sola acción ---------- */}
          {error ? <p className="alta__error">{error}</p> : null}

          {trabajando ? (
            <ol className="alta__steps">
              {PASOS.map((p, index) => (
                <li
                  key={p.key}
                  className={index < pasoActual ? "is-done" : index === pasoActual ? "is-now" : ""}
                >
                  {p.label}
                  {/* Leer las tarifas son minutos, no segundos: sin un
                      contador la pantalla parece colgada y se acaba
                      recargando a mitad. */}
                  {p.key === "revision" && index === pasoActual && segundosLeyendo > 0
                    ? ` · ${segundosLeyendo}s`
                    : ""}
                </li>
              ))}
            </ol>
          ) : null}

          <div className="alta__go">
            <button type="button" className="primary" disabled={!puedeEnviar} onClick={() => void handleSubmit()}>
              {paso === "revision" ? "Leyendo el documento…" : trabajando ? "Trabajando…" : "Subir y leer"}
            </button>
            <button type="button" disabled={trabajando} onClick={onCancel}>
              Cancelar
            </button>
            <span className="alta__go-hint">
              {trabajando
                ? "No cierres la pestaña: la lectura tarda un par de minutos."
                : "Lo sube, lo lee y te deja las tarifas listas para revisar."}
            </span>
          </div>
        </>
      )}
    </section>
  );
}

# Handoff - Oravia (antes Viajes Velero Ops)

> Documento de compactación de contexto para continuar el trabajo en una conversación nueva
> sin arrastrar todo el historial. Última actualización: **2026-10-15**.
>
> **Lo último está AL FINAL**, en «Estado a 15/10/2026», dentro de «Octubre de 2026». Lo anterior
> se conservó tal cual se escribió y hay partes caducadas: donde ponga «31/31 tests» o «75» hoy son
> **198**, la rama `feat/documental-review-workspace` se fusionó hace tiempo, y el despliegue
> automático, que «no había funcionado nunca», funcionó por primera vez el 23/09/2026.
>
> **App**: consola interna de operaciones de **Oravia Travel Group** (React+TS+Vite / Express /
> Prisma+PostgreSQL). Convierte el mensaje de un colegio en una propuesta de hasta tres opciones, la
> **envía** con su documento, crea el trato en Zoho y persigue el depósito. **No es un CRM**: Zoho lo
> es, y compite mejor. Qué es la app y para quién, en `PRODUCT.md`; el sistema visual, en `DESIGN.md`;
> lo que viene, en `PROXIMOS-PASOS.md`.
>
> Remoto `origin` = `https://github.com/aquinatoa/Viajes-Velero`. Es una **cuenta personal**,
> no la organización de Neointec: queda pendiente decidir si se mueve. La rama de trabajo es
> **`main`**; `feat/documental-review-workspace` está fusionada y obsoleta.
>
> **La base ya no es SQLite, es PostgreSQL.** Para levantarla en local, `npm run db:local`
> (ver «Entorno local» al final).
>
> **Cinco pantallas** (menú en dos grupos): *Día a día* → **Propuestas** (inicio) y **Viajes**
> (+Calendario); *Gestión* → **Tarifas**, **Usuarios**, **Actividad**. **Nueva solicitud** no es una
> sección: es un botón fijo en la barra superior, porque es una acción, no un sitio.
>

## Cargar tarifas, auditado contra el PDF real (10/08/2026)

Se pasó el documento de compra por el proceso entero —registrar, subir, extraer,
leer, candidatos, aprobar, publicar— en base y almacén aislados, y se contrastó
lo publicado contra el propio PDF. Tres hallazgos.

**No se podía leer.** La respuesta de la IA se cortaba por longitud: el techo
estaba en 16.000 tokens de salida y este documento necesita **16.684**. El JSON
llegaba a medias y fallaba entero. Subido a 64.000 —el techo del modelo, no una
cifra elegida— y en streaming, porque a esa altura una petición normal se cae
por timeout. Ya entra todo: 3 alojamientos, 54 tarifas, 11 actividades con
precio, 5 suplementos, 7 políticas y las fechas excluidas.

**Los dos Mediterrània salieron cambiados.** El catálogo publicó MED1 a coste 70
y MED2/3 a 79; el PDF dice lo contrario. Se cotizaría el hotel caro al precio
del barato toda la temporada, con números que siguen pareciendo razonables.

**Los precios de actividad salieron cruzados**: Master class (230 €) acabó como
partido amistoso, el entrenador asistente (150 €) como amistoso de fin de
semana, y Césped Natural entró a 280/360 en vez de 360/540. Los "Desde 160 €" y
"Desde 280 €" van interleados en la tabla de campos del PDF.

### Qué se hizo con eso

**Confirmar el reparto es obligatorio.** Un documento con varios alojamientos no
publica ninguno hasta que alguien firma, hotel por hotel, que ese bloque de
precios es suyo — con el fragmento literal del PDF delante. Se guarda la fecha
en `StagingAccommodation.assignmentConfirmedAt`; sin ella, publicar omite el
alojamiento con un motivo accionable (`ASSIGNMENT_NOT_CONFIRMED`).

**Las citas se comprueban contra el PDF, no contra sí mismas.** `rawText` lo
escribe la IA: verificar un precio contra el fragmento que ella misma eligió no
demuestra nada, porque si se equivoca con convicción escribe el fragmento
acorde. La comprobación nueva exige que ese fragmento **exista en el texto
extraído del PDF**; si no está, la cita es inventada y el precio no se puede
verificar contra nada.

**Lo que se descartó, y por qué.** Se intentó deducir a qué hotel pertenece cada
bloque anclando cada tarifa al encabezado que la precede. En estos PDFs no
funciona: la capa de texto sale desordenada, los nombres aparecen lejos de sus
tablas y en otro orden, y el anclaje marcaba tarifas correctas como
sospechosas. Un aviso que se equivoca a menudo enseña a ignorar los avisos, que
es exactamente el fallo que se quiere evitar. Por eso el reparto lo firma una
persona en vez de adivinarlo la máquina.

**Sigue abierto:** publicamos 72,80 € donde la tarifa del cliente dice 73 € —MSH
redondea al euro y nosotros no—. Es decisión de negocio, sale en el presupuesto
que ve el colegio. Y la lectura no es reproducible: dos pasadas del mismo PDF
dieron 11 y 15 actividades, así que **aprobar una vez no vale para lo que salga
al regenerar**.

---

## Los tres PDFs del cliente, y qué faltaba para cotizarlos (10/08/2026)

Los tres documentos de `Fuentes/Tarifas - nueva App/`:

| Documento | Qué es | Cómo se registra |
|---|---|---|
| `ESP-TTOO-TARIFAS FS 2027.pdf` | Lo que **MSH os cobra** (lo emite MSH: Frank Araneta, mshub.es) | **De compra, margen 12 %** |
| `TARIFAS_FUTBOL_2027_CLIENTE MSH GENÉRICO.pdf` | **El anterior + 12 % exacto**, redondeado al euro | **No hace falta cargarlo** |
| `RATES MSH 2027- DESTINATION-TRAVELCLUB.Pdf` | Lo que **vosotros cobráis** al turoperador suizo (lo emite Velero Azul, firma André Steinauer) | **De venta · Turoperador suizo** |

Que el genérico sea el de compra + 12 % cuadra en las veinte cifras: 65→73,
70→78, 79→88, 230→258, 170→190, 255→286, 25→28, 40→45, 360→403, 5→6, 34→38.
Cargar los dos duplicaría los tres alojamientos.

Leerlos destapó **dos fallos que costaban dinero**:

**La ocupación se perdía al publicar.** La IA la lee bien —de las 54 tarifas del
genérico, la mitad son *Doble* y la mitad *Individual*—, pero
`AccommodationRate` no tenía el campo. En el catálogo quedaban dos tarifas
idénticas de Villa Bonita (PC, campo artificial) a 73 € y a 92 €, sin nada que
las distinguiera. Ahora se publica, la búsqueda ofrece **la compartida** (la de
los alumnos) y adjunta la individual como tarifa de los profesores.

**Los profesores no se cobraban.** El total era `precio × alumnos × noches`: en
un grupo de 40 + 4, cuatro personas dormían gratis toda la semana. Ahora
`totalAlojamiento` los cuenta a su precio —el de uso individual cuando el
documento lo trae— y el desglose lo dice en la propuesta. Con los números del
PDF: 16.440 € en vez de 14.600 €.

**Y el canal ya llega a la búsqueda.** El lienzo tiene un campo *Cotizamos para*
(colegio/club o turoperador suizo). Antes no lo mandaba nadie, así que las
tarifas pactadas con un canal quedaban cargadas y **muertas**: no aparecían
nunca.

Lo que **sigue sin cubrir** de estos PDFs:

1. **El suplemento de Miniestadi** (6 €/pax/noche) tiene importe pero nadie ha
   decidido si se suma solo al cotizar o solo se muestra.
2. **"Arbitraje: según categoría"** no tiene precio: se omite al publicar.
3. **El IVA no se registra.** Estas tarifas lo incluyen (10 % hostelería, 21 %
   deportivas); si un día entra un documento sin IVA, se mezclarán sin aviso.
4. **La regla de los profesores es una suposición nuestra**: van en individual.
   Si Javier tiene otra (gratuidades, profesor en doble), hay que preguntársela.

---

## Cerrar una solicitud se puede reintentar (10/08/2026)

El cierre del lienzo encadena cinco pasos —cliente, solicitud, propuesta, trato
en Zoho, documento— y **cualquiera puede fallar**. Cuando fallaba, el operador
volvía a pulsar el botón y cada intento dejaba rastro doble: otra propuesta,
otra referencia quemada (ORV-2026-0185 sin nada detrás) y, lo caro, **otro trato
en el CRM del cliente**, que desde la app no se puede limpiar.

La guarda estaba en el estado de la pantalla, que es justo lo que se pierde al
recargar el navegador. Ahora vive en la base de datos:

- **Un trato por solicitud.** La solicitud guarda su `crmDealId`; si ya lo tiene,
  ni se llama a Zoho. Comprobado en vivo contra el servidor, sin crear nada en el
  CRM.
- **La solicitud se reescribe**, no se duplica: el lienzo manda su `id`, que se
  guarda en el borrador del navegador para sobrevivir a una recarga.
- **La propuesta se reescribe** con las opciones de ahora, porque entre el fallo
  y el reintento el operador pudo cambiar de hotel.
- **La entrega conserva su referencia y su enlace**, y regenera el PDF (que se
  nombra por la referencia, así que se sobrescribe: no deja huérfanos).
- **Lo que ya salió es historia**: una solicitud o una propuesta con entrega
  SENT/SIMULATED no se toca; se abre una nueva.

Efecto lateral buscado: "Revisar y enviar" **prepara siempre**, no solo la
primera vez. Antes, volver atrás y cambiar de hotel dejaba en pantalla el
documento anterior.

También: `ORAVIA_STORAGE_DIR` mueve todo el almacén de ficheros. Lo necesitaban
las pruebas (la primera referencia de una BD limpia es ORV-2026-0001, que en
`storage/` es un documento de verdad) y hará falta en Azure.

**Pruebas: de 55 a 60.** Las cinco nuevas son las de no duplicar.

---

## Tanda del 10/08/2026 — el flujo documental, de punta a punta

El día se fue en que **cargar tarifas sea fiable**, porque de ahí salen todas las
propuestas: un precio mal aprobado son presupuestos mal hechos toda la temporada.
Se probó contra los tres PDFs reales de Fútbol Salou 2027, no con ejemplos.

**Lo que se declara al subir manda sobre lo que adivina la IA.** Un documento
dice ahora si trae precios **de compra** (con su margen: 8 % habitual, 12 % en
Deportivo) o **de venta** (y para qué cliente). El caso real que lo motivó: la
tarifa pactada con el turoperador suizo cayó en el campo "neto" y el código
antiguo la habría publicado a 100,44 € en vez de a los 93 € acordados.

**Un documento puede traer varios alojamientos.** Los PDFs traen tres hoteles;
antes se aplastaban en uno y las 54 tarifas colgaban del primero. Ahora cada
tarifa y cada suplemento vienen etiquetados y se reparten por nombre, tolerando
que la IA escriba "mediterrània med1 (doble)" donde la cabecera pone
"Mediterrània MED1".

**Las actividades ya pueden tener precio.** El esquema de la IA solo tenía una
lista de tarifas con forma de alojamiento, y el código que guardaba actividades
**descartaba cualquier tarifa**: el flujo documental nunca había podido cargar el
precio de un alquiler de campo. Con su propia estructura —por equipo, por hora,
por persona— entraron 11 actividades con 16 tarifas, cuadradas con la página 2
del PDF (Master class 258 €, campos 190/286 €, luz 28/45 €).

**Publicar dejó de mentir.** Un documento solo queda "Publicado" si algo llegó de
verdad al catálogo; si no entra nada, se queda en revisión. Y el resultado dice
los motivos agrupados con su arreglo, no un "omitidos: 6" mudo.

**Las condiciones ya no se aplanan.** Políticas, suplementos y fechas excluidas
tienen tablas propias en el catálogo, con tipo, importe y fechas, además del
texto que lee el colegio. Un suplemento como texto no se podía sumar al precio.

**La revisión se puede juzgar.** La matriz del documento sustituye a la lista
cuando las tarifas forman rejilla completa; cada precio abre una ventana con el
fragmento literal del que salió y su confianza; y **la máquina comprueba lo que
sabe comprobar**: que el importe esté en su texto de origen, que individual
cueste más que doble, que un régimen más completo no cueste menos, que sin campo
no salga más caro que con campo, y en actividades que se sepa si se cobra por
equipo o por persona. La persona decide solo sobre las excepciones.

**Aprobar es un gesto, no dos.** "Aprobar el hotel y sus 18 tarifas" aprueba
padre e hijas a la vez: la trampa de aprobar las tarifas y olvidar el hotel —que
dejó 42 aprobadas y 1 publicada— deja de ser posible, no es que se avise.

**El alta empieza por el archivo.** Sueltas el PDF, la app deduce nombre y
temporada del nombre del fichero, pregunta solo lo que decide el precio y un
botón encadena registrar, subir, leer y preparar la revisión.

**Pruebas: de 31 a 55.** Cubren la regla de precios, el reparto entre hoteles,
los motivos de publicación, las comprobaciones de alojamiento y de actividad, el
reparto de tarifas de actividad y que las condiciones se publiquen con estructura.

### Gotchas que costaron tiempo

- **La API no recarga sola.** Solo lo hace la parte web. Un cambio en el prompt
  no tiene efecto hasta reiniciar `npm run dev`: se leyó un documento entero con
  el esquema viejo por no hacerlo.
- **`listInventoryDocuments` selecciona campo a campo.** Al añadir columnas a
  `SourceDocument` hay que añadirlas ahí o la pantalla muestra el valor por
  defecto aunque el dato esté guardado.
- **multer entrega el nombre del fichero en latin-1**: "GENÉRICO.pdf" llegaba
  como "GENÃ‰RICO.pdf". Se recupera releyéndolo como UTF-8.
- **`.stack` es flex con `align-items: flex-start`**, así que una rejilla dentro
  se encoge a su contenido y cae todo en una columna.
- Los Excel del importador de muestra apuntan a rutas del Mac anterior: **el
  catálogo de muestra no se puede regenerar aquí**. Y sus 33 alojamientos
  sostienen las 29 opciones de las 10 propuestas de prueba (borrado en cascada),
  así que borrarlo dejaría esas propuestas vacías.

### Lo que queda

1. **Enseñar el consumo de IA**: ya se guardan tokens y modelo por documento,
   pero no se ven en ninguna pantalla ni hay total.
2. **Unificar los dos botones de publicar**: "Simular publicación" y "Revisar y
   publicar" hacen casi lo mismo; sobra uno.
3. **Decisión de negocio**: ahora que los suplementos tienen importe, ¿se suman
   solos al cotizar o solo se muestran? (Miniestadi, 6 €/pax/noche, 40 alumnos y
   5 noches = 1.200 €.)
4. **De Javier**: los precios (dijo hoy o miércoles) y confirmar los nombres del
   servidor de correo — los que mandó son de una plantilla genérica; los reales,
   según su DNS, son `imap.oraviatravel.com` y `smtp.oraviatravel.com`, con los
   puertos 993 y 587 que sí venían bien en su captura.

---

> **Commits de esta tanda (más reciente arriba):**
> - `e71c7e3` Nueva solicitud como acción fija en el topbar + precios del 8% en la propuesta
> - `85d19b4` Sistema visual Oravia + `PRODUCT.md` / `DESIGN.md` / `comunicaciones/`
> - `da3dcef` Cambios del cliente sobre un viaje ya propuesto (versión nueva, no edición)
> - `1028a73` La nueva solicitud pasa a ser un lienzo; el inicio, mesa de propuestas
> - `2af6cde` Envío de propuestas: documento, correo y página para el colegio
> - `c66c8b4` Rebrand a Oravia, roles por departamento y regla del 8%
>
> _Anteriores (17/06):_ `db2ec9a` workspace Confirmar + Calendario · `7f84425` popup 5 pasos +
> arreglos CRM · `a652ef9` Mi cuenta · `85d5488` Sidebar v2 + router propio · `c642cc4` tests 21→31.
>
> **Estado:** `tsc` limpio, **69/69 tests**, build de producción OK. Los flujos **Nuevo** y
> **Existente** se validaron E2E contra Zoho real en junio; **lo de esta tanda NO se ha validado en
> vivo contra Zoho** más allá de la lectura de tratos.
>
> **⚠️ OPERATIVO — Zoho tras el proxy TLS:** el backend solo alcanza Zoho si Node tiene el bundle de
> CA. `npm run dev` a secas arranca SIN él → `fetch failed`. Arrancar con
> `NODE_OPTIONS=--use-system-ca npm run dev` (Node 24) o `NODE_EXTRA_CA_CERTS=...`. Sigue pendiente
> meterlo en el script `dev`.
>
> **⚠️ El API no recarga solo:** `tsx` no vigila cambios del servidor. Si tocas `server/*`, hay que
> reiniciar `npm run dev` o los endpoints nuevos devuelven 404.
>
> **Pendientes principales:** tests del envío y de los cambios del cliente (los del cierre ya están);
> el **neto a la vista** al cotizar y el **proveedor en las actividades**; que **el cobro del
> depósito** avance la fase. Las 555 tarifas y las 264 actividades sin precio son **catálogo de
> muestra nuestro**: se tiran, no se sanean. Bloqueado por el cliente: **la clave de los buzones** (el
> envío está en modo simulación) y **Azure** (la página del colegio no puede usarse). Detalle y orden
> en `PROXIMOS-PASOS.md`.

## Sesión 2026-08-09/10 — Envío de propuestas, lienzo, mesa y sistema visual

La tanda más grande desde el arranque. Cierra tres de las once peticiones de junio y cambia la
estructura de la app. Nada de esto estaba en la propuesta firmada (las 35 h pendientes eran precios,
encaje con Zoho, despliegue y formación): es ampliación de alcance, pendiente de aprobar con Raúl.

### El hueco que se cierra: la app no podía enviar

Se buscó `nodemailer`, `smtp`, `pdf` en todo el servidor: no existía nada. La app fabricaba las tres
opciones, las guardaba y creaba el trato… y ahí se paraba. **El presupuesto salía copiado a mano**,
que es lo que Javier describió en junio (*"esto es lo que tendríais que copiar y enviarlo"*).

**Piezas nuevas (backend):**
- `server/mailConfig.ts` — un buzón por departamento. **Sin credenciales no falla**: la entrega queda
  `SIMULATED` con su PDF generado. Encenderlo es rellenar cuatro líneas del `.env`.
- `server/proposalPdf.ts` — documento con la marca del departamento, dibujado con `pdfkit` (sin
  navegador, para que funcione igual en local y en App Service).
- `server/proposalDelivery.ts` — numera (`ORV-2026-0184`), prepara, envía, registra visitas y elección,
  y calcula el vencimiento del depósito (40 días desde la aceptación).
- Modelo `ProposalDelivery` en Prisma: **una propuesta puede tener varias entregas**. Es lo que
  permite reenviar una versión corregida sin pisar la que ya salió.

**Decisión que conviene no revertir:** *preparar* y *enviar* son dos gestos distintos. Preparar genera
documento y referencia sin que salga nada; enviar es lo único que lo pone en el buzón del colegio. El
panel de revisión de la app depende de esa separación.

**Por qué el buzón del departamento y no un servicio de correo:** Zoho solo vincula a la oportunidad
los correos que pasan por la cuenta que tiene sincronizada por IMAP (se lo confirmó su soporte a
Javier). Si el correo sale de otro sitio, desaparece del historial del trato.

**Lo que NO arregla, y hay que saberlo:** el "mezcleje" de correos. Si un colegio tiene tres
oportunidades abiertas, Zoho sigue sin saber a cuál colgar la respuesta. Por eso la **referencia va en
el asunto**: aunque Zoho lo cuelgue mal, la app sabe de qué viaje se habla. El arreglo de raíz es una
dirección de correo por expediente (`groups+ORV-2026-0184@…`), pendiente y bloqueado por Azure.

### La nueva solicitud, de asistente a lienzo

**Se borró `PlanRequestModal.tsx` (2.043 líneas).** Vivía en una ventana emergente que se cerraba al
pulsar fuera y **se reiniciaba entera**: diez minutos de trabajo se perdían de un clic, sin aviso.
Además convivía con la página *Nuevo registro* del menú, que hacía lo mismo peor.

`src/components/request/RequestCanvas.tsx` lo sustituye. Ruta propia `/solicitudes/nueva`.

- **Los tres hitos de arriba informan, no mandan.** Se rellenan solos del estado; pulsarlos no navega.
  Solo el envío espera a que no falte un dato, y el hito dice cuál. Nunca sale un error después de
  pulsar: el motivo está antes.
- **Guarda solo** (`draft.ts`, en el navegador, con caducidad de una semana). Al volver ofrece
  recuperar; no se aplica a la fuerza. **No cubre cambiar de ordenador**: eso pediría guardarlo en BD.
- **Una opción = un hotel + su programa.** El programa se elige una vez y luego **varía por opción**
  (lo pidió el cliente). El modelo ya lo soportaba con `activitiesByOption`: era la pantalla la que
  lo simplificaba a una lista común.
- **Panel de revisión antes de enviar**: a quién va, qué recibirá con el programa de cada opción, qué
  se queda registrado, el asunto del correo y el documento real. Con salida "Guardar sin enviar".

**Gotcha resuelto:** `parseTripRequest` validaba de paso el alta completa del cliente, así que exigía
email y nombre **antes de dejar leer el mensaje**. Se separó en `readTripMessage(texto)`, que solo lee.
El asistente antiguo seguía validando igual, pero ya no existe.

### La pantalla de inicio: mesa de propuestas

`src/components/home/ProposalDesk.tsx` sustituye a `HomeLanding.tsx` (borrado), que era una portada
con dos tarjetones explicando los botones y **dos paneles vacíos** (`—` y "Sin actividad reciente").

La unidad es **la propuesta**, no el trato: qué se mandó, si la han abierto, qué opción eligieron y
cuánto queda para el depósito. Zoho no puede saber eso porque el trato no guarda qué tres opciones
salieron. Se ordena por urgencia real, y **cada fila dice qué toca hacer** (*Enviar propuesta*,
*Hacer seguimiento*, *Reclamar depósito*) en vez de un "Abrir" genérico; al pulsar abre **Viajes ya
filtrado por ese viaje** (`/viajes?buscar=…`).

### Cambios del cliente

`server/proposalChanges.ts` + `src/components/home/ChangePanel.tsx`. El caso de junio: *"en vez de 48
seremos 46"*. Se pega el mensaje, se ve qué cambiaría (campos y efecto en el precio de cada opción) y
solo entonces se aplica. **Aplicar crea una versión nueva**, no edita: el colegio tiene un PDF con
unos precios y cambiárselos por debajo dejaría dos verdades con la misma referencia.

**Reparto:** el mensaje se interpreta en el navegador (allí vive el lector en español) y al servidor
solo van los datos entendidos. Importar el lector desde `server/` arrastraba `apiClient` y su
dependencia de `window`.

**Bug que costó encontrar:** `totalPvpText` guarda el **total del grupo** (unitario × alumnos ×
noches), no el precio por alumno. El primer recálculo comparaba magnitudes distintas y daba
disparates (`4.860 € → 108 €`). Si tocas precios, comprueba siempre contra qué comparas.

### Identidad y sistema visual

Paleta muestreada del PNG del logo del cliente: azul `#132E5D`, ámbar `#FCBB37`. Se retiró la anterior
(azul-petróleo + verde) de toda la app.

**Fallo silencioso que apareció al hacerlo:** `--accent-050` se usaba **veinte veces sin estar
definido**, así que caía en su valor de reserva… que era el verde antiguo. Todo lo seleccionado en
Viajes, Tarifas y Usuarios se pintaba en verde dentro de una app azul. Si añades un token, defínelo
en `:root`: los valores de reserva esconden estos fallos durante meses.

**Regla dura:** el ámbar puro **no vale como color de texto** sobre blanco (no llega a contraste). Como
fondo o indicador, sí; como letra, `--highlight-ink`.

Se activó **`noUnusedLocals`** en `tsconfig.app.json`. No es cosmético: fue lo que dio el inventario
exacto del código muerto, y evita que vuelva a acumularse en silencio. `App.tsx` pasó de 1.225 a 328
líneas.

### Rutas nuevas (las viejas redirigen)

`/propuestas` · `/solicitudes/nueva` · `/viajes` (+`/viajes/calendario`) · `/tarifas/documentos` ·
`/ajustes/{usuarios,mi-cuenta,actividad}`. `redirectFor()` en `router.ts` mantiene vivas las antiguas
(`/confirmar`, `/inventario`, `/admin/*`, `/auditoria`, `/nuevo-registro`) porque alguien las tendrá
en favoritos.

### Datos que NO están sanos (comprobado, no supuesto)

- **313 de 555 tarifas de alojamiento tienen un año imposible** (147 dicen 2001; 28 dicen 2028+).
  Solo 214 son plausibles. Es la IA confundiendo números de la tabla con el año. **Bloquea** los
  filtros por año y la desactivación automática que pidió el cliente: darían resultados falsos.
- **Las 264 tarifas de actividad siguen a 0.** Todas salen como "a consultar" y ninguna variación del
  programa mueve el precio por alumno.
- **200 tratos en el CRM** mezclando pruebas y datos reales.
- En la BD de desarrollo hay **entregas de prueba** (`ORV-2026-0001..0003`), una de ellas con la
  opción 2 aceptada a mano para probar el reloj. Borrarlas antes de enseñar nada.

### Endpoints nuevos

```
POST /api/proposals/:id/prepare-delivery     preparar (genera PDF y referencia, no envía)
POST /api/deliveries/:id/send                enviar
GET  /api/deliveries                         lista (DEPT_ADMIN solo ve su departamento)
GET  /api/deliveries/:id/pdf                 documento (con sesión; se abre desde memoria)
GET  /api/public/proposals/:token            página del colegio · SIN sesión
POST /api/public/proposals/:token/choose     elegir opción · SIN sesión
POST /api/proposals/:id/changes/preview      qué cambiaría
POST /api/proposals/:id/changes/apply        aplicar → versión nueva
```

Las dos públicas no llevan sesión a propósito: las abre el colegio desde el enlace del correo. Lo
único que las protege es que el token es largo y aleatorio, así que **ahí no puede publicarse ningún
dato personal de alumnos**.

---

# Histórico anterior (junio 2026)

> **Léelo como histórico, no como estado actual.** Describe la app tal como estaba en junio y hay
> partes que ya no aplican: los roles eran ADMIN/USER (ahora hay DEPT_ADMIN y QUOTER), existían las
> páginas *Nuevo registro* y *Existente* (retiradas), el asistente vivía en un popup (sustituido por
> el lienzo) y el menú tenía items "próximamente" (eliminados). Se conserva porque explica **por qué**
> se tomaron decisiones que siguen vigentes: el workspace de Confirmar, el parser en español, la
> importación de tarifas con IA y los caveats de Zoho.

## Sesión 2026-06-17 (cont.) — Workspace Confirmar + Calendario + sidebar enfocado

Rediseño del entorno **Confirmar solicitud**: de grid de tarjetas + popup a un **workspace
master-detalle** (dirección visual tomada de una referencia tipo CRM de tratos). **Solo frontend,
sin tocar backend.** **Build OK · 31/31 tests.** **NO verificado en vivo** (no se abrió `npm run dev`
contra Zoho real). Bocetos en `mockups/confirm-workspace.{html,png}` y `mockups/confirm-calendar.{html,png}`
(la carpeta `mockups/` está en `.gitignore`, no se versiona). Archivos tocados: `src/App.tsx`,
`src/components/confirm/ConfirmRequestsPanel.tsx` (reescrito), `src/components/Topbar.tsx`,
`src/components/sidebar/{Sidebar.tsx,sidebar.config.ts,icons.tsx}`, `src/styles.css`.

**1. Confirmar = WORKSPACE de 3 columnas (sin popup)** — `ConfirmRequestsPanel.tsx` reescrito.
- **Columna 1 (lista):** 4 KPIs reales calculados de los tratos (Por confirmar = sin opción elegida
  y no ganado/perdido · Presup. enviado · Ganadas · Cartera activa = suma de importes no cerrados) +
  buscador + filtro por fase + orden + lista de tratos **seleccionables** (badge de fase, importe,
  cuenta·contacto, "✓ Opción N").
- **Columna 2 (detalle):** cabecera (nombre, fase, importe) + **pestañas Resumen / Propuesta /
  Historial**. Resumen = meta (destino/fechas/grupo/cierre) + **opciones como tarjetas** (la elegida
  marcada) + timeline. Propuesta = la Descripción legible. Historial = eventos (creado, opción
  elegida, **notas fechadas parseadas** `[YYYY-MM-DD] …`, última modificación).
- **Columna 3 (acción, siempre visible):** tarjeta oscura con **barra de progreso del pipeline** +
  caja "Confirmar" (elegir opción 1/2/3, avanzar de fase, nota, **Guardar** → `updateZohoOpportunityApi`,
  **Abrir en Zoho**). Misma lógica de guardado que el antiguo modal; el modal `ConfirmModal` se eliminó.
- El componente recibe `view` y `onNavigate` desde `App.tsx`; la página `confirm` ya **no** se envuelve
  en `.content-grid` (el workspace gestiona su propio layout y alturas con scroll por columna).
- CSS nuevo con prefijo `.cw*` en `styles.css`. Los estilos antiguos `.cf-card/.cf-modal/...` quedan
  **muertos** (sin uso) pero se conservan `.cf__alert/.cf__empty/.cf__search/.cf-stage--*` (reutilizados).

**2. Calendario del módulo (dos lecturas)** — mismo componente, `view === "calendar"` (`<ConfirmCalendar>`).
- Conmutador **Viaje / Gestión**: **Viaje** pinta los días de estancia (parseados de `Fechas:` de la
  Descripción, formato `YYYY-MM-DD → YYYY-MM-DD`) como barras que cruzan varios días; **Gestión** pinta
  la fecha de cierre (`closingDate`) de cada oportunidad. Rejilla mensual lunes→domingo, navegación de
  meses + "Hoy", color por fase, clic en evento → selecciona el trato y vuelve al workspace.
- Ruta nueva **`/confirmar/calendario`** (cae en la página `confirm`; `App.tsx` deriva `view` del path).

**3. Barra lateral enfocada SOLO en Confirmar + resto en la tuerca de Configuración** (decisión del usuario).
- `sidebar.config.ts`: nueva opción **Calendario** (`/confirmar/calendario`, icono `calendar` nuevo en
  `icons.tsx`) en la sección Confirmar; constante `PRIMARY_SECTION_ID = "confirmar"` y helper
  `sidebarRoleFromBackend`.
- `Sidebar.tsx`: la barra lateral renderiza **solo** la sección `confirmar` (las demás se ocultan).
- `Topbar.tsx`: **nueva tuerca "Configuración"** con desplegable que lista el **resto** de secciones
  (`visibleSections` menos la principal, solo items activos con ruta), **agrupado y filtrado por rol**:
  Admin ve Inicio · Nueva solicitud · Documentos IA · Usuarios · Acciones realizadas; Usuario ve Inicio ·
  Nueva solicitud. Si no hay secciones extra para el rol, la tuerca no se pinta. La tuerca de la
  **portada (Home)** sigue navegando a Usuarios (sin cambios; esa pantalla no tiene topbar).

**Pendiente inmediato:** abrir `npm run dev` (con el CA de Zoho, ver aviso operativo) y verificar el
workspace + calendario + tuerca con tratos reales.

## Sesión 2026-06-17 — Popup 5 pasos + arreglos CRM + "Confirmar solicitud"

Sesión larga sobre los flujos comerciales. **Build OK · 31/31 tests · verificado E2E con Edge
headless** (incluida un **alta real en Zoho** creada y luego borrada). **Pendiente de commit al
escribir esto** (el usuario pidió commitear al final). Archivos tocados: `server/zoho.ts`,
`server/index.ts`, `server/loadEnv.ts`, `server/searchDb.ts`, `src/components/plan/PlanRequestModal.tsx`,
`src/components/confirm/ConfirmRequestsPanel.tsx` (NUEVO), `src/services/{crmService,proposalService,apiClient}.ts`,
`src/domain/types.ts`, `src/router.ts`, `src/App.tsx`, `src/components/home/HomeLanding.tsx`,
`src/components/sidebar/sidebar.config.ts`, `src/styles.css`, `.env` (no versionado) y `.env.example`.

**1. Popup "Planificar solicitud" → ahora 5 pasos** (antes 4). Paso de **Actividades** separado entre
Alojamientos y Enviar a CRM: `1 Solicitud · 2 Datos · 3 Alojamientos · 4 Actividades · 5 Enviar a CRM`.
- **Paso 3 (Alojamientos) pulido**: ranking top-3 con medallas (sobre el score, no el orden mostrado),
  **panel comparativo** arriba (opciones elegidas con precio/coste-alumno/presupuesto), barra de
  **orden** (coincidencia/precio/coste) + filtro **"solo dentro de presupuesto"**, microinteracciones
  (hover-lift, `aria-pressed`). El "muro de chips" de actividades se SACÓ de aquí.
- **Paso 4 (Actividades) NUEVO** (`StepActividades`): catálogo de **tarjetas** con **buscador** por
  nombre/ubicación, botón "+ Añadir / ✓ Añadida", tope de 24 con "Ver todas (N más)". Las actividades
  se eligen **una vez para todo el viaje** (decisión del usuario) → `builder.selectedActivityIds`
  (lista única); al construir la propuesta se asignan a TODAS las opciones (`activitiesByOption`
  derivado en `handleBuildProposal`). `ProposalBuilderState` ganó `selectedActivityIds`.
- **Coste con actividades**: el precio de actividad (`salePvpAmount`) se integra en coste/alumno,
  total de grupo y sello de presupuesto **cuando exista**; hoy salen **"a consultar"** (ver caveat de
  datos abajo). `pvpSnapshot` = "A consultar" cuando es 0. `summaryText` pluraliza y cuenta actividades
  **únicas**.

**2. Búsqueda de actividades (`server/searchDb.ts`) — relajada para que aparezcan.** Antes daban **0**
(el scoring exigía edad, que está vacía en BBDD). Ahora: ubicación **exacta +50** o **misma zona +18**
(Costa Daurada ampliada con Deltebre/Riumar/La Canonja/Delta del Ebro/Amposta/PortAventura; Vall d'Aran
→ Pirineo, excluido para Salou); edad suma si hay dato (+40) y si NO hay dato **no penaliza (+8)**;
**umbral bajado 50→15**; **dedupe por actividad** (mejor tarifa). Para Salou salen ~103.

**3. Envío a CRM (paso 5) — arreglado (varios bugs reales).** `crmService.ts` + `server/zoho.ts`:
- **`Deal_Name` = lo escrito en "Nombre de la oportunidad"** (antes se autogeneraba e ignoraba lo del
  usuario). Se pasa `opportunityName` a `prepareNewOpportunityPayload`.
- **`Stage` = "Nueva"** (antes "Qualification", inválido en la org del backend; default en `zoho.ts` y
  `.env` actualizados). _OJO_: ver hallazgo de pipelines abajo.
- **`Amount`** = total de la opción 1 (parseado del texto). **`Description` legible** (cabecera del
  grupo + opciones con precios + actividades) en vez del **JSON crudo** anterior.
- **Resumen de éxito + enlace**: tras crear, el paso 5 muestra check verde con Nombre/Importe/Fase/ID
  y botón **"Abrir trato en Zoho"** (deep link). `createZohoOpportunity` ahora devuelve
  `dealUrl/dealName/amount`. Bloque "Lo que se registrará en Zoho" antes de enviar.

**4. Fix "fetch failed" al enviar a Zoho — RESUELTO de forma permanente.** Causa: proxy TLS corporativo;
Node solo confía en el bundle si arranca con `NODE_EXTRA_CA_CERTS`, y `npm run dev` no lo ponía. Ahora
**`server/loadEnv.ts` autorrelanza el proceso** con `NODE_EXTRA_CA_CERTS` si en `.env` está
`ZOHO_CA_BUNDLE` y el archivo existe (guard `__VELERO_CA_RELAUNCHED`). En `.env` local:
`ZOHO_CA_BUNDLE="C:/Users/User/corp-ca-bundle.pem"`. Así **`npm run dev` a secas YA alcanza Zoho** (sin
el comando manual del CA). `.env.example` documenta la variable (vacía).

**5. Nuevo entorno "Confirmar solicitud" (reemplaza el flujo Existente por email).**
- La card "Confirmar" de la portada y el sidebar ("Confirmar solicitud → Solicitudes en CRM") llevan a
  **`/confirmar`** (página `confirm` nueva en `src/router.ts`). El flujo viejo `existing` (App.tsx,
  búsqueda por email) queda en el código pero **ya no se enlaza**.
- `src/components/confirm/ConfirmRequestsPanel.tsx` (NUEVO): **lista TODOS los tratos** del CRM (decisión
  del usuario; mezcla viajes + consultoría) como tarjetas (fase con badge, importe, cuenta/contacto, y
  destino/fechas/grupo parseados de la Descripción). **Buscador + filtro por fase + orden**. Modal de
  **Confirmar**: detalle legible de la propuesta + **elegir opción final (1/2/3)** + **avanzar de fase**
  (desplegable con las fases reales) + **añadir nota** (todo sin destruir la Descripción) + "Abrir en Zoho".
- Backend `server/zoho.ts`: `listZohoDeals` (GET Deals con campos, orden por Modified_Time),
  `getZohoDealStages` (pick_list de Stage), `updateZohoDeal` (GET+PUT preservando Description; gestiona
  línea "▸ Opción elegida…" y notas fechadas). Endpoints `GET /api/crm/opportunities`,
  `GET /api/crm/deal-stages`, `POST /api/crm/opportunities/:id/update` (auditoría `CRM_OPPORTUNITY_UPDATE`).
  apiClient: `listZohoOpportunitiesApi`, `fetchZohoDealStagesApi`, `updateZohoOpportunityApi`.

**HALLAZGOS / CAVEATS importantes para la próxima sesión:**
- ⚠️ **El conector MCP de Zoho (claude.ai) es OTRA org distinta de la del backend.** El backend
  (`zohoapis.eu`, token del `.env`) tiene fases reales: *Preparando Presupuesto · Presupuesto Enviado ·
  Seguimiento al Presupuesto · Pendiente de depósito · Oportunidad Ganada · Pendiente de pago resto ·
  Cierre Administrativo · Expediente cerrado · Oportunidad Perdida · Lista de Espera · …*. El MCP mostró
  otras (Nueva/En análisis/…) → **no usar el MCP para limpiar/leer datos del backend** (no los ve). El
  alta de prueba se borró con un script puntual usando el token del `.env` (refresh + DELETE).
- ⚠️ **Incoherencia de fase**: los tratos de viaje se crean en **"Nueva"**, que NO está en la lista de
  fases reales de arriba (¿pertenece a otro pipeline/layout?). El alta funcionó igualmente (Zoho lo
  aceptó). **Pendiente decidir**: alinear la fase inicial del alta con el pipeline real (p. ej.
  "Preparando Presupuesto") para coherencia con "Confirmar".
- ⚠️ **Actividades sin datos**: las 264 tarifas de actividad están **a 0/null en precio y edad**. Las
  actividades son seleccionables y van al CRM como "a consultar", pero el **coste/alumno y el Amount NO
  las incluyen** hasta cargar tarifas reales (vía flujo documental). El módulo de coste ya está listo
  para cuando haya precios.
- "Confirmar" lista **200 tratos** (toda la cartera). Si molesta el ruido de consultoría, se puede
  **etiquetar** los viajes al crear y filtrar por etiqueta (propuesto y descartado por ahora).
- Deep link del trato: `…/crm/tab/Deals/<id>` sin `orgId` (abre si estás logueado en la org). Si tu
  Zoho exige `orgId`, añadirlo (se obtiene de la org).

## Rediseño 2026-06-16 — Landing + Popup "Planificar solicitud" + BBDD de alojamientos

Sesión de rediseño visual y de datos. **Build OK.** Verificado E2E con Edge headless (login real +
modal + Zoho real). El **login se mantiene** como puerta (no se quitó): el prompt pedía "sin login /
usuario desde Zoho", pero el backend exige `Authorization: Bearer`; se dejó preparado el puente a
Zoho sin romper nada (ver `toCurrentUser`).

**1. Pantalla inicial nueva (portada del widget) — "Dirección B: Panel claro".**
- `src/components/home/HomeLanding.tsx` (nuevo): portada a pantalla completa **sin sidebar ni login**
  (early-return en `App.tsx`, como el `/callback`). Header + hero de marca con bienvenida dinámica,
  **dos cards** (azul "Planificar" / verde "Confirmar"), **tuerca de Configuraciones** arriba-derecha
  (solo admin → navega a `/admin/usuarios`), y bloques "Resumen general" / "Actividad reciente" con
  **estados honestos** ("—" / "sin datos", sin contadores falsos).
- `src/router.ts`: nueva página `home` + ruta `/inicio` (destino por defecto tras login).
- `src/domain/types.ts`: tipo `CurrentUser` (`id/name/email/role`). Puente en `App.tsx`
  `toCurrentUser(AuthUser)` (ADMIN→admin, USER→operativo) — **único punto a cambiar** para Zoho.
- `src/components/sidebar/` : item **"Inicio"** (icono `home`) para volver a la portada desde los flujos.
- La card "Planificar" **abre el popup** (no navega); "Confirmar" navega a `/existente/buscar`.

**2. Popup "Planificar solicitud" (slide 1) — flujo completo de 4 pasos.**
- `src/components/plan/PlanRequestModal.tsx` (nuevo): estética premium tipo reservas, **reutiliza los
  servicios existentes** (`parseTripRequest`, `searchAccommodationsApi`, `buildProposal`, CRM…), sin
  tocar backend. Pasos: **1 Solicitud** (chat del mensaje del cliente → `rawTripRequestText`; varios
  mensajes se concatenan) · **2 Datos del viaje** · **3 Alojamientos** · **4 Enviar a CRM**.
- Paso 2 = barra tipo reserva **Destino · Entrada · Salida · Grupo · Filtros**:
  - **Calendario de rango** propio (`DateRangePicker`, sin libs): 2 meses, selección entrada→salida,
    "N noches", navegación de meses, cierre con backdrop/Escape.
  - **Configurador de grupo** (`GroupPopover`): **Adultos / Niños / Bebés** con steppers `–/+`.
    Mapeo: **Niños→`participants`** (alumnos), **Adultos→`teachers`** (profesores), **Bebés→contador
    local** (se guarda/muestra, **no se envía aún** a búsqueda/CRM).
  - **Icono de filtros** abre/cierra "Detalles del viaje" (país, edad, régimen, categoría, requisitos),
    ya no como sección fija. Punto verde si tienen contenido.
  - Escape cierra primero el popover, no el modal (guard por `document.querySelector`).
- Paso 3 = una tarjeta por hotel (ver dedupe), con chips, "**por qué encaja**" (= `matchReasons`),
  precio /pax y "Elegir" (hasta 3 opciones); actividades por opción debajo.
- La página `/nuevo-registro` sigue accesible como respaldo; el popup la sustituye en la práctica.
- Estilos `.home-*` y `.pm-*` en `src/styles.css` (no se tocaron estilos previos).

**3. Parser de la solicitud (`src/services/requestService.ts`) — mejoras.**
- **Fechas en español**: "del 18 al 22 de mayo de 2026", "entre el 11 y el 15…", `DD/MM/AAAA` (antes
  solo ISO). · **Destino**: catálogo ampliado (Salou, Cambrils, La Pineda, Tarragona, Costa Daurada)
  y **preferencia por preposición** ("a/en Salou" gana a "de Madrid" origen). · **Edad**: "entre 15 y
  16 años", "de 14 a 17 años". · **Categoría**: "4 estrellas" → `4*`. · **Régimen** insensible a
  acentos.

**4. Búsqueda de alojamientos (`server/searchDb.ts`) — dedupe + scoring afinado.**
- **Dedupe**: una coincidencia **por alojamiento** (su mejor tarifa), no por tarifa. Antes salían
  ~192 (alojamientos × tarifas) con el mismo hotel repetido; ahora una tarjeta por hotel.
- **Scoring**: categoría con **exclusión de categoría inferior** (piden 4★ → no se cuelan 2★/3★;
  exacta +35, upgrade +20); **destino por zona** (Salou→Costa Daurada; se descartan otras zonas —
  Costa Brava/Pirineo; exacto +40, zona +18); **régimen por código** MP/PC/AD/SA (casa "pensión
  completa" con `PC`); **fechas** (+20 cubre / +6 solapa) y **estancia mínima** (+8 / −10).

**5. BBDD de alojamientos — limpieza y reconstrucción (solo alojamientos).**
- **Fuente**: los ~40 PDFs por hotel del ZIP `Documentos de Tarifas/RE_ próximos pasos…zip` (el Excel
  `OK TARIFAS Costes.xlsx` que sembró los datos está mal estructurado y NO está en esta máquina).
- **Metadatos**: limpiados los 49 (nombre/localidad/categoría/tipo) desde las cabeceras de los PDFs;
  borrado 1 registro basura ("Hotel 4R ***", 0 tarifas).
- **Tarifas reconstruidas** (leídas del PDF, importes verificados) de los hoteles de tabla limpia:
  **4R Hotel 3★, 4R Salou Park Resort I 4★, Eurosalou, Terra Aurea, Voralmar** (+ dedupe del 4R 4★).
  El resto mantiene sus tarifas del Excel.
- **Borrado** de **14 alojamientos sin precio usable** (Evenia ×3, El Acebo, Can Solé, Camping Joan,
  El Garrofer, Vall Natura, casas de colonias Descoberta…) y de **401 filas de tarifa a 0 €** del
  resto → la búsqueda ya no muestra tarjetas a 0. Quedan **33 alojamientos · 554 tarifas**.
- **Backups** de `dev.db` antes de cada paso destructivo en `prisma/dev.db.bak-*` (gitignored).
- **Pendiente**: reconstruir tarifas de los hoteles con tabla difícil/escaneada (Calypso, Palas
  Pineda, MedPlaya Sant Eloi/Santa Mónica, Canada Palace, California, campings) — idealmente vía el
  **flujo documental con revisión humana**. Mejorar el scoring de capacidad/grupo mínimo si se quiere.

**6. Paso 1 (autorrelleno) y paso 3 (decisión) del popup — 2ª tanda.**
- **Autorrelleno de datos del cliente** (`extractClientInfo` en `requestService.ts`): al pegar/añadir
  el mensaje, se rellenan **Email · Nombre · Apellidos · Nombre de oportunidad** (tipo de viaje +
  destino + año). Heurístico, no pisa lo escrito a mano; se ejecuta al añadir y al normalizar.
- **Paso 3 enriquecido para decidir** (`StepAlojamientos` + `extractRequestExtras`):
  - **Ranking top-3** con medallas oro/plata/bronce (cinta + borde de color).
  - **Coste estimado por alumno** (precio × noches) y **total de grupo** (× nº alumnos); los productos
    por apartamento se calculan por apto, no por pax.
  - **Etiqueta de coincidencia** Excelente/Buena/Parcial (según score).
  - **Presupuesto/alumno** detectado del mensaje → **sello por tarjeta** "✓ Dentro de presupuesto ·
    N€ de margen" / "⚠ +N€ sobre presupuesto", y el tope en la barra-resumen.
  - **Requisitos a confirmar** detectados del mensaje (panel ámbar): alergias/dietas, habitación
    adaptada/accesibilidad, habitaciones de profes cercanas, picnic, transporte. Recordatorios, no
    auto-comprobables.
- Descartado por falta de dato fiable: capacidad/grupo mínimo, distancia a playa/servicios.

## Autenticación y roles (RBAC) + auditoría — HECHO

La app exige **login** (operadores internos). Verificado por captura y pruebas de API.

- **Modelos** (Prisma): `User` (email único, passwordHash/Salt, role, isActive), `AuthToken`
  (sesión, 12h), `AuditLog`. Enum `UserRole { ADMIN USER }`.
- **`server/auth.ts`**: hash `scrypt` (nativo, sin deps), tokens opacos, middleware
  `requireAuth`/`requireRole`, `writeAudit`/`listAuditLog`, y `ensureAdminFromEnv()` (crea el admin
  inicial al arrancar desde `ADMIN_EMAIL`/`ADMIN_PASSWORD` del `.env`; no sobreescribe si ya existe).
- **Rutas**: `/api/auth/login|logout|me`, `/api/auth/users` (CRUD, ADMIN), `/api/audit` (ADMIN).
  Guardas por prefijo en `index.ts`: **`/api/inventory` = solo ADMIN**; `/api/commercial`,
  `/api/search`, `/api/crm` = requieren sesión (ambos roles). `/api/auth/login` y `/api/health`
  públicos. **El backend es la fuente de verdad del acceso** (la UI solo oculta).
- **Roles**: **ADMIN** = todo. **USER** = solo el flujo comercial (*Nuevo registro* + *Existente*);
  sin Inventario/Usuarios/Auditoría (403 en backend + ocultos en sidebar).
- **Auditoría**: login/logout, crear/editar usuario, publicar/retirar/borrar documento, crear
  oportunidad CRM. Vista admin en "Auditoría".
- **Frontend**: `apiClient` envía `Authorization: Bearer`, maneja 401 global (evento
  `velero:unauthenticated` → vuelve al login). `LoginPage`, estado de sesión en `App.tsx`, gating del
  sidebar por rol, "Cerrar sesión". Paneles admin: `components/admin/UsersPanel.tsx`,
  `components/admin/AuditPanel.tsx`.

**Credenciales/setup (IMPORTANTE):**
- El admin inicial se define en `.env`: `ADMIN_EMAIL` / `ADMIN_PASSWORD` (placeholders en
  `.env.example`). En el `.env` local de desarrollo se dejó un admin temporal
  `admin@viajesvelero.com` / `velero-admin-2026` — **CAMBIAR**. También hay un usuario de prueba
  `ana@viajesvelero.com` / `usuario-2026` (rol USER) creado para validar; bórralo/cámbialo.
- **Cambiar `ADMIN_PASSWORD` en `.env`** y las contraseñas de prueba antes de uso real.
- Flujo de dev: al arrancar `npm run dev`, hay que **iniciar sesión** para ver la app.

Pendientes/ideas futuras de auth (no hechas): "cambiar mi contraseña" para el propio usuario;
expiración/refresh de token más fina; rate-limiting del login; ampliar auditoría a más acciones.

## Goal we are working toward

Módulo documental de inventario para importar tarifas desde PDFs de proveedores/hoteles. Flujo:

1. Registrar documento.
2. Subir PDF.
3. Extraer texto del PDF.
4. Analizar el texto con IA real (Anthropic/Claude).
5. Crear candidatos staging revisables.
6. Revisar/aprobar/rechazar candidatos manualmente (en tablas, a escala).
7. Publicar solo candidatos aprobados al inventario operativo (manual, con dry-run + confirmación).
8. Mantener trazabilidad del origen documental y poder retirar lo publicado.

El flujo nunca publica automáticamente. La revisión humana es obligatoria.

## Stack y arranque

- React + TypeScript + Vite (frontend) · Express (backend, `server/index.ts`) · Prisma + SQLite
  (`prisma/dev.db`).
- API local en `http://localhost:8787`; Vite en `http://localhost:5173` (CORS para 5173/5174).
- `npm.cmd run dev` arranca API + Vite con `concurrently`.
- Extracción PDF con `pdfjs-dist` (build legacy) en `server/pdfTextExtraction.ts`.
- IA real con Anthropic/Claude vía SDK oficial `@anthropic-ai/sdk` en `server/aiDocumentAnalysis.ts`.
  Alternativa OpenAI (Responses API vía `fetch`) si `AI_PROVIDER=openai` y `AI_API_KEY`; el
  proveedor principal es Anthropic.
- Variables en `.env` local (NO versionado; solo `.env.example` con valores vacíos):
  ```
  AI_PROVIDER=anthropic
  ANTHROPIC_API_KEY=
  AI_MODEL=claude-sonnet-4-5
  ```

## Sidebar v2 + navegación por URL — HECHO (commit `85d5488`, build OK, 31/31 tests, verificado por capturas)

Se rediseñó el menú lateral y se migró la navegación a **rutas reales** (router propio con History
API, sin dependencias). El cuerpo de las páginas NO se tocó (capa fina URL↔página).

- **Router**: `src/router.ts` (`Page`, `pageFromPath`, `routeForPage`). La URL es la fuente de
  verdad; `App.tsx` deriva `currentPage` de la ruta, navega con `navigatePath` (pushState), escucha
  `popstate` (atrás/adelante) y normaliza rutas desconocidas (p. ej. `/`, post-`/callback`) a
  `/nuevo-registro`. Rutas: `/nuevo-registro`, `/existente/buscar`·`/existente/aprobar`,
  `/inventario/documentos-ia`, `/admin/usuarios`, `/auditoria/acciones`. `main.tsx` sin cambios (no
  hay react-router). El flujo Zoho `/callback` sigue igual (early-return con `window.location`).
- **Sidebar v2** en `src/components/sidebar/`: `sidebar.config.ts` (config centralizada: secciones,
  items, children, permisos, badges, `status:"disabled"`), `icons.tsx` (set SVG inline, sin libs),
  `useSidebar.ts` (colapso persistido en `localStorage` `viajes-velero-sidebar-collapsed`, drawer
  móvil, submenús), `Sidebar.tsx` + `SidebarSection.tsx` + `SidebarItem.tsx`. Estados: activo
  (`aria-current`), hover, deshabilitado, submenú animado; **colapsable** (rail de iconos +
  tooltips), **drawer móvil** (hamburguesa + overlay + Escape + cierre al navegar), accesibilidad
  (`aria-expanded`, focus visible) y `prefers-reduced-motion` (global). Identidad conservada
  (azul-petróleo de marca + acento verde, calibrado más vivo para el fondo oscuro).
- **Permisos**: la config soporta 5 roles (`SidebarRole`) pero el backend sigue ADMIN/USER →
  mapeo `ADMIN→admin`, `USER→comercial`. Resultado igual que antes: USER ve solo Nuevo registro y
  Existente; ADMIN ve todo. Items sin permiso se ocultan; secciones vacías desaparecen.
- **Items "próximamente"** (deshabilitados, en gris, sin click): Publicar documento, Roles y
  permisos, Perfiles, Logs del sistema, y el submenú "Nueva con 1/2/3 opciones". Para activarlos:
  crear su pantalla y quitar `status:"disabled"` en `sidebar.config.ts`.
- **Cómo añadir una opción**: editar `sidebar.config.ts` (un objeto en la sección; `icon` por nombre
  de `icons.tsx`; `route` real o `status:"disabled"`; `permissions`; `badge`). Nada hardcodeado en
  los componentes.
- **Verificación**: build (64 módulos) + 31/31 tests + Edge headless: expandido, colapsado (rail +
  tooltip), submenú, navegación con cambio de URL y **botón atrás del navegador**, item activo por
  ruta, items deshabilitados en gris y **drawer móvil** (390px) con overlay. Cero errores de React.
- **Fuera de alcance** (no hecho): crear las pantallas de los items deshabilitados y ampliar el
  modelo de roles en backend.

## Barra superior (Topbar) + limpieza CSS — HECHO (commit `0badc59`, build OK, 31/31 tests, verificado por capturas)

- **Topbar** (`src/components/Topbar.tsx`): barra superior pegajosa con breadcrumb a la izquierda
  ("Viajes Velero / <sección>", el label se deriva de `currentPage` en `App.tsx`) y a la derecha
  **campana** (popover "No tienes notificaciones" — honesto, sin contador falso), **ayuda** (popover
  con texto breve) y **menú de usuario** (avatar con iniciales + nombre + rol + chevron → dropdown
  con email, badge de rol y "Cerrar sesión"). Los desplegables cierran al pulsar fuera o con Escape
  (`aria-haspopup`/`aria-expanded`). En `App.tsx` el shell autenticado se envolvió en
  `<div className="main-area">` (flex column: Topbar + `<main>`). CSS `.topbar*`/`.main-area` con
  tokens del sistema (sin glassmorphism). En móvil la topbar deja hueco al botón hamburguesa.
- **Limpieza CSS**: eliminado el CSS muerto del sidebar antiguo en `styles.css` (`.sidebar`,
  `.steps*`, `.sidebar__*`, `.sidebar .brand-block`, sus `@media` y la referencia en comentario).
  Además se corrigió un `@media (max-width:1024px)` que ponía `.app-shell` a 1fr (rompía el sidebar
  v2 entre 901–1024px): ahora el cambio a una sola columna solo ocurre a ≤900px (modo drawer).
- **Verificación**: build (65 módulos) + 31/31 tests + Edge headless (topbar por defecto, dropdown
  de usuario con "Cerrar sesión", popover de campana, y cambio de breadcrumb + item activo al
  navegar a Inventario). Cero errores de React.
- **Fuera de alcance**: la campana/ayuda son honestas pero sin fuente de datos real todavía (no hay
  sistema de notificaciones); conectar cuando exista.

## "Mi cuenta" (cambiar la propia contraseña) — HECHO (commit `a652ef9`, build OK, 31/31 tests, verificado por capturas)

Primer módulo deshabilitado activado: **Perfiles → "Mi cuenta"**.
- **Backend**: `changeOwnPassword(userId, current, new, keepToken)` en `server/auth.ts` (verifica la
  contraseña actual, actualiza el hash e invalida las DEMÁS sesiones, conserva la actual). Endpoint
  `POST /api/auth/change-password` (cualquier usuario autenticado) con `changePasswordSchema` (zod) y
  auditoría `PASSWORD_CHANGE`. apiClient `changeOwnPasswordApi`.
- **Frontend**: `src/components/admin/MiCuentaPanel.tsx` (datos del usuario + form actual/nueva/
  repetir, valida ≥8 y coincidencia). Ruta nueva `profile` → `/admin/perfiles` en `src/router.ts`.
  El item "Perfiles" del sidebar se activó como **"Mi cuenta"** (sigue en la sección admin para no
  descuadrarla). Además se añadió **"Mi cuenta" al menú de usuario del topbar** (accesible a todos
  vía dropdown; el Topbar recibió `onNavigate`). `AuditPanel` etiqueta `PASSWORD_CHANGE`.
- **Verificado** con Edge: error de contraseña actual incorrecta, cambio OK ("otras sesiones
  cerradas"), y revertido al valor original (admin sigue con `velero-admin-2026`).
- Quedan deshabilitados: Roles y permisos, Logs del sistema, Publicar documento, "Nueva con
  1/2/3 opciones". Siguiente decisión del usuario sobre cuál sigue.

## Navegación del app

La app exige **login** (ver "Autenticación y roles"). Tras entrar, `App.tsx` muestra el shell con
el sidebar v2 (`src/components/sidebar/`, ver "Sidebar v2 + navegación por URL"). La navegación es
por **rutas** (`src/router.ts`); las páginas internas (`Page`) se **gatean por rol**:

- **Nuevo registro** y **Existente** (ambos roles): flujos comerciales (solicitud → propuesta →
  CRM Zoho). Ya **persisten en BD real** (ver "Opción B"). Usan `/api/commercial/*`,
  `/api/search/*`, `/api/crm/*`.
- **Inventario documental** (solo ADMIN; id `"inventory"`, antes `"mcp"`): `<InventoryDocumentsPanel />`
  con toggle interno "Documentos" / "Catálogo publicado".
- **Usuarios y permisos** y **Auditoría** (solo ADMIN): `components/admin/UsersPanel.tsx` y
  `AuditPanel.tsx`.

El **Usuario** (rol USER) solo ve *Nuevo registro* y *Existente*. El pie del sidebar muestra el
usuario y "Cerrar sesión".

## Modelo de datos (Prisma, `prisma/schema.prisma`)

- Documental: `SourceDocument`, `DocumentExtraction`, `ImportIssue`, `StagingAccommodation`,
  `StagingAccommodationRate`, `StagingAccommodationAdjustment`, `StagingAccommodationPolicy`,
  `StagingAccommodationBlackoutDate`, `StagingActivity`, `StagingActivityRate`,
  `StagingActivityPolicy`. Los hijos de staging caen por `onDelete: Cascade`.
- Operativo: `Accommodation`, `AccommodationRate`, `Activity`, `ActivityRate` — con campos de
  trazabilidad nullable `sourceDocumentId`, `sourceStagingId` (y `currency` en tarifas), añadidos
  vía `prisma db push` aditivo. NO borrar `dev.db` ni usar `migrate reset`.

## Endpoints actuales (backend)

Documental (todos bajo `/api/inventory`):

- `POST /documents` crear · `GET /documents` listar (incluye contadores
  `candidateCount`/`pendingReviewCount`/`approvedCount` por documento) · `GET /documents/:id`
  detalle (los `Decimal` de Prisma se serializan a number).
- `POST /documents/:id/file` subir/reemplazar · `DELETE /documents/:id/file` quitar archivo ·
  `PATCH /documents/:id` editar metadatos de control · `POST /documents/:id/analyze` extraer texto.
- `POST /documents/:id/ai-analyze` análisis IA de vista previa (no guarda) ·
  `POST /documents/:id/create-staging` crear candidatos · `POST /documents/:id/regenerate-staging`
  descartar y recrear.
- `PATCH /staging/:entity/:id` editar un candidato · `PATCH /staging/bulk`
  `{ entity, ids, reviewStatus }` cambio de estado en lote.
- `GET /documents/:id/publish-approved/dry-run` simular publicación ·
  `POST /documents/:id/publish-approved` publicar (idempotente por `sourceDocumentId`).
- `GET /documents/:id/published` trazabilidad de lo vivo ·
  `GET /documents/:id/unpublish/dry-run` simular retirada · `POST /documents/:id/unpublish` retirar.
- `GET /documents/:id/delete/dry-run` simular borrado · `DELETE /documents/:id` borrar documento
  (409 si tiene publicados).
- `GET /catalog` catálogo global del inventario publicado (con origen documental) ·
  `DELETE /published/:kind/:id` retirada granular (kind: accommodation | activity |
  accommodation-rate | activity-rate).

Eliminados: `/documents/:id/approve|reject|publish` (estado a nivel de documento) y
`/api/data/summary|catalog|import` (importación Excel). Siguen `/api/search/*` y `/api/crm/*`.

## Funcionalidad lista (validada en runtime)

- Crear documento, subir PDF, extraer texto (evita TEXT duplicado con incidencia INFO
  `TEXT_ALREADY_EXTRACTED`).
- Análisis IA real con Anthropic (o mock con aviso si falta `ANTHROPIC_API_KEY`).
- Crear / regenerar candidatos staging.
- Revisión a escala en **tabla** (`RateReviewTable`): selección múltiple, aprobar 1 clic por fila
  (aprueba también el padre, vía `handleApproveWithParent`), acciones en lote, edición en línea.
  Aplica a TODOS los tipos: tarifas, suplementos, políticas, fechas especiales (columnas vía
  `CandidateColumn[]`).
- Control de calidad (conteos por estado + advertencias previas a publicar).
- Dry-run de publicación + confirmación explícita; publicación idempotente.
- Trazabilidad de lo publicado por documento; retirar publicación (idempotente, solo por
  `sourceDocumentId`, recuperable) con dry-run + confirmación que lista qué se quita.
- Incidencias agrupadas por tipo; eventos INFO repetibles se "superseden" (solo la última queda
  activa). El panel muestra "N activa(s) (+M resuelta(s))".
- Lista de documentos con buscador y columna "Por revisar".

## Workspace del documento (UX por pestañas)

`DocumentWorkspace.tsx` (extraído de `InventoryDocumentsPanel.tsx`; ver "Extraer el workspace del
documento — HECHO"). El detalle se organiza en pestañas con contador:

- **Resumen**: archivo fuente, acciones del pipeline (Ejecutar análisis → Analizar con IA → Crear
  candidatos), contadores de staging, control de calidad, banner "aprobado sin publicar",
  regenerar candidatos, vista previa del análisis IA.
- **Pendientes / Aprobados / Rechazados**: tabla de candidatos del estado correspondiente.
- **Publicados**: trazabilidad en vivo + retirar publicación.
- **Incidencias**: incidencias agrupadas + extracciones.

Componentes clave: `RateReviewTable` (tabla genérica de candidatos), `StagingEditableCard` (editor;
se re-sincroniza con `useEffect` al cambiar desde fuera), `QualityControlPanel`, `ImportIssuesPanel`.

## Cambios recientes (rama `feat/documental-review-workspace`)

Commits (base `d866b1e`, más reciente arriba):

- `2ae64c7` Quitar la importación masiva por Excel del app (bloque "Datos y MCP" + explorador +
  endpoints `/api/data/*` + funciones apiClient). Los datos cargados NO se borran; el importador
  Excel sigue como CLI (`npm run prisma:import-rates`).
- `c544841` Columna "Por revisar" en la lista de documentos (contadores en `listInventoryDocuments`).
- `601397a` Rediseño: workspace por pestañas + tablas unificadas de revisión; backend de bulk,
  regenerar, dry-run, retirada y trazabilidad; superseding de incidencias; serialización de
  Decimals; buscador; limpieza de código muerto.

Limpieza ya hecha: eliminados `RatePriceSummary`/`extractAmountFromText`, estado de filtro
`reviewFilter`, botones/endpoints/APIs de aprobar/rechazar/publicar a nivel de documento, y CSS
sin uso (`.rate-prices`, `.bulk-toolbar`, etc.).

Nota Prisma: el IDE puede marcar `sourceDocumentId`/`sourceStagingId`/`rates` en tablas operativas
como inexistentes — es ruido del TS-server (cliente generado desactualizado). `tsc -b` no
typechquea `server/` (corre con `tsx`) y en runtime el cliente sí los conoce. Con la API detenida,
`npm.cmd run prisma:generate` lo limpia.

## Documento de prueba de referencia: "4R 4 estrellas"

- Archivo: `Tarifas_grupos_compra_2026_4R_4_estrellas[1].pdf` (PDF con capa de texto).
- La IA generó staging real: 1 alojamiento ("4R Salou Park Resort I", Salou), ~40 tarifas, 7
  suplementos, 17 políticas.
- Diagnóstico clave (ya resuelto): las tarifas traen el importe en `netAmount` (no `pvpAmount`)
  porque el PDF da precios netos; la publicación usa `pvpAmount ?? netAmount`. Los importes ya se
  muestran como número (no string).
- El estado de revisión del 4R se ha ido cambiando durante las pruebas (mezcla de pendientes y
  aprobados). No asumir un estado fijo: comprobar en la UI / `GET /documents/:id`.

## Trabajo recién completado (rama `feat/documental-review-workspace`, ya commiteado)

Los cuatro "próximos pasos" anteriores ya están hechos (build OK, 10/10 tests). Pendiente de commit:

- **Columna "Por revisar" accionable + orden**: en `InventoryDocumentsPanel.tsx` la lista se ordena
  por `pendingReviewCount` desc (copia, sort estable). El tag "N pendiente(s)" es ahora un botón
  (`status-tag--action`) que abre el detalle en la pestaña Pendientes (`handleViewDetail(id,
  "pendientes")`; nuevo parámetro opcional `initialTab`).
- **Trazabilidad en búsqueda operativa**: `Accommodation`/`Activity` (en `src/domain/types.ts`)
  tienen `sourceDocumentId?`/`sourceDocumentName?` (opcionales). `server/searchDb.ts` los resuelve
  con `loadSourceDocumentNames` (1 query, sin N+1) en ambas búsquedas. En `App.tsx` se muestra un
  badge "Origen: <doc>" (`.origin-tag`) en la tarjeta de alojamiento y como `title` en el chip de
  actividad.
- **Pruebas automatizadas**: `tests/documentFlow.test.ts` (sin frameworks; corre con `tsx`).
  `npm run test` ejercita crear → staging → aprobar en lote → dry-run → publicar → trazabilidad
  (incl. búsqueda) → idempotencia → dry-run retirada → retirar. Usa una BD SQLite TEMPORAL
  (`prisma/test-flow.db`, gitignored) creada con `prisma db push`; NO toca `dev.db`. En Windows el
  archivo temporal queda bloqueado al final (EPERM, normal): se borra al inicio de la corrida
  siguiente. Nuevo script `test` en package.json.
- **Refactor del panel**: se extrajeron dos módulos en `src/components/inventory/`:
  `inventoryFormatting.ts` (`getErrorMessage`, `formatAmount`, `stagingReviewStatusLabels/Options`)
  y `RateReviewTable.tsx` (`RateReviewTable`, `StagingEditableCard`, definiciones de campos y de
  columnas). El panel bajó de ~3150 a ~2510 líneas.

## Gestión del inventario publicado (ya commiteado, build OK, tests al día)

Tres funciones nuevas pedidas por el usuario (borrar documento, retirada granular, catálogo global):

- **Eliminar documento**: botón "Eliminar" en la columna Acciones de la lista. Hace dry-run
  (`GET /documents/:id/delete/dry-run`); si el documento tiene registros publicados, **se bloquea**
  con aviso ("retíralos primero"). Si no, muestra banner de confirmación (conteo de staging que se
  borra) y borra con `DELETE /documents/:id` (cascade de extracciones/incidencias/staging; NO toca
  el inventario operativo ni Excel; NO borra el archivo físico de storage/). Backend:
  `deleteInventoryDocument` / `dryRunDeleteInventoryDocument` / `DeleteDocumentValidationError`.
- **Retirada granular**: en la pestaña "Publicados", botón "Quitar … del inventario" por
  alojamiento/actividad y enlace "quitar" por tarifa. Confirmación inline. Backend:
  `unpublishPublishedItem(kind, id)` con kind ∈ accommodation | activity | accommodation-rate |
  activity-rate; ruta `DELETE /api/inventory/published/:kind/:id` (404 si no existe). Las tarifas de
  un alojamiento/actividad caen por cascade; quitar un alojamiento que esté en una propuesta CRM
  también elimina esa opción de propuesta (mismo comportamiento que la retirada por documento).
- **Catálogo global**: nuevo toggle de vista en el panel ("Documentos" / "Catálogo publicado"),
  componente `InventoryCatalogView.tsx`. Lista TODO el inventario operativo (todos los documentos e
  incluso filas de Excel sin documento), agrupado en Alojamientos/Actividades, con buscador y un
  badge "Origen: <documento>" (o "importado (Excel)"). Backend: `getPublishedInventoryCatalog`
  (resuelve nombres de documento en una sola query), ruta `GET /api/inventory/catalog`.

Archivos nuevos: `InventoryCatalogView.tsx`. Tipos en `documentImportTypes.ts`
(`DryRunDeleteDocumentResult`, `DeleteDocumentResult`, `PublishedItemKind`, `UnpublishItemResult`,
`Catalog*`, `PublishedInventoryCatalog`). apiClient: `deleteInventoryDocumentApi`,
`dryRunDeleteInventoryDocumentApi`, `getInventoryCatalogApi`, `unpublishPublishedItemApi` (+ helper
`deleteJson`). Las pruebas (`npm run test`) ahora cubren también catálogo, borrado bloqueado/
permitido y retirada granular.

## Edición de registro, archivo y simplificación (ya commiteado, build OK, tests al día)

- **Editar registro**: el formulario de registro se reutiliza para editar (botón "Editar" por fila →
  precarga y "Guardar cambios"/"Cancelar"). Backend `updateInventoryDocumentMetadata` +
  `PATCH /api/inventory/documents/:id` (valida nombre no vacío → 400). apiClient
  `updateInventoryDocumentApi`.
- **Reemplazar/quitar PDF**: en la pestaña Resumen del detalle, input de archivo con "Reemplazar
  archivo" + "Quitar archivo". Reemplazar = la subida existente (resetea extracción). Quitar:
  backend `removeInventoryDocumentFile` + `DELETE /api/inventory/documents/:id/file` (limpia campos
  del fichero, no borra el físico de storage/ ni el staging). apiClient
  `removeInventoryDocumentFileApi`.
- **Simplificar UI**: el formulario de registro es ahora plegable (botón "＋ Registrar documento");
  estado inicial guiado (`.empty-state`) con los 5 pasos cuando no hay documentos.
- **Limpieza**: eliminadas `getImportedCatalogDb`/`getInventorySummaryDb` (dead code en searchDb.ts).
  Renombrado el id de página `"mcp"` → `"inventory"` en App.tsx y Sidebar.tsx (NO confundir con
  `services/mcpTools`, que SÍ se usa: alimenta los flujos comerciales vía `mockData`/`searchService`/
  `mockDb` — NO son dead code).

## Frontend: auditoría + pulido (commit `d58dbcc`)

Se auditó el frontend con la lente de la skill `impeccable` (+ `emil-design-eng`,
`redesign-existing-projects`) y se aplicó un pase de pulido **sin tocar funcionalidad ni flujos**:

- **Visual (P0)** en `src/styles.css`: `.section-card` sin `backdrop-filter` (glassmorphism), radio
  24→16px y una sola elevación (borde + sombra suave); `.staging-group` sin borde lateral de color
  (side-stripe); fondo del `:root` cambiado del degradado crema/arena a off-white neutro `#eef2f5`.
- **Accesibilidad/responsive (P1)**: `:focus-visible` global (anillo de foco), `::placeholder` con
  contraste, `.table-wrap { overflow-x: auto }` (las tablas anchas ya no desbordan), media queries
  que **colapsan el sidebar < 900px**.
- **Microinteracciones (P2)**: transiciones en botones + bloque `prefers-reduced-motion`.
- **Error boundary (#12)**: `src/components/ErrorBoundary.tsx` envuelve `<App/>` en `main.tsx` →
  fallo de render controlado en vez de pantalla en blanco.

**Segundo pase de craft (commit `2815cc1`)** — `impeccable` + `emil-design-eng`, corrige bugs reales:
- **BUG corregido**: `.primary` y `.stack`/`.compact` NO estaban definidos en `styles.css` pese a
  usarse 21× en el panel (botones primarios sin destacar, grupos de botones sin layout). Definidos.
- **Tokens de diseño** en `:root` (`--bg/--surface/--ink/--muted/--brand/--accent/--border/--radius*/
  --shadow/--ease-out`).
- **Botón base cohesivo** para los `<button>` sin clase (antes gris por defecto del navegador) +
  `:hover` y `:active { scale(0.97) }` (feedback de pulsación, Emil). Las clases específicas
  (`.link-action`, `.ws-tab`, `.steps__item`, `.status-tag--action`…) conservan su aspecto.
- **Tipografía**: `letter-spacing -0.02em` + `text-wrap: balance` en titulares; `max-width: 72ch` +
  `text-wrap: pretty` en prosa.
- **Inputs**: foco con borde de acento + anillo. `.actions-row` en fila y centrado.

Pendientes del informe NO aplicados: #11 (extraer workspace, ver abajo). **Verificación visual de
ambos pases: pendiente de que el usuario abra la app (`npm run dev`)**; no hay navegador en CLI
(el Chromium de Playwright/gstack quedó bloqueado por el proxy). Si algún ajuste visual no convence
(p. ej. el restyle de los `<button>` sin clase), es CSS y se afina rápido.

## Rediseño visual — "Consola de operaciones" (HECHO, commit posterior a `8b5c3da`)

El usuario eligió la **Dirección A: Consola de operaciones** (claro, denso, profesional) entre 3
propuestas. Objetivo intacto (herramienta operativa interna: documental + comercial). Solo CSS
(`src/styles.css`); funcionalidad y flujos sin tocar. Validado por captura (Edge headless).

Qué se hizo:
- **Tokens ampliados** en `:root`: paleta slate (`--bg/--surface/--surface-2/--ink/--ink-2/--muted`),
  marca (`--brand/--brand-700/--brand-050`), acento (`--accent`), y **estados** con tinte de fondo
  (`--ok/--warn/--danger/--info` + `*-bg`); radios (10/14), sombras (`--shadow-sm/--shadow`),
  `font-variant-numeric: tabular-nums` en datos.
- **Sidebar**: 264px, fondo de marca, ítem activo con barra de acento verde (`box-shadow: inset 3px`)
  — se eliminó el sand cálido `#f2c17d`; estados hover.
- **Tablas densas** (`table:not(.rate-table)`): contenedor `.table-wrap` con borde/radio; `thead th`
  sticky en mayúsculas + muted; zebra (`tr:nth-child(even)`); hover de fila. `.rate-table` conserva
  su estilo propio.
- **status-tag** con punto de estado (`::before`) para lectura rápida; `status-pill`/`alert`
  tokenizados a estados.
- **Cards** más planas (`--radius-lg`, `--shadow-sm`).

Próximos refinamientos visuales posibles (no hechos): escala tipográfica más marcada en titulares
de sección; estilizar el texto de la columna "Estado" como pill; revisar densidad de la
`.rate-table` para alinearla al nuevo sistema; modo oscuro como variante (Dirección C) si se quisiera.

## Extraer el workspace del documento — HECHO (commit `a7de364`, build OK, 31/31 tests, verificado por capturas)

El detalle/revisión se extrajo de `InventoryDocumentsPanel.tsx` a un componente propio
`src/components/inventory/DocumentWorkspace.tsx` (2310 líneas). El panel bajó de **2932 → 642
líneas** (solo lista + formulario + toggle de catálogo). Contrato:
`<DocumentWorkspace key={documentId} documentId initialTab reloadToken onChanged onClose />`.

- El workspace **gestiona su propio estado, errores/feedback y subida de archivo** (reemplazar/
  quitar el PDF del detalle); ya no comparte `selectedFiles` con la lista. Carga su detalle +
  trazabilidad en un `useEffect([documentId, reloadToken])`. Se monta con `key={documentId}`, así
  que cada documento arranca limpio (no hay reset manual).
- `onChanged` = `loadDocuments` del panel (refresca contadores/estado de la lista tras subir/quitar
  archivo, extraer texto, publicar, retirar y retirada granular — exactamente donde antes se
  llamaba a `loadDocuments`). `onClose` cierra el detalle. `initialTab` abre en una pestaña concreta
  (la columna "Por revisar" sigue abriendo en "Pendientes"). `reloadToken` se incrementa al editar
  los metadatos del documento abierto, para refrescarlo en silencio sin desmontarlo.
- Las etiquetas compartidas (`targetTypeLabels`, `statusLabels`, `extractionStatusLabels`) se
  movieron a `inventoryFormatting.ts`; las propias del workspace (incidencias, extracción, QC,
  `ImportIssuesPanel`, `QualityControlPanel`, etc.) viven en `DocumentWorkspace.tsx`.
- **Verificación**: build limpio (58 módulos) + 31/31 tests + recorrido con Edge headless
  (Playwright) que inició sesión, abrió el documento "4R 4 estrellas" y pulsó las 6 pestañas
  (Resumen/Pendientes/Aprobados/Rechazados/Publicados/Incidencias) capturando cada una. Todas
  renderizan (tablas de revisión, dry-run/publicar, trazabilidad con "Ver lo publicado", incidencias
  + extracciones) sin errores de React; el único 404 de consola es `favicon.ico` (preexistente). El
  "Cerrar detalle" desmonta el workspace correctamente.

## PRÓXIMA GRAN TAREA (decidida): migrar el flujo comercial a BD real — "Opción B"

**Problema (hallazgo crítico de la revisión técnica):** el flujo comercial (páginas *Nuevo
registro* / *Existente*) **mezcla fuentes de datos**:
- La búsqueda de alojamientos/actividades usa la **BD real** (`searchAccommodationsApi` →
  `server/searchDb.ts` → Prisma).
- Pero el armado de la propuesta y la persistencia usan **datos mock en memoria**:
  - `src/services/proposalService.ts` calcula precios con `findAccommodationRate`/`findActivityRate`
    desde `src/services/searchService.ts` → `src/data/mockData.ts`.
  - `src/services/requestService.ts` y `src/services/crmService.ts` guardan cliente/solicitud/
    propuesta en `src/data/mockDb.ts` (memoria → **se pierde al refrescar**).
- Consecuencia: como los `id` reales de BD no existen en el mock, una propuesta puede salir **sin
  precios o incorrectos**.

**Decisión del usuario: Opción B — migrar a BD real.** Progreso por incrementos:

**✅ Incremento 1 (HECHO, commit `d3497ee`, verificado en runtime): backend de persistencia.**
- `server/commercialDb.ts`: `upsertClientFromIntakeDb`, `findClientByEmailDb`, `saveTripRequestDb`,
  `saveTripProposalDb` (con opciones; `accommodationId`/`activityId` son FK reales del inventario),
  `approveTripProposalDb` (atómico), `getClientTripRequestsDb`.
- Endpoints `/api/commercial/*`: `GET/POST clients`, `GET clients/:id/trip-requests`,
  `POST trip-requests`, `POST proposals`, `POST proposals/:id/approve`.
- apiClient: `findClientByEmailApi`, `upsertClientApi`, `saveTripRequestApi`, `saveTripProposalApi`,
  `approveTripProposalApi`, `getClientTripRequestsApi`.
- Esquema Prisma: enums `RequestStatus`/`ProposalStatus` alineados con el dominio; +`summaryText`,
  +`accommodationNameSnapshot`, +`priceBreakdownText` (push aditivo; las tablas estaban vacías).

**✅ Incremento 2 (HECHO): frontend recableado al backend; mocks eliminados.**
- `src/services/requestService.ts`: `upsertClientFromRequest` → `upsertClientApi` (async);
  `saveNormalizedTripRequest` → `saveTripRequestApi` (async); se quitó el check de cliente mock de
  `parseTripRequest`/`validateTripRequest`. `findCandidateOpportunities` ahora usa datos REALES
  (`getClientTripRequestsApi`: solicitudes previas del cliente → `ask_user`; si no → `create_new`).
- `src/services/proposalService.ts`: `buildProposal` usa la **tarifa real** del match
  (`rate.pvpAmount || rate.netSaleAmount`) y persiste con `saveTripProposalApi` (async);
  `approveProposal` → `approveTripProposalApi`.
- `src/services/crmService.ts`: sin mockDb; `logCrmSyncAttempt` ya no persiste (log local);
  eliminadas `saveOpportunityToCrmMock`/`searchExistingOpportunities`/
  `prepareExistingOpportunityApprovalPayload` (muertas). `prepareNewOpportunityPayload`/
  `prepareCrmPayload` siguen (puras).
- `src/App.tsx`: `handleParseRequest` y `handleBuildProposal` ahora `async` con `await`.
- **Eliminados** `src/data/mockData.ts`, `src/data/mockDb.ts`, `src/services/searchService.ts`
  (dead tras migrar). `mcpTools.ts` ajustado.
- **Tests**: `tests/documentFlow.test.ts` añade el flujo comercial (crea Accommodation → upsert
  cliente → solicitud → propuesta con FK real → aprobar). Total **21/21**.

**✅ Validación end-to-end (HECHA con Edge headless + Zoho real, cliente de prueba desechable).**
Se recorrieron ambos flujos contra el stack real (BD + Zoho de producción) y se limpiaron los
registros de prueba al terminar:
- **Registro (Nuevo)**: normalizar → corregir destino en la revisión → buscar inventario (192
  alojamientos) → construir propuesta (precio real) → **enviar a Zoho** = deal creado correctamente
  (con contacto+cuenta "PRUEBA VALIDACION" y las opciones en `Description`). ✓
- **Actualización (Existente)**: buscar por email (encontró el deal tras indexar) → **aprobar
  opción** = OK. ✓
- Limpieza: deal/contacto/cuenta borrados de Zoho (200 SUCCESS) y cliente de prueba borrado de
  `dev.db` (cascade).

**Hallazgos de la validación (pendientes de decidir si se corrigen):**
1. **Zoho necesita el bundle CA para salir tras el proxy TLS corporativo.** `npm run dev` arranca el
   backend SIN el CA → las llamadas a Zoho fallan con `fetch failed` (500). Arrancar con
   `NODE_EXTRA_CA_CERTS=/c/Users/User/corp-ca-bundle.pem npm.cmd run dev` (o exportar esa var en el
   perfil del shell, o `NODE_OPTIONS=--use-system-ca` en Node 24). Sin esto, los pasos de Zoho NO
   funcionan aunque el código esté bien. *(Idea: añadir un script `dev:proxy` o documentarlo en el
   README; no se hardcodea la ruta en package.json porque es específica de esta máquina.)*
2. **El parser de texto libre no reconoce "Salou"** (su `destinationCatalog` en
   `src/services/requestService.ts` solo tiene Valencia/Gandia/Madrid/Barcelona), pero el inventario
   publicado es de Salou. Resultado: la solicitud queda con destino vacío y hay que **corregirlo a
   mano en el paso "Revisión normalizada"** (que existe justo para eso). *(Idea: ampliar el catálogo
   con Salou/Cambrils/etc., o que el parser extraiga el destino tras "en <ciudad>" como fallback.)*
3. **Latencia de indexado de Zoho:** buscar por email **justo después** de crear el deal devuelve 0;
   tras ~30 s ya aparece. La UI de Existente puede inducir a "no encontrado" si se busca demasiado
   pronto. *(Idea: aviso o reintento con backoff.)*

## Cobertura de tests del flujo de ACTIVIDADES — HECHO (commit `c642cc4`, build OK, 31/31 tests)

`tests/documentFlow.test.ts` añade una sección "Flujo documental de ACTIVIDADES" que espeja la de
alojamientos: crear documento (`targetType: "ACTIVITY"`) → staging de actividad vía análisis mock
(`detectedActivities`) → **sembrar tarifas/políticas de actividad directamente con Prisma** (el
análisis IA solo detecta la actividad, no sus tarifas) → aprobar en lote (omite la tarifa sin
`salePvpAmount`) → dry-run + publicar → trazabilidad (`getPublishedInventoryByDocument`) → búsqueda
operativa con origen (`searchActivitiesDb`, con `ageRangeText` para puntuar ≥50) → idempotencia →
catálogo global → retirada granular de tarifa y de actividad completa. Total **21 → 31 tests**.

## Endurecimiento de seguridad — PARCIAL (commit `0f3cd7b`, build OK, 31/31 tests, verificado en runtime)

- **`.env.example` genérico**: se quitaron las rutas reales con nombre de usuario
  (`/Users/anthony/...`) de `ACCOMMODATION_RATES_XLSX`/`ACTIVITY_RATES_XLSX`; ahora son placeholders.
- **Validación con `zod`** (ya era dependencia): nuevo `server/validation.ts` con `parseBody(schema,
  req, res)` (responde 400 con mensaje legible y devuelve null) + esquemas `loginSchema`,
  `createUserSchema` (valida formato de email), `updateUserSchema`. Cableado en los 3 endpoints de
  **auth** (`/api/auth/login`, `POST/PATCH /api/auth/users`). Verificado vía API: email inválido y
  contraseña corta → 400; login vacío → 400; credenciales malas → 401. Login deliberadamente laxo
  (solo no vacío) para no bloquear credenciales existentes. Los esquemas descartan claves
  desconocidas (no rompen clientes con campos extra). **Pendiente**: extender `zod` a los endpoints
  comerciales (`trip-requests`/`proposals` pasan `request.body as never` sin validar) y de inventario
  — se dejó fuera a propósito para no interferir con la verificación end-to-end del flujo comercial
  con Zoho (riesgo de rechazar payloads válidos antes de validarlos). Hacerlo tras esa verificación.
- **`xlsx` (CVEs)**: confirmado que la **librería** `xlsx` solo se usa en el CLI
  `prisma/importRates.ts` (las referencias en `InventoryDocumentsPanel.tsx` son solo el atributo
  `accept=".xlsx"` de un `<input type=file>`, no la librería). Procesa Excel locales de confianza por
  CLI, fuera de la superficie de ataque del servidor/app. No se cambió la dependencia (regla: no
  `npm audit fix --force`). Mitigación futura si se quisiera: fijar versión/parchear o migrar a
  `exceljs` en el importador.

## Otros próximos pasos sugeridos (no iniciados)

- Extender la validación `zod` a los endpoints comerciales y de inventario (ver arriba).

## Reglas y restricciones

- No borrar `prisma/dev.db` ni `storage/`.
- Flujos comerciales (Nuevo/Existente, CRM/tratos): el usuario aprobó migrarlos a BD real
  ("Opción B", ver sección "PRÓXIMA GRAN TAREA"). Antes de esa decisión la norma era no tocarlos.
- No ejecutar `npm audit fix` ni `npm audit fix --force`.
- No hacer commit automáticamente (solo cuando el usuario lo pide). No imprimir claves de `.env`.
- Mantener español neutro/latino en la UI. Usar "trato(s)" en vez de "oportunidad(es)" en el CRM.
- Antes de cambios relevantes ejecutar `git status`. Ejecutar `npm.cmd run build` al cerrar bloque.
- No publicar ni retirar automáticamente; siempre dry-run + confirmación humana.

## Comandos útiles

```powershell
cd "C:\Users\User\Documents\Viajes Velero Ops"
git status
npm.cmd run build                 # tsc -b && vite build
npm.cmd run test                  # pruebas del flujo documental (BD SQLite temporal)
taskkill /F /IM node.exe          # liberar :8787 / DLL de Prisma
npm.cmd run dev                   # API :8787 + Vite :5173 (la app PIDE LOGIN; admin desde .env)
# Para que ZOHO funcione tras el proxy TLS, arrancar con el bundle de CA:
NODE_EXTRA_CA_CERTS=/c/Users/User/corp-ca-bundle.pem npm.cmd run dev
npm.cmd run prisma:push           # db push aditivo (no reset)
npm.cmd run prisma:generate       # con la API detenida si da EPERM
npm.cmd run prisma:import-rates   # (CLI) resembrar base desde Excel, si hiciera falta
```

Notas de entorno:

- Remoto git: `origin` = `https://github.com/aquinatoa/Viajes-Velero`. Ramas `main` y
  `feat/documental-review-workspace` ya empujadas. Trabajar en la rama de feature y, al terminar un
  bloque, `git push`.
- En este equipo `npm install` puede requerir `NODE_OPTIONS=--use-system-ca` por interceptación
  TLS corporativa (sin desactivar `strict-ssl`). **`bun` NO respeta ese flag**: usa
  `NODE_EXTRA_CA_CERTS=/c/Users/User/corp-ca-bundle.pem` (bundle de las CA raíz de Windows que
  exporté para que `bun install` funcione tras el proxy TLS).
- Si `prisma:generate` falla por DLL bloqueada (`EPERM`), detén el proceso node de la API antes.

## Entorno de skills de Claude Code (instaladas esta sesión, fuera del repo)

En `~/.claude/skills/` (NO versionado; `.claude/` está en `.gitignore`):

- **gstack oficial** (`garrytan/gstack`, de Garry Tan, MIT) — skills `review`, `qa`, `investigate`,
  `careful`, `guard`, `devex-review`, `plan-*`, etc. Se instaló con `./setup` (requiere `bun`).
  Binario `browse.exe` compilado, pero la descarga de **Chromium (Playwright) quedó bloqueada por el
  proxy corporativo**, así que `/browse` y el QA con navegador real no funcionan aún (pendiente:
  `playwright install chromium` apuntando a la CA). OJO: el repo `greencm/gstuck` que se probó
  primero NO es el oficial (es un fork de terceros "telemetry-removed"); se eliminó.
- **Skills de diseño** (vía `npx skills add … --global`). Inventario completo instalado y ya
  cargado (verificado tras reiniciar Claude Code):
  - `emil-design-eng` — filosofía de Emil Kowalski: pulido de UI, componentes, animación, detalles.
  - `impeccable` — diseñar/rediseñar/criticar/auditar/pulir UI; vocabulario de diseño (Paul Bakaus).
  - `design-taste-frontend` (v2) — frontend "anti-slop" para landings/portfolios/rediseños.
  - `design-taste-frontend-v1` — versión v1 original (compatibilidad).
  - `high-end-visual-design` — diseño tipo agencia premium (fuentes, espaciado, sombras, cards).
  - `minimalist-ui` — interfaces editoriales minimalistas (monocromo cálido, bento plano).
  - `industrial-brutalist-ui` — UI brutalista/terminal para dashboards densos.
  - `gpt-taste` — UX/UI + motion GSAP avanzado (AIDA, bento, scrolltriggers).
  - `brandkit` — generación de imágenes de brand-kit / identidad.
  - `imagegen-frontend-web` — imágenes de referencia de diseño web (1 por sección).
  - `imagegen-frontend-mobile` — conceptos de pantallas de app móvil (solo imágenes).
  - `image-to-code` — generar diseño en imagen y luego implementarlo (Codex).
  - `stitch-design-taste` — genera `DESIGN.md` para Google Stitch.
  - `redesign-existing-projects` — auditar y elevar webs/apps existentes sin romperlas.
  - `full-output-enforcement` — evita truncado del LLM; fuerza salida completa.
- **gstack** — expuesta como skill `gstack` (navegador headless para QA/dogfood; Chromium PENDIENTE
  por el proxy). Sus sub-skills (`review`, `qa`, `investigate`, `careful`, `guard`, `devex-review`,
  `plan-*`, `ship`…) viven en `~/.claude/skills/gstack/`.
- **Encaje**: las de diseño elevan el acabado visual; útiles si se pule la UI (hoy es funcional, no
  de consumidor). `impeccable`/`emil-design-eng`/`redesign-existing-projects` son las más relevantes
  para mejorar este panel. `review`/`qa` de gstack, para revisión de código.
- Las skills se enumeran **al arrancar** Claude Code: tras instalar más, **reiniciar** para usarlas.

## Validación visual del frontend (capturas automáticas)

Sí se puede validar el frontend por capturas **sin descargar Chromium** (que el proxy bloquea):
usar el **Edge del sistema** vía Playwright (instalado en `~/.claude/skills/gstack/node_modules`).
Patrón usado (commit de validación visual): arrancar `npm run dev`, y desde `~/.claude/skills/gstack`
ejecutar un script node ESM con
`chromium.launch({ channel: "msedge", headless: true })` → `page.goto("http://localhost:5173")`
→ `page.screenshot(...)` guardando los PNG en la raíz del repo, leerlos y borrarlos. Sirve para
verificar layout/responsive (probado a 1440px y 390px). No hace falta permiso extra: solo arrancar
los servidores y ejecutar Edge headless. (Así se cazó y corrigió una regresión de `white-space` que
desbordaba el sidebar.)

---

# Septiembre de 2026

> Tres semanas sobre el módulo documental y el principio del comercial. Todo lo de aquí abajo es
> posterior al 26/08/2026 y **manda sobre lo anterior**.

## En una línea

La lectura de tarifas se rehízo entera porque **leía mal los precios**, y al publicarlos en
producción salieron cuatro fallos más en la cadena. Hay **1.184 tarifas publicadas** y el
catálogo se cotiza bien para el cliente general; lo que no se puede cotizar hoy son las
**actividades**, y para el turoperador suizo solo se ve una parte del catálogo.

## El módulo documental, rehecho

Siete cambios, todos nacidos de un fallo medido con los documentos reales de Oravia.

**La IA no veía el documento.** Se le mandaba solo el texto extraído del PDF, que sale en el orden
interno del fichero y no en el que se ve. En una tabla eso destruye la correspondencia entre filas y
columnas: en la tarifa de grupos de PortAventura los precios llegaban intercalados con los días del
calendario. De 386 importes colocaba 128, y los del primer bloque quedaban bajo el producto de al
lado. Ahora el PDF se adjunta a la petición y el modelo lo lee viendo la página.

**Un documento denso no cabe en una respuesta.** Pidiendo los 386 precios de una vez se agotaba el
límite de longitud y el JSON quedaba a medias. La lectura va ahora en dos fases: primero el índice
—qué productos hay— y después **una lectura por producto**, mirando solo su tabla. El fichero viaja
en todas las llamadas marcado como cacheable.

**Se lee el documento que manda el proveedor, no solo PDF.** El selector ofrecía Excel, Word, CSV e
imágenes pero por detrás solo se sabía leer PDF: se subía un `.xlsx` y el documento se quedaba
muerto sin explicar nada. Ahora se leen PDF, Excel (`.xlsx/.xls/.xlsm`), CSV, texto e imágenes. Word
y ZIP siguen sin poder leerse y se han quitado del selector. El techo de texto subió de 30.000 a
900.000 caracteres: el maestro de hoteles son 731.000.

**Una hoja de cálculo no viene ordenada por producto.** El recorte por rango de filas fallaba con
los dos hoteles California, cuyas filas están en dos tramos separados (2-11 y 337-356) y solo se
veía el primero. Ahora se recorta **buscando por nombre**, y el rango queda como plan B.

**Una comprobación provocaba el fallo que debía detectar.** El prompt decía «deberían salir
exactamente N tarifas», y esa cifra se convertía en un tope: el modelo veía 30 filas y se paraba en
10. Ahora la cuenta es orientativa, y el aviso de descuadre mira en los dos sentidos: si faltan y si
sobran. Antes solo miraba si faltaban, y por eso Caribe Aquatic Park se publicó con las 32 tarifas
de Ferrari Land sin que saltara nada.

**Leer ya no depende de que el navegador aguante.** Con la petición abierta varios minutos el
navegador se rendía antes que el servidor: la pantalla daba error mientras el trabajo seguía y
terminaba bien, y al morir la petición no se llegaba a guardar los candidatos. Ahora contesta 202 al
momento, el documento queda en `ANALYZING` y la pantalla pregunta cada cinco segundos. Si el
servidor se reinicia a media lectura, al arrancar los rescata.

**Fuera la lectura duplicada.** El asistente llamaba a `ai-analyze` y después a `create-staging`,
que hace el mismo análisis. La primera no guardaba nada. Cada documento costaba el doble de tiempo y
de tokens para nada. El asistente pasó de cinco pasos a cuatro.

**Modelo y techo de salida** salen ahora de una tabla por modelo (`MODEL_OUTPUT_CEILINGS`): pedir
más de lo que admite es un 400. `AI_MODEL` vacío usa `claude-opus-5`, que es el validado. En
producción hay que ponerlo **explícito**, para que un cambio de código no cambie solo lo que corre
en el servidor del cliente. Sin probar: `claude-sonnet-5`, la mitad de precio, que desde el reparto
por producto podría bastar.

### Medido con la tarifa de grupos de PortAventura

| | Antes | Ahora |
|---|---|---|
| Tarifas extraídas | 128 de 386 | **386 de 386** |
| Reparto entre los 8 productos | corrido un bloque | **exacto** |
| Maestro de 29 hoteles | no se podía subir | **646 de 646** |

Las 646 del maestro están contrastadas una a una contra la columna `neto venta` del Excel. Los dos
únicos desajustes son medio céntimo de redondeo (239,625: el Excel muestra 239,62 y se publica
239,63, que es la regla de la app).

### Ficheros que cambiaron

- `server/aiDocumentAnalysis.ts` — el grueso: adjunto nativo, dos fases, recorte por nombre, avisos.
- `server/documentTextExtraction.ts` (nuevo) — clasifica el documento y elige cómo leerlo.
- `server/spreadsheetTextExtraction.ts` (nuevo) — vuelca las hojas conservando **el número de fila
  del Excel**, para que «mira la fila 214» sea una instrucción y no un gesto.
- `server/index.ts` — lectura en segundo plano, cola, rescate al arrancar.
- `src/services/apiClient.ts` — `esperarLecturaDeDocumento()`, sondeo cada 5 s con tope de 30 min.
- `src/components/inventory/NewDocumentDropzone.tsx` y `DocumentWorkspace.tsx` — los pasos.

## Lo que salió al publicar en producción

Publicar destapó cuatro fallos que la lectura no enseña.

**No existía `ActivityPolicy`.** Las condiciones de una actividad se plegaban dentro de
`descriptionText` como una cadena, con un aviso en el propio código que admitía que se perdía su
estructura. En PortAventura eso son **las gratuidades** (una entrada gratis por profesor cada 10
escolares) y el mínimo de 20 personas de pago: datos que cambian el precio de un presupuesto. Hay
tabla nueva y migración `20260909224750_politicas_de_actividad`.

**Se inventaba un alojamiento.** En un documento de solo actividades las condiciones generales iban
a un alojamiento fabricado con el nombre del documento. En producción eso metió al catálogo un
«hotel» llamado *PortAventura · Entradas grupos parques 2027* con cero tarifas.

**Las actividades se publicaban sin ubicación.** No se heredaba la del documento, como sí se hace
con los alojamientos. Las 386 tarifas de PortAventura quedaron con `locationMain` a null, y la
búsqueda puntúa por ubicación: sin ella la actividad es **inencontrable**.

**«Cualquier cliente» no valía para el cliente suizo.** El filtro era `!rate.clientSegment ||
rate.clientSegment === wantedSegment`, así que una tarifa guardada como `GENERIC` solo aparecía si
la búsqueda pedía `GENERIC`. El lienzo manda siempre el canal —por defecto `GENERIC`—, así que la
cotización normal nunca estuvo rota. Lo que rompía es cotizar para el **turoperador suizo**: al
pedir `SWISS_TTOO` desaparecía todo el catálogo general y solo quedaba lo pactado con ellos.

Medido en el mismo Salou, 18-22/05/2027:

| Canal | Servidor (código viejo) | Con el arreglo |
|---|---|---|
| Cliente general | 12 alojamientos | 12 |
| Turoperador suizo | **2** | 12 |

Ojo con lo que decía la primera versión de esta sección: «las 1.184 tarifas no se ofrecen al
cotizar». Es falso, y salió de probar la API a mano sin mandar `clientSegment`, que es algo que la
app no hace nunca. Comprobar por la API está bien; comprobar con un cuerpo que la app no manda, no.

`scripts/mover-condiciones-a-actividades.mjs` arregla los documentos ya publicados sin volver a
pagar una lectura de IA: recoloca las condiciones, repone la ubicación y retira el alojamiento
falso. Tiene ensayo en seco por defecto y `--aplicar` para escribir. **Pendiente de ejecutar en
producción** sobre el documento `cmtliiton0009fhkj2iy4cjkg`, y necesita el despliegue antes porque
escribe en la tabla nueva.

## Búsqueda y cotización (empezado)

**Un hotel puede estar en varias localidades.** En el maestro hay cadenas repartidas por la costa:
`4R Hotels 3* – Salou & Calafell`, `Cesar Augustus (Salou/Cambrils)`, `PortAventura World Roulette
(Vila-seca/Salou)`. La búsqueda comparaba la cadena entera, y no fallaba en la puntuación sino en un
**descarte previo**: se caían sin dejar rastro. Siete de los treinta y cinco publicados, **128
tarifas invisibles**. Ahora la localidad se parte por sus separadores y se compara cada trozo.
Buscando Salou se pasa de 8 alojamientos a 12.

**Dos hoteles no tienen localidad ninguna** —`Hotel California Garden` y `Hotel California Palace`—:
sus nombres en el Excel no la llevan y el documento se subió sin «Dónde está», que era lo correcto
con 29 sitios distintos. **Hay que editarlos a mano** y ponerles Salou. Son 60 tarifas.

**La tabla ancha tapaba el botón de aprobar.** Con muchas temporadas —el Hotel Viella tiene seis— la
matriz se hacía más ancha que la ventana y empujaba el botón fuera de la pantalla, sin forma de
llegar a él. `.mx-scroll` ya tenía `overflow-x: auto`, pero vive dentro de flex y grid, donde eso no
basta sin `min-width: 0`.

## Entorno local

Desde que la base pasó a PostgreSQL no había forma de probar nada que no fuera contra producción,
porque el arranque documentado exigía Docker.

```bash
npm run db:local -- --seed     # PostgreSQL embebido, sin Docker ni permisos de administrador
npm run dev                    # en otra terminal
```

Dos detalles que no son cosméticos:

- **El clúster se crea en UTF-8 a propósito.** `initdb` hereda la configuración regional y en un
  Windows en español lo crearía en WIN1252; producción es UTF-8, así que la base local fallaría
  justo donde producción funciona. Un «≥» en las condiciones de un hotel tumbaba la carga entera
  con `22P05`.
- **Los datos viven FUERA del proyecto**, en `%LOCALAPPDATA%\viajes-velero\pg-local`. Estaban en
  `.pg-local/` dentro del repositorio, que está en OneDrive: sincronizaba 81 MB de base viva y llegó
  a preguntar si se querían borrar 700 de sus ficheros internos. `.gitignore` no sirve de nada ahí,
  eso es cosa de git y no de OneDrive. Se puede mover con `VELERO_DB_DIR`.

`scripts/sembrar-catalogo-local.mjs` vuelca el maestro de hoteles a la base local sin pasar por la
IA, para tener datos con los que ejercitar búsqueda y cotización sin pagar lecturas. Comprueba que
`DATABASE_URL` sea localhost antes de escribir nada.

El servidor de desarrollo fija su puerto con `strictPort`: si el 5173 está ocupado **falla
diciéndolo**, en vez de irse a otro en silencio. No es opcional: `ZOHO_REDIRECT_URI` está dado de
alta apuntando a `http://localhost:5173/callback`.

**Cuidado con Zoho en local**: el `.env` local lleva las credenciales **reales de Oravia**. Cerrar
una solicitud de prueba crea un trato de verdad en su CRM.

## Estado real a 15/09/2026

> **Caducado en parte el 23/09/2026.** El despliegue automático funcionó ese día y el servidor sirve
> `a201040`. Lo demás de esta sección (actividades sin ubicación, `ESTIDIANTES 4R27 3E`) sigue
> pendiente de ejecutar en el servidor. Ver «Estado a 23/09/2026» al final.

**Catálogo en producción**: 35 alojamientos con 782 tarifas y 20 actividades con 402, de cinco
documentos. Los alojamientos se cotizan bien. Las **402 tarifas de actividad no aparecen nunca**,
porque se publicaron sin ubicacion y la busqueda descarta por ahi antes de puntuar.

**El despliegue automático no ha funcionado nunca.** `main` lleva 15 commits sin salir desde el
31/08 y producción corre código viejo. Se comprueba en un segundo: el catálogo público devuelve las
actividades **sin** la clave `policies`. Faltaba el secreto `SSH_SERVIDOR` —ya creado— y
**`SSH_CLAVE_PRIVADA` está corrupta**: el log da `Load key: error in libcrypto` y cae en
`Permission denied (publickey)`. Los otros tres secretos funcionan —llega al servidor y valida la
huella—, así que es solo esa clave. Se arregla volviendo a pegarla entera con sus saltos de línea, o
generando un par nuevo y poniendo la pública en el `authorized_keys` del servidor. Después,
*Actions → Desplegar → Re-run all jobs*.

Cuando entre desplegará los 15 commits de golpe, incluida la migración. El script de despliegue ya
ejecuta `prisma migrate deploy`.

**Sobra `ESTIDIANTES 4R27 3E`**: es un 4R Hotels 3* de una prueba antigua, con errata en el nombre y
sin temporada, y el maestro ya trae ese hotel. Está duplicado en el catálogo.

## Bloques pendientes de revisar

> **A 23/09/2026 esto ya no es así**: los bloques 2, 3, 4, 5 y 6 se trabajaron del 21 al 23. El
> estado de cada uno está en «Estado a 23/09/2026», al final. Se conserva lo de abajo tal cual.

El recorrido de la app tiene siete bloques. Solo el primero está trabajado.

**1 · Tarifas y documental — HECHO.** Queda: deduplicar los suplementos dentro de un mismo
alojamiento (el Excel repite las condiciones en cada fila y se generan cientos casi idénticos que
hay que revisar uno a uno), y las tareas de datos de más abajo.

**2 · Solicitud — SIN TOCAR.** `RequestCanvas.tsx`, 1.238 líneas, el componente más grande de la
app. Se pega el correo del colegio, la IA lo interpreta y salen destino, fechas, participantes,
edades y régimen. Nunca se ha ejecutado.

**3 · Búsqueda y cotización — EMPEZADO.** Arreglados el canal de cliente y las localidades
compuestas. Falta mirar la puntuación por ubicación y las zonas turísticas, la elección de tarifa
por edad, y el **500 de `POST /api/search/accommodations`** cuando el cuerpo no trae
`destinationText` (debería ser un 400 que diga qué falta).

**4 · Propuesta y PDF — SIN TOCAR.** `proposalPdf.ts`. Nunca se ha visto un PDF generado.

**5 · Envío y seguimiento — SIN TOCAR.** `proposalDelivery.ts`: referencia `ORV-2026-####`, página
pública, si el cliente la abrió, qué opción eligió, y el reloj de 40 días del depósito. En local el
correo sale **simulado** (sin variables `MAIL_*`), así que se puede recorrer entero sin que le
llegue nada a nadie.

**6 · Cierre al CRM — SIN TOCAR.** `zoho.ts`, 573 líneas. Con el aviso de las credenciales reales.

**7 · Usuarios, roles y auditoría — SIN TOCAR.**

Orden sugerido: terminar **3** y seguir con **4**, que van juntos y son el momento de la verdad de
todo lo anterior. Después el **2**,
y al final el **5** y el **6**.

### Tareas sueltas, por orden

1. ~~Arreglar `SSH_CLAVE_PRIVADA` y desplegar.~~ **Hecho el 23/09/2026**: el despliegue entró y el
   servidor sirve `a201040`. Qué se tocó exactamente para que entrara, por confirmar con Cristian.
2. Ejecutar `scripts/mover-condiciones-a-actividades.mjs cmtliiton0009fhkj2iy4cjkg`, primero en seco.
3. Borrar `ESTIDIANTES 4R27 3E` del catálogo.
4. Editar `Hotel California Garden` y `Hotel California Palace`: localidad Salou. Son 60 tarifas.
5. Decidir si el repositorio se mueve de la cuenta personal a la organización de Neointec.

## Ramas y pruebas

`main` está en `be63898`. Sin fusionar, en `fix/tabla-ancha-tapa-el-boton`:

```
1fe1015  Un hotel puede estar en varias localidades
62a5dee  La tabla ancha ya no empuja el boton de aprobar fuera de la pantalla
```

**75 pruebas** (`npm test`), no 31. Necesitan un PostgreSQL: toman `TEST_DATABASE_URL` o, si no,
`DATABASE_URL`, y crean su propio esquema temporal. Donde el documento diga «31/31» o «BD SQLite
temporal», está caducado.

> **A 23/09/2026**: `fix/tabla-ancha-tapa-el-boton` se fusionó el 15/09 (PR #3). `main` está en
> `4bb86e1`, igual que `origin/main`, sin ramas sin fusionar. Las pruebas son **198**.

## Estado a 23/09/2026

> Escrito el 24/09/2026 con lo hecho del 21 al 23 de septiembre. Fuentes: el git de `main` (14
> commits, de `93836c7` a `4bb86e1`), la sesión de trabajo de esos días,
> `App Oravia - 2026-09-21 - Transcripcion Fathom.md`, `PLAN-ACCION-Oravia.html`,
> `RECORRIDO-LOCAL-Oravia.html` y `correo-avance-oravia-23-09.md`. Manda sobre «Estado real a
> 15/09/2026» y sobre «Bloques pendientes de revisar».

### En una línea

El despliegue automático funcionó por primera vez el 23/09: el servidor `195.20.235.4` sirve
`a201040`, con todo lo de estos tres días menos el último commit. El presupuesto sale en tres
partes, las solicitudes de prueba se borran junto con su oportunidad de Zoho, los borradores viven
en el servidor y las actividades ya aparecen buscando por pueblo (en local; en el servidor falta
correr el script). Queda el bloque de idiomas, el subdominio, y verificar contra el servidor lo que
en local ya se vio.

### Lo que pasó, por día

**21/09.** Llegan tres correos. Javier: la edad no debe ser obligatoria, y los datos del cliente se
crean cada vez cuando deberían cogerse del CRM por el correo del contacto. Ruth, cinco puntos: cada
dirección crea el lead y duplica el contacto; poder ver los correos de cada oportunidad; idiomas
CAT, ENG y FR; no deja editar un borrador ya existente; todos los borradores deben poder editarlos
otros usuarios. El hosting, a Cristian: subdominio `presupuesto.oraviatravel.com` con registro A a
`192.20.235.4`. Se comprueba que el servidor está en `195.20.235.4`: el registro tiene un dígito
mal y no contesta.

Antes de la reunión se sube `93836c7`: la edad pasa de crítica a aviso en los tres sitios donde
bloqueaba (lectura del mensaje, validación antes de enviar, búsqueda de actividades, que devolvía
cero en vez de buscar). Y la búsqueda previa en Zoho deja de tragarse los errores: estaba en un
`.catch(() => null)`, así que un fallo de red se leía como «no existe» y se creaba otro contacto.
Además se busca también en el correo secundario, que `search?email=` no mira.

Para la formación de ese día se preparó un **manual de uso en HTML**, interactivo, con la marca de
Neointec leída del manual de identidad (imagotipo oficial de la página 24, seis colores, DM Sans
solo Regular y Bold): casillas por paso con barra de avance, sección de puntos de mejora con estado
(26 puntos: 10 funcionan, 2 listos sin desplegar, 10 pendientes, 4 decisiones), y una práctica
guiada con el correo de ejemplo de «Marta Ferrer, IES Jaume Balmes, Salou 18-22/05/2027». Se
publicó como artefacto de claude.ai. **No hay copia en la carpeta del cliente**; si hace falta el
fichero, por confirmar dónde quedó.

La **reunión con el equipo de Oravia** (11 participantes, transcripción bajada por la API de Fathom
en `App Oravia - 2026-09-21 - Transcripcion Fathom.md`) fue a resolver un fallo en directo: con una
petición real la app decía «no hay hoteles con tarifas para esas fechas». La causa era que la
petición no traía destino, solo la actividad, y el aviso no lo decía: se probaron 2026, 2027,
octubre y junio antes de caer en que faltaba el pueblo. Además el catálogo cargado es de 2027 y se
cotizaba 2026 sin que la app lo dijera. Y un correo en catalán no sacó ningún dato: hubo que
traducirlo a mano para seguir. La demo con la solicitud de prueba completa sí funcionó de punta a
punta (extracción, opciones, comparación con precio por alumno). El resumen de Fathom dice que la
solución es «hacer el destino obligatorio»; no es eso: ya lo es para buscar, lo que faltaba era
decir que faltaba, porque las peticiones reales llegan sin destino y a veces sin fechas.

Al revisar después de la reunión salió la raíz de lo que Ruth describe como «duplica el contacto»:
**la app no tenía el concepto de centro educativo**. En el CRM de Oravia la cuenta es el centro
(«CENTRE D'ESTUDIS JAUME BALMES», «Tot Turisme»); la app creaba la cuenta con el nombre de la
persona que escribe. En su Zoho de producción quedaron tres cuentas «Marta Ferrer» de la formación,
y una oportunidad «Anthony Quinatoa» en la fase «Nueva», que no existe en su embudo. Y los campos
`crmContactId` y `crmAccountId` del cliente existían pero no los escribía nadie, así que cada
solicitud volvía a buscar desde cero.

**22/09.** Dos commits. `0d67b26`, el centro educativo: `centreName` en cliente y solicitud (con
migración), se lee del propio mensaje (IES, CEIP, Colegio, Institut, Escola, Centre d'Estudis,
Fundació, Club, AMPA), campo «Centro» en el lienzo, la cuenta de Zoho se resuelve por el centro y si
no se sabe el centro **no se inventa cuenta**; tras crear el trato se guardan los dos ids de Zoho;
el nombre de la oportunidad pasa a la convención del cliente, «CENTRO AÑO» («IES JAUME BALMES
2027»). `de1434f`, el aviso de búsqueda distingue cuatro casos: sin destino, sin fechas, año sin
tarifas («No hay tarifas de 2026. El catálogo cubre 2027»), y el genérico; y se guarda la
transcripción en el repo.

Se monta el **plan de acción**: `PLAN-ACCION-Oravia.html`, generado desde `build/plan-accion/` con
el renderizador de WaveGarden (`wg-doc.mjs`, `wg.css`, `logos.json` copiados tal cual; el contenido
en `datos.mjs`; `gen.mjs` lo genera). Diez pestañas: 33 puntos con su estado (10 funcionan en el
servidor, 4 hechos sin subir, 13 pendientes, 6 decisiones de Oravia), 6 fases con su puerta de
salida, y 12 próximos pasos con quién hace cada uno. El método acordado con Anthony: rama por
bloque, se aplica y comprueba en local con datos reales, pruebas y build en verde, sube a `main`, y
**se verifica contra el servidor, no contra el panel de Actions** (el 17/09 se dio por desplegado
algo que no lo estaba por mirar un código de respuesta). Anthony pidió que el formato de WaveGarden
fuera la norma de los entregables; queda por confirmar por escrito.

Se hacen los pasos que tocaban a Neointec:

- `b6e3a5c`: **espejo del catálogo** del servidor a la base local con `scripts/espejar-catalogo.mjs`
  (34 alojamientos, 20 actividades, 402 tarifas de actividad y sus documentos; antes en local había
  cero actividades). Y el fallo de verdad de las actividades: `locationMain` guardaba el sitio
  («PortAventura Park»), no el pueblo; ocho actividades tenían el parque y doce nada, y ninguna
  aparecía buscando por localidad. Entra `Activity.locality` (migración), al publicar se toma del
  documento, la búsqueda mira localidad y si no hay, el sitio. `scripts/poner-localidad-a-actividades.mjs`
  arregla lo publicado, en seco por defecto. En local, Salou pasa de 0 a 19 actividades, Vila-seca 0
  a 19, Cambrils 0 a 11, Jaca 0 a 0. El arreglo del 10/09 no bastaba: solo rellenaba cuando la IA no
  decía nada, y en PortAventura la IA sí decía algo.
- `122c78d`: **borradores compartidos**. Modelo `RequestDraft` (migración), `server/draftsDb.ts`,
  se listan, se retoman y se comparten con el criterio de departamento; visibilidad más abierta que
  la de las propuestas a propósito (lo pidió Ruth); sin cerrojo duro, se avisa de quién lo tiene
  abierto y se puede tomar; la reserva caduca a los 30 minutos; el título se compone con centro,
  destino y fecha. El navegador guarda solo el último estado como red.
- `b887040`: los **suplementos repetidos** se agrupan al leer el documento (el Excel repite las
  condiciones en cada fila: un hotel con 36 filas proponía 36 veces el mismo suplemento). Se
  conserva el primero y se dice en cuántas filas venía; el documento lo cuenta en sus avisos.

Se deja levantado el entorno local y el **recorrido guiado**: `RECORRIDO-LOCAL-Oravia.html` (desde
`build/plan-accion/datos-local.mjs` y `gen-local.mjs`), 35 paradas con qué hacer y qué tiene que
pasar.

**23/09, madrugada.** Anthony recorre la app en local y reporta cuatro cosas: el paso 2 debe ser
dos pestañas (alojamientos, actividades) para no hacer scroll y ver que no queda nada sin asignar;
el documento no traía las actividades ni el detalle de cada alojamiento (políticas, gratuidades);
no hay botón para rehacer el documento antes de enviar; y el presupuesto debe ir en **tres
partes**: alojamientos, actividades, resumen. Commits, en orden:

- `558836d`: el PDF carga por fin las actividades (la consulta solo pedía `accommodationOptions`),
  resumen del viaje por opción con precio por alumno, y el paso 2 en dos pestañas con su cuenta
  («2 de 3», «3 elegidas»). Una actividad se cobra por persona y se multiplica por el grupo entero.
- `fc87a3f`: botón **Rehacer** junto a «Ver el documento» mientras la propuesta no esté enviada.
  Comprobado tres veces seguidas: una sola entrega, misma referencia, misma URL pública, PDF
  reescrito. Rehacer y enviar dejan de compartir el estado «Enviando…».
- `8a70311`: las actividades **nunca** llegaban al PDF porque se filtraba por `isSelected`, que
  significa «el colegio eligió esta opción», no «actividad elegida». Se copian las gratuidades a la
  opción (`freePolicyText`, migración). El nombre del centro se cortaba en la «y»: «IES Ramón y
  Cajal» quedaba en «IES Ramón» y así se creaba la cuenta en el CRM. Importes con el mismo formato
  en todo el documento (el español no agrupa los de cuatro cifras si no se le obliga). Un byte nulo
  que una edición automática coló en una regex de `server/proposalPdf.ts`.
- `68df131`: **el presupuesto en tres partes**. 1 Los alojamientos: cada opción con su desglose, las
  gratuidades en recuadro propio, y las condiciones en lista con su nombre en castellano (antes
  salía tal cual `[GRATUIDAD] texto | [CANCELACION] texto`). 2 Las actividades: el itinerario una
  sola vez, con proveedor, duración, precio por persona y el total del conjunto por persona y para
  el grupo. 3 Resumen del viaje. `/api/inventory/catalog` devuelve ya condiciones, observaciones y
  gratuidades y el espejo las copia; mientras, `scripts/completar-condiciones-del-espejo.mjs` las
  rellena en local desde el Excel real (29 de 34 hoteles).
- `26ba497`: **Borrar** en la mesa de propuestas. Se borra la solicitud entera (versiones, opciones,
  envíos, PDF del disco) **y la oportunidad de Zoho**. Primero el CRM y después la base: si Zoho
  falla no se ha tocado nada. Zoho la deja 60 días en su papelera; contacto y cuenta no se tocan.
  La regla vive en el servidor (`server/borrarSolicitud.ts`) y la pantalla la consulta antes de
  pulsar: con depósito cobrado, nadie; si ya salió al colegio o el colegio eligió opción, solo un
  ADMIN global; lo demás, quien pueda verlo. Una entrega `SIMULATED` también graba `sentAt`, así
  que la regla mira el estado y `viewCount`, no la fecha. Queda en auditoría quién borró qué.
  Pantalla en `src/components/home/BorrarSolicitudPanel.tsx`.
- `cc2ab40`: tres fallos de borradores que Anthony vio en pantalla (cinco filas iguales de la misma
  solicitud): cada recarga estrenaba una fila, una propuesta ya enviada seguía «a medias» y
  «alguien la tiene abierta» era el propio usuario. Ahora hay «Descartar» por fila y el envío cierra
  el borrador, también en `SIMULATED`.
- `a201040`: una actividad **sin tarifa** («Arbitraje», en el catálogo desde el principio y nunca
  visible) sale en el grupo «Sin precio en el catálogo» con casilla de precio por persona; sin
  precio no se añade al programa. Va aparte y sin filtrar por destino a propósito.

Se sube todo a `origin/main` y se redacta el **correo a Ruth y Javier**: `correo-avance-oravia-23-09.md`
(versión larga, 7 puntos; su punto 7 pide solo el nombre de la oportunidad). Anthony pidió después
una versión corta, «cómo vamos y qué queda», que quedó solo en el chat. **Por confirmar si se
envió alguna**. Su párrafo «todavía no está en el servidor» caducó a mediodía.

**23/09, mediodía.** El cliente avisa de que «ya han pasado a main lo subido a git». Se verifica:
`origin/main` = `a201040`, solo nuestros commits, nadie fusionó nada encima. Y el servidor: el
bundle servido contiene «Sin precio en el catálogo» (frase nacida en `a201040`),
`DELETE /api/commercial/trip-requests/noexiste` devuelve el 404 con el mensaje de
`borrarSolicitud.ts`, y `/api/commercial/drafts` da 200, así que la tabla de borradores existe.
**Es la primera vez que funciona el despliegue automático.** Qué tocó Cristian para que entrara (la
clave SSH, se supone): **por confirmar**. Se sube `4bb86e1`: `/api/health` devuelve `revision` y
`arrancadoEn`, para comparar con el sha de `main` en vez de buscar frases en el bundle. Se verá en
el servidor tras el siguiente despliegue.

Pruebas: de 135 a **198** (`npm test`). Migraciones nuevas: `20260922155801_centro_educativo_e_identidad_crm`,
`20260922230032_actividad_con_localidad`, `20260922230632_borradores_compartidos`,
`20260923003226_gratuidades_en_la_propuesta`.

### Decisiones del cliente (dadas por Anthony el 23/09)

1. **Idiomas: por IA, con un modelo barato para traducir.** El mensaje se traduce y lo lee el mismo
   analizador de patrones que ya funciona en castellano.
2. Abrir el enlace del presupuesto pasa la oportunidad a «Seguimiento al Presupuesto»: **correcto**.
   Ya funcionaba así, y solo la primera vez.
3. Condiciones de hotel en catalán: **se traducen**. Y **el presupuesto se genera en el idioma en que
   llegó la solicitud**.
4. El colegio **sí ve las gratuidades** del hotel. Ya salen.
5. **Sí se añade el precio por alumno** al PDF. Ya sale, en el resumen.
6. El nombre exacto de la oportunidad: **se le pregunta a Oravia**. Es lo único que quedó en el correo.
7. `ESTIDIANTES 4R27 3E` se borra, y lo hace Neointec; no se le pide a Oravia.
8. «Arbitraje» debe salir como opción a seleccionar, con casilla para poner el precio a mano.
   Hecho en `a201040`.

### Los siete bloques, a 23/09

1 Tarifas y documental: hecho; los suplementos repetidos ya se agrupan. 2 Solicitud: trabajado
(centro, edad, aviso, borradores, pestañas). 3 Búsqueda: trabajado (localidad de actividades,
actividades sin tarifa); queda la puntuación por ubicación y la tarifa por edad. 4 Propuesta y PDF:
trabajado, en tres partes; verificado en local, **no contra el servidor con datos reales**. 5 Envío:
rehacer y borrar hechos; el envío real sigue sin probarse (en local no hay `MAIL_*`). 6 Cierre al
CRM: cuenta por centro, ids guardados, borrado del trato; **el borrado en el Zoho real no está
verificado**. 7 Usuarios y roles: sin tocar, salvo la regla de visibilidad de borradores.

### Pendiente, por orden

1. **Verificar contra el servidor con una solicitud real**, con `PRUEBA` en el nombre del viaje: que
   el PDF salga en tres partes con condiciones y gratuidades reales, y que **Borrar** se lleve la
   oportunidad del Zoho de Oravia. La parte de Zoho del borrado no se ha probado nunca contra el CRM
   real. El único trato con solicitud local era `734060000031816007` («IES JAUME BALMES 2027»).
2. Comprobar que las cuatro migraciones entraron en producción (solo se ha visto la de borradores) y,
   tras el siguiente despliegue, que `/api/health` devuelve `revision` = sha de `main`.
3. Tareas de datos en el servidor, primero en seco y luego con `--aplicar`:
   `scripts/poner-localidad-a-actividades.mjs` (hasta que corra, las 402 tarifas de actividad
   siguen sin encontrarse por pueblo en producción), `scripts/mover-condiciones-a-actividades.mjs`
   sobre `cmtliiton0009fhkj2iy4cjkg`, y `scripts/alinear-fases-crm.mjs` (tratos antiguos en «Nueva»).
4. Limpiar catálogo y CRM: borrar `ESTIDIANTES 4R27 3E` (lo hace Neointec); localidad Salou a
   `Hotel California Garden` y `Hotel California Palace` (60 tarifas); borrar de Zoho las
   oportunidades de prueba de la formación (tres «Marta Ferrer · Salou, mayo de 2027» con sus
   cuentas, y una «Anthony Quinatoa» en «Nueva»). Las que sigan en la app se borran ya con el botón.
5. **Idiomas CAT, ENG, FR**: traducción por IA con modelo barato y después el analizador actual; PDF
   en el idioma de la solicitud; condiciones en catalán traducidas. No empezado. El SDK de Anthropic
   ya está en el proyecto con su clave. La puerta: que el correo en catalán de la reunión se lea
   entero sin traducirlo a mano.
6. Reescribir y enviar el correo a Ruth y Javier: ya está desplegado, así que sobra el párrafo del
   servidor y ya pueden usarlo. Por confirmar si salió alguna versión.
7. Ver los correos de cada oportunidad (punto 2 de Ruth): necesita el módulo de correo de Zoho, sin
   valorar. Dar una estimación antes de comprometer fecha.
8. Mover el repositorio de la cuenta personal a la organización de Neointec: sigue sin decidir.
9. `PROXIMOS-PASOS.md` sigue escrito a 10/08 y ya no refleja el estado; conviene rehacerlo.

### Bloqueos que dependen del cliente

- **La regla exacta del nombre de la oportunidad** (Oravia). Hoy «CENTRO AÑO»; los suyos llevan el
  curso («JAUME BALMES 3er ESO 2027»).
- **El registro A de `presupuesto.oraviatravel.com`** (hosting): apunta a `192.20.235.4`, debe ser
  `195.20.235.4`. Después Cristian cambia `PUBLIC_BASE_URL` y la URL de retorno de Zoho en el
  servidor, y ya se puede emitir el certificado (hoy no hay TLS). Hasta entonces el enlace que
  reciben los colegios lleva la IP.
- **Credenciales de correo (`MAIL_*`) en el servidor**: sin ellas la propuesta se genera pero el
  correo no sale. Por confirmar si ya están.
- Probar con correos reales suyos en los tres idiomas cuando el bloque esté hecho.

### Ficheros de estos tres días

- Nuevos en el repo: `server/borrarSolicitud.ts`, `server/draftsDb.ts`,
  `src/components/home/BorrarSolicitudPanel.tsx`, `scripts/espejar-catalogo.mjs`,
  `scripts/poner-localidad-a-actividades.mjs`, `scripts/completar-condiciones-del-espejo.mjs`,
  `tests/borrado.test.ts`, `App Oravia - 2026-09-21 - Transcripcion Fathom.md`.
- Los más tocados: `server/proposalPdf.ts`, `server/proposalDelivery.ts`, `server/searchDb.ts`,
  `server/zoho.ts`, `server/documentImportDb.ts`, `src/components/request/RequestCanvas.tsx`,
  `src/services/requestService.ts`, `prisma/schema.prisma`.
- En la carpeta del cliente, fuera del repo: `PLAN-ACCION-Oravia.html`, `RECORRIDO-LOCAL-Oravia.html`,
  `correo-avance-oravia-23-09.md` y `build/plan-accion/`.

Avisos que siguen valiendo: en local el `.env` lleva las credenciales reales de Oravia, así que
«Revisar y enviar» crea un trato de verdad en su CRM. El espejo local agrupa algunas tarifas de más
(el resumen del servidor no trae `tariffUnit` ni `includedService`): sirve para el recorrido, no
para comparar cifras.

---

## Estado a 25/09/2026

Un día entero en la pantalla de **nueva solicitud**, de arriba abajo. Nada de esto estaba el 24.
**366 pruebas automáticas en verde** (eran 198) y `vite build` limpio.

### La petición dejó de ser un buzón y pasó a ser un chat

Se pegaba el correo, la app leía lo que podía y lo que faltaba salía como una lista de campos
vacíos. Un campo vacío no dice qué escribir ni por qué hace falta.

- `src/domain/loQueFalta.ts` decide **qué preguntar y en qué orden**: primero lo que impide buscar
  —destino, fechas, alumnos—, después lo que afina. Una pregunta cada vez, y **cada una dice por qué
  se pregunta**. «No lo han dicho» cierra la pregunta y **no rellena el dato**: si el colegio no dijo
  el régimen, la petición se queda sin régimen y el encaje no lo comprueba.
- `src/domain/interpretarRespuesta.ts` es lo que hace que la conversación no se rompa. A «¿a qué
  destino quieren ir?» se contestó *«Seríamos 48 alumnos… hotel de 3 estrellas en pensión completa»*
  y la app **guardaba esa frase entera como destino**. Ahora la respuesta se lee con los mismos
  lectores que leen el correo, **se aprovecha todo lo que traiga** y, si no contesta, se reconoce lo
  entendido y **se insiste**. «Ni idea» o «ya te diré» ya no se guardan como un pueblo.
- **Un solo sitio donde escribir** y un botón de enviar con icono. Altura fija, con el hilo
  desplazándose solo y el compositor siempre a la vista.

### Lo entendido se valida antes de ver opciones

- `src/domain/validacionDeLaPeticion.ts`: los datos agrupados **como se leen** —el viaje, el grupo,
  lo que piden, el centro— en una ventana que se lee y se confirma, con «Modificar» editando ahí
  mismo. Distingue **«falta y hace falta»** (ámbar) de **«no lo han dicho»** (gris).
- El visto bueno **caduca**: se guarda la huella de lo validado y, si cambia algo, se vuelve a pedir.
- **La columna de opciones no enseña nada hasta confirmar.** La búsqueda corre por detrás.

### La lista de alojamientos

- `src/domain/podio.ts`: los tres que mejor encajan, ordenados por **cuántas de las cosas que pidió
  el centro cumple cada uno**, no por precio. Al podio no sube nada que incumpla algo.
- Filas compactas con la tira de `✓ / ✗ / —`. El guion **no es una cruz**: es que el documento del
  hotel no habla del tema.
- «Ver todo el detalle» ya no es un popover de 330 px: se despliega en la fila con **lo que se
  reserva y su desglose**, el encaje entero, y **las tarifas válidas para esas fechas** (el Santa
  Mónica tiene 42; para un viaje de mayo valen 6).

### Fallos de fondo que salieron por el camino

- **`src/services/requestService.ts` guardaba la PRIMERA lectura del mensaje**, no lo corregido. Todo
  lo arreglado a mano o contestado en el chat se perdía al guardar la solicitud. Se veía en el PDF:
  «para 0 alumnos» y el resumen del viaje sin sumar actividades, porque se multiplican por el grupo.
  El PDF lleva además red de seguridad: si la solicitud no trae el grupo, usa el de las opciones.
- **El contacto del CRM no se consultaba nunca**: `if (form.email)` leía el estado viejo dentro del
  manejador que lo acababa de cambiar, y en la primera lectura era cadena vacía. Ahora lo dispara un
  efecto sobre el correo y se avisa en la ventana de revisión, con sus oportunidades abiertas.
- **Las fechas con el mes delante** —«mayo de 2027, del 12 al 16»— daban dos fechas vacías. La
  lectura entera vive ahora en `src/domain/fechas.ts`, la usan el lector del mensaje y el chat.
- **El precio de la pantalla era un 8% menor que el del presupuesto** cuando el documento solo trae
  el neto: no aplicaba el margen.
- **Las solicitudes a medias eran indistinguibles**: `server/avanceDelBorrador.ts` dice por dónde se
  quedó cada una y avisa si ya tiene solicitud creada (puede haber trato en el CRM detrás).
- **Enviar no decía nada**: ahora hay ventana de resultado con tres desenlaces —enviada, preparada
  pero no salida, o fallo con reintento que no duplica— y vuelta al inicio.

### Ficheros nuevos

`src/domain/{podio,loQueFalta,fechas,validacionDeLaPeticion,interpretarRespuesta}.ts`,
`server/avanceDelBorrador.ts` y sus seis ficheros de prueba.

### Sigue pendiente

- **Nada de esto está en el servidor.** El despliegue no corre desde el 23/09.
- **Republicar los cuatro documentos**: los 34 alojamientos se publicaron antes de arreglar el
  extractor de textos, y la app **ya no guarda el fichero original**, así que hay que volver a
  subirlos. Hoy solo 2 de 34 hablan de dietas y 1 de accesibilidad.
- **Elegir tarifa** dentro de un hotel: no se puede, y antes hay que recuperar del documento qué
  distingue una de otra (el campo de habitación está vacío en las 42 del Santa Mónica).
- **El pueblo del colegio se lee como destino** si el correo no dice a dónde van: «del IES Jaume
  Balmes de Barcelona» deja «Barcelona». Devuelve cero, no una lista equivocada, pero hay que
  arreglarlo.
- `groups@oraviatravel.com` sigue sin recibir nada; SSL; los diez usuarios reales; el bloque de
  idiomas.

---

## La ficha del presupuesto, y lo que salió al mirarla · 25/09/2026

> Segunda mitad de la misma sesión, después del commit `657b07a`. Todo lo de esta
> sección está **sin commitear**. **417 pruebas en verde**, `vite build` limpio.

La ficha enseñaba dónde está el expediente y qué se ofreció, y ahí se acababa:
«estoy aquí y no sé cuál es el próximo paso que debo hacer». Al abrirla de verdad
aparecieron tres fallos de fondo que no tenían nada que ver con la ficha.

### La ficha

- **Los colores del embudo salen de su CRM.** Leídos del picklist `Stage` de
  Zoho —«Presupuesto Enviado» azul petróleo, «Pendiente de deposito» naranja,
  «Oportunidad Ganada» verde—. Se cachean una hora: es configuración, no un dato
  del trato. Si Zoho no contesta se pinta con lo nuestro; **no se inventa un
  color parecido**, porque alguien lo daría por bueno. Se busca sin tildes ni
  mayúsculas: una tilde de diferencia dejaría la fase gris sin que nadie supiera
  por qué. `server/coloresDelEmbudo.ts`.
- **«Lo siguiente»**: qué hay que hacer ahora, con su porqué y su plazo, y el
  botón que toque. Una sola cosa cada vez. Cambia según el estado real: a los 3
  días sin abrirse «puede no haber llegado»; si han escrito, eso va antes que
  cualquier seguimiento; con opción elegida, el depósito, en rojo si venció.
  Se calcula en el navegador porque «quedan 3 días» cambia a medianoche.
  `src/domain/siguientePaso.ts`.
- **«En el CRM»**: los campos de la oportunidad leídos de Zoho **con los vacíos
  incluidos**, y el resumen «15 de 16». Es la comprobación de la queja de Ruth
  —«no rellena ningún campo de la oportunidad»— sin abrir Zoho.
  `server/camposDelTrato.ts`.
- **Apuntar la opción que han aceptado.** Hasta hoy la ÚNICA vía era el botón de
  la página pública, y el correo que manda la app pide lo contrario:
  «respondiendo a este correo nos decís cuál preferís». Contestaban por correo y
  no se enteraba nadie: ni arrancaba el plazo del depósito ni se movía la fase.
  Ahora se apunta desde la ficha, con confirmación y el hotel delante, y **no
  pisa** una elección hecha desde la web.
- **Y se propone sola**: `src/domain/opcionAceptada.ts` lee la última respuesta y
  dice qué opción parece que aceptan, **con el trozo de texto en el que se ha
  fijado**. Propone, no aplica: marcarla arranca un plazo de pago y mueve la fase
  en el CRM de un cliente. Reconoce «la opción 2», «nos quedamos con la 1», «la
  segunda» y el nombre del hotel; y NO reconoce «la 2 no nos vale», «ni idea» ni
  una respuesta cortés que no elige nada.
- **Recotizar desde la ficha.** El panel de «Ha cambiado algo» estaba solo en la
  lista: si entrabas a la ficha, tenías que salir para poder cambiar algo.
- La ficha se reparte el ancho de la pantalla: estaba capada a 1.360 px.

### Tres fallos de fondo que aparecieron al mirarla

- **El importe de los tratos salía cien veces mayor.** El lector se quedaba con
  los dígitos y tiraba la coma: «5.951,94 €» → **595194**, y el depósito del 30 %
  calculado sobre eso. Había **tres copias** del lector y **dos estaban mal**.
  Ahora hay una sola, `src/domain/importe.ts`, con 12 pruebas. **Dos tratos de
  prueba de su CRM real siguen con el importe mal**: `734060000032099001` y
  `734060000032084001`. Anthony los borra.
- **La recogida del correo entrante estaba escrita y nadie la arrancaba.**
  `arrancarLaRecogida()` existía, se podía importar, y el bucle no corría nunca:
  una respuesta de un colegio no aparecía en su expediente y **no había ni un
  error que lo dijera**. Arranca ya con el servidor, detrás de `MAIL_RECOGER=1`,
  apagado por defecto porque el buzón que consulta es el real de Oravia.
- **El campo Departamento salía vacío.** Se cogía del departamento del usuario, y
  el admin es rol global y no tiene ninguno. Y ese mismo `null` elegía el **buzón
  desde el que sale el correo**, que sin departamento cae en Grupos: el correo
  salía como Grupos y el trato decía que no tenía departamento. **El mismo dato
  valía «Grupos» para una cosa y «nada» para la otra.** Ahora se pregunta en la
  ventana de revisión, relleno con el del usuario, en ámbar mientras no se elija,
  y cambiarlo invalida el visto bueno.

### El buzón: comprobado en las dos direcciones

`groups@oraviatravel.com` **envía pero no recibe**. La propuesta ORV-2026-0007
salió a las 13:10 y llegó; la respuesta de las 13:34 a esa misma dirección **no
está en ninguna de las cinco carpetas** —INBOX, Enviados, Borradores, No deseado
y Papelera, todas a cero— y **no ha rebotado**. El IMAP conecta bien: no es de
credenciales. Es del proveedor.

Las tres preguntas para ellos están en `PROXIMO-CORREO-Oravia.md`: ¿buzón real o
alias de envío?, ¿hay redirección?, ¿el MX apunta al mismo servidor que el IMAP?

### La configuración

- **`.env.servidor`** (nuevo, ignorado por git): las 40 variables del servidor,
  cada una con para qué sirve. 38 verificadas; hay que rellenar a mano
  `DATABASE_URL` y `ZOHO_REDIRECT_URI` —que además tiene que estar dada de alta
  en la consola de Zoho con ese valor exacto—.
- **`.env` local ampliado a 46 variables.** Le faltaban ocho que el código lee.
  Todas tenían valor por defecto salvo **`PUBLIC_BASE_URL`**, que vacío deja el
  correo del colegio **sin enlace a la propuesta**.
- Dos avisos escritos en los dos ficheros: **`MAIL_TEST_RECIPIENT` vacío siempre
  en el servidor** —con valor, todo el correo se desvía ahí y los colegios no
  reciben nada— y **`MAIL_RECOGER=1` en el servidor, 0 en local**.
- `NODE_EXTRA_CA_CERTS` y `__VELERO_CA_RELAUNCHED` no se escriben a mano: las
  pone `loadEnv.ts` al relanzarse con el bundle de CA.

### Ficheros nuevos de esta mitad

`src/domain/importe.ts`, `src/domain/siguientePaso.ts`,
`src/domain/opcionAceptada.ts`, `server/coloresDelEmbudo.ts`,
`server/camposDelTrato.ts` y sus cuatro ficheros de prueba.

### Pendiente al cerrar

- **Subir los 4 commits** (`git push origin main`) y **commitear esta segunda
  mitad**: 16 ficheros tocados y 10 nuevos.
- **Borrar los dos tratos de prueba** del CRM.
- **`.gitignore`**: `Tarifas 26-27 Oravia/` —los Excel y el PDF reales de
  tarifas—, las propuestas en `.docx/.pdf`, `Coste Azure/` y `Fuentes/` están
  sueltos y sin ignorar. Un `git add .` los subiría al repo.
- El proyecto vive dentro de **OneDrive de Neointec**, así que el `.env` con las
  claves de los buzones de Oravia y su `refresh_token` se sincroniza a la nube.
  No es nuevo, pero conviene decidir si se mueve fuera.

---

## Lo que contestó Javier, y lo que sabemos ahora · 28/09/2026

> Sesión con Javier y Ruth: **martes 29 a las 10:00**. Lo accionable del día está
> en `TRABAJOS-28-09.md`.

### El correo entrante: resuelto el misterio, y no era lo que creíamos

`groups@oraviatravel.com` **no es un buzón: es un grupo de Zoho Mail** con siete
miembros. `sports@oraviatravel.com` es otro, con cinco. Javier explica por qué:
*«tuvimos que hacer groups@ y sports@ como grupo porque no había forma de poner
2 correos por cuenta de zoho»*.

Eso explica **todo** lo que medimos el 25/09 y que parecía imposible:

- El MX de `oraviatravel.com` es su servidor de siempre (`217.116.0.227`), que
  **redirige** a `zoho.oraviatravel.com`, cuyo MX es **`mx.zoho.eu`** —Zoho Mail,
  centro de datos europeo, el mismo que su CRM—.
- El buzón contra el que hacíamos IMAP estaba a cero en las cinco carpetas
  porque **un grupo reparte los mensajes entre sus miembros y no guarda nada**
  en ningún buzón al que se pueda entrar con usuario y contraseña.
- Y el correo de los colegios sí entra: se ve en el grupo.

**Consecuencia**: la petición que le hicimos —«creadnos un buzón y metedlo en los
grupos»— es posible pero **consume una licencia de Zoho Mail** y él no sabe
hacerla. La alternativa buena es leer el grupo **con el mismo acceso OAuth que ya
usamos para su CRM**, sin buzones nuevos ni contraseñas. **Pendiente de
comprobar** que la API de Zoho Mail deja leer el buzón de un grupo y no solo el
de un usuario.

### El subformulario de la Oportunidad: existe, y lo usan

La Oportunidad tiene **un solo subformulario**, «Servicios Contratados»
(`Servicios_Contratados`), con 20 columnas. Y **no está vacío**: es donde vive el
desglose real del presupuesto.

Columnas que importan: `N_Presupuesto`, `Tipo_de_Servicio` (Alojamiento ·
Actividad · Transporte · Seguro), **`Servicio` → enlace a Products**,
**`Proveedor` → enlace a Vendors**, `Viajeros`, `Cantidad`, `Unidad_de_uso`
(P.Pax · P.Neto), `Precio`, `Coste`, `Fecha_Entrada`, `Fecha_Salida`, `Regimen`,
`Hora`, `Comentarios`, `Validado`. `Total_Servicio` y `T_Coste` son **fórmulas**:
las calcula Zoho, no se escriben.

**Cómo lo rellenan** (leído de sus tratos reales, GRUP LAURA 2027 es el modelo):
una línea por cada cosa facturable, separando por grupo —35 alumnos, 2 profesores
en doble, 1 profesor individual, el suplemento de camas hechas— y **las
gratuidades como línea aparte a precio 0**. `Comentarios` lleva el texto que
vende: régimen, noches, IVA y si hay gratuidades.

Es **exactamente** el desglose que ya calcula nuestro PDF. Lo que falta es
volcarlo al elegir la opción.

**El bloqueo**: `Servicio` y `Proveedor` son enlaces, así que hay que buscar el
registro y pasar su id. Y **el token no tiene permiso** sobre Products ni
Vendors: la lectura devuelve «la autenticación ha expirado», que es lo que Zoho
contesta cuando el token no alcanza. Ya están añadidos a los permisos del código
—`ZohoCRM.modules.products.READ` y `ZohoCRM.modules.vendors.READ`, en lectura—
pero **hay que reautorizar y cambiar el refresh token del `.env`**.

**Y tiene que reautorizar Javier**: la app no manda el campo Propietario, así que
Zoho pone al usuario que autorizó, y hoy las oportunidades salen con
«Propietario: Javier Vinader». Si reautoriza otra persona, cambian de dueño.

### Los canales de cliente: confirmado el modelo

Javier: *«son 2-3 clientes. Normalmente es un porcentaje como el que comentas
para PortAventura, pero **también puede ser un neto**. El año pasado te pasamos
un excel con Neto Venta y Neto Venta especial.»*

Las dos reglas, en este orden:

1. **Precio propio** para ese canal, si lo hay. Manda.
2. **Si no**, un **porcentaje sobre el PVP**.

Con eso, añadir un canal es **una fila en una tabla**, no otro Excel de tarifas.
Hoy son dos valores escritos a mano en el código (`GENERIC`, `SWISS_TTOO`) y los
42 precios del suizo son un documento entero aparte: con el tercer canal eso deja
de escalar. **Falta** el Excel de «Neto Venta / Neto Venta especial» y la lista de
los 2-3 clientes con su porcentaje o su neto.

### La forma de cobro

Confirmada: **30 % de depósito y el resto a 30 días de la llegada**. Lo que manda
la app —`Forma de Cobro = "Deposito 30%"`— es correcto.

Pero su picklist **solo admite un valor** y tiene los dos por separado
(`Deposito 30%` y `Prepago 30 días antes llegada`), así que **el segundo
vencimiento no cabe en ese campo**. Preguntar dónde quieren que viva.

### El subdominio: ya no bloquea

`presupuesto.oraviatravel.com` resuelve a **195.20.235.4**, la IP correcta, y
también en el DNS público. **El certificado se puede emitir.** Después,
`PUBLIC_BASE_URL=https://presupuesto.oraviatravel.com` en el servidor.

### Lo demás de su respuesta

- **El catálogo de actividades**: lo vuelven a subir hoy. Vigilar que la lectura
  termine, porque la vez anterior falló y se quedó en «pendiente de revisar» sin
  cargar nada.
- **Los dos tratos de prueba** con el importe mal (`734060000032099001` y
  `734060000032084001`): vía libre para borrarlos.

### Ficheros de trabajo

- `TRABAJOS-28-09.md` — lo accionable de hoy.
- `correo-respuesta-javier-28-09.md` — el correo que se le envió.
- `PROXIMO-CORREO-Oravia.md` — cerrado: sus preguntas ya están contestadas.

### Corrección de la tarde: los buzones no están en Zoho

Lo de arriba —«el buzón estaba a cero porque un grupo no guarda nada»— es cierto
pero no es la causa. Al ir a comprobar si la API de Zoho Mail deja leer un grupo
salió lo de verdad:

- **La API no lo deja.** Los únicos endpoints de mensajes de la API de grupos son
  la cola de moderación. No hay «buzón del grupo». La alternativa que le
  ofrecimos esta mañana por correo **no se puede construir** y hay que retirarla.
- **El IMAP de la app apunta a Dinahosting, no a Zoho**
  (`imap.servidor-correo.net` → 217.116.0.237). Las dos cuentas existen ahí y
  están a cero **con `uidNext=1`**: no han recibido nunca nada. El MX del dominio
  es `mx.oraviatravel.com` (Dinahosting), que reenvía todo a
  `zoho.oraviatravel.com`. Mirábamos un servidor por el que el correo no se queda.
- **Y la app envía por el SMTP de Dinahosting**, no por Zoho: pasa SPF y DMARC,
  pero no queda en el historial del trato, que era el requisito del 17/06.

Las opciones, la tabla de decisión y lo que hay que preguntarle están en
`TRABAJOS-28-09.md`, sección «El correo entrante, comprobado». El diagnóstico se
repite cuando haga falta con `node scripts/diagnostico-buzones.mjs`.


# Octubre de 2026

## Estado a 15/10/2026 (lo hecho del 29/09 al 15/10)

> Producción en **`600c1b8`** (desplegado el 15/10 de madrugada). En local no
> queda **ninguna rama sin fusionar**. Las ramas `tanda-1`, `tanda-2`,
> `servicios-contratados`, `viajes-por-departamento` y `costes-futbol` están
> fusionadas u obsoletas.

### Qué hay en producción

| Fecha | Qué | Notas |
|---|---|---|
| 06/10 | **Plantilla de actividades leída sin IA** (`server/plantillaDeActividades.ts`) | La plantilla de Oravia (hoja «Tarifas») se vuelca celda a celda; cada precio lleva su fila del Excel. Los PDF de hoteles siguen con IA. |
| 06/10 | **Revisión por proveedor** (`RevisionPorProveedor.tsx`) | Aprobar un proveedor entero con un botón que dice lo que hace. |
| 06/10 | **Viajes por departamento** (`server/tratosPorDepartamento.ts`) | GROUPS / SPORTS según el campo Departamento del trato. |
| 08/10 | **tanda-1** | Actividades siempre todas (las de fuera del destino, marcadas `fueraDelDestino`), buscador con lupa amarilla, destacadas por `ACTIVIDADES_DESTACADAS`, fechas «dd.mm. – dd.mm.aaaa», motivo real del 400 de Zoho, precio por alumno grande en el PDF, **líneas de actividad tarifa × cantidad** («no todos son adultos»), con la migración `lineas_de_actividad`. |
| 13/10 | **tanda-2** | Viajes por rango de fechas (por defecto el año siguiente, se recuerda en el navegador) y calendario con todos los grupos del CRM: ventana del día y aviso ⚠ en fechas que no cuadran (12 tratos con salida antes que llegada). |
| 13/10 | **Servicios Contratados** (`server/serviciosContratados.ts`) | Al elegir opción se rellena el subformulario del trato. Detalle abajo. |
| 13/10 | **Coste de las tarifas** | Arreglo + migración `coste_desde_azul_marino`: hoteles **646/646 con coste**. |
| 15/10 | **Coste del fútbol** | Migración generada desde el Excel de Cambrils Park (`scripts/generar-costes-futbol.mjs`). Con coste: 36/54 de la venta general y 36/42 de la suiza. Sin coste: las 18 de AD y los 6 bungalós, que el Excel no trae. |
| 15/10 | **Actividades v2 publicadas** | 129 actividades y 128 tarifas, todas con coste. Ver abajo. |

### Servicios Contratados: lo que no se ve desde fuera

- **Sus funciones Deluge mandan.** La API no deja leer su código:
  `functions.READ` y `functions.ALL` dan «Ámbito de OAuth no válido». Anthony
  las pegó a mano el 13/10.
  - `NEO_Actualizar_Totales_Por_Presupuesto` se ejecuta en cada edición. Pone
    Importe = suma de las filas con `Validado` + `Coste` + `Precio` del
    presupuesto `N_Presupuesto_Subformulario`. Una fila sin coste no cuenta:
    por eso el importe volvía a 0. Si el producto es `Usage_Unit = P.Pax`,
    multiplica Viajeros × Cantidad × Precio. El depósito es el 30 %, solo si
    está vacío.
  - `JZ_NEO_Subform_Servicios_Contratados` rehace las filas con id nuevo
    (las nuestras se reconocen por la referencia ORV- en Comentarios), copia
    el `Precio_de_coste` del producto si falta Coste y, en P.Pax, pone en
    Cantidad las noches entre entrada y salida.
- **La API v8 conserva las filas que no se mandan.** Para borrar una hay que
  mandar `{id, _delete: null}`. Se borran solo las que escribió la app para
  esa propuesta. Si el trato ya tiene filas ajenas, las nuestras van en el
  siguiente número de presupuesto.
- **Coste y validado.** El coste es el neto de la tarifa del catálogo que se
  vende a ese precio (`costeDelPrecio`). La fila va **validada** si el coste
  se sabe; Javier lo aprobó el 13/10. Si no hay coste, va sin validar y lo
  dice en Comentarios.
- **Productos y proveedores** se buscan por nombre y, si no existen, se crean
  con Tipo_de_Servicio «Alojamiento», unidad P.Pax, precio y coste. Sin el tipo
  de servicio, el lookup da `FILTER_CRITERIA_NOT_SATISFIED`.
- **Trato de prueba** `734060000032084001` (IES JAUME BALMES 2027,
  ORV-2026-0006): importe 8.971,04 €, coste 8.424 €, margen 6,1 %. El margen
  de su función va sobre la venta; el 6,5 % del Excel va sobre el coste.
  Script para reescribirlo: `node --import tsx scripts/contratar-en-zoho.ts
  ORV-2026-0006` (**escribe en el CRM real**).

### El coste de las tarifas: fue culpa nuestra

- El maestro de hoteles se publicó como documento de **venta**. La venta se
  guardaba bien, pero su columna «Cost» acababa en **`netAzulmarinoAmount`**
  («neto azul marino», que es otro precio) y el coste quedaba vacío. Arreglado
  en `resolveRatePrices`: un documento de venta conserva el coste si trae una
  cifra aparte y menor que la venta.
- En local, además, el espejo del catálogo guardaba la venta también como
  coste, así que salía margen 0. Arreglado en `scripts/espejar-catalogo.mjs`.
  Para rellenar el coste sin volver a espejar: `scripts/costes-del-servidor.mjs`.
  **No espejar con `--limpiar`**: borra lo publicado en local, incluida la
  plantilla de actividades.

### Actividades v2: cómo se publicaron (15/10)

Ruth (o alguien de Oravia) revisó el documento a mano el 07/10, de 9:56 a 13:37,
pero no llegó a publicar. Con el OK de Javier (los precios del Excel están
validados) se aprobaron **solo las 6 que dejó sin tocar** (Ohana Diving ×3 y
Grup Balfegó ×3) y se publicó lo aprobado. **Lo rechazado no se tocó.**
Quedan **80 condiciones pendientes** de pago, cancelación y gratuidades: decide
Ruth. No impiden cotizar, pero no salen en la propuesta.

### Decisiones de Javier (13/10 y 14/10)

- «Cost» es lo que pagan al hotel; «neto venta» lo que cobran.
- Márgenes del 8 % y del 6,5 % correctos.
- «Validado» se puede marcar solo: los costes del Excel ya están validados.
- El Excel de Cambrils Park es el de 2027.
- Hecho por su lado: la copia del correo en Dinahosting (groups@ y sports@) y
  el subdominio.

### Correo y servidor

- **La recogida de correo funciona.** La bandeja de producción tiene 119
  correos de groups@ y 81 de sports@ desde el 09/10.
- **Subdominio**: https://presupuesto.oraviatravel.com, http redirige a https,
  certificado válido hasta el **03/01/2027** (comprobar que se renueva solo).
- **El servidor NO tiene el `.env.servidor` del 08/10.** En producción salen 0
  actividades destacadas; en local, con el mismo valor, salen 7. El token nuevo
  de Zoho (…988ed) entró el 07/10, así que puede tenerlo o no. Sin él,
  Servicios Contratados falla con los tratos reales. **Se le ha pedido a Mateo**
  que compruebe el token y la línea `ACTIVIDADES_DESTACADAS`, o que ponga el
  fichero entero. El fichero está revisado el 15/10: no le falta ninguna
  variable que use el código.
- **El puerto 5432 sigue abierto a Internet.** También es de Mateo.
- Cómo comprobarlo cuando conteste: buscar actividades en producción (Salou,
  14-15 años); «1 día PortAventura Park» tiene que salir `destacada: true`.

### Pendiente

**De otros:**
- **Mateo**: `.env` del 08/10 y cerrar el puerto 5432.
- **Correo a Javier listo y sin enviar**: `correo-javier-15-10.md`. Se envía
  cuando Mateo confirme; si no, con la versión B del párrafo.
- **Javier**: sus actividades «top» para `ACTIVIDADES_DESTACADAS` (hoy es un
  valor provisional), y el coste de las 24 tarifas de fútbol sin coste, si las
  usan.
- **Ruth**: las 80 condiciones pendientes de las actividades.

**Tanda 3 (nuestra):**
1. Dos o más periodos por tarifa de actividad: «Duplicar tarifa» y leer dos
   rangos de la plantilla.
2. Departamento (Grupos / Turismo Deportivo) al subir documentos de hoteles.
   Javier, 07/10: el mismo hotel tiene tarifas distintas en uno y otro.
3. Renombrar «Turoperador suizo» como «Cliente especial»: clientes con tarifa
   propia, como Azul Marino.
4. ~~Hoteles subidos dos veces~~: **comprobado el 15/10, no hay ninguno**
   (34 alojamientos publicados, ningún nombre repetido).

**Después:**
- Adjuntos en la conversación.
- Tarifa ad hoc (Ruth, 29/09) junto con el neto del cliente especial: falta su
  Excel.
- Correos automáticos a proveedores y clientes: los tiene que definir Javier.
- Dónde vive el segundo vencimiento del cobro.
- Borrar los tratos de prueba `734060000032099001` y `734060000032084001`.
- Revisar dietas y accesibilidad.
- **Nuevo**: el documento del turoperador suizo mete los tres hoteles de
  Cambrils Park (MED1, MED2/3, Villa Bonita) en **un solo alojamiento**,
  «CAMBRILS PARK-FUTBOL SALOU», así que al cotizar no se sabe cuál es. En la
  venta general sí van separados.
- **Nuevo**: el documento «Fútbol Salou 2027 · venta general» figura como
  pendiente de revisión, aunque sus 54 tarifas están publicadas.

### Trampas aprendidas en estas dos semanas

- **La API local no se recarga sola.** Al cambiar de rama o de código del
  servidor hay que matar el proceso del puerto 8787 y volver a lanzar
  `npm run api`.
- **`npm test` necesita `npm run db:local` encendido.** El 15/10 se subió con
  las pruebas locales en rojo por tener la base apagada; las de GitHub pasaron,
  pero no hay que encadenar el push sin mirar el resultado.
- **Lecturas de producción** con el login de `.env.produccion` contra la API
  (`/api/inventory/...`, `/api/correo/bandeja`, `/api/search/activities`).
  Nunca pegar secretos en el chat.
- **El `.env` local escribe en el CRM real.** Los scripts de prueba van siempre
  contra el trato de prueba.

### Ficheros de trabajo de estas fechas

- `PENDIENTE-MATEO.md`: lista viva del servidor (actualizada el 15/10).
- `correo-javier-15-10.md`: el próximo correo. Sustituye a los del 13/10-b y
  14/10, que no se enviaron.
- `INFORME-estado-app-2026-10-08.html` / `.md`: las 27 peticiones del cliente
  con su estado al 08/10.
- `PETICIONES-cliente-estado-2026-10-08.md`, `PLAN-respuestas-2026-10-08.md`.
- `Oravia - 2026-10-08 - Transcripcion Fathom.md`: la reunión del 08/10.
- `TRABAJOS-05-10.md`: el diario de trabajo del 05 al 08/10.

## Tanda 3 en local (rama `tanda-3`, 15/10/2026) · sin subir, a la espera de su OK

Lo pedido en la reunión del 08/10 (minutos 8-13 de la transcripción):

- **Periodos en las actividades.** `ActivityRate` ya guarda `seasonName`,
  `dateFrom` y `dateTo`; antes se leían y se perdían al publicar. El lector de
  la plantilla crea una tarifa por periodo cuando la columna «Temporada /
  Validez» lo dice sin adivinar («Del 01/05/2027 al 31/10/2027», «2027 (excepto
  julio y agosto)»; ver `src/domain/periodosDeActividad.ts`). En la revisión hay
  una columna «Periodo» y un botón **Duplicar**, que crea una copia pendiente y
  sin fechas. Al cotizar, una actividad sin tarifa en las fechas del viaje sale
  igual, marcada **«Fuera de temporada»** y al final. La migración
  `periodos_de_actividades_publicadas` pone los periodos a las 24 tarifas ya
  publicadas (21 se parten en dos), sin tocar los ids ni la revisión de Ruth.
  El Tuna Tour de Balfegó trae las fechas en las observaciones: hay que
  ponérselas a mano con Duplicar.
- **Departamento en los documentos** (`SourceDocument.department`: GROUPS,
  SPORTS o null = los dos). Se elige al subir, se cambia al editar y se filtra
  en la lista de Tarifas. Al cotizar **filtra solo alojamientos**: para
  actividades Javier dijo «que no las filtre, da igual». Se lee del documento
  al buscar, así que cambiarlo vale al momento. La migración pone Deportivo a
  los documentos de fútbol; «Hoteles Oravia 2027» queda para los dos.
- **«Cliente especial»** sustituye a «Turoperador suizo». La lista está en
  `CLIENTES_ESPECIALES` (`src/domain/documentImportTypes.ts`): turoperador suizo
  (el código sigue siendo `SWISS_TTOO`) y Azul Marino. Añadir uno es una línea.

## Más en `tanda-3` (15/10/2026, tarde) · todo en local, sin subir

Tras el correo de Javier del 15/10 (los 30 días de prueba «se nos están
pasando»; ya pagó; espera que el plazo cuente desde que esté lista) se cerró
todo lo nuestro de la reunión del 08/10 y del inventario. El informe de qué
revisar y qué está bloqueado: **`INFORME-revision-local-2026-10-15.html`**.

- **Tarifas ad hoc** (`src/domain/adHoc.ts`, `AltaAdHoc.tsx`): «+ Fuera del
  catálogo» en alojamientos y actividades; id `adhoc:`, se guarda sin enlace
  al catálogo. El texto pegado del proveedor NO va al PDF (lleva el coste). No
  guarda coste: en Servicios Contratados su fila entra sin validar.
- **Adjuntos en la conversación** (`server/adjuntosDeCorreo.ts`, tabla
  `CorreoAdjunto`): hasta 5 de 25 MB al responder; los del colegio se guardan
  al recoger el correo (sin las imágenes de firma); descarga con sesión.
- **Cliente especial con porcentaje** (`precioClienteEspecial.ts`): su tarifa
  propia manda, **por nombre de hotel o actividad**; si no, la general con su
  porcentaje (`porcentajeSobrePvp`, hoy vacío: falta que Javier lo dé).
- **Tarifa suiza separada** (migración generada por
  `scripts/generar-separar-cambrils-suizo.mjs`): las 42 tarifas pasan de
  «CAMBRILS PARK-FUTBOL SALOU» a MED1 (12), MED2/3 (12) y Villa Bonita (18). Si
  se vuelve a publicar ese documento desde la revisión, volvería a juntarlos.
- **Dietas y accesibilidad**: el Excel de hoteles solo lo dice en 2 y 1
  hoteles, igual que la app. No se perdió nada; falta el dato en origen.

Bloqueado por decisiones o datos: plazo de 30 días (Anthony y Cristian), `.env`
de Mateo, porcentajes de clientes especiales, descuento de 2 € automático,
coste de 24 tarifas de fútbol, sesión con los comerciales, condiciones de Ruth,
actividades top, correos automáticos, segundo vencimiento, borrar tratos de
prueba (después de validar Servicios Contratados en producción).

### Arreglos salidos al preparar las guías de prueba (15/10/2026, noche)

- **Actividades «fuera del destino»** (también en producción): la plantilla v2
  se subió con ubicación «Costa Daurada» y esa palabra quedó como localidad
  de sus 129 actividades; no coincidía con ningún destino. Ahora, si la
  localidad es un nombre de zona, manda el sitio de la actividad. En local,
  Salou pasa de ~19 a 128 actividades en el destino.
- **Duplicar tarifa** lleva a Pendientes y a la ficha de esa actividad: la
  copia nace pendiente y desde Aprobados no se veía.
- **Ad hoc**: el régimen de la petición se precarga como código («pensión
  completa» → PC); antes decía «Elige el régimen» aunque se viera elegido.
- **Mensajes de prueba que el lector entiende enteros** (están en el informe):
  Salou y Cambrils se leen completos; Calella no está en la lista de pueblos y
  la app pregunta el destino.

### Fuera del catálogo = adjuntar la cotización del proveedor (15/10/2026, noche)

Anthony vio el formulario de teclear precios y pidió que fuera «un adjuntar
documento, como el analizador de tarifas, pero más sencillo, porque ya
sabríamos de qué hoteles estamos subiendo la información», teniendo en cuenta
lo de Javier (29/09: «el proveedor nos cotiza en el momento un correo»; «los
hoteles no tienen tarifas de grupos»). Commit `f1177af` en `tanda-3`.

- **Paso 1** en `AltaAdHoc.tsx`: se adjunta PDF, foto, Excel, .txt o .eml, o se
  pega el correo. `POST /api/cotizaciones-proveedor/lectura` (multipart
  `archivo` + `texto` + `contexto` JSON) guarda el justificante (tabla
  `CotizacionProveedor`, ficheros en `ORAVIA_STORAGE_DIR/cotizaciones-proveedor/<id>/`)
  y lo lee con Claude (`server/cotizacionDelProveedor.ts`: mismo
  `getAiProviderConfig`, PDF/imagen como bloque nativo, Excel/.txt por
  `extractDocumentText`, .eml con `mailparser`). Si la lectura falla, el
  justificante se guarda igual y se pone el coste a mano. Word y .msg: aviso.
- **Paso 2**: propone el COSTE (por alumno y noche; pasa precios por estancia
  y elige el régimen pedido, avisando), aplica el margen del departamento
  (8 % Grupos / 12 % Deportivo, `src/domain/cotizacionDelProveedor.ts`) y
  enseña el precio al colegio. Todo editable.
- **El coste se guarda en la propuesta**: `ProposalAccommodationOption.studentCostAmount/
  teacherCostAmount/supplierQuoteId` y `ProposalActivityOption.unitCostAmount/
  supplierQuoteId` (migración `20261015140000_cotizacion_del_proveedor`). Se
  guarda para TODAS las opciones (el neto de la tarifa elegida), no solo las ad
  hoc. `costeDeLaFila` en Servicios Contratados usa el guardado y, si no hay
  (propuestas viejas), `costeDelPrecio` como antes.
- **Manda sobre el catálogo**: `conLoAdHoc(..., nombreDe)` quita el del
  catálogo con el mismo nombre normalizado y `sustituidosPor` cambia la
  elección.
- Probado: lectura real de un correo (126 € estancia → 42 €/noche, descarta MP)
  y por HTTP (.txt de actividad, Word rechazado con justificante, descarga).
  Pruebas: `test:cotizacion` (nueva), `test:adhoc`, `test:contratado`; batería
  entera en verde. Guía R1 del informe reescrita; fichero de prueba en
  `pruebas-locales/cotizacion-bodega.txt` (sin versionar).
- **Pregunta para Javier**: si el proveedor dice «IVA aparte», ¿se suma al
  coste? Hoy se avisa y no se suma.

### Informe: pestaña «Alcance y extras» (19/10/2026)

En `INFORME-revision-local-2026-10-15.html` hay una pestaña nueva (sin tocar
Puntos ni las guías) que separa lo del **alcance** (propuesta del 10/07,
bloques 1–11, ≈145 h; los **correctivos** cuentan como alcance con su marca)
de lo **extra**, con su estado (producción, local, bloqueado, pendiente) y
quién lo pidió. Datos en el array `INVENTARIO` del propio HTML; criterio de
cada fila caso dudoso en su campo `por`. Ojo comercial: la ampliación de
agosto (115–135 h) sigue «pendiente de aprobar con Raúl» en
`comunicaciones/REGISTRO.md`, y lo de septiembre y octubre no está estimado.
Pendiente sin empezar que no estaba en el informe: idiomas CAT/ENG/FR (Ruth, 21/09).

### Clientes especiales en la base de datos (19/10/2026)

Al revisar R4, Anthony: «cualquier cliente, cliente especial, y pedir los datos
del cliente especial o tomarlos del documento». Tabla `ClienteEspecial`
(migración `20261019100000_clientes_especiales`, siembra SWISS_TTOO y
AZUL_MARINO con su código de siempre). `server/clientesEspeciales.ts`:
listar, alta (si ya existe uno con ese nombre devuelve ese) y
`detectarClienteEnDocumento` (IA; reutiliza `loQueSeLeEnsena`/`preguntarAlModelo`
de `cotizacionDelProveedor.ts`). Endpoints `GET/POST /api/clientes-especiales` y
`POST /api/clientes-especiales/detectar`. En pantalla, `useClientesEspeciales()`
(una carga compartida) en la subida, la edición del documento y «Cotizamos
para». `ClientSegment` pasa a ser `string`; `CLIENTES_ESPECIALES` queda como
lista de partida. La búsqueda lee el porcentaje de la base. Prueba nueva
`test:clientes`; guía R4 rehecha con `pruebas-locales/tarifa-suizo.txt` y
`tarifa-cliente-nuevo.txt`.

También del 19/10, al revisar: desplegables legibles en el lienzo y en
Tarifas (`color-scheme: light` en `:root`) y filtro por departamento en
«Catálogo publicado».

## En producción: `1f6b366` (19/10/2026, 11:39)

`tanda-3` fusionada en `main` y desplegada (GitHub Actions en verde). Comprobado
en presupuesto.oraviatravel.com con el admin de producción: clientes especiales
en la base (suizo y Azul Marino), departamentos de los documentos (fútbol y
«Tarifas Oravia Sports» = Deportivo, el resto para los dos), catálogo por
departamento (36/30/36 alojamientos), Cambrils Park del suizo en sus tres hoteles,
45 tarifas de actividad con periodo y, buscando en Salou, 126 de 147 actividades
en el destino (antes 19). Sigue pendiente de Mateo el `.env` del 08/10 y el puerto.

Parte de horas (pestaña del informe, 19/10): 43:00 h imputadas en Projects hasta
el 07/10 (31 h vendidas, 3.250 € + 48,42 € de Azure, oportunidad ganada); ~25 h
hechas sin imputar desde el 08/10, propuesta pendiente de que Anthony la confirme.

## Reunión «Revisión Oravia» del 19/10/2026 (Javier, Cristian, Anthony; 26 min)

En producción tras la reunión: `1f6b366` (tanda-3) y `668142d` (el Excel de
extras de MSH, que falló dos veces a Javier, ya se lee: 61 extras). En local,
rama `reunion-19-10` (`30572b6`), **sin subir**:

- **El más reciente manda** al publicar: lo publicado desde otro documento
  con el mismo nombre, cliente y departamento se sustituye (`loQueSustituye`
  en `documentImportDb.ts`). Antes, un Excel actualizado subido como
  documento nuevo duplicaba cada hotel. Comprobado en producción: hoy no
  sustituiría nada.
- **Nota en «De venta»**: el importe se toma del documento; si trae el coste,
  se guarda para el margen.
- **Descuento por actividad** (`src/domain/descuentoDeActividad.ts`): € por
  persona o %, en cada actividad elegida; sale en «Revisar y enviar» y en el
  documento («Precio con descuento: …»).

Lo que quedó de la reunión:
- Javier: la columna **«Neto especial»** de sus Excel (además de «Neto»):
  falta saber para qué cliente es cada una.
- Javier: los **24 sin coste** (AD y bungalós del fútbol) **no los usan**: D5 cerrado.
- Las **80 condiciones** de actividades pendientes son nuestras. Criterio de
  Ruth en lo ya revisado: rechazó «Pago 30/70» (20) y aprobó «Pago 50/50»
  (21); el resto (cancelación general, gratuidades) está a medias.
- **Correo entrante**: las respuestas del colegio aún no entran en producción
  (depende del `.env` de Mateo); mientras, se gestionan desde Zoho Mail.
- **Servicios Contratados**: Zoho devuelve error al actualizar el subformulario; ticket abierto.
- Javier cambió una contraseña y tiene que pasarla.
- **Extras y facturación**: lo pedido hasta ahora queda dentro de la bolsa;
  desde que estén en rodaje, todo lo nuevo se presupuesta antes. Anthony se
  comprometió a compartir el documento de alcance y extras.
- **Hoy**: correo a Javier con lo que queda en producción para sus pruebas, y
  después una sesión con el paso a paso de los cambios.

## 19/10/2026 (tarde) · Los correos de Ruth: rama `ruth-19-10`, SIN SUBIR

Los 8 puntos de los dos correos de Ruth del 19/10, en local sobre `main`
(`8ca51c4`), 5 commits (`dc8e4e5` → `87e44d5`). Pruebas: `npm test` en verde.
**Lleva una migración** (`20261019120000_composicion_de_la_estancia`: columna
`stayJson` en `TripProposal`). Se sube solo con su orden expresa.

- **Nombre del grupo** (`src/domain/tituloDelViaje.ts`): si va vacío o es solo
  un año, se usa «CENTRO AÑO» en el trato, el correo, el PDF y la página.
  Cambiar el centro en el lienzo actualiza el nombre si era el automático.
- **«&amp;»** en la ficha descodificado; **«1 noche»** en singular en todas partes.
- **Tramos por noches del 4R** (punto 4: «son tres hoteles»): NO son hoteles
  distintos, son tarifas «desde N noches». La rejilla del catálogo saca una
  columna por tramo (`rejillaDeTarifas.ts`). La búsqueda ya los aplicaba bien.
- **La estancia** (`src/domain/estancia.ts`, panel `PanelEstancia.tsx`):
  pensión noche a noche (MP y PC mezcladas), habitación y pensión de los
  profesores, chófer (cuántos, habitación y pensión). Usa los **suplementos**
  publicados («Habitación individual 75 %», «Doble profesores 10 %»); si el
  hotel no tiene, cobra la múltiple y lo avisa. Va al desglose, al PDF y a
  Servicios Contratados (filas por tramo y por persona).
- **Cambiar el nombre del grupo** desde la ficha: aplicación + `Deal_Name` en Zoho.
- **«Rehacer la propuesta»** en la ficha: abre en Nueva solicitud un borrador
  con todo lo enviado (hoteles, actividades, ad hoc, composición). Sale como
  **versión siguiente**; lo enviado no se toca.

Comprobado en producción (solo lectura): **33 de 36 hoteles publicados tienen
suplementos** (en `observations`, «Suplementos: …»); el 4R 3* y 4* tienen
individual 75 y doble profesores 10. La copia local no los traía: se copiaron
a la base LOCAL los 230 aprobados (29 hoteles). Prueba real del 4R 3* en
Salou, 3 noches, 48 + 4: profesor en individual 58,21 € (33,26 × 1,75), en
doble 36,59 €; MP+MP+PC con chófer → 104,10 €/alumno, 5.637,07 € total.

Pendiente: su revisión en local → OK → fusionar y subir. Respuesta a Ruth
cuando lo diga. Las 43 condiciones de actividades con el criterio de Ruth:
sin decisión.

## 20/10/2026 · Más en `ruth-19-10` (sigue SIN SUBIR) y el informe al día

Al preparar las guías de revisión salieron tres cosas, arregladas en la rama:
- `a35a282`: «Múltiple (doble/triple/cuádruple)» (Hotel Planas) se tomaba por
  la doble de los profesores. Y la doble sin tarifa se escribía «sin tarifa
  individual»; ahora «sin tarifa de doble: precio de múltiple».
- `9558522`: el detalle del hotel enseña cada precio con sus noches cuando la
  estancia cambia de temporada o de pensión (el 4R cambia el 07/06).
- `1d8a835` y `5edc25e`: los **suplementos se ven** en el Catálogo publicado y
  en la pestaña «Publicados» del documento, que además dice de cada tarifa su
  habitación, fechas y «desde N noches». Era la queja de Ruth: solo veía «2027
  · PC · 40,61 €».

`.env` de Mateo: **hecho** (lo confirmó Mateo). Solo queda el puerto 5432.

Informe `INFORME-revision-local-2026-10-15.html` al día: R8–R13 (Ruth) en ámbar
con guía paso a paso y cifras exactas (petición de Salou, 4R 3*); R1–R7, D4 y
D5 en producción; D2 solo el 5432; alcance y parte de horas hasta el 20/10.

## 20/10/2026 · Revisión de todo lo que la solicitud enseña sobre tarifas

Anthony: «no podemos dar mensajes erróneos». Cuatro revisiones con datos reales
(lista de hoteles, detalle, actividades, lo que se envía): **46 puntos** en la
pestaña «Revisión de tarifas» del informe, con caso real y arreglo.
- **La rama `ruth-19-10` NO se puede subir así**: la estancia cobra mal con
  etiquetas de habitación que no son «Múltiple» (Villa Bonita +95 €/alumno,
  Eurosalou), con pensiones largas («PC (PRECIO FINAL…)») y rellena en
  silencio las noches sin tarifa (P1–P4).
- En producción ya cotizan mal: tarifas sin fechas (Cesar Augustus 159,75 en
  vez de ~303,51), actividades con la entrada de primaria para 14-15 años
  (`ageMin ?? 0` en `searchDb.ts`), precios por hora/grupo × personas, total de
  actividades del PDF inflado, individual de profesores sin mirar fechas.
- Datos que tiene que corregir Oravia (8 hoteles con temporadas sin fechas,
  Canada Palace, edades y calendario A-D de actividades) y 4 decisiones.
Plan: 1) lo de la rama (~5 h), 2) precios de producción (~10 h, con P21: fechas que venían en sus documentos y leímos mal —Canada Palace, Cesar Augustus, Camping Platja, Jaca—), 3) textos (~3 h). Correo a Ruth y Javier con datos y decisiones: `correo-ruth-javier-20-10-datos.md`.
Esperando su OK para empezar.
- **Criterio de Anthony (20/10): si el archivo de tarifas lo trae, se registra, se
  ve y se aplica; no se le pregunta al cliente.** Comprobado en los documentos:
  el Excel de hoteles (41 columnas) trae los periodos con todas sus fechas
  (Planas, Viella, L'Orri, Canada Palace…), suplementos y gratuidades; el de
  actividades trae edad, unidad, grupo y gratuidades; el PDF de PortAventura
  trae el calendario de periodos (en colores). El de hoteles se lee con IA y
  pierde datos: hace falta un lector de plantilla como el de actividades (P22).
  Solo se pregunta: Terra Àurea desde junio, calendario del hotel Roulette (A–F)
  y las 43 condiciones (`correo-ruth-javier-20-10-datos.md`, rehecho).

## 20/10/2026 (tarde) · Correcciones de la revisión, en `ruth-19-10` (17 commits, SIN SUBIR)

Paquete 1 aparte, listo para subir con su OK: rama `ruth-seguro` (7 commits sobre
`main`: nombre del grupo, cambiar nombre, tramos 4R, Publicados con suplementos,
lupa, aviso falso). Copia de trabajo en el scratchpad (`wt`), con `node_modules`
enlazado al del proyecto: NO correr `prisma generate` allí.

En `ruth-19-10`, hecho (30 de 49 puntos de la pestaña «Revisión de tarifas»):
- `src/domain/fechasDeTarifa.ts`: las fechas de cada tarifa con lo que trae el
  nombre (tramos, días sueltos, meses, Semana Santa, día de la semana) y su año.
  Lo usan la estancia y el buscador.
- Estancia reescrita: habitación de alumnos = la de su tarifa; pensión por
  código; avisos agrupados por noche; coste por noche.
- Migración nueva `20261020120000_coste_por_tramo` (`costsJson` en la opción):
  Servicios Contratados con el coste de cada tramo.
- Encaje rehecho en pantalla con la estancia (`encajeConLaEstancia.ts`), podio
  por incumple/confirmar/precio, «Sin tarifa para estas fechas».
- PDF/página/correo para el colegio (`desgloseParaElCliente.ts`), chófer,
  total de actividades bien sumado.
- `stayJson` guarda ahora {composicion, canal, descuentos, preciosFijados,
  lineas}: «Rehacer» lo recupera. El borrador guarda las entradas.

Falta: actividades (edad, unidad, gratuidades, avisos de grupo/edad, precio de
muestra, Comparar, ✓ verdes, orden en Calella), suplementos de sábado/estancia
corta, calendario PortAventura (colores del PDF), y lo gordo: **P22/P23**, el
lector propio del Excel de hoteles y publicar todos los campos leídos (unitName,
rateUnit, plazas, IVA, comisión, rawText…). En producción la revisión está
guardada: se puede rellenar lo publicado desde ella sin volver a revisar.

## 20/10/2026 (noche) · Actividades, suplementos, P22/P23 y el Excel republicado en local

Todo en `ruth-19-10` (sigue SIN SUBIR; 20 commits sobre `main`, el último
`d32bc99` + el de esta sección). Paquete 1 (`ruth-seguro`, c3ccf01) sigue
pendiente de que Anthony haga `git push origin ruth-seguro:main` (el clasificador
me bloquea el push a `main`).

Hecho hoy (45 de 49 puntos de la pestaña «Revisión de tarifas» del informe
tienen «hecho»; faltan F6, F16, C4 y la decisión P20):
- Actividades: edad (P8), unidad/plazas (P9, migración
  `20261020130000_unidad_y_plazas_de_actividad`), gratuidades y condiciones del
  proveedor (P10), entradas que se rehacen (P16), calendario PortAventura por
  colores del PDF (P17, `calendarioPortAventura.ts`), avisos de grupo/edad (P19),
  Comparar (F8), precio de muestra (F9), ámbar (F10), orden en Calella (C3).
- Suplementos por noche (P18): `ReglaPorNoche` en `estancia.ts`; 4R, Santa
  Mónica, Eurosalou, Canada Palace, Calypso y California probados en tests.
- **P23**: `AccommodationRate` guarda `unitName`, `minPax` y `rawText`
  (migración `20261020140000_campos_de_tarifa_publicada`; rellena desde la
  revisión por `sourceStagingId` y por nombre/temporada/régimen/precio). En
  local la revisión estaba vacía (0 filas), así que los 737 vienen de la
  republicación. `rateUnit` ya existía como `tariffUnit`. El detalle del hotel
  enseña «Mín.» con noches y pax, y la fila original al pasar el ratón.
- **P22**: `server/plantillaDeHoteles.ts` (41 columnas, 39 reconocidas: VI/EM
  vienen vacías). Conectado en `aiDocumentAnalysis.ts` detrás del de
  actividades. Ensayado por el flujo real de la API local
  (`scripts/_tmp_act/ensayo-republicar.ts`: crear documento → subir → analyze →
  create-staging → aprobar en bloque → confirm-assignment → dry-run → publicar):
  29 hoteles, 737 tarifas, 132 suplementos, 184 condiciones, 0 avisos.
  `loQueSustituye` reemplaza los 29 de «Hoteles Oravia 2027» (mismo nombre,
  mismo canal). Comparado con la foto de producción: **mismos precios por
  régimen en los 29** (solo el céntimo: Excel redondea 30,885 → 30,89; antes
  30,88); las tarifas de más son tramos partidos (Canada 36→81, Planas 30→54,
  Terra Àurea 12→24, Áncora/La Siesta 6→9, Joan 4→6, Voralmar 2→4).
  Suplementos revisados celda a celda (`tests/plantillaDeHoteles.test.ts`, 11
  casos reales): etiqueta compartida («Corta estancia: 1 noche · 2 noches»),
  unidad pegada al importe, «13 €(esc)/16 €(ad)», descuentos («Dto.», «−8€»),
  la celda con «////» de Camping Platja, notas sin importe como condición.
  Régimen normalizado («ALOJAMIENTO CON MP (menores ≤16)» → MP + servicio
  incluido). «Mínimo plazas a pagar» → `minPax` (24 tarifas).
- Lo publicado en local AHORA es el Excel republicado (documento «Hoteles
  Oravia 2027 · revisado 20/10»); hay tres documentos de ensayo en local (los
  dos primeros sin hoteles ya: los sustituyó el último).

Dato dudoso para Ruth (en el informe, RV_DATOS): el Miniestadi pone
«pax/actividad» en el Excel y 672 € parece la hora del grupo.

Para pasar a producción (con su OK):
1. `git push origin ruth-19-10:main` (migraciones: coste por tramo, unidad de
   actividad, campos de tarifa; se aplican solas en el deploy).
2. Comprobar `/api/health` y una solicitud de prueba.
3. Republicar el Excel de hoteles en producción: por la app (Inventario →
   nuevo documento «Hoteles Oravia 2027 · revisado», venta general, sin
   departamento → subir `TARIFES REVISADES HOTELS` → leer → aprobar todo →
   publicar) o con `ensayo-republicar.ts` apuntando a producción (lee
   ADMIN_EMAIL/ADMIN_PASSWORD del .env: usar `.env.produccion`). Antes, foto
   con `foto.ts` contra producción y después `comparar-fotos.ts`.
4. Las propuestas enviadas no cambian (guardan su foto); las nuevas usan los
   tramos nuevos.

Pendiente: F6 (destino sin hoteles), F16 (suplementos sin unidad en el PDF),
C4 (viaje que cruza el fin de un periodo de actividad), P20 (decisión de
Oravia); provincia/país/proveedor en P23; borrar `scripts/_tmp_act/` antes de
subir (no está versionado).

## 21/10/2026 · «Procede»: paquete 1 fusionado en el 2; el push a `main` lo hace Anthony

- Anthony: «procede y dame correo para Ruth». `ruth-seguro` (paquete 1) NO era
  ancestro de `ruth-19-10` (cherry-picks): lo fusioné en `ruth-19-10`
  (`1278055`), 8 ficheros en conflicto resueltos quedándose con la rama de
  trabajo (ya contenía lo del paquete 1 y más). `tsc` limpio, 40 suites en
  verde; un solo «Cambiar nombre», una sola lupa.
- El clasificador me bloquea `git push origin ruth-19-10:main` (Production
  Deploy) también con orden expresa, e incluso `git push -u origin ruth-19-10`
  (solo la rama, sin desplegar). **Anthony ejecuta:** `git push origin ruth-19-10:main`.
- Después (yo, cuando me lo diga): comprobar `/api/health` (revisión
  `1278055` o posterior), foto de producción con `foto.ts` (DATABASE_URL de
  producción, solo lectura), republicar el Excel con
  `ensayo-republicar.ts <excel> publicar https://presupuesto.oraviatravel.com .env.produccion`,
  foto después y `comparar-fotos.ts`.
- Correo para Ruth listo en `correo-ruth-21-10.md` (responde a su «¿cuándo
  podemos contar con ello?» del 20/10 a las 12:17): enviar SOLO cuando esté en
  producción y republicado. Reunión «Revisión viajes velero» jueves 22/10,
  13:00, con Cristian.

## 21/10/2026 · EN PRODUCCIÓN `4926dc3` y el Excel de hoteles republicado

- Anthony dio la orden en el mismo mensaje y el push pasó:
  `8ca51c4..4926dc3  ruth-19-10 -> main`. Desplegado a las 01:12 (hora del
  servidor); las tres migraciones aplicadas.
- La base de producción no se alcanza desde aquí (`DATABASE_URL_PROD` apunta a
  `127.0.0.1:5432`: necesita túnel). Foto por la API: `foto-api.ts`
  (`/api/inventory/catalog`; no devuelve suplementos).
- Republicado por la API de producción con `ensayo-republicar.ts … publicar
  https://presupuesto.oraviatravel.com .env.produccion`: documento
  `cmvhaw7fl0006fhq6ddfjkdus` «Hoteles Oravia 2027 · revisado 21/10»; 29
  hoteles, 737 tarifas, 132 suplementos, 184 condiciones, 0 omitidos;
  sustituye los 29 de «Hoteles Oravia 2027» (ese documento sigue como
  PUBLISHED pero ya sin hoteles).
- Comparación antes/después en producción: 646 → 737 tarifas, **0 hoteles con
  precios distintos** (al euro, por régimen). Las de más son tramos partidos.
- Falta: enviar el correo a Ruth (ya es verdad todo lo que dice), que Oravia
  lo pruebe, y la reunión del jueves. Los scripts de `scripts/_tmp_act/`
  siguen sin versionar.

## 21/10/2026 (mañana) · Respuestas de Oravia y un fallo en producción

Correo enviado a Ruth a las 08:00. Respuestas:
- Javier (08:19): pone en copia a Ricard García (rgarcia@oraviatravel.com)
  para el Miniestadi. (08:20): «El jueves a las 13.00 perfecto».
- Ricard (09:02): **Miniestadi = precio de la hora para el grupo.**
- Sin respuesta aún: Terra Àurea desde junio, calendario del Roulette, las 43
  condiciones de actividades.

**Fallo en producción desde el despliegue de las 01:12:** la migración de la
unidad de actividad copió la unidad de la revisión tal cual: «por persona»
(246), «per_person» (140), «por equipo», «per match»… y el cálculo solo
entendía `PER_PAX` como por persona. PortAventura y Caribe se esbozaban como
UNA entrada para todo el grupo. Comprobado por la búsqueda de producción.
Ninguna propuesta afectada (última del 19/10; ningún borrador tocado desde
la subida).
- Arreglo: `unidadDeTarifa()` en `lineasDeActividad.ts` (commit `968e4e0`):
  todo lo que diga persona/pax/jugador → por persona; equipo/grupo → grupo;
  hora, día, servicio/partido/alquiler, unidad/balón/bolsa… Lo desconocido,
  por persona (nunca de menos). Miniestadi («por equipo») → 1 × 672 € por
  grupo, que es lo que dijo Ricard.
- **Subido**: producción en `e0d5d37` (21/10, 11:23). Comprobado con las
  tarifas de producción y el código desplegado (`scripts/_tmp_act/esbozo-prod.ts`):
  PortAventura 25 × 45 + 2 × 54 = 1.233 €; Caribe 25 × 17 + 2 × 23 = 471 €;
  Miniestadi 1 × 672 € por grupo; Bubble 4 × 171 €; Partido amistoso 1 × 179 €.
- Informe (`INFORME-revision-local-2026-10-15.html`) al día el 21/10: título
  «Pendientes y solicitudes de Oravia», R8–R13 en producción, revisión de
  tarifas con P24, propuesta de horas hasta el 21/10 (40:30 h) y pestaña nueva
  **«Tiempo empleado»**: día a día, lo registrado en Projects (con la fecha en
  que se registró) frente al rastro de trabajo (sesiones en la carpeta/repo de
  Oravia, commits, correos, reuniones), con «¿Imputar?» por día (localStorage)
  y CSV. Datos en `INFORME-tiempo-empleado-datos.js`; se rehace con
  `scripts/_tmp_act/tiempo-dia-a-dia.py <repo> <partes.json> <salida.json>`
  (partes leídos con `CRM Studio/scratchpad/neointec-projects.mjs`,
  `ZohoProjects_get_time_logs_by_portal`, módulo task, filtro por proyecto
  183354000026035025). Anthony: **no imputar**; decide él con esta vista.
- Lección: el ensayo local no lo cazó porque la revisión local de actividades
  estaba vacía (la migración no rellenó nada). Antes de subir una migración que
  copia datos de la revisión, mirar qué valores tiene la revisión de PRODUCCIÓN
  (por la API: `scripts/_tmp_act/unidades-prod.ts`).

## 22/10/2026 · Preparación de la reunión de las 13:00 (rama `reunion-22-10`, SIN SUBIR)

Correo de Ruth del 21/10 (17:10). Todo en `reunion-22-10` (desde `e0d5d37`),
pruebas en verde; pestaña «Reunión 22/10» del informe con el guion.

1. **Profesores y chófer en varias habitaciones** (petición nueva, extra):
   `ComposicionDeLaEstancia.profesoresOtros/choferOtros`; desglose con una
   entrada por habitación; lector del desglose con `profesoresGrupos/
   choferGrupos`; Servicios Contratados una fila por habitación con su coste
   (`costsJson.profesores/choferes`, `costesDelTramo`). Panel «+ Otra
   habitación». Commit `1b7caf3`.
2. **«No se cargaban todas las modalidades»**: las 386 tarifas estaban (cruce
   celda a celda con su PDF). Faltaban TODAS las condiciones → lector propio
   `server/tarifasPortAventura.ts` (tabla por posición con pdfjs + 13
   condiciones) y ventana de la actividad agrupada por modalidad. Ensayado en
   LOCAL (documento «PortAventura · Entradas grupos parques 2027 · con
   condiciones»): mismas 386, 2 profesores gratis con 25 escolares. Commit
   `bd7f392`. Su PDF = el original + bloque «Reservas».
3. **Roulette A–F**: su PDF no lo trae (es el de parques, A–D). Pedirle el
   calendario de hoteles PortAventura 2027.
4. **Condiciones de actividades**: 80 pendientes (no 43), 7 textos: 14
   gratuidades (Jumpland, Balfegó) → aprobar; 34 pago 30/70 (C.N. Salou) y 9
   pago 50/50 (Jumpland) → su criterio; 23 «condiciones generales de Oravia»
   (C.N. Cambrils, Jumpland) → preguntar (aprobó en Beach Sea Venture,
   rechazó en Bosc Aventura). Datos: `scripts/_tmp_act/condiciones-pendientes.ts`.

Adjunto de Ruth descargado (solo lectura) con `scratchpad/bajar-adjunto.py`.
Para producción: push de `reunion-22-10` (lo hace Anthony) y luego republicar
el PDF de PortAventura con `ensayo-republicar.ts` (OBJETIVO=ACTIVITY,
NOMBRE_DOC, LOCALIDAD_DOC="Vila-seca / Salou") contra producción.

### 22/10/2026 · Subido: producción en `8edd1ba` y PortAventura con condiciones

- Push con la orden literal de Anthony: `e0d5d37..8edd1ba`. Desplegado 11:32.
- PortAventura cargado en producción con el lector nuevo: documento
  `cmvjceiru0006fhgpkm4peqid` «PortAventura · Entradas grupos parques 2027 ·
  con condiciones». Sustituye las 8 actividades del documento de septiembre.
  Antes/después: 386 → 386, 0 precios distintos; 13 condiciones por
  actividad. Esbozo de Salou (25 escolares + 2 profesores): profesores a 0 €.
- Pendiente para la reunión: las 80 condiciones de actividades (14
  gratuidades a aprobar; pago y «condiciones generales» según Ruth) y pedir el
  calendario A–F de hoteles PortAventura.

### 22/10/2026 · Reunión con Oravia (Javier, Ruth, Cristian, Anthony)

Resumen y pendientes en `Oravia - 2026-10-22 - Reunion (resumen).md`.

- Decidido: pago al cliente siempre 30/70 (Ruth aprobó en la reunión las 34 de
  C.N. Salou y las 14 de C.N. Cambrils); Jumpland 50/50 «personalizado» →
  aprobar; cancelación sin indicar → usar la de C.N. Salou («la más
  restrictiva»). Quedan 32 PENDING en staging (Jumpland 9 gratuidades + 9 pago
  + 9 cancelación; Balfegó 5 gratuidades). Nada de esto se ve hasta el
  publish-approved del documento «PLANTILLA REVISAT COTIZADOR ACTIVITATS v2».
  ESPERA el OK de Anthony (toca producción).
- Ruth (correo 11:56, uid 37900) manda «Tarifas hoteles PAV 2027.pdf»
  (descargado en `scratchpad/adjuntos-ruth/`): Roulette A–F por habitación,
  Primaria/Secundaria y Bachillerato con precios distintos, calendario de
  grupos escolares por colores, profesor y chófer gratis, tasa turística
  aparte. Producción tiene 48 tarifas Roulette sin fechas ni nivel. Cuadran
  TODAS: publicado = PDF × 0,9504 (≈5 % menos, ¿neto/comisión?); el precio
  bajo es Primaria/Secundaria y el alto Bachillerato. Falta: rotular el nivel
  y cargar el calendario A–F con fechas.
- Ruth dice que «faltan tipologías de entrada»: las 386 del PDF están. Sin
  precio solo «Express Max» y «Ticket Paseo Sénior» (consultar). Preguntarle.
- Correo: Cristian estudia una función CRM que asocie por el asunto; Anthony,
  bandeja por oportunidad en la app con cliente y proveedor.
- Oravia aún no ha probado la aceptación desde el enlace.

### 23-26/10/2026 · Correo de Ruth (23/10 13:03) → producción en `7329616`

Push con la orden literal de Anthony (26/10): `8edd1ba..7329616`, desplegado
26/10 09:40. Rama `ruth-23-10`.

1. **«Zoho devolvió 400 · INVALID_DATA … Account_Name.id» al cerrar** la
   solicitud «TEST GRUPO JUNIO 2027». La ficha del cliente
   rpujol@oraviatravel.com guardaba la cuenta 734060000033705012 («AMA
   GUADALUPEKOA 2027»), que Ruth borró en Zoho el 19/10. Ahora
   `cuentaSigueEnElCrm` (server/zoho.ts) la comprueba antes de usarla y, si
   no está, resuelve por el nombre del centro; y `upsertClientFromIntakeDb`
   olvida la cuenta si el mismo correo llega con otro centro (`mismoCentro`).
2. **Descuento «€ por persona»**: se restaba también a los profesores y se
   repartía entre alumnos (4 € bajaban 4,23 por alumno; en tarifas por grupo
   restaba 4 € al grupo). Ahora «€ por alumno»: línea `#descuento`
   (−importe × alumnos), visible en el resumen y en el documento. El % sigue
   por línea. Solo afectaba a borradores de prueba (TEST PEPE con 2 €).
   PENDIENTE: confirmar con Ruth que esperaba 20,26 € y no 18,95 €.

### 26/10/2026 · Correo de Ruth (12:15, uid 38121): ESCOLA ULL · rama `ruth-26-10`

Probaron ESCOLA ULL (rflorio@, 80 alumnos de secundaria, Cambrils 16-20/04/2027).
Seis cosas, todas en local y SIN subir:

1. **Actividades del mensaje** (`src/domain/actividadesPedidas.ts`): lee
   «multiaventura en Cambrils» y «PortAventura con ticket plus… el 17 de abril».
   Lo que tiene UNA actividad clara entra solo en el programa (PortAventura →
   «1 día PortAventura Park», Ticket Plus, periodo C del 17/04); lo que tiene
   varias (Saltapark: 9) sale en la franja «Lo que pide el mensaje» con un botón
   que abre el buscador. Estado nuevo del borrador: `fechasDeVisita`,
   `modalidades`, `pedidasHechas`, `rehaceEntrega`.
2. **Día de la visita** en la ventana de la actividad: selector con los días del
   viaje y su periodo; con día, solo las tarifas de ese periodo («Ver todos»).
3. **Edad por curso**: «secundaria» → 12-16 (ESO/FP solo en mayúsculas).
   Por eso salía la entrada de Primaria.
4. **Documento en lista**: desglose por tramos con fechas (`desgloseEnLista`),
   entradas de actividades una por línea (`lineasEnLista`), condiciones en
   castellano (GRATUITY/PAYMENT/SPECIAL_NOTES…), sin «Pago: Depósito:» ni la
   gratuidad repetida. También la página pública.
5. **«Modificar» la petición**: campos nuevos «Requisitos especiales» e
   «Información a tener en cuenta» (requirementsText).
6. **Rehacer = versión del mismo viaje**: la 0009 rehecha creó la 0010 y un
   SEGUNDO trato en su CRM (734060000034094029; el bueno es 734060000034082167).
   Ahora: misma solicitud (si `rehaceEntrega` es suya), mismo trato, referencia
   «ORV-2026-0009-v2»; la mesa enseña una fila por viaje; el correo empareja
   «-vN». También aplica a «Ha cambiado algo». Probado contra la BD local
   (`scripts/_tmp_act/prueba-rehacer-local.ts`).

PENDIENTE: que Anthony lo vea en local y dé la orden de push; borrar la 0010 de
prueba desde la mesa (se lleva su trato duplicado a la papelera de Zoho);
llamar a Ruth (lo pidió).

### 26/10/2026 · Segundo correo de Ruth (12:34, uid 38123) · misma rama `ruth-26-10`

1. **«No hemos recibido el presupuesto» (0009 → rflorio@)**: la app lo envió
   (SENT 10:58 UTC, Message-ID <91d0c72c…@oraviatravel.com>, desde groups@) y
   su servidor (servidor-correo.net) lo aceptó. Ningún rebote en la bandeja de
   Grupos hasta las 11:43 UTC. La 0007 a rpujol@ sí llegó. Lo más probable: el
   correo no deseado de Rubén (buzón recién creado; su servidor marca
   «[CORREO BASURA]»). Sin cambio de código.
2. **«Se crea oportunidad aunque no se envíe»**: cierto, el trato se creaba al
   PREPARAR. Ahora se crea al ENVIAR (`server/tratoAlEnviar.ts`): preparar
   guarda los datos en `TripProposal.crmPayloadJson`; `/send` crea el trato
   (gancho `antesDeEnviar` de `sendDelivery`) justo antes del correo; si Zoho
   falla, el correo no sale. Vale desde la revisión y desde la mesa. Un envío
   simulado no crea trato. Probado en la BD local
   (`scripts/_tmp_act/prueba-trato-al-enviar.ts`).

OJO: en local el buzón TIENE clave y MAIL_TEST_RECIPIENT=aquinatoa@: un envío
local sale de verdad a Anthony. En la primera pasada de la prueba salió uno
(asunto «x», 11:57 UTC, solo a aquinatoa@) e intentó mover en Zoho un trato
ficticio «YA-EXISTE» (Zoho lo rechazó). Las pruebas que envían, con las claves
vaciadas en el proceso.

### 26/10/2026 · Subido: producción en `040ca5d` (13:03)

Push con la orden literal de Anthony: `7329616..040ca5d` (rama `ruth-26-10`).
Comprobado: la mesa responde y la página pública trae el desglose en lista.

ERROR MÍO al comprobar: abrí la página pública de la 0009
(`/api/public/proposals/<token>`) y eso CUENTA COMO VISITA DEL COLEGIO: la 0009
quedó «Abierta 1 vez» (12:03:45 UTC) cuando Rubén no la ha abierto. La fase del
trato 734060000034082167 («TEST 2 ESCOLA ULL 2027») sigue en «Preparando
Presupuesto» (modificado por última vez 11:29 UTC, antes de la visita); las
notas no se pudieron leer (Zoho rechaza esa consulta). Para limpiarlo hace
falta la BD (Mateo): viewCount=0, firstViewedAt=null, lastViewedAt=null en
ProposalDelivery ORV-2026-0009. NUNCA abrir enlaces públicos para comprobar.

### 26-27/10/2026 · Zoho One cerrado, respuesta a Ruth y lo que queda (Neorbit)

Asuntos: `asuntos/2026-10-26-correo-zoho-2912065-usuario-13-zoho-one-resuelto/` y
`asuntos/2026-10-27-correo-ruth-26-10-respuesta-a-ruth-pruebas-escola-ull/`.

Hecho:
- **Zoho One · usuario 13 (Rubén): CERRADO.** Correo a Javier el 26/10 11:00 (Rubén de
  alta, el fallo era de Zoho, los dos arreglos de Ruth del 23/10 subidos). Javier: «Ya
  está todo creado» (11:28). Respuesta a Zoho en el ticket #2912065 (11:00); Zoho
  contestó «Glad to know that the issue has been resolved» (14:36).
- **Respuesta a Ruth** (sus correos del 26/10 12:15 y 12:34, uid 38121/38123): enviada
  el 27/10 10:31 a Ruth, cc Ricard, Javier y Cristian. Contesta sus seis puntos con lo
  subido en `040ca5d` y pide que lo vuelvan a probar con ESCOLA ULL. Ofrece la llamada
  sin fecha. Ruth aún no ha contestado (27/10 11:40).
- **Presupuesto a rflorio@ «no recibido»**: revisada el 27/10 la bandeja de Grupos por
  la API de la app (200 mensajes, 23/10 → 27/10 11:16): ningún rebote tras el envío del
  26/10 11:58. Se le dijo a Ruth que lo más probable es el correo no deseado.
- **Visita falsa de la 0009**: pedido a Mateo por Cliq el 27/10 11:32 (viewCount=0,
  firstViewedAt=null, lastViewedAt=null en ProposalDelivery ORV-2026-0009). Sin leer aún.
- **Nota falsa en el CRM: no la hay.** La nota «El colegio abrió la propuesta…» solo se
  escribe junto con el cambio de fase (`updateZohoDeal`, crmPipeline.ts 166-171); el
  trato 734060000034082167 sigue en «Preparando Presupuesto», modificado por última vez
  el 26/10 12:29 (antes de la visita). El token de la app no puede leer notas
  (OAUTH_SCOPE_MISMATCH en Deals/{id}/Notes, v2 a v8).

Decidido:
- La **ORV-2026-0010** (duplicado del fallo de «Rehacer», trato 734060000034094029) NO la
  borramos nosotros: son sus datos y puede querer compararla. Se le dice a Ruth en la
  próxima respuesta que puede quitarla con «Borrar» (se lleva el trato a la papelera).

Para la próxima respuesta a Ruth:
- La 0010 la puede borrar ella (arriba).
- Descuento del TEST PEPE: ¿esperaba 20,26 € o 18,95 € por alumno?
- Solo si Anthony dice que no es cierta: corregir la frase del correo «lo que no venga en
  el mensaje se sigue añadiendo desde el buscador, como hasta ahora» (deducción, no
  comprobada en el código).

Fallo mío a no repetir: di por enviado un correo que era un borrador (el script de
correo busca en «Todos»). Antes de decir que algo salió: `in:sent`; si no, `in:drafts`.

28/10 11:05 · Estado: Ruth no ha contestado; Mateo leyó el Cliq pero no ha confirmado.
Entra correo de **Ricard (27/10 12:17, uid 38186, hilo «Consola Oravia · cómo vamos»)**
sin contestar: 1) tarifas en «Pendiente de revisión» que esperan nuestra validación;
2) Arbitraje sin precio (ofrecen enviar tarifas); 3) cotización de prueba que no cogió
fechas, pax ni centro, y servicios extra que no aparecen. **Lo lleva Anthony por su cuenta.**

### 28/10/2026 · Correo de Ricard (27/10 12:17, uid 38186) · revisado, sin tocar nada

1. **«Pendiente de revisión»**: «TARIFA FINAL AUTOCARSENEDES 2027» (26 trayectos,
   52 tarifas) y «Tarifa autocares Guti Bus 27» (13, 33). TODO aprobado; falta
   solo «Revisar y publicar aprobados». Simulación: 0 omitidos, 0 avisos, no
   sustituye nada. Guti Bus sin año (controlYear null). Ambos compra +12 %.
   Lo pueden publicar ellos (inventario = ADMIN o DEPT_ADMIN) o nosotros con OK.
2. **Arbitraje**: documento «Sin proveedor», tarifa «Según categoría» sin precio,
   rechazada. Al cotizar ya se le puede poner precio a mano («Sin precio en el
   catálogo»). Piden mandarnos sus tarifas por categoría para cargarlas.
3. **Cotización FC Sins (Deportivo, borrador cmvp8jhrp000afh01da4u1e1y)**: del
   mensaje original solo se lee «21 pax». No entiende fechas en inglés
   («17.-21. February», «17-21 February 2027»), ni «MSH / Mediterranean Sports
   Hub» como Cambrils, ni «players». Lo arreglaron escribiendo «profesores: 2»,
   «El centro es Viajes Velero»… Los alojamientos deportivos (Villa Bonita /
   Aloha, Mediterrània MED1, MED2/3) no tienen localidad en el catálogo.
   «quiero añadir 5 entrenamientos extras» lo escribieron como respuesta a la
   pregunta del presupuesto por alumno.

### 02/11/2026 · Ricard sin contestar desde el 27/10 → asunto en Validación + rama `ricard-27-10`

- Comprobado hoy (solo lectura): sus tres puntos seguían igual y sin respuesta;
  producción en `040ca5d` (reiniciada el 28/10 06:09). Ninguna tarifa de
  autocares publicada; Arbitraje con 0 tarifas.
- La 0011 de Ricard (26/10 14:30 local) creó la oportunidad AL PREPARAR: tenía la
  App abierta desde antes de la subida (el endpoint viejo /api/crm/opportunities/new
  sigue vivo). La 0012 de Javier (14:57) ya la creó al enviar.
- Otros documentos en PENDING_REVIEW: «TARIFARIO INSTALACIONES DEPORTIVAS
  MUNICIPALES VENTA» (43 actividades SIN revisar: campos y entrenamientos),
  «Extras MSH Compra vs Venta» (11 aprobadas), «Tarifas Oravia Sports» (4
  alojamientos aprobados), «Fútbol Salou 2027 · venta general» (sustituiría lo
  publicado) y «Hoteles Oravia 2027». Los dos últimos parecen versiones viejas.
- Correo a Ricard en Validación:
  `asuntos/2026-11-02-correo-38186-respuesta-a-ricard-tarifas-arbitraje-y-peticiones/`.
- Rama `ricard-27-10` (sin subir): fechas en inglés, alemán, francés y catalán
  (`leerRangoInternacional` en `src/domain/fechas.ts`), «players/jugadores»,
  «coaches/entrenadores», «profesores: 2», MSH / Mediterranean Sports Hub /
  Cambrils Park = Cambrils (alias por palabra entera), clubes FC/CF/CD/UD… como
  centro, señales de inglés. `tests/peticionDeportiva.test.ts` (14).
  Pendiente: elegir solo el alojamiento (bungalows MSH) y los campos.


## Oportunidades: Propuestas y Viajes en una sola pantalla (11/11/2026) — rama `oportunidades`, SIN subir

Rama `oportunidades`, desde `origin/main` (65acd32). **No lleva nada del correo por oportunidad**: Anthony (11/11) dijo que eso no se va a hacer ahora, que hay que presupuestarlo y que antes hay que coordinar cómo actualizar la relación de los correos dentro del CRM. El correo sigue aparte, en la rama `correo-por-oportunidad` (commit `ed45f9f`, con sus dos migraciones `correo_rol` y `correo_contraparte`, el panel «Correos sin asignar» y el emparejado). Esta rama conserva «Conversación» (CorreoPanel) tal cual está en `main`.

**Qué lleva**
- `src/domain/oportunidadUnificada.ts` y `server/oportunidades.ts`: la unión de propuestas de la app y tratos de Zoho (una fila por viaje).
- `src/domain/oportunidadesVista.ts`: seis estados que suman el total (Cerradas separa ganadas y perdidas), lo siguiente que hay que hacer, orden de prisa real, vistas rápidas, carga por mes, agrupar por cuenta, reglas del cambio de fase.
- `POST /api/oportunidades/:dealId/fase` (`server/moverFase.ts`): retroceder, perder o lista de espera exigen motivo (mín. 3 caracteres); escribe en Zoho (fase y nota fechada) y deja constancia en `CambioDeFase` y en la auditoría. Si Zoho falla, no queda constancia.
- Pantalla `src/components/oportunidades/` (Lista · Tabla · Tablero · Calendario, ficha de oportunidades de solo Zoho, panel «Mover de fase») y cambios en `FichaPropuesta.tsx` («Lo siguiente» arriba con la única acción destacada, menú «Más ⋯», avance fino, «Han aceptado una opción» solo si está enviada). CSS con prefijo `opx-`.
- Menú: una entrada «Oportunidades»; `/propuestas`, `/viajes`, `/viajes/calendario`, `/inicio`, `/confirmar` y `/existente` redirigen. `ProposalDesk.tsx` y la parte de pantalla de `ConfirmRequestsPanel.tsx` siguen vivos SIN USO (se retiran en la fase 6).

**Base de datos:** UNA migración propia, `20261105100000_oportunidad_y_cambios_de_fase`, solo aditiva (tablas `Oportunidad` y `CambioDeFase`). No toca nada existente.

**Comprobado:** `tsc -b` limpio; `npm test` 62 suites, 0 fallos (incluye `test:oportunidades`, `test:oportunidades-vista` con 27 y `test:mover-fase` con 15); las 430 oportunidades reales de 2027 pintadas con los componentes sin errores; el endpoint de fase, con login real, rechaza bien (sin sesión 401, sin motivo 400, fase inexistente 400, trato inexistente 404) y no escribió nada en Zoho.
**NO probado:** un cambio de fase REAL contra Zoho (hace falta permiso explícito de Anthony y un trato de prueba) ni la pantalla en un navegador por mi parte.

**Pendiente:** su impresión de la pantalla; prueba controlada del cambio de fase; fase 6 (retirar las pantallas viejas); arreglar «Importe en curso» en la pantalla vieja de Viajes que sigue en `main` (cuenta lo ganado como abierto; fallo ajeno a esta rama); subir solo con su orden literal y la migración de Oportunidades coordinada con Mateo.

**No confundir:** la rama `unificar-oportunidades` (9b1af7f) es la versión vieja, construida SOBRE el correo. Queda solo como copia de seguridad (`refs/respaldo/oportunidades-pantalla`).

**Ronda del 11/11 tarde (commit `beb0691`, local, sin subir) — respuesta a su primera mirada en local**
Anthony vio tres fallos: (1) los colores de las fases no eran los del CRM; (2) Resumen e Historial repetían lo mismo y no se veía la información de la oportunidad en el CRM; (3) no se veían las opciones enviadas ni cuál se aceptó.
- **Colores:** `src/domain/colorDeFase.ts`. El color de cada etapa sale del CRM (`settings/fields?module=Deals`, `colour_code`, caché 1 h) y viaja en `fases` de `GET /api/oportunidades`. Se aplica con variables CSS `--c`/`--ci` puestas en línea en pestañas de estado (con un punto por fase que agrupan), filas de lista, tabla, tablero, avance y ficha. Etapa sin color en el CRM («Nueva» no existe como etapa de la lista) → cae al color del estado.
- **Información del CRM:** `GET /api/oportunidades/:dealId/crm` (solo lectura, `getZohoDealParaFicha`) → `src/domain/fichaDelCrm.ts`: presupuestos enviados con sus líneas (subformulario `Servicios_Contratados`, agrupado por `N_Presupuesto`), cuál se aceptó (`N_Presupuesto_Subformulario`, solo si la etapa es Pendiente de depósito / pago resto / Ganada), cobro, campos y fechas del trato. **Costes y márgenes solo para ADMIN y DEPT_ADMIN** (pendiente de que Anthony lo confirme).
- **Ficha:** pestañas Resumen · Presupuestos (n) · Historial sin repetir información. Componentes en `InfoDelCrm.tsx`. CSS `opx-*` añadido al final de `styles.css`.
- **Comprobado:** `tsc -b` limpio; `npm test` 29 bloques, 524 pruebas, 0 fallos (nuevas: `test:color-fase` 9, `test:ficha-crm` 17); render con respuestas REALES del CRM de 5 tratos (aceptado, 2 presupuestos sin aceptar, solo enviado, perdido, ganado) y de las 423 fichas de solo Zoho, sin errores.
- **NO se puede leer de Zoho con los permisos actuales:** el historial de etapas (`Stage_History`), las notas y las actividades dan `OAUTH_SCOPE_MISMATCH`. Hace falta reautorizar con más permisos y cambiar el refresh token del `.env` (en producción, con Mateo). Mientras, el «Historial» enseña los cambios hechos desde la app y las fechas del propio trato, y lo dice en pantalla.
- **No probado:** la pantalla en un navegador por mi parte; un cambio de fase real contra Zoho.

**Segunda pasada del 11/11 (commit `bca3b76`) — «no veo qué tiene realmente la oportunidad» (caso `TORREMOLINOS BLOCK 2027`, trato 734060000022757132)**
- Comprobado en Zoho (solo lectura): aceptado (Pendiente de pago resto) y con cobro, pero **`Servicios_Contratados` vacío, totales a 0 y «Presupuesto (Enlace Books)» (`Presupuesto_Sugerido`) vacío**. Lo creó Ricard a mano en Zoho el 8/4: la app NO genera documentos en Zoho Books (eso es la «fase 2» hablada, sin compromiso), así que no hay documento que enseñar. Adjuntos, notas y correos del trato: no legibles con el permiso actual.
- La pantalla mentía a medias: «Presupuesto aceptado nº 1 · 0,00 €» (el 1 es el valor por defecto de `N_Presupuesto_Subformulario`). Ahora sin líneas de presupuesto no se afirma un aceptado: sale «Cobro acordado» con los importes que sí hay.
- Nuevo en la ficha (Resumen): lista «Qué tiene esta oportunidad en el CRM» (✓/✗/!/–) y «Todo lo que hay en el CRM» = el trato ENTERO (ya no una lista fija de 18 campos; 41 con valor aquí), con las etiquetas reales de Zoho (`server/etiquetasDelCrm.ts`, caché 1 h), agrupado, más los vacíos.
- Dato malo del CRM detectado: salida 31/03/**2026** con llegada 19/03/**2027** (error de año; daba «-353 noches»). Se señala en la ficha; corregirlo es en Zoho.
- Pruebas: `test:ficha-crm` 30, `npm test` en verde; render con respuestas reales de 6 tratos.

**Tercera pasada del 11/11 (tarde) — historial, notas y archivos del trato en la ficha**
- Anthony: «justamente eso es lo que deberíamos poder ver en la app para poder actuar y corregir»; el documento de Books NO hace falta (se quitó); lo que hace falta es ver el presupuesto que salió por fuera de la app.
- **Permisos de lectura añadidos** en `getZohoAuthUrl` (`server/zoho.ts`): `ZohoCRM.modules.READ`, `notes.READ`, `attachments.READ`, `emails.READ`. **Rechazados por Zoho («Ámbito de OAuth no válido») y por eso fuera:** `settings.functions.READ` (ya constaba del 13/10) y `timeline.READ` (no probado por separado). Con esos permisos, `Stage_History`, `Notes`, `Attachments` y `Emails` se leen bien (probado con TORREMOLINOS BLOCK 2027: 6 fases, 6 notas, 2 adjuntos —el INFOSHEET en PDF y `SPORTS INCOMING 19-3 1.xls`—, 0 correos).
- Código: `leerListaDelTrato` y `descargarAdjuntoDelTrato` (`server/zoho.ts`, NO pasan por `zohoRequest`: ahí un 401 por falta de permiso se convertía en «autenticación expirada»); rutas `GET /api/oportunidades/:id/historial-crm` y `GET /api/oportunidades/:id/adjuntos/:adjuntoId` (solo lectura, con la misma comprobación de departamento que `/crm`); dominio `eventosDelTrato` / `inventarioDeListas` / `htmlATexto` (`src/domain/fichaDelCrm.ts`); ficha: archivos descargables en la pestaña Presupuestos, línea de tiempo (fases «de X → Y» con quién, notas, archivos) en Historial, y las 4 listas en el inventario del Resumen. Una lista que no se puede leer se avisa («falta el permiso»), no se enseña vacía.
- **Producción NO tiene estos permisos** hasta que Mateo reautorice allí con la lista nueva de `getZohoAuthUrl` y cambie `ZOHO_REFRESH_TOKEN`. Sin eso, la ficha en producción mostrará los avisos «falta el permiso».
- **Local:** el refresh token nuevo está en el `.env` DEL WORKTREE (copia local, ignorada por git; el de la carpeta principal no se tocó; respaldo del anterior en el scratchpad). OJO: arrancando `npm run api` desde un segundo plano la API NO cogía ese token del `.env` (seguía dando «sin permiso»); arrancándola con `ZOHO_REFRESH_TOKEN` exportado desde el `.env` sí. Causa sin aclarar.
- Pruebas: `test:ficha-crm` 37, `npm test` en verde; render con respuestas reales (6 tratos, incluidas sus listas).

**16/11/2026 — el listado, separado del resumen (SIN commit, SIN subir; a la espera de que Anthony lo vea)**
- Anthony, con un pantallazo: las tarjetas de estado, la línea de importes, las vistas rápidas y la carga por mes «ocupan mucho espacio de la pantalla de uso»; «está muy bien pero debe estar en otra sección», separado del listado.
- **Sección nueva «Resumen»:** ruta `/oportunidades/resumen` (`view="summary"` en `App.tsx`), hija «Resumen» en el menú lateral (`sidebar.config.ts`) y botón «Resumen» al final del selector de vistas. Lleva las tarjetas por estado, los importes con sus dos avisos, «Para revisar» (las vistas rápidas como cifras) y la carga por mes siempre abierta. Sus cifras son del periodo y el departamento (`resTotal`), sin los filtros del listado. **Cada cifra abre el listado ya filtrado** (`irAlListado`: pone ESE filtro y limpia los demás, para que la tarjeta y la lista digan el mismo número).
- **Listado compacto:** una tira de estados de una línea (`.opx-tira`: punto de color + nombre + nº; el importe va en el `title`), con el contador «N de M» y «Quitar filtros» a la derecha; y una fila de filtros (buscar, origen, fase, «Vistas rápidas» como desplegable, orden, agrupar). El mes elegido desde el resumen sale como etiqueta «Llegada: marzo ✕». Se quitaron del listado las tarjetas, la línea de importes, la fila de vistas rápidas, el desplegable de carga y el párrafo del contador.
- Alturas máximas recalculadas A OJO (no medidas en navegador): `.opx-lista` 100vh − 280px (antes 360), `.opx-tabla-wrap` − 270 (antes 330), `.opx-col` − 280 (antes 340).
- Comprobado: `tsc -b` limpio, `npm test` exit 0, Vite sirve los cuatro ficheros tocados. **No visto en navegador.** Punto de retorno: `refs/respaldo/oportunidades-antes-de-resumen` (= c58a250); deshacer = `git checkout -- src/App.tsx src/components/oportunidades/OportunidadesPanel.tsx src/components/sidebar/sidebar.config.ts src/styles.css`.
- Estado intermedio guardado SIN commit: `refs/respaldo/oportunidades-resumen-aparte` (b24ef29, hecho con `git stash create`).

**16/11/2026 (2) — dos vistas como en el CRM: Lista y Kanban, y ficha a pantalla completa (SIN commit, SIN subir)**
- Anthony, con dos pantallazos del CRM de Oravia: «vamos a trabajar vistas como lo hace el CRM; aquí solo vamos a dar dos opciones: vista de lista y vista kanban». Sus decisiones: ficha a PANTALLA COMPLETA; el Calendario se queda en el menú lateral; columna «Sin enviar» en el kanban, sí; las pestañas de vistas ancladas no las entendió → NO hechas (sigue el desplegable «Vistas rápidas»).
- **Selector de vistas = Lista · Kanban** (antes Lista · Tabla · Tablero · Calendario · Resumen). Calendario y Resumen solo en el menú lateral (hijas «Lista y kanban», «Calendario», «Resumen»). La preferencia guardada «tablero» se lee como kanban.
- **Lista** (`TablaDeOportunidades`): columnas del CRM —Oportunidad, Llegada, Importe, Fase, Fecha de cierre, Cuenta, Contacto, Propietario— más Dept. y «Lo siguiente»; se ordena pulsando la cabecera. Desaparece la vista maestro-detalle (tarjetas + ficha al lado); `ListaDeOportunidades.tsx` queda sin uso salvo `ChipDeDepartamento` y `textoDeFase` (limpiar en la fase 6). Se quitó «Agrupar por cuenta» (ahora se ordena por Cuenta).
- **Kanban** (`TableroDeOportunidades`): una columna por fase EN EL ORDEN DEL CRM (`ordenDelCrm` = `lista.fases`), cabecera con el color de la fase (texto claro u oscuro según `tintaSobre`), nº y suma de importes; cabecera fija y solo se desplazan las tarjetas; sin el tope de 30 por columna. Primera columna «Sin enviar» = propuestas de la app sin trato en el CRM. Sin arrastrar: mover de fase sigue en la ficha.
- **Ficha a pantalla completa:** `/oportunidades/ficha/<clave>` (`view="detail"` + `fichaClave` en `App.tsx`; `rutaDeLaFicha`). Barra «← Volver», «N de M» y Anterior / Siguiente sobre la lista filtrada y ordenada. Al volver, la última abierta queda marcada y a la vista (`scrollIntoView`); los filtros se conservan porque el panel no se desmonta. El botón atrás del navegador funciona (`popstate`). Fuera el cajón lateral.
- **Filtros:** una sola fila (buscar, origen, fase, vistas rápidas, orden) con «N de M» y «Quitar filtros» a la derecha. Sin tira de estados: el estado elegido desde el Resumen sale como etiqueta «Estado: … ✕», igual que el mes.
- **Propietario:** nuevo. `Owner` en `CAMPOS_DE_VIAJES` y `ownerName` en `resumenDeTrato` (`server/zoho.ts`); `propietario?` en `OportunidadFila`. Cambio de SERVIDOR: la API local se reinició el 16/11 a las 09:47 (ahora corre desde la sesión del 16/11, registro en su scratchpad; arrancada con `ZOHO_REFRESH_TOKEN` exportado del `.env` del worktree).
- **Comprobado:** `tsc -b` limpio; `npm test` exit 0; las 442 oportunidades de 2027 pintadas con los dos componentes sin nada roto (lista: 442 filas, 10 columnas; kanban: 10 columnas que suman 442; 437 de 442 con propietario). Las sumas por fase coinciden con las del kanban del CRM en las tres columnas que se pueden comparar (Preparando 314.271 €, Seguimiento 818.141 €, Pendiente de depósito 1.068.917 €). **No visto en navegador.** Alturas (`.opx-tabla-wrap` 100vh − 230, `.opx-col` − 240) puestas a ojo.
- Datos raros que enseña el kanban: una fase «Nueva» con 2 oportunidades y 885.643 € (no está en la lista de fases del CRM); 13 oportunidades a nombre de «Dept Grupos», usuario BORRADO en el CRM.
- **Primera impresión de Anthony (16/11): «me gusta lo que veo».** Pidió disimular las barras de desplazamiento sin esconderlas («que se vea mejor y más premium»): al final del bloque `opx-` de `styles.css`, píldora fina del azul de marca (10 px de carril, 4 px visibles), sin flechas ni carril, que sube de tono al pasar el ratón por la zona. Solo dentro de `.opx` (lista, kanban y ficha); NO toca la barra general de la página ni otras pantallas. `vite build` conserva las reglas. No visto en navegador.
- **Tarjetas del kanban que cortaban el texto (16/11):** Anthony pidió primero columnas más anchas y luego corrigió: MISMO ancho (286 px), pero que el texto no se recorte. Causa: las tarjetas son `<button>` y la regla general `button { white-space: nowrap }` (línea 127 de `styles.css`) impedía partir el nombre; el importe quedaba fuera. Arreglo: `.opx-tarjeta { white-space: normal }`, nombre y cuenta con `overflow-wrap: anywhere`, la fila de fecha e importe con `flex-wrap`, y `.opx-col__lista` con `minmax(0, 1fr)`. Ojo con esa regla general en cualquier botón nuevo con texto largo. No visto en navegador.
- **Filtro de fase con color (16/11, «aplícales el color»):** el `<select>` de fases pasa a ser un desplegable propio, `SelectorDeFase.tsx` (fichero NUEVO, sin seguimiento hasta el commit). Cada opción es la misma pastilla de la columna «Fase», con el color del CRM y cuántas hay; salen en el orden del CRM, igual que el kanban. Fase sin color en el CRM («Nueva») → color de su estado (`estadoDeLaFase`). Teclado: Esc, ↑ ↓, Enter; se cierra al pulsar fuera. En `colorDeFase.ts`: `estadoDeLaFase` y `enElOrdenDelCrm` (este último lo usa también el kanban), con 2 pruebas nuevas (`test:color-fase` 11). `tsc -b` limpio, `npm test` exit 0. No visto en navegador.
- **Lista y Kanban: dados por buenos por Anthony el 16/11** («vamos a quedarnos con lo que has hecho»). Estado guardado SIN commit en `refs/respaldo/oportunidades-lista-kanban` (b8a73db; incluye `SelectorDeFase.tsx`).
- **Siguiente frente: el diseño de la FICHA** («no es muy claro leer la ficha»; pidió varias propuestas). Maqueta en `NEO/Jarvis/informes/Oravia-maqueta-ficha/index.html` (+ `datos.js` con dos tratos reales leídos por la API local: HOLLAND TEAM TRAINING CAMP, casi vacío, y TORREMOLINOS BLOCK 2027, con historia; lleva notas del cliente: no publicar). Tres propuestas conmutables: **A** dos columnas con lo esencial fijo a la derecha · **B** franja de datos clave + barra de fases que mueve la oportunidad + UNA línea de tiempo con filtros · **C** cabecera fija y cuatro pestañas (Resumen, Presupuestos, Actividad, Campos del CRM). En las tres: solo se enseña lo que tiene dato, lo que falta va en un único bloque y los 36 campos del CRM quedan plegados. Comprobada sin navegador (3 propuestas × 2 casos × pestañas y filtros, 0 roturas). **La app NO se ha tocado para esto.** Pendiente: que elija una o mezcle, y entonces montarla en `FichaDeTrato.tsx` / `InfoDelCrm.tsx` (y decidir si `FichaPropuesta.tsx`, la de las propuestas de la app, sigue el mismo esquema).
- **Ficha, ronda 2 (16/11):** Anthony eligió la **C** con cambios, y la maqueta (mismo `index.html`, reescrito) lleva ahora tres variantes C1/C2/C3 y TRES casos reales (HOLLAND casi vacía, TORREMOLINOS con historia, KURUTZIAGA IKASTOLA 2027 con presupuesto aceptado y tabla rellena). Sus anotaciones, todas recogidas: (1) cabecera menos plana, con llamadas de atención (cajas en rojo/verde); (2) UN solo botón, «Abrir en Zoho», con «Lo siguiente» a su lado; (3) mover de fase = barra de fases pulsable que enseña lo que queda por delante; (4) Cliente, Viaje y Dinero como bloques con peso (color, icono, dato grande); (5) Cliente con datos del CONTACTO y de la CUENTA (teléfono, web, ciudad, correo, móvil, idioma, nº de oportunidades de la cuenta); (6) Viaje con una segunda sección «Lo que se ofreció» (presupuestos, con el ACEPTADO marcado); (7) Dinero con la situación completa (medidor cobrado/pendiente, depósito, tipo de pago, PVP por viajero; coste y margen solo administradores); (8) bloque nuevo **Proveedores**, que sale de la tabla de servicios; (9) las pestañas pasan a la derecha como **carpetas**: Presupuesto en Zoho (la tabla «Servicios Contratados» tal cual), Actividad, Archivos y Campos del CRM (desaparece «Resumen», que repetía). Variantes: C1 bloques 2×2 + carpetas en pestañas · C2 cabecera azul marino, bloques apilados y carpetas con lista vertical (más ancho para la tabla) · C3 cuatro bloques en fila y carpetas desplegables. 36 combinaciones pintadas sin roturas, sin navegador. **Para montarlo en la app hará falta** leer contacto y cuenta del trato (hoy no se traen; los permisos actuales bastan) y, para las oportunidades nacidas en la app, pintar sus opciones y actividades en «Lo que se ofreció» (no está en la maqueta: los tres casos son de solo Zoho). Datos de la maqueta: `datos-ficha.mjs` del scratchpad del 16/11.
- **Ficha C2 MONTADA en la app (16/11, SIN commit, SIN subir).** Anthony: «me gusta la C2». `FichaDeTrato.tsx` reescrita (clases `opc-`, al final del bloque de Oportunidades en `styles.css`): cabecera azul marino con cinco cajas (Llegada, Personas, Importe, Cierre previsto, Propietario; rojo = falta/vencido, verde = va bien) y «Lo siguiente» junto al ÚNICO botón «Abrir en Zoho»; barra de fases en el orden del CRM que se PULSA para mover (abre `MoverDeFase` con la fase ya elegida por la prop nueva `destino`; «Lista de Espera» y «Oportunidad Perdida» como atajos aparte); bloques El cliente / El viaje (con «Lo que se ofreció» y el ACEPTADO) / El dinero (medidor cobrado-pendiente; coste y margen solo si `economiaVisible`) / Proveedores (de la tabla de servicios); carpetas a la derecha: Presupuesto en Zoho (`PresupuestosDelCrm`), Actividad (línea de tiempo + cambios hechos desde la app), Archivos y Campos del CRM. Desaparecen la pestaña Resumen, el inventario ✓/✗, «Más ⋯» y «Copiar el enlace».
  · **Servidor (hubo que reiniciar la API, 16/11 10:55):** `GET /api/oportunidades/:dealId/cliente` → `leerClienteDelTrato` (`server/zoho.ts`: contacto, cuenta y recuento de tratos de la cuenta por fase con COQL; cada lectura falla por separado) + `src/domain/clienteDelTrato.ts` (puro; `tests/clienteDelTrato.test.ts`, 6 pruebas, añadida a `npm test` como `test:cliente-trato`). Los permisos actuales bastan.
  · **Comprobado:** `tsc -b` limpio; `npm test` exit 0; la ruta nueva con tres tratos reales (HOLLAND 6 oportunidades en la cuenta, TORREMOLINOS 11, KURUTZIAGA 136; 404 si no existe, 401 sin sesión); Vite sirve los ficheros. **No visto en navegador y sin prueba de pintado de la ficha** (carga por efectos).
  · **Alcance:** solo la ficha de las oportunidades de Zoho (437 de 442). La de las propuestas hechas en la app (`FichaPropuesta.tsx`) sigue con su diseño: pendiente de decidir si se lleva a C2. Mover de fase sigue ESCRIBIENDO en Zoho: no probarlo sin su permiso (trato de prueba «TEST»).
  · Punto de retorno: `refs/respaldo/oportunidades-ficha-c2`.
- Deshacer todo lo del 16/11: `git checkout -- .` en el worktree (vuelve a c58a250); volver solo al paso del resumen: `git checkout refs/respaldo/oportunidades-resumen-aparte -- src`.
- Pendiente: su impresión de las dos vistas y de la ficha, commit local con su sí, y lo de antes (prueba real de cambio de fase —hay trato de prueba «TEST» 734060000027937003 en el Zoho de Oravia—, fase 6, costes y márgenes solo ADMIN/DEPT_ADMIN).

## 16/11, noche — Ajustes del feedback de Javier HECHOS EN LOCAL (rama `ajustes-cierre`, SIN commit y SIN subir)

Orden de Anthony: «procede con todos los cambios y muéstramelos en local». Worktree `wt-oportunidades`, rama nueva
`ajustes-cierre` desde `24f9a64` (= producción). Puntos de retorno: `refs/respaldo/antes-de-ajustes-cierre` (24f9a64),
`ajustes-1-buscador-destino`, `ajustes-2-total-actividades`, `ajustes-3-todo` (stash con todo). `tsc -b` limpio y
`npm test` exit 0 (1.114 pruebas; 29 nuevas). API local reiniciada a las 22:31 UTC (tarea en segundo plano de esta sesión).

Hecho:
1. **Buscador de alojamientos** (`src/domain/aliasDeProveedor.ts`): entiende «med 1/2/3», «med3», «cambrils par»,
   «Cambrils Park MED 1», palabras en cualquier orden. Pruebas en `tests/destinoDelAlojamiento.test.ts`.
2. **Filtro por destino** (`src/domain/destinoDelAlojamiento.ts` + `RequestCanvas.tsx`): la lista enseña solo los del
   destino pedido; botón «Ver también los de cerca (N)»; lo elegido y lo metido a mano no se esconde; el buscador mira en todos.
3. **«Ordenar por» en actividades** (`src/domain/ordenDeActividades.ts`): recomendadas, nombre, precio, lugar, proveedor.
4. **Ficha** (las dos, CSS + prop `ancho` de `Bloque`): cliente, viaje y dinero en una fila arriba; Proveedores debajo a
   todo el ancho, un proveedor por columna; carpetas debajo a todo el ancho.
5. **El total de la opción suma las actividades** (`src/domain/actividadesContratadas.ts`): cabecera de cada opción en el
   PDF y en la página del cliente (`documentoParaElCliente`, con «Alojamiento X + actividades Y»), ficha interna
   (`fichaPropuesta.ts`: `totalConActividades`, y proveedor y total de cada actividad) e importe del trato al crearlo
   (`crmService.ts`; de ahí sale el depósito del 30 %). `totalPvpText` NO cambia de significado (sigue siendo el alojamiento).
6. **Actividades a «Servicios Contratados»** (`serviciosContratados.ts`): una fila por tarifa, tipo «Actividad», misma
   fecha de entrada y salida, «P.Pax» si es por persona (pasajeros = cantidad, cantidad 1) y «P.Neto» si es por grupo
   (leído de su Zoho: la lista de unidades es P.Pax · P.Neto); gratuidad en su fila a 0 €; cada actividad con SU
   proveedor; el importe del trato pasa a alojamiento + actividades; también en propuestas solo de actividades.
   **SIN PROBAR contra el Zoho real**: hace falta su «tienes mi permiso» y un trato de prueba. No aceptar opciones en
   local sobre tratos reales: escribiría en el CRM de Oravia.
7. **«Jugadores y entrenadores» en Sports** (`src/domain/vocabularioDelGrupo.ts`): se traduce al final en
   `documentoParaElCliente` (PDF y página pública), sin tocar lo guardado; las notas de quien cotiza no se traducen.
   Las pantallas internas del cotizador siguen diciendo alumnos/profesores (~290 apariciones, sin tocar).

Sin hacer: **idiomas** (CAT/ENG/FR, bloque grande, sin empezar); **Cambrils Park** (espera a Javier; además sus dos
Excel del 10/11 siguen sin publicar); el correo interno «pendiente de depósito» sigue dando el total solo del
alojamiento (`server/avisoDeDeposito.ts`); `applyChange` (cambios del cliente) no recalcula actividades; respuesta a Ruth.
Correo para Javier: borrador dado en el chat (lo envía Anthony).

- **17/11: Anthony eligió «H1+H2» y está montada en las DOS fichas** (rama `ajustes-cierre`, sin commit). Con los
  bloques enteros en fila (lo del 16/11 por la noche) las carpetas quedaban por debajo de la pantalla y no le
  convenció: el objetivo de la ficha es el menor scroll posible. Ahora: arriba, una franja con una tarjeta de una
  línea por bloque (cliente, viaje, dinero, proveedores); debajo, las carpetas con el menú en HORIZONTAL y una pestaña
  nueva «Detalle» (la última) con los cuatro bloques enteros. Pulsar una tarjeta abre «Detalle» con su bloque marcado;
  pulsarla otra vez vuelve a la carpeta inicial. Ficheros: `FichaDeTrato.tsx` (exporta `FranjaDeBloques`,
  `ResumenDeBloque`; `Bloque` gana `marcado`), `FichaPropuesta.tsx`, `styles.css` (`.opc-franja`, `.opc-res`,
  `.opc-carp > nav` en horizontal). `tsc -b` limpio, `npm test` exit 0 (1.114). Puntos de retorno:
  `refs/respaldo/ajustes-4-antes-de-franja` (bloques enteros en fila) y `refs/respaldo/ajustes-5-franja-h1h2`.
  Maqueta: `Jarvis/informes/Oravia-maqueta-ficha/bloques-arriba.html`. No visto en navegador por mí: falta su
  pantallazo. En el correo a Javier, la frase de la ficha debe decir franja + detalle al pulsar.
  **Corrección de Anthony al verlo (17/11): el menú de las carpetas, en VERTICAL** (a la izquierda, como estaba en
  producción). Hecho: las reglas `.opc-carp` vuelven a ser las de `24f9a64`; se quedan la franja de arriba y la
  pestaña «Detalle». Punto de retorno `refs/respaldo/ajustes-6-franja-carpetas-vertical`. Solo CSS; sin commit.
  **Segunda corrección al verlo (17/11): quería el comportamiento de H1**, no la carpeta «Detalle» con los cuatro
  bloques: cada tarjeta de la franja despliega SOLO su bloque, flotando encima (se cierra pulsando otra vez, fuera o
  con Esc). Hecho en las dos fichas: `FranjaDeBloques({ bloques, detalles })` lleva su propio estado; fuera la carpeta
  «Detalle», `foco` y `marcado`; estilos `.opc-res__w`, `.opc-flota` (el de Proveedores, más ancho). Queda: franja
  arriba + carpetas con menú vertical, como en producción. `tsc -b` limpio, `npm test` exit 0 (1.114). Punto de
  retorno `refs/respaldo/ajustes-7-franja-flotante`. Sin commit; falta su pantallazo.

- **17/11, mediodía: «vamos con lo que sí puedes hacer» + «Rehacer la propuesta» dentro de la oportunidad.** Rama
  `ajustes-cierre`, SIN commit; `tsc -b` limpio, `npm test` exit 0 (1.142 pruebas). Punto de retorno COMPLETO (con
  ficheros nuevos, hecho con índice temporal porque `git stash create` no guarda los no seguidos):
  `refs/respaldo/ajustes-8-rehacer-en-la-oportunidad` (16b01ba). API local reiniciada (tarea `b576hrj5k`).
  1. **Rehacer sin salir de la oportunidad** (Anthony: «no deberíamos irnos de la oportunidad… una sección como ya lo
     hace Conversación»): `src/components/home/RehacerPanel.tsx`, panel lateral. Campos alumnos/profesores/llegada/
     salida (o pegar el mensaje del cliente) → «Ver qué cambia» → «Rehacer la propuesta» (crea la versión y su
     documento, `-vN`) → «Ver el documento» y «Enviar a …». En el menú «Más ⋯» queda una sola entrada, «Rehacer la
     propuesta» (sustituye a «Ha cambiado algo»); cambiar un hotel o una actividad sigue yendo al cotizador, con un
     enlace dentro del panel. `ChangePanel.tsx` se queda solo para la pantalla vieja `ProposalDesk`.
  2. **Las actividades se recalculan al cambiar el grupo**: `src/domain/actividadesAlCambiarElGrupo.ts` (entradas de
     alumnos, profesores de pago, gratuidad con su regla, descuento por alumno, grupos de N; lo repartido a mano no se
     toca y se avisa). `server/proposalChanges.ts`: `vista.actividades`, y `applyChange` las guarda.
  3. **Alojamiento sin enlace al catálogo**: las propuestas viejas perdieron `accommodationId` al republicarse las
     tarifas y la vista previa decía «ya no hay tarifa». Ahora se reenlaza por nombre (solo si su tarifa da el total
     de antes) o, si solo cambia el grupo, se recalcula con el propio desglose
     (`src/domain/alojamientoAlCambiarElGrupo.ts`). Si no se puede, el panel no deja rehacer y manda al cotizador.
  4. **Aviso interno «pendiente de depósito»**: da el total del viaje (alojamiento + actividades) con su desglose.
  Probado en local SOLO con la vista previa (no escribe): ORV-2026-0006, 0005 y 0007. No se ha aplicado ni enviado
  nada. No visto en navegador.
  **Ojo, dato de local**: el catálogo LOCAL es más viejo que el de producción: 16 tarifas de «Fútbol Salou 2027»
  (campos, luz, entrenador…) no traen unidad y en local salen por persona; en PRODUCCIÓN sí la traen («por equipo»,
  «servicio», «por partido»…: comprobado con la búsqueda de actividades, solo lectura), así que allí se cobran por
  servicio. Las propuestas anteriores al 20/10 guardaron esas actividades por persona (ORV-2026-0007).
  **Sin resolver / a preguntar**: al rehacer una propuesta YA ACEPTADA y enviar la versión nueva, la lista sigue
  enseñando la aceptada («la aceptada manda», `entregaPrincipal`) y el envío pone el hito «presupuesto enviado» en el
  CRM: hay que decidir con Oravia si el cliente vuelve a aceptar. En el cotizador, «rehacer» sigue pidiendo confirmar
  la petición (no tocado). Idiomas y Cambrils Park, sin empezar. Respuesta a Ruth: texto dado a Anthony en el chat.

- **17/11, tarde: respuestas de Anthony y tres bloques más** (rama `ajustes-cierre`, SIN commit; `tsc -b` limpio,
  `npm test` exit 0 con 1.160 pruebas; punto de retorno completo `refs/respaldo/ajustes-9-idiomas` 74529fe; API local
  reiniciada, tarea `bi72nqyx9`).
  1. **«Si se rehace una propuesta, aunque ya la haya aceptado, tiene que volver a aceptar»** (Anthony). Hecho:
     `entregaPrincipal` (`src/domain/oportunidadUnificada.ts`): una versión ENVIADA después de la aceptada pasa a ser
     la vigente (carril «esperando», sin reloj de depósito). `server/proposalDelivery.ts`: `PropuestaSustituida`; ni
     el enlace público ni «apuntar la opción» dejan aceptar la versión antigua (409). OJO: la fase del CRM NO retrocede
     sola (`marcarHito` nunca mueve hacia atrás): hay que moverla a mano desde la barra de fases. Sin decidir.
  2. **Catálogo local = producción** («tiene que ser el mismo»). `sincronizar-local.mts` (scratchpad de la sesión; en
     seco por defecto, `--aplicar` escribe SOLO en local): 149 actividades / 551 tarifas idénticas (9 precios, 16
     unidades de tarifa, condiciones), 35 alojamientos / 833 tarifas, fuera la actividad y el documento de PortAventura
     de septiembre que sobraban. Se comprueba con `comparar-catalogos.mjs`. Tropiezo: emparejé alojamientos solo por
     nombre y pisé las tarifas suizas de Cambrils Park en local con las generales; corregido emparejando por nombre y
     documento (esas tres fichas quedan recreadas desde la API, sin «neto azul marino»). NO es una copia exacta de la
     base: documentos en revisión, propuestas y oportunidades siguen siendo los de local; para eso hace falta un
     volcado del servidor (Mateo).
  3. **Idiomas (CAT, ENG, FR)**, lo que faltaba del 23/09. Rótulos fijos traducidos a mano en
     `src/domain/idiomaDelDocumento.ts` (PDF, página del enlace y correo); lo que cambia en cada propuesta lo traduce
     `server/traduccionDelDocumento.ts` con el modelo ligero (`TRADUCCION_IA_MODEL`, por defecto `claude-haiku-5-5`),
     una vez y guardado en `storage/traducciones/<idioma>.json`; solo se acepta una traducción que conserve las cifras
     (el «1» suelto no cuenta), con un reintento; lo que no se puede, en castellano y apuntado. Si el modelo falla, el
     documento sale ENTERO en castellano. Los nombres de hoteles y actividades no se traducen; los importes conservan
     su formato. `buildProposalPdf` acepta `idioma` y `documentoTraducido`; `prepararEntrega`, `composeMessage` y la
     ruta pública lo usan con `tripRequest.language`. En el cotizador, campo «Idioma del documento» en «Lo que hemos
     entendido», y `detectLanguage` reconoce ya catalán y francés. Probado de verdad con el modelo sobre ORV-2026-0006
     en inglés, catalán y francés (58 textos, unos 25 s la primera vez, instantáneo después). No visto en navegador.
  Pendiente: que Anthony lo vea; Cambrils Park (Javier); cambiar de hotel sin salir de la oportunidad; subir.

## 17/11/2026 · Ajustes del cierre SUBIDOS a producción (4c89bba) y correo enviado: a la espera de Oravia

**Estado en una línea:** todo lo que pidió Javier el 16/11 y lo que quedaba del correo de Ruth del 02/11 está en
producción desde el 17/11 a las 10:26 (revisión `4c89bba`, rama `ajustes-cierre` → `main`, un commit, sin
migraciones). Anthony envió ese mismo día el correo único a Javier y Ruth (hilo «Oravia · App: cierre del proyecto,
novedades y pendientes (hasta el 26/11)», con Ricard y Cristian en copia). **Se espera su respuesta.**

**Lo que subió** (detalle en el mensaje del commit y en el diario `Jarvis/diario-sesiones/2026-11-16-oravia-correo-crm-y-oportunidades.md`, bloques del 17/11):
- Ficha de la oportunidad (tratos del CRM y propuestas de la app, las dos iguales): franja de una línea con cliente,
  viaje, dinero y proveedores; cada tarjeta despliega su bloque flotando; carpetas debajo con el menú en vertical.
  Decidido por Anthony sobre maqueta (`Jarvis/informes/Oravia-maqueta-ficha/bloques-arriba.html`) tras tres vueltas.
- «Rehacer la propuesta» en un panel lateral dentro de la oportunidad (`RehacerPanel.tsx`): cambios de alumnos,
  profesores y fechas, vista previa, versión nueva con su documento y envío. Cambiar de hotel o de actividad sigue
  yendo al cotizador, con un enlace dentro del panel.
- Al cambiar el grupo se recalculan también las actividades; los alojamientos sin enlace al catálogo se reconocen
  por nombre o se recalculan con su propio desglose.
- Una versión rehecha y enviada sustituye a la aceptada: el cliente tiene que volver a aceptar (decisión de Anthony).
- Actividades en el total de cada opción (PDF, página, ficha, importe del trato, aviso de depósito) y en «Servicios
  Contratados» al aceptar (P.Pax o P.Neto según la unidad de la tarifa).
- Cotizador: alojamientos del destino exacto + botón «de cerca», buscador tolerante («MED 1»), «Ordenar por» en
  actividades, campo «Idioma del documento».
- Documento del cliente: «jugadores y entrenadores» en Sports, e idiomas (castellano, catalán, inglés, francés) en
  PDF, página del enlace y correo. Rótulos a mano; lo demás lo traduce el servidor con el modelo ligero y lo guarda
  en `storage/traducciones/`.

**Comprobado en producción (solo lectura, sin enlaces públicos):** revisión, catálogo (35 alojamientos, 149
actividades), ficha con total de actividades, vista previa del cambio de grupo y que la web sirve el JS nuevo.

**Subió SIN probar en producción** (probarlo es escribir en datos reales):
- [ ] El paso de actividades a «Servicios Contratados» en Zoho. Hace falta un trato de prueba y el «tienes mi
      permiso» de Anthony. NO usar «TEST»: su contacto es un proveedor real (Granota).
- [ ] La traducción con el modelo en producción (en local funciona en los tres idiomas; la clave está puesta).
- [ ] Enviar desde el panel de rehacer y el bloqueo de aceptar una versión ya sustituida.

**Sin decidir:** al enviar una versión rehecha de una propuesta aceptada, la fase del trato en Zoho NO vuelve sola
a «Presupuesto Enviado» (la app nunca mueve un trato hacia atrás).

**A la espera de Oravia (preguntas del correo del 17/11):**
- [ ] Javier · Cambrils Park: ¿un solo alojamiento con MED 1, MED 2, MED 3 y Villa Bonita-Aloha?; MED 2 y MED 3
      tienen el mismo precio; ¿el «Bungalow» de suizos es Villa Bonita/Aloha?; ¿los Excel del 10/11 sustituyen a las
      tarifas de septiembre? Se les pidió NO publicarlos todavía (saldrían duplicados).
- [ ] Javier · Transfers: qué esperan exactamente.
- [ ] Ruth · PVP y comisión de la agencia: ¿precio con la comisión descontada o su neto?
- [ ] Ruth · Suplemento B2C: ¿sumado al precio o como línea aparte?

**Pendiente nuestro, sin fecha:**
- [ ] Cambiar de hotel sin salir de la oportunidad (hoy va al cotizador, que vuelve a pedir confirmar la petición).
- [ ] Propuestas anteriores al 20/10 guardaron las actividades por servicio como si fueran por persona
      (p. ej. ORV-2026-0007): conviene rehacerlas.
- [ ] Depósito erróneo de ORV-2026-0007 en el CRM (178.558,20 €): es el 30 % de 595.194, un importe leído sin la coma.
- [ ] Retirar las pantallas viejas (`ProposalDesk`, `ChangePanel`).
- [ ] Calendario del hilo del cierre: estado el jueves 19/11, recordatorio el martes 24/11, resumen final el 26/11.
- [ ] De antes: adenda del correo en el CRM y nota para Cristian (miércoles 18/11 antes de las 16:00, otra sesión).

**Para retomar:** producción y `origin/main` están en `4c89bba`; el worktree de trabajo es `wt-oportunidades`
(rama `ajustes-cierre`, sin nada pendiente de subir). Vuelta atrás de producción:
`refs/respaldo/produccion-antes-de-ajustes-cierre` (= `24f9a64`). El catálogo de la base local se igualó con el de
producción el 17/11 (misma cuenta de alojamientos, actividades y tarifas); no es una copia exacta de la base.

## 18/11/2026 · Cambrils Park como un complejo con cuatro tipos (EN LOCAL, sin commit y sin subir)

Respuesta de Javier (17/11, 16:08): un solo «Cambrils Park» con MED 1, MED 2, MED 3 y Villa Bonita-Aloha; MED 2 y
MED 3 por separado (2 y 3 habitaciones, mismo precio por pax); el «Bungalow» de suizos es Villa Bonita / Aloha;
los Excel del 10/11 sustituyen a los de septiembre. Orden de Anthony: «procede a hacerlo en local».

- **Los dos Excel del 10/11 NO traen precios nuevos**: comparados celda a celda con lo publicado (54 tarifas
  generales y 30 suizas), todos iguales. Su lectura en producción perdió la pensión (AD/MP/PC) en todas las tarifas y
  dejó 9 del Bungalow sin precio: publicarlos estropearía el catálogo y crearía duplicados («Mediterrània 1»,
  «Bungalow»). No se publican.
- **Diseño:** cada tipo sigue siendo su propio alojamiento («Cambrils Park · MED 1»…), para poder ofrecer dos tipos
  como dos opciones de la misma propuesta y para que la estancia no mezcle precios (con todo en uno, el profesor en
  individual de un grupo de MED 1 se cobraría al precio de Villa Bonita). La lista del cotizador los agrupa.
- Migración `20261118100000_cambrils_park_cuatro_tipos` (solo datos, sin columnas nuevas), en los dos canales:
  MED1 → «Cambrils Park · MED 1»; MED2/3 → «Cambrils Park · MED 2»; copia de MED2/3 con todo lo suyo → «Cambrils
  Park · MED 3» (id + `_med3`); Villa Bonita → «Cambrils Park · Villa Bonita / Aloha». Mismos ids: las propuestas
  hechas siguen enlazadas. Aplicada en LOCAL: 35 → 37 alojamientos, precios idénticos a los de antes.
- `src/domain/complejoDeAlojamiento.ts` (+ `tests/complejoDeAlojamiento.test.ts`, `npm run test:complejo`) y la lista
  de `RequestCanvas.tsx` (`ListaOpciones`): «Cambrils Park · 4 tipos», cerrado; al abrirlo, cada tipo con su fila de
  siempre. Estilos `.cv__complejo*` en `styles.css`. `tsc -b` limpio, `npm test` exit 0 (1.171 pruebas).
- Web local nueva en **http://localhost:5180** (la de :5173 lleva desde el 11/11 y es de otra sesión).
- Puntos de retorno: `refs/respaldo/antes-de-cambrils-park` (= 4c89bba) y `refs/respaldo/cambrils-park-local`.
- Pendiente: que Anthony lo vea; en producción, borrar los dos documentos pendientes del 10/11 («Alojamiento Cliente
  MSH», «Alojamiento Suizos MSH») con su OK. Ojo: volver a publicar «Fútbol Salou 2027 · venta general / suizo»
  recrearía los nombres viejos (como ya pasaba con la migración del 15/10).

### 18/11/2026, mediodía · SUBIDO Cambrils Park; borrados los Excel del 10/11; césped y bungalow EN LOCAL

- **Producción en `2a1425f`** (rama `cambrils-park` → `main`, orden de Anthony «súbelo»). Despliegue 44271292980 en
  verde; la migración se aplicó sola. Comprobado por la API en solo lectura: 37 alojamientos, las 8 fichas «Cambrils
  Park · …» con los mismos precios que antes, ninguna con nombre viejo y el resto del catálogo igual que el 17/11.
  Vuelta atrás: `refs/respaldo/produccion-antes-de-cambrils-park` (= 4c89bba).
- **Borrados en producción** («sí» de Anthony) los documentos pendientes «Alojamiento Cliente MSH»
  (cmwamynij001xfh1dd1w4kswa) y «Alojamiento Suizos MSH» (cmwalqiwl0003fh1dtabw3rgx): solo su revisión (3 + 3
  candidatos), nada publicado. Quedan 13 documentos.
- **Césped natural / artificial y bungalows (rama `cesped-y-bungalow`, SIN commit):** `src/domain/campoYBungalow.ts`
  (+ `tests/campoYBungalow.test.ts`, `npm run test:campo`). La búsqueda (`searchDb.ts`), a igualdad de puntuación,
  elige en cada hotel la tarifa del campo pedido antes que la más barata. «Lo que pidió el centro»
  (`encajeConLaPeticion.ts`) da ✓ / ✗ / — para «Césped natural/artificial» (mirando las tarifas, no la prosa) y
  «Bungalows» (nombre, tipo y tarifas; Villa Bonita / Aloha es bungalow por Javier). Club suizo FC Weinfelden: Villa
  Bonita pasa de artificial 66 € a natural 78 €; MED 1 92 €, MED 2/3 83 €. `tsc -b` limpio, `npm test` exit 0 (1.185).
- Local para verlo: web **http://localhost:5180** con API nueva en **:8790** (config de prueba en
  `node_modules/.vite-5180-api-8788.config.mjs`; el 8788 lo ocupa un workerd de Cloudflare de otro proyecto y el 8787
  es la API de otra sesión, con el código anterior). Punto de retorno `refs/respaldo/cesped-y-bungalow-local`.


## 20/11/2026 · Actividades en «Servicios Contratados»: prueba real y arreglo (rama `actividades-en-el-crm`, SIN commit)

Pendiente del correo del 17/11 («lo vamos a comprobar con una oportunidad de prueba»). Con el «tienes mi permiso» de
Anthony. Guiones en `scripts/_tmp_act/sc-*.ts` (sin versionar).

- **Ensayo en seco (solo lectura) contra su CRM:** 0 de las 149 actividades tienen producto con el mismo nombre (los
  suyos van por periodo y edad: «B: JOVEN/SECUN/UNI - 1 día Ferrari Land - SOLO ENTRADA»); 6 de 15 proveedores no se
  reconocían y se habrían creado duplicados («PORTAVENTURA WORLD» junto a «PORT AVENTURA ENTERTAINMENT S.A.U.»,
  «Bosc Aventura Salou» / «BOSC AVENTURA», «Grup Balfegó» / «BALFEGO», «La Suite Games (Escapépolis)» / «LA SUITE
  GAMES», «UTE Playa (UTE Lot)» / «UTE PLAYA», «Escola de Vela Club Nàutic Comarruga» / «CLUB NAUTIC COMA-RUGA»); y el
  apóstrofo («Delta de l'Ebre») daba «error occured while parsing the query» y tiraba ENTERO el volcado de la opción.
  En producción aún no se había aceptado ninguna opción con actividades: nada duplicado.
- **Arreglo:** `literalCoql` en `server/zoho.ts` (el apóstrofo se dobla: con `'` Zoho no parsea; con `''`
  encuentra su «Fútbol en Cambrils (Platja de l'Arcadia)»). En `serviciosContratados.ts`: `PROVEEDORES_CON_OTRO_NOMBRE`
  (2 equivalencias fijas), `elegirProveedorDeActividad` (regla de hoteles y, si no, la inversa: sus palabras todas
  en las nuestras y al menos la mitad; candidatos sin repetir) e `idDeProveedorDeActividad` (busca por sus 3
  palabras más largas). Hoteles sin cambios. Cruce de nuevo: los 15 proveedores van a uno suyo. Pruebas en
  `tests/serviciosContratados.test.ts`. `tsc -b` limpio, `npm test` exit 0.
- **Prueba real (código arreglado, desde local):** trato «PRUEBA NEOINTEC · Servicios Contratados (borrar)»
  734060000036607005 + entrega local PRUEBA-NEO-SC-2011 (Hotel Planas de la 0008 + Delta de l'Ebre, Jumping de Bosc
  Aventura, 3 días PortAventura, Luz Artificial). `marcarOpcionElegida` → 6 filas, cada actividad con su proveedor
  (DELTAVENTUR, BOSC AVENTURA, PORT AVENTURA ENTERTAINMENT S.A.U., sin proveedor la luz), las 2 sin coste sin validar;
  su función recalculó el Importe a 9.947,84 (= hotel + las dos con coste); 0 proveedores creados, 4 productos creados.
  Sin propietario: no salió correo. **Borrados** el trato y los 4 productos; local limpio.
- **Hallazgo: blueprint «Gestión comercial» en los tratos de Grupos** (30 de 32 en una muestra; Sports fuera). Zoho
  responde `RECORD_IN_BLUEPRINT` a cualquier cambio de Stage: en Grupos la app NO mueve la fase al enviar, al verse ni
  al aceptar (lo apunta en el log y sigue), y «Mover de fase» de la ficha falla. Desde «Presupuesto Enviado» sus
  transiciones son Seguimiento / Perdida / Actualizar fase / Lista de Espera. Preguntado a Oravia.
- **Coste:** PortAventura 0/386 tarifas con neto; los 12 extras de «Fútbol Salou 2027 · venta general» sin proveedor
  ni coste. Preguntado.
- Zoho cortó la renovación del token («Access Denied») tras muchos guiones seguidos; se levanta solo.
- **Correo a Javier** reescrito en Validación con todo esto y el depósito de la 0007; el correo da el arreglo por
  subido: subir antes de validar.

## Estado a 07/12/2026 — correcciones de Javier (4/12) y Ricard (7/12), SIN commit

Rama `comision-cliente-y-extras` (worktree `wt-oportunidades`). Todo en local, sin commit ni push
hasta el «súbelo» de Anthony. `npm test` completo en verde y `npm run build` correcto.
Correo al cliente enviado el 07/12 a las 10:37 («lo revisamos y os confirmamos»).

Hecho:
- Caja de texto del compositor más grande y que crece (hasta el 50 % de la pantalla).
- Catalán: alumnes, professors, nens, acompanyants… se reconocen (`requestService.ts`).
- Nombre del viaje escrito con etiqueta («nombre grupo: …») manda sobre el deducido.
- Bus de 55 plazas ya no se toma por el grupo (solo se quitan las cifras de plazas de las líneas de transporte).
- Fechas «26.-29.03.2027» y tres fechas en el mensaje (de la mínima a la máxima).
- Fase del CRM con blueprint «Gestión comercial»: `server/faseEnBlueprint.ts` + `cambiarFaseDelTrato` en
  `zoho.ts` (transiciones con casilla y nota). SIN PROBAR contra su CRM: pedir «tienes mi permiso».
- Filas duplicadas en Servicios Contratados: carrera de dos aceptaciones; ahora se reclama la elección
  en BD (`updateMany … chosenOptionNumber: null`) y se reutiliza la escritura en curso. El botón de la
  página pública se bloquea. Las 8 filas duplicadas del trato 734060000037756001 SIGUEN en su CRM.
- Ficha: la etiqueta dice «CRM · <fase>» y, si lo que ha pasado va por delante del CRM, un aviso lo dice.
- Documento: condiciones de pago de Oravia (30/70 si el proveedor pide ≤30 %, 50/50 si más; resto 30
  días antes), sin el pago del hotel; «Fechas especiales» fuera de Observaciones; € en suplementos;
  en Sports «Extras» en vez de «Actividades» (4 idiomas); «por persona» solo si lo son todas.
  Lógica en `src/domain/pagoAlCliente.ts`, pruebas en `tests/pagoAlCliente.test.ts`.
- Alojamiento: tira «Elegidos» siempre visible con ×; tras cada búsqueda se quita lo que ya no sale y
  se dice cuál (era el «ya no está disponible en la búsqueda actual»).
- Buscadores: también por proveedor / documento de origen.
- Actividades y extras filtradas por departamento del documento (como los hoteles). Al subir una
  tarifa, el departamento sale marcado con el de quien sube (Ricard → Sports, Ruth → Grupos).
  OJO: los documentos ya subidos sin departamento siguen saliendo en los dos; hay que marcarlos en Tarifas.

Pendiente: revisión de Anthony en local (http://localhost:5173), permiso para probar el blueprint y
limpiar los duplicados, y contestar al cliente con lo implantado.

### 07/12/2026, después — con «tienes mi permiso» de Anthony, en SU CRM (trato de prueba 734060000037756001)
- Borradas las 4 filas duplicadas de Servicios Contratados (014, 016, 018, 020). Quedan 013, 015, 017, 019.
- Prueba real del blueprint con `cambiarFaseDelTrato`: pasó de «Preparando Presupuesto» → «Presupuesto
  Enviado» → «Seguimiento al Presupuesto». Se quedó ahí: «Pendiente de Depósito» exige «Tipo de pago»
  (Crédito / Prepago), que el trato no tiene. Queda con la casilla del presupuesto marcada y los dos
  proveedores puestos (PortAventura y Hotel Santa Mónica Playa). Las escrituras salen a nombre de Javier
  (la conexión es suya).
- Arreglos que salieron de la prueba: cada paso manda los datos que el trato ya tiene (Zoho los exige);
  los proveedores se sacan de las filas; el error de un paso dice qué campo pide el CRM; los valores que la
  app no sabe se fijan en `ZOHO_BLUEPRINT_DEFECTOS` (p. ej. `{"Tipo_de_Pago":"Prepago"}`), sin poner aún.
- PREGUNTAR A JAVIER: qué «Tipo de pago» poner al aceptar el colegio (¿Prepago siempre?).
- La API vieja sigue en :8787 (PID 24272, código anterior): revisar en http://localhost:5180 (API :8790,
  `vite.revision.config.ts`, no versionar).

### 07/12/2026, cierre — Anthony elige «A»: subir todo junto, con «Prepago» por defecto
- «Prepago» por defecto en `server/zoho.ts` (`defectosDelBlueprint`, base `{Tipo_de_Pago:"Prepago"}` + lo que
  haya en `ZOHO_BLUEPRINT_DEFECTOS`). Si el trato ya trae un valor, se respeta. Motivo: 1.600 tratos en Prepago
  frente a 52 en Crédito, y ningún dato del que deducirlo. Probado: el trato 734060000037756001 está ya en
  «Pendiente de deposito» con Prepago.
- En esta subida entran también los cambios del 30/11 que nunca se subieron: comisión del cliente en
  PortAventura (14 % / 17 %), costes de los extras de fútbol, arbitraje y amistosos (migración
  `20261130100000_extras_futbol_costes_arbitraje_amistosos`). Su correo nunca se envió: va dentro del de cierre.
- `npm test` en verde y build correcto. Revisión en http://localhost:5181 (API :8791).
- Correo de cierre redactado (SIN enviar, solo cuando esté subido, por Validación):
  `NEO/Proyectos NEOINTEC/CRM Studio/clientes/Viajes Velero Ops/asuntos/2026-12-07-correo-cierre-correcciones/salida/texto-cliente-1.md`.
- Antes del commit: fuera `vite.revision.config.ts`, `scripts/_tmp_act/`, `inventory-documents/`, `proposal-deliveries/`.
- Pendiente de Oravia: si les vale Prepago por defecto, PVP del arbitraje (78,40 / 168) y del amistoso entre
  turoperadores distintos (314), y qué otros clientes llevan el 17 %.

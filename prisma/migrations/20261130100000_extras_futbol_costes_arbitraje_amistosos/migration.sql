-- 30/11/2026 · Extras de Fútbol Salou (MARSOPA), con lo que contestó Javier el 26/11/2026.
-- Solo datos. No pisa un coste ya puesto y no duplica tarifas si se vuelve a aplicar.

-- 1. Costes de los extras por tiempo de campo: 1 hora (60 min) y 1,30 h (90 min).
UPDATE "ActivityRate" r
SET "costNetAmount" = c.coste
FROM "Activity" a
JOIN "SourceDocument" d ON d."id" = a."sourceDocumentId"
JOIN (VALUES
  ('Césped Natural', '60', 360.00),
  ('Césped Natural', '90', 540.00),
  ('Césped Artificial', '60', 170.00),
  ('Césped Artificial', '90', 255.00),
  ('Miniestadi - Natural', '60', 600.00),
  ('Miniestadi - Natural', '90', 660.00),
  ('Fútbol Playa', '60', 170.00),
  ('Fútbol Playa', '90', 255.00),
  ('Luz Artificial', '60', 25.00),
  ('Luz Artificial', '90', 40.00)
) AS c(nombre, minutos, coste) ON c.nombre = a."activityName"
WHERE a."id" = r."activityId"
  AND d."controlName" = 'Fútbol Salou 2027 · venta general'
  AND r."ageLabel" LIKE '%' || c.minutos || ' min%'
  AND r."costNetAmount" IS NULL;

-- 2. Arbitraje: no tenía tarifa («precio a fijar»). Dos tarifas por servicio con su
--    coste: 1 árbitro 70 €, 3 árbitros 150 €. El precio de venta, con el mismo margen que
--    el resto de extras de MARSOPA (coste × 1,12). Javier: «déjalo abierto que lo podamos
--    modificar»: en el cotizador el precio de una tarifa por servicio se puede cambiar.
INSERT INTO "ActivityRate" ("id", "activityId", "year", "ageLabel", "rateUnit", "currency",
  "salePvpAmount", "costNetAmount", "clientSegment", "sourceDocumentId")
SELECT x.id, a."id", 2027, x.etiqueta, 'por servicio', 'EUR', x.pvp, x.coste, 'GENERIC', a."sourceDocumentId"
FROM "Activity" a
JOIN "SourceDocument" d ON d."id" = a."sourceDocumentId"
JOIN (VALUES
  ('mig20261130-arbitraje-1', '1 árbitro', 78.40, 70.00),
  ('mig20261130-arbitraje-3', '3 árbitros', 168.00, 150.00)
) AS x(id, etiqueta, pvp, coste) ON TRUE
WHERE a."activityName" = 'Arbitraje'
  AND d."controlName" = 'Fútbol Salou 2027 · venta general'
  AND NOT EXISTS (SELECT 1 FROM "ActivityRate" r WHERE r."id" = x.id);

-- 3. Partidos amistosos: «habría que subir todas las opciones, normalmente los equipos no
--    suelen ser del mismo turoperador». Caso 2 del PDF: equipos de turoperadores distintos,
--    140 € cualquier día. Precio de venta, el mismo que el de 140 € de coste (314 €).
INSERT INTO "ActivityRate" ("id", "activityId", "year", "ageLabel", "rateUnit", "currency",
  "salePvpAmount", "costNetAmount", "clientSegment", "sourceDocumentId")
SELECT x.id, a."id", 2027, 'Equipos de distinto turoperador', 'por partido', 'EUR', 314.00, 140.00, 'GENERIC', a."sourceDocumentId"
FROM "Activity" a
JOIN "SourceDocument" d ON d."id" = a."sourceDocumentId"
JOIN (VALUES
  ('mig20261130-amistoso-lj', 'Partido amistoso: de lunes a jueves'),
  ('mig20261130-amistoso-vd', 'Partido amistoso: de viernes a domingo')
) AS x(id, nombre) ON x.nombre = a."activityName"
WHERE d."controlName" = 'Fútbol Salou 2027 · venta general'
  AND NOT EXISTS (SELECT 1 FROM "ActivityRate" r WHERE r."id" = x.id);

-- Y la tarifa que ya había es el caso 1: los dos equipos del mismo turoperador.
UPDATE "ActivityRate" r
SET "ageLabel" = r."ageLabel" || ' · mismo turoperador'
FROM "Activity" a
JOIN "SourceDocument" d ON d."id" = a."sourceDocumentId"
WHERE a."id" = r."activityId"
  AND d."controlName" = 'Fútbol Salou 2027 · venta general'
  AND a."activityName" IN ('Partido amistoso: de lunes a jueves', 'Partido amistoso: de viernes a domingo')
  AND r."id" NOT LIKE 'mig20261130-%'
  AND r."ageLabel" NOT LIKE '%mismo turoperador%';

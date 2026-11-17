# KANRI Mobile

App móvil de KANRI (Android y iPhone) hecha con React Native y Expo (SDK 58). Usa la misma API de Laravel que
el frontend web (`kanri-backend`), con el mismo login y los mismos permisos, y replica el diseño de `kanri-frontend`
(fuentes, colores, header, menú, tarjetas, modo oscuro).

## Qué hay hoy

- **Rediseño visual:** tarjetas grandes con sombra suave, hero con degradado de marca, accesos rápidos con tintes
  pastel, filas con ícono, fichas de filtro, hojas desde abajo y microanimaciones; todo sale de los tokens de
  `src/theme` (claro y oscuro). Los patrones, medidas y recetas están en `DISENO-MOVIL.md`.
- **Navegación móvil:** barra de pestañas (Inicio · Módulos · [logo] · Auditoría · Perfil); el resto se abre encima con
  flecha atrás, título de la acción y ruta ("Inicio › Administración › Áreas"). Tema claro/oscuro/automático desde el
  encabezado.
- **Sesión:** login, sesión guardada cifrada, salida automática si el token vence (401).
- **Perfil** y **Auditoría** (con filtros y detalle). El detalle muestra Campo · Antes → Después con los nombres que
  resuelve el backend (`resolved`, p. ej. "MEDIO → OSCURO PD" en vez de "189 → 191"), la opción de ver el JSON y el
  dispositivo que hizo el cambio (`user_agent`, "Chrome 128 · Windows (Computador)").
- **Tableros** (`/dashboards`): se elige proceso y fecha y se ve el tablero hora a hora de cada turno.
- **Catálogos genéricos** (listar, crear, editar, desactivar/activar, paginar, buscar, ordenar): Áreas (+ Cargos y sus
  permisos), Géneros, Tipos de Sangre, Riesgos, Salud, Compensación, Pensión, Grupos, Subgrupos, Piezas, Categorías
  (+ Subcategorías), Prenda, Bota, Trasero, Pretina, Cotilla, Tonos de Lavado, Colores, Tallas, Colecciones, Roles
  (+ ver permisos), Permisos y Módulos (+ Submódulos).
- **Módulos con pantallas propias:** Usuarios (permisos y producción), Personas, Empleados (ficha, con su puesto de
  trabajo `workstation_id`), Marcas
  (configuración), Tipos de Proveedor y Proveedores (certificado en PDF), Procesos/Subprocesos/Operaciones
  (configuración de flujo: `subprocess_flow`, opciones `after_*` y demás ajustes del proceso, y QR), Tipos de Insumo e
  Insumos (Excel), Reglas (con capacidades), Reportes (descarga Excel), Tipos de Persona (con
  reglas de validación de documentos), Tipos de Parada y Paradas, Tipologías, Productos, Gestión de Colecciones.
- **Producción:** Productividad (turnos y registros de trabajo; puesto de trabajo con escaneo de QR y conteo por
  unidades con +1/−1, sobre las rutas `/productivity/details/*` del backend), Movimientos
  (lista, detalle, aprobar/rechazar/cancelar y traslados), Fichas técnicas del producto, Órdenes de producción
  (consulta, creación y edición, con curvas, piezas y rollos), Transformaciones (orígenes y creación), Gestión de
  Producción (consulta, edición de orden y reasignación de curvas) y Cronograma de Producción.

## Actualización 2026-11-05 (sincronizada con el frontend web)

- **Programación del turno:** `/productivity/schedule` abre `ScheduleSwitch`, que consulta el turno (`GET
  /productivity/find/{id}`) y elige entre la programación **en cadena** (`ChainSchedule`, para Corte y procesos que la
  usan según `programsChain`) y la de **puesto por puesto** (`ShiftSchedule`). El botón "Programación del turno" sale
  para procesos de medición `units` y `lots`. Cadena: referencias en orden de entrada, vista previa en el servidor
  (`preview:true`), tarjetas por puesto, hoja de empleados con ocupados/prestados/conflictos y guardar/descartar.
  Puesto por puesto: unidades digitadas por tandas, programación por lote con hora de fin, acomodo automático de
  horas (`alignStarts`), cruce de lotes y selector con "Programadas para el día". El backend ya no manda
  `references/workstations/estimates` en `options`: se arman con `workstationsOf` y `production_orders/all`.
- **Productividad:** "Mis puestos" (`/productivity/mine`) y redirección del operario al iniciar (`utils/homePath.js`);
  tablero de un turno (`/productivity/board`) con meta del turno y cumplimiento de lo programado (`planCompliance`);
  reprocesos desde los registros; indicadores de productividad en el detalle del movimiento; puesto con paradas
  programadas, capacidad de la regla, trabajos en curso y paso al siguiente puesto. Se corrigieron rutas de paradas
  (`/stop`, `/stop_end`) y el catálogo (`/typification/stop_types/stops/all`).
- **Procesos:** "Líneas de proceso" (`/processes/lines`, lista vertical en vez del lienzo con flechas) y nuevos ajustes
  en proceso/subproceso/operación: `reprocesses`, `schedule_units`, `only_after_previous` y `next_conditions` (tonos de
  lavado, "Solo/Todos menos", "Regresa").
- **Historial de cambios:** pantalla reutilizable `/audit_timeline` (`open(router, '/audit_timeline', { path, id,
  title })`), con acción en Usuarios, Productos y Órdenes de producción (permiso `audits.all`).
- **Gestión de Producción y fichas:** aviso de fechas sin trabajar (`unworked_dates`), tarjeta "Por programar"
  (`ready_references`) y herencia de estado proceso → subprocesos/operaciones en la ficha técnica.
- Sin portar: aprobación/cancelación masiva de movimientos, modo quiosco, selector de puestos de la programación
  puesto por puesto (en móvil todos los puestos salen como tarjetas) y efectos animados de la web.
- Verificado solo leyendo el código del frontend/backend y con `npx eslint src` (0 errores). NADA se ejecutó contra el
  backend real ni en celular: probar primero programar un turno de Corte, un proceso por tandas y otro por lote, el
  puesto con paradas y reproceso, y el tablero del turno.

## Actualización 2026-11-06 (sincronizada con el frontend web)

- **Puesto de trabajo:** el backend devuelve `references` (programadas primero, con `start`), no `scheduled_references`;
  la lista de referencias sin QR leía la clave vieja y salía vacía. En puestos programados el grupo del líder es fijo y,
  si alguien está ocupado, se elige quién lo reemplaza ("En lugar de X…"); `start` envía `replaces` y el backend exige
  que coincida exactamente con los ocupados del grupo.
- **Registros de trabajo:** "reemplazó a X", línea de paradas (minutos y cantidad), trabajos de una misma orden
  agrupados y, en cadenas, el "Producido" solo en el puesto que produce. "Tablero del turno" sale con cualquier registro.
- **Programación en cadena:** se ven las filas guardadas cuando no hay cambios, y los puestos quitados se recuperan con
  "Volver a programar" (`removed:true` del preview).
- **Tablero del turno:** el cumplimiento cuenta solo las referencias programadas por Gestión de Producción
  (Completas, Parciales, Sin trabajar); las franjas van por hora en punto; la meta distingue cadena (`final`, sin marca de
  ritmo). Se quitó el "programado vs. real" por puesto porque la web ya no lo tiene.
- **Productos:** acción "Descargar ficha de procesos" (`GET /technical_sheets/process_pdf/{uuid}`, ruta pública del
  backend, sin permiso de Spatie; en la app se deshabilita sin `products.find`).
- Verificado solo leyendo el código y con `npx eslint src` (0 errores). NADA probado contra el backend real ni en celular.
  Probar: iniciar un trabajo con `replaces`, quitar y volver a programar un puesto en Corte, y el tablero de un turno que
  empieza en media hora.

## Actualización 2026-11-06 tarde (sincronizada con el frontend web y el backend)

- **Productos:** "Ver productividad" (`/products/productivity`, `GET /productivity/details/technical_sheet/{id}`, permiso
  `products.find`): lotes → procesos → puestos con horas, personas y eficiencia (solo con registros terminados). En ficha
  técnica, la tipología se muestra "código-nombre" y se guarda con `{ id, name, settings }`; la fecha se envía `AAAA-MM-DD`.
- **Movimientos:** el traslado respeta el tope `transferable` que manda `GET /movements/find` (unidades que ya pasaron por
  todos los puestos de la ficha). Al **cancelar** un detalle se envía `movement_origin_id = detail.movement_id` (el
  movimiento que recibe), porque `MovementCancelRequest` lo exige así; la web envía el origen y el backend actual lo
  rechazaría: revisar si el backend cambia esa validación. Tras un error se recarga el movimiento. El estado del
  movimiento de origen (Ingreso/Movimiento/Salida) lo calcula el backend.
- **Cadena (Corte) y tablero:** "cadena" = proceso por lotes con subprocesos en `sequence` (`programsChain`, ya no exige
  ser el primer proceso). En cadena el producido de un registro suma lo ingresado sin esperar a que termine, y el de una
  referencia es la suma de sus registros. Quien está en un trabajo terminado ya no cuenta como ocupado. Al desactivar un
  turno se muestra el mensaje real del 422.
- **Subprocesos y operaciones (15:48):** el subproceso muestra "¿Pasa según la ficha?" (apagado = automático, encendido =
  solo si la ficha lo trae). La operación ya no muestra `in_technical_sheet` y siempre lo envía `true` (`fixedSettings` en
  `levels.js`); nuevo campo "Siguientes subprocesos (abre una línea)" (`after_subprocesses`), solo si el proceso está en
  `sequence`.
- **Caritas de eficiencia:** componente `src/components/EfficiencyFace.js` (SVG con `react-native-svg` 15.16.0, instalado con
  `npx expo install`), mismos dibujos y colores que `EfficiencyFace.js` de la web (super, high, medium, low, zero), con
  balanceo suave en high/super. Reemplazan el ícono genérico en: tablero del turno (resumen y cumplimiento), "Esta hora" del
  puesto, registros del movimiento y productividad del producto. Sin caritas todavía: la tarjeta de eficiencia del encabezado
  del movimiento (`StatTile`), la hoja de finalizar trabajo del puesto, y las celdas de tablas del tablero. La web además
  parpadea y hace brillar las chispas (CSS); la móvil no.
- **Pendiente de esta tanda:** (1) el backend ya acepta `removed_details` al actualizar una ficha (quitar subprocesos u
  operaciones, con validaciones `sheetRemovalError` y `sheetSequenceErrors`), pero la web aún no lo conecta (el botón
  "Quitar" de `TechnicalSheetDetail.js` borra solo en pantalla); la móvil no lo envía y lo que envía sigue siendo válido.
  Replicar cuando la web lo conecte; ojo: el backend indexa el error de secuencia por id y la móvil por posición. (2)
  `ProductivityDetailService.php` cambió a las 15:48 y no se comparó contra `src/modules/productivity`.
- Verificado solo leyendo el código y con `npx eslint src` (0 errores). NADA probado contra el backend real ni en celular.

## Auditoría de paridad web → móvil (2026-11-06/07)

Criterio: la móvil debe tener TODAS las funciones de la web, adaptadas visualmente (tarjetas, hojas, chips, FAB). Cada vista
web se leyó completa y se comparó contra la móvil. Lo agregado o corregido:

- **Gestión de Producción:** crear órdenes ("Agregar orden", siguiente lote libre), editar tela, color según la tela, curva por
  destino con reparto por constructor, fechas de cada proceso y producto STARA nuevo; **G. del Constructor** (listar, crear,
  editar, eliminar; guarda solo con 100 %, `services/builders.service.js`); prioridad por niveles tocables; chips de marca,
  categoría y subcategoría; búsqueda incluye STARA. **Reasignación de curva:** USAR bloqueado con unidades asignadas, stock en
  cascada (`original ➔ queda`), "Agregar producto" STARA y validación de origen sin destinos.
- **Órdenes de producción:** reasignación de curva (`reasigned_curve`/`reassigned_origins`), "Agregar producto" STARA, botón
  Editar y PDF de orden/ficha con los permisos de la web, trazos heredados del lote A (se envían como
  `strokes_file.strokes_file_id`), orden de rollos por columna, fotos ampliables.
- **Fichas técnicas:** **"Retirar de la ficha"** (`removed_details`, solo al editar; errores `removed_details.N` y de secuencia
  `technical_sheet_details.{id}` indexados por id), subprocesos automáticos, estado en crear, fotos ampliables y "eliminar imagen
  cargada", cabecera completa en edición de proceso. Corregido `OPERATION_MODEL` (`App\Models\Operation`): antes las operaciones
  guardadas no aparecían.
- **Productos, Transformaciones, Gestión de Colecciones:** detalle completo del producto con foto a pantalla completa
  (`PhotoViewer`); curva de transformación con orígenes en cascada y errores por destino; colecciones con cambios que quedan
  pendientes y "Guardar cambios" en lote, alertas de fichas con errores y estados con los colores de la web.
- **Productividad:** puesto con textos y bloqueos de la web, referencias agrupadas con buscador, paradas con tipo y reloj
  regresivo, contador con disponibles y meta, buscador de refuerzos; hoja de finalizar con carita y eficiencia en vivo; carita
  con salto en cada +1; turnos con orden y duración legible; registros con totales por talla y pestañas **Programado / Registros**
  (solo `units`, `ShiftSchedule readOnly`). Se corrigió "NaN" en las horas de "Esta hora".
- **Programación y tablero:** referencias con `pending_previous` y `productivity_id` (lotes que esperan un puesto anterior),
  selector de puestos (agregar/retirar), meta del turno con horas fraccionarias (como web y backend), carita en celdas, anillo y
  fichas de cumplimiento, grupos en el selector de referencias de la cadena.
- **Movimientos, Reportes, Cronograma, Auditoría, Perfil:** acciones masivas de movimientos (aprobar/rechazar/cancelar todo),
  tope `transferable`, observación del traslado sin mayúsculas; reportes con contador por grupo y badge de nivel; auditoría con
  feed por día y "Ver cambios"; cronograma con total por proceso; perfil con permisos descritos.
- **Administración y catálogos:** orden por título en Roles y Permisos, avisos de éxito al asignar permisos y procesos, puesto
  de trabajo en la ficha del empleado, fecha de fin de colecciones deshabilitada hasta elegir inicio, tabla estática con reglas
  por defecto y vista previa, `stop_type_id` al editar paradas.
- **Inicio:** accesos rápidos a 2 por fila (los nombres largos ya no se desbordan). **Caritas:** `components/EfficiencyFace.js`
  con animaciones completas (salto, parpadeo, chispas, "wow").

No se portó (por diseño o por el backend): exportar PDF/Excel de personas y desactivar productos (sin ruta en el backend), modo
quiosco, pantalla completa/TV y efectos hover del tablero, orden de insumos/paradas por columnas que el backend rechaza con 422,
"Vista previa" de la tabla dinámica, editar/eliminar una reasignación sin guardar (en móvil se corrige antes de guardar la
orden). **Brecha conocida:** reasignar sobre una orden NUEVA aún no creada (la web permite llenar la curva solo con unidades
reasignadas; la móvil exige curva con unidades, así que hay que crearla con una curva provisional y luego reasignar).

Discrepancias web/backend detectadas (no se tocaron): al cancelar un detalle de movimiento la web envía el origen y
`MovementCancelRequest` exige el movimiento que recibe (la móvil envía este último); la web manda los trazos heredados como
`strokes_file.file` y el backend lee `strokes_file_id`; `GET /technical_sheets/process_pdf/{uuid}` es pública.

Verificado solo leyendo código y con `npx eslint src` (0 errores). NADA probado contra el backend real ni en celular: probar
primero Gestión de Producción (crear orden, constructor, reasignación), "Retirar de la ficha", programar Corte y puesto por puesto,
puesto con paradas, y movimientos con acciones masivas.

## Pendiente / límites

- Sin ruta en el backend: desactivar o activar productos y exportar PDF/Excel de personas.
- El Dashboard de la web es una plantilla de demostración sin datos reales; el Inicio de la app cumple ese papel.
- Editar una orden no puede quitar piezas, rollos ni tallas en cero (el backend no borra detalles); la reasignación de
  curvas siempre crea una nueva, no reabre las existentes.
- Programación del turno (`/productivity/schedule`, tarjetas por puesto y referencia, empleados prestados): hecha por
  código y compilada, pero sin probar con datos reales (cálculos, repartos, guardado y errores 422). Productividad
  envía `with_trashed=1` para poder listar turnos inactivos (el backend lo lee, la web no lo usa).
- Todo el trabajo de producción (y lo nuevo: Tableros, flujo de procesos, reglas, puesto del empleado, conteo por
  unidades y auditoría con nombres) está verificado por código y con datos de ejemplo, pero NO contra el backend real
  ni en un celular: probar primero puesto con QR, guardar una orden de gestión y crear orden/transformación. En el
  celular revisar además las sombras, el rendimiento de las listas largas y la barra inferior (áreas seguras).
- `app.json` tiene `userInterfaceStyle: "light"`: en Android/iPhone el modo "Automático" siempre resuelve claro (el
  oscuro solo se ve eligiéndolo a mano). Para que siga al sistema hay que cambiarlo a `"automatic"`.
- `/dashboards` no tiene permiso propio en el backend: la app no puede ocultar el acceso según un permiso específico
  de Tableros.

## Rutas sin ids y sesión

- **Rutas sin ids:** igual que el frontend web, las direcciones internas de la app no llevan ids (`/areas/edit`, no
  `/areas/12`). El id viaja en memoria con `open(router, '/areas/edit', { id })` y se lee con `useRouteParams(['id'])`
  (`src/navigation/params.js`). Al backend sí se le envía el id en su propia ruta (`/organizational_structure/areas/find/12`).
- **Token de sesión:** el backend entrega un token de Sanctum y exige el encabezado `Authorization: Bearer`. En el celular
  se guarda en SecureStore (Keychain/Keystore, cifrado); en la vista web de desarrollo, en una **cookie**
  (`SameSite=Strict`, `Secure` en https), nunca en localStorage ni sessionStorage (`src/utils/storage.js`).

## Estructura

```
src/
  app/                       Pantallas (cada archivo es una ruta de Expo Router)
    _layout.js               Raíz: fuentes, tema, sesión, avisos y confirmaciones
    login.js
    (app)/                   Con sesión: header + menú lateral
      index.js profile.js audits.js
      [resource]/            Catálogos genéricos: lista, create, [id] (editar), [id]/view, [id]/children/*
  api/                       Cliente axios (token, 401) y almacenamiento seguro del token
  services/                  Llamadas a la API (mismas rutas que kanri-frontend/src/services)
  context/                   Auth, Toast (avisos), Confirm (ventanas tipo sweetalert), Chrome (menú y breadcrumb)
  theme/                     palette.js (claro/oscuro), fonts.js, ThemeContext.js (useTheme, useStyles)
  components/                Header, menú lateral, tarjetas, botones, formularios, paginación…
    crud/                    Lista y formulario genéricos de catálogos
  modules/catalogs.js        Configuración de cada catálogo (rutas de la API, permisos, campos)
  navigation/routes.js       url del menú del backend → ruta de la app
```

### Cómo agregar un catálogo nuevo

Si es un CRUD de nombre + descripción (+ código u otros datos en `settings`), basta una entrada en
`src/modules/catalogs.js` con su ruta de la API, el prefijo de permisos y los campos extra. La ruta de la app es el
`url` del menú del backend (`/areas` → `/areas`) y se registra sola en `navigation/routes.js`.

### Modo oscuro

`useTheme()` entrega el tema (`theme.surface`, `theme.border`, …) y `useStyles(makeStyles)` crea estilos que se
recalculan al cambiar de modo. Nunca uses colores fijos en los componentes (salvo marca y estados): salen de
`theme/palette.js`, que copia las variables `--kanri-*` de la web.

## Comprobaciones

```
npx expo lint
npx expo-doctor
```

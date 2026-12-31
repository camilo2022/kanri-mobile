import { operationsService, processesService, subprocessesService } from '../../services/processes.service'

/**
 * Los tres niveles del flujo de procesos (Proceso → Subproceso → Operación) comparten listado, formulario y
 * configuración; solo cambian las rutas, los permisos y los interruptores. Los datos salen de
 * kanri-frontend/src/views/pages/processes/ (Create.js, Edit.js, List.js, Settings.js) y de routes/api.php.
 *
 *  perm        prefijo de permisos (workflow.processes. → .all .find .store .update .delete .restore .settings .qr)
 *  listKey     clave de la lista en `data` de /all · itemKey: clave del registro en find
 *  parentKey   campo del padre en el payload (subprocess_id…) · base: ruta fija del listado en la app
 *  child       nivel que se gestiona desde la tarjeta · flag: interruptor de settings que lo habilita
 *  flagLabel   etiqueta de la tarjeta cuando el interruptor está activo
 *  icon        ícono (Feather) de la tarjeta
 *  schema      tablas que se pueden configurar: la operación solo tiene tabla estática
 *  toggles     interruptores del formulario (se guardan dentro de `settings`); `inOrder`: solo si pertenece a la orden de producción;
 *              `resetOff`: vuelve a apagado al desmarcar la orden de producción; `unset`: valor al editar si el registro no trae la clave
 *  afterKey    lista de "siguientes" del payload y del resource (after_processes…); el resource trae también before_*
 *  flowKey     setting del nivel que dice si sus hijos van en secuencia o en paralelo (subprocess_flow, operation_flow)
 *  parentFlow  setting del padre que habilita elegir siguientes entre hermanos (solo si vale 'sequence')
 *  parentService  servicio con el que se consulta el padre (para su flujo y su medición heredada)
 *  productivity   true = tiene medición, multiplicador de tiempo y registro de unidades propios (Subprocess/Operation
 *                 StoreRequest); el proceso solo tiene la medición dentro de la orden de producción
 */
export const LEVELS = {
  process: {
    service: processesService,
    perm: 'workflow.processes.',
    listKey: 'processes',
    itemKey: 'process',
    title: 'Procesos',
    singular: 'Proceso',
    article: 'el',
    done: 'o',
    icon: 'git-branch',
    base: '/processes',
    child: 'subprocess',
    childLabel: 'Gestionar subprocesos',
    flag: 'subprocesses',
    flagLabel: 'Con subprocesos',
    flowKey: 'subprocess_flow',
    flowLabel: '¿Cómo trabajan sus subprocesos?',
    afterKey: 'after_processes',
    afterLabel: 'Siguientes procesos',
    schema: ['dinamic', 'static'],
    toggles: [
      { key: 'in_technical_sheet', label: '¿Pertenece a la ficha técnica?', hint: 'Se mostrará como etapa de la ficha técnica del producto', icon: 'file-text' },
      { key: 'subprocesses', label: '¿Tiene subprocesos?', hint: 'Permite gestionar subprocesos dentro del proceso', icon: 'git-merge' },
      { key: 'in_production_order', label: '¿Pertenece a la orden de producción?', hint: 'Se usará en el flujo de la orden de producción', icon: 'clipboard' },
      // Continuo, traslado de lo trabajado y cambio de lo programado: siempre viajan (al editar, `settings` se reemplaza completo y
      // la clave que falte queda apagada)
      { key: 'continuous', label: '¿Es un proceso continuo?', hint: 'Nunca se deja de trabajar: cada referencia inicia con el turno o apenas termina la anterior', icon: 'repeat', inOrder: true, resetOff: true },
      { key: 'transfer_worked_only', label: '¿Traslada solo lo trabajado?', hint: 'Solo se puede trasladar al siguiente proceso lo registrado en Productividad', icon: 'arrow-right-circle', inOrder: true, resetOff: true },
      // Sin definir en el registro, vale lo mismo que en el backend: encendido si el proceso se mide por unidades
      { key: 'change_schedule', label: '¿El puesto puede cambiar lo programado?', hint: 'El puesto puede trabajar una referencia distinta de la que programó el líder', icon: 'edit-3', inOrder: true, resetOff: true, unset: (settings) => settings.productivity_measurement === 'units' },
      // ProcessStoreRequest: settings.any_workstation (nullable boolean); la web lo envía siempre
      { key: 'any_workstation', label: '¿Cualquier puesto trabaja la referencia?', hint: 'Los puestos del proceso se reparten el lote sin marcarlo en la ficha técnica (como los módulos)', icon: 'shuffle', inOrder: true },
      // ProcessStoreRequest: settings.reprocesses (nullable boolean); la web lo envía siempre
      { key: 'reprocesses', label: '¿Permite reprocesos?', hint: 'En «Ver registros» se pueden devolver unidades a sus subprocesos y operaciones para volver a hacerlas', icon: 'rotate-ccw', inOrder: true },
      // Proceso de resguardo (settings.holding); la web lo envía siempre: sin él, editar desde el celular lo borraba
      { key: 'holding', label: '¿Guarda unidades fuera de la cadena del lote?', hint: 'Proceso de resguardo, como DISEÑO o EXTRAVIADO: recibe unidades de cualquier proceso', icon: 'archive' },
    ],
  },
  subprocess: {
    service: subprocessesService,
    perm: 'workflow.processes.subprocesses.',
    listKey: 'subprocesses',
    itemKey: 'subprocess',
    title: 'Subprocesos',
    singular: 'Subproceso',
    article: 'el',
    done: 'o',
    icon: 'git-merge',
    base: '/processes/subprocesses',
    parentKey: 'process_id',
    parentLabel: 'Proceso',
    parentService: processesService,
    parentItemKey: 'process',
    parentFlow: 'subprocess_flow',
    child: 'operation',
    childLabel: 'Gestionar operaciones',
    flag: 'operations',
    flagLabel: 'Con operaciones',
    flowKey: 'operation_flow',
    flowLabel: '¿Cómo trabajan sus operaciones?',
    afterKey: 'after_subprocesses',
    afterLabel: 'Siguientes subprocesos',
    productivity: true,
    schema: ['dinamic', 'static'],
    toggles: [
      { key: 'operations', label: '¿Tiene operaciones?', hint: 'Permite gestionar operaciones dentro del subproceso', icon: 'tool' },
      // La web lo muestra como dos opciones: Automático (false) / Según la ficha (true)
      { key: 'in_technical_sheet', label: '¿Pasa según la ficha?', hint: 'Apagado: automático, la referencia siempre pasa por aquí. Encendido: solo si la ficha técnica lo trae', icon: 'file-text' },
      { key: 'in_production_order', label: '¿Pertenece a la orden de producción?', hint: 'Se usará en el flujo de la orden de producción', icon: 'clipboard' },
    ],
  },
  operation: {
    service: operationsService,
    perm: 'workflow.processes.subprocesses.operations.',
    listKey: 'operations',
    itemKey: 'operation',
    title: 'Operaciones',
    singular: 'Operación',
    article: 'la',
    done: 'a',
    icon: 'tool',
    base: '/processes/subprocesses/operations',
    parentKey: 'subprocess_id',
    parentLabel: 'Subproceso',
    parentService: subprocessesService,
    parentItemKey: 'subprocess',
    parentFlow: 'operation_flow',
    afterKey: 'after_operations',
    afterLabel: 'Siguientes operaciones',
    productivity: true,
    schema: ['static'],
    // La web ya no pregunta in_technical_sheet en la operación: siempre envía true (OperationStoreRequest lo exige)
    fixedSettings: { in_technical_sheet: true },
    // after_subprocesses de la operación: subprocesos del proceso (sin el padre) a los que "abre una línea"
    exitKey: 'after_subprocesses',
    toggles: [
      { key: 'in_production_order', label: '¿Pertenece a la orden de producción?', hint: 'Se usará en el flujo de la orden de producción', icon: 'clipboard' },
    ],
  },
}

// Opciones de los selectores de settings (los mismos valores que validan los StoreRequest del backend)
export const FLOWS = [
  { value: 'sequence', label: 'EN SECUENCIA' },
  { value: 'parallel', label: 'EN PARALELO' },
]
export const MEASUREMENTS = [
  { value: 'lots', label: 'LOTE' },
  { value: 'units', label: 'UNIDADES' },
]
export const TIME_MULTIPLIERS = [
  { value: 'none', label: 'NADA' },
  { value: 'buttons', label: 'N° DE BOTONES DE LA FICHA' },
  { value: 'manual', label: 'CANTIDAD QUE SE DIGITA AL PROGRAMAR' },
]
export const UNITS_ENTRIES = [
  { value: 'plus', label: 'CON +1 EN CADA PRENDA' },
  { value: 'finish', label: 'EL TOTAL AL FINALIZAR' },
]

// settings.schedule_units (in:auto,typed): cómo se ponen las unidades al programar cuando se mide por unidades
export const SCHEDULE_UNITS = [
  { value: 'auto', label: 'REPARTO AUTOMÁTICO DEL LOTE' },
  { value: 'typed', label: 'SE DIGITAN (TANDAS)' },
]

// Etiqueta legible de un valor de settings ("sequence" → "En secuencia"); si no se conoce, el valor tal cual
export const settingLabel = (options, value) => {
  const found = options.find((option) => option.value === value)
  if (!found) return value ? String(value) : null
  return found.label.charAt(0) + found.label.slice(1).toLowerCase()
}

// La medición que hereda un subproceso (de su proceso) o una operación (de su subproceso o del proceso de este).
// En el resource el padre de un subproceso llega como lista (`process: [...]`, relación polimórfica)
export const inheritedMeasurement = (level, parent) => {
  if (!parent) return null
  if (level === 'subprocess') return parent.settings?.productivity_measurement ?? null
  const process = Array.isArray(parent.process) ? parent.process[0] : parent.process
  return parent.settings?.productivity_measurement ?? process?.settings?.productivity_measurement ?? null
}

// Parámetros de la ruta que identifican a los padres de cada nivel (el proceso no tiene padre). Las rutas son fijas
// (/processes/subprocesses/...): los ids viajan en memoria (ver navigation/params.js)
const PARENT_KEYS = { process: [], subprocess: ['id'], operation: ['id', 'childId'] }

// Parámetro del propio registro en cada nivel: id (proceso), childId (subproceso) y grandChildId (operación)
const RECORD_KEY = { process: 'id', subprocess: 'childId', operation: 'grandChildId' }

// Parámetros de los padres: los necesitan el listado y el formulario de crear del nivel
export const scopeOf = (level, ids) => Object.fromEntries(PARENT_KEYS[level].map((key) => [key, ids[key]]))

// Id del padre que pide /all/{id} en cada nivel (el proceso no tiene padre)
export const parentIdOf = (level, ids) => (level === 'subprocess' ? ids.id : level === 'operation' ? ids.childId : undefined)

// Id del registro que se edita o configura en cada nivel, según la ruta
export const itemIdOf = (level, ids) => ids[RECORD_KEY[level]]

// Parámetros para abrir un registro (edición, configuración o sus hijos): los de sus padres más el suyo
export const recordParams = (level, ids, row) => ({ ...scopeOf(level, ids), [RECORD_KEY[level]]: row.id })

/**
 * El QR solo se genera en el nivel más bajo del puesto de trabajo (el backend lo rechaza si hay hijos):
 * proceso sin subprocesos, subproceso sin operaciones u operación. El listado de subprocesos no trae sus
 * operaciones, así que se usa el interruptor `settings.operations`.
 */
export const hasQr = (level, row) => {
  if (level === 'process') return !row.settings?.subprocesses && !row.subprocesses?.length
  if (level === 'subprocess') return !row.settings?.operations
  return true
}

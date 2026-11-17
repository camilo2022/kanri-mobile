import { Platform } from 'react-native'
import { CATALOGS } from '../modules/catalogs'
import { setSecret } from '../utils/storage'
import reportFixtures from './fixtures/reports.json'

/**
 * SOLO DESARROLLO. Con `EXPO_PUBLIC_MOCK=1` la app responde con datos de ejemplo en lugar de llamar al backend, para
 * ver y revisar las pantallas sin credenciales ni túnel (por ejemplo con capturas del navegador). En producción no se
 * activa: sin esa variable, `installMock` no se llama.
 */
export const MOCK = process.env.EXPO_PUBLIC_MOCK === '1'

const MODULES = [
  {
    id: 1,
    name: 'Configuración',
    icon: 'FaCogs',
    items: [
      ['Módulos', '/modules', 'FaBuffer'],
      ['Usuarios', '/users', 'FaUserFriends'],
      ['Personas', '/people', 'FaUsers'],
      ['Empleados', '/employees', 'FaHospitalUser'],
      ['Roles', '/roles', 'FaShieldAlt'],
      ['Permisos', '/permissions', 'FaUserLock'],
    ],
  },
  {
    id: 2,
    name: 'Administración',
    icon: 'FaToolbox',
    items: [
      ['Áreas', '/areas', 'FaMapMarkedAlt'],
      ['Géneros', '/genders', 'FaVenusMars'],
      ['Tipos de Sangre', '/blood_types', 'FaTint'],
      ['Admin de Riesgos', '/risk_managers', 'FaBuilding'],
      ['Entidades de Salud', '/health_entities', 'FaHospital'],
      ['C. de Compensación', '/compensation_funds', 'FaHandsHelping'],
      ['Fondos de Pensión', '/pension_funds', 'FaPiggyBank'],
    ],
  },
  {
    id: 3,
    name: 'Caracterizacion',
    icon: 'FaTag',
    items: [
      ['Marcas', '/trademarks', 'FaTags'],
      ['Tallas', '/sizes', 'FaTape'],
      ['Subgrupos', '/subgroups', 'FaBoxes'],
      ['Grupos', '/groups', 'FaBoxes'],
      ['Piezas', '/pieces', 'FaPuzzlePiece'],
      ['Tipos de Prenda', '/garment_types', 'FaThList'],
      ['Tipos de Bota', '/boot_types', 'FaThList'],
      ['Tipo de Trasero', '/back_types', 'FaThList'],
      ['Tipos de Pretina', '/waistband_types', 'FaThList'],
      ['Categorías', '/categories', 'FaThList'],
      ['Procesos', '/processes', 'FaAlignLeft'],
      ['Tonos de Lavado', '/wash_tones', 'FaTint'],
      ['Colores', '/colors', 'FaPalette'],
      ['Colecciones', '/collections', 'FaCubes'],
      ['Tipos de Cotilla', '/yoke_types', 'FaThList'],
      ['T. de Proveedores', '/supplier_types', 'FaCampground'],
      ['Tipos de Insumo', '/supply_types', 'FaToolbox'],
      ['Tipos de Archivo', '/file_types', 'FaThList'],
      ['Tipos de Personas', '/person_types', 'FaUsers'],
      ['Bancos', '/banks', 'FaPiggyBank'],
      ['Tipos de Cuenta', '/account_types', 'FaPiggyBank'],
      ['Tipologia', '/typologies', 'FaThList'],
      ['Tipos de Parada', '/stop_types', 'FaThList'],
      ['Reglas', '/rules', 'FaShieldAlt'],
    ],
  },
  {
    id: 4,
    name: 'Gestión',
    icon: 'FaFolder',
    items: [
      ['G. de Colecciones', '/management/collections', 'FaCubes'],
      ['Productos', '/products', 'FaTags'],
      ['G. de Producción', '/management/production', 'FaCogs'],
      ['C. de Producción', '/production_schedule', 'FaCogs'],
      ['Reportes', '/reports', 'FaFolder'],
    ],
  },
  {
    id: 5,
    name: 'Planta',
    icon: 'FaCogs',
    items: [
      ['Movimientos', '/movements', 'FaCubes'],
      ['Productividad', '/productivity', 'FaCogs'],
    ],
  },
]

const navegation = MODULES.map((module) => ({
  id: module.id,
  name: module.name,
  icon: module.icon,
  submodules: module.items.map(([name, url, icon], index) => ({ id: module.id * 100 + index, name, url, icon })),
}))

const person = { names: 'Camila', last_names: 'Rojas Pérez', document: '1020304050', email: 'camila.rojas@kanri.test', phone: '3001234567', address: 'Calle 10 # 20-30', birth_date: '1995-04-12', gender: { description: 'FEMENINO' }, blood_type: { name: 'O+' } }
const user = {
  id: 1,
  username: 'camilarp',
  employee: {
    person,
    operation_center: 'MEDELLÍN',
    start_date: '2022-03-01',
    position: { name: 'JEFE DE PLANTA', area: [{ name: 'PRODUCCIÓN' }] },
    risk_manager: { name: 'ARL SURA' },
    health_entity: { name: 'EPS SURA' },
    pension_fund: { name: 'PORVENIR' },
    compensation_fund: { name: 'COMFAMA' },
  },
  roles: [{ id: 1, name: 'jefe_planta', title: 'Jefe de planta' }, { id: 2, name: 'admin', title: 'Administrador' }],
  permissions: [{ id: 1, name: 'audits.all' }, ...['technical_sheets', 'production_orders', 'process_table_dynamic', 'process_table_static'].map((name, index) => ({ id: 10 + index, name: `reports.view.${name}` }))],
}

const NAMES = ['ALFA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECO', 'FOXTROT', 'GOLF', 'HOTEL', 'INDIA', 'JULIET', 'KILO', 'LIMA']

const row = (id, config) => ({
  id,
  name: `${(config?.singular ?? 'Registro').toUpperCase()} ${NAMES[id % NAMES.length]}`,
  description: `DESCRIPCIÓN DE EJEMPLO ${id}`,
  deleted_at: id % 7 === 0 ? '2026-10-01 10:00:00' : null,
  settings: { code: String(100 + id), finished_product: id % 2 === 0, start_date: '2026-01-01', end_date: '2026-12-31' },
  icon: 'FaTag',
  url: `/ejemplo_${id}`,
  permission: { title: 'Ver ejemplo' },
  roles: [{ id: 1, title: 'Administrador' }],
  role: { name: 'admin' },
})

const personRow = (id) => ({ id, names: NAMES[id % NAMES.length], last_names: 'EJEMPLO', document: String(1000000 + id), birth_date: '1990-05-0' + ((id % 8) + 1), phone: '3001112233', gender: { description: 'FEMENINO' }, blood_type: { name: 'O+' }, photo: null })
const employeeRow = (id) => ({ id, person: personRow(id), position: { name: 'OPERARIO', area: [{ name: 'CONFECCIÓN' }] }, risk_manager: { name: 'ARL SURA' }, health_entity: { name: 'EPS SURA' }, start_date: '2023-01-10' })
const userRow = (id) => ({ id, username: `usuario${id}`, employee: employeeRow(id) })

const SPECIAL = {
  users: userRow,
  people: personRow,
  employees: employeeRow,
}

const byBase = Object.fromEntries(
  Object.values(CATALOGS).flatMap((config) => [config, config.children].filter(Boolean).map((c) => [c.base, c])),
)

const listOf = (key, config, params) => {
  const total = 23
  const perPage = Number(params?.per_page) || total
  const page = Number(params?.page) || 1
  const make = SPECIAL[key] ?? ((id) => row(id, config))
  let items = Array.from({ length: total }, (_, index) => make(index + 1))
  const search = String(params?.search ?? '').toLowerCase()
  if (search) items = items.filter((item) => JSON.stringify(item).toLowerCase().includes(search))
  if (params?.with_trashed === false || params?.with_trashed === 'false') items = items.filter((item) => !item.deleted_at)
  const slice = items.slice((page - 1) * perPage, page * perPage)
  return {
    [key]: slice,
    meta: { pagination: { total: items.length, count: slice.length, per_page: perPage, current_page: page, total_pages: Math.max(1, Math.ceil(items.length / perPage)) } },
  }
}


// Reporte de ejemplo con muchas columnas (para revisar la tabla de resultados y la configuración de columnas)
// Configuración REAL de los 4 reportes (filtros y campos, sin datos de negocio), copiada de la API en src/dev/fixtures
const REPORTS = reportFixtures.all
const reportLabels = (report) => Object.values(report?.settings?.fields ?? {}).flatMap((group) => Object.values(group.fields ?? {}).map((field) => field.label))
const reportRowsFor = (report) =>
  Array.from({ length: 14 }, (_, r) =>
    Object.fromEntries(
      reportLabels(report).map((label, c) => [
        label,
        label === 'Estado'
          ? { value: r % 3 === 0 ? 'Aprobado' : 'Pendiente', style: { background: r % 3 === 0 ? '#d1f2dc' : '#fde8c8', color: r % 3 === 0 ? '#1b6b3a' : '#9a5b12' } }
          : { value: label === 'Referencia' ? `5${100000 + r}` : `Valor ${r + 1}-${c + 1}` },
      ]),
    ),
  )

const ok = (data, message = 'Operación exitosa') => ({ data, message, error: false })

// Usuario con permisos que cambian al asignar o retirar (pantalla Gestionar permisos)
const MOCK_ROLES = [
  { id: 1, name: 'admin', title: 'Administrador', description: 'ACCESO TOTAL', permissions: [{ id: 1, name: 'areas.all', title: 'Listar áreas', description: 'Ver las áreas' }, { id: 2, name: 'areas.store', title: 'Crear áreas', description: 'Crear áreas nuevas' }] },
  { id: 2, name: 'jefe_planta', title: 'Jefe de planta', description: 'PLANTA', permissions: [{ id: 3, name: 'orders.all', title: 'Listar órdenes', description: 'Ver las órdenes' }] },
]
const mockPerms = { ids: [1] }

// Flujo de producción de ejemplo para "Gestionar procesos" (asignación con la misma cascada que el backend)
const MOCK_PROCESSES = [
  {
    id: 1, name: 'CORTE', description: 'Proceso de corte', subprocesses: [
      { id: 11, name: 'TENDIDO', description: 'Tender la tela', operations: [{ id: 111, name: 'Extender tela', description: '' }, { id: 112, name: 'Marcar', description: '' }] },
      { id: 12, name: 'CORTE DE PIEZAS', description: '', operations: [{ id: 121, name: 'Cortar piezas', description: '' }] },
    ],
  },
  { id: 2, name: 'EMPAQUE', description: 'Sin subprocesos', subprocesses: [] },
]
const mockFlow = { processes: [], subprocesses: [], operations: [] }
const flatten = () => {
  const subs = MOCK_PROCESSES.flatMap((process) => process.subprocesses.map((subprocess) => ({ ...subprocess, process })))
  return { subs, ops: subs.flatMap((subprocess) => subprocess.operations.map((operation) => ({ ...operation, subprocess }))) }
}
const flowAction = (type, id, assign) => {
  const { subs, ops } = flatten()
  const add = (key, ids) => { mockFlow[key] = [...new Set([...mockFlow[key], ...ids])] }
  const del = (key, ids) => { mockFlow[key] = mockFlow[key].filter((item) => !ids.includes(item)) }
  if (type.endsWith('Process')) {
    const process = MOCK_PROCESSES.find((item) => item.id === id)
    const subIds = process.subprocesses.map((item) => item.id)
    const opIds = process.subprocesses.flatMap((item) => item.operations.map((operation) => operation.id))
    if (assign) { add('processes', [id]); add('subprocesses', subIds); add('operations', opIds) } else { del('operations', opIds); del('subprocesses', subIds); del('processes', [id]) }
  } else if (type.endsWith('Subprocess')) {
    const subprocess = subs.find((item) => item.id === id)
    const opIds = subprocess.operations.map((operation) => operation.id)
    if (assign) { add('processes', [subprocess.process.id]); add('subprocesses', [id]); add('operations', opIds) } else { del('operations', opIds); del('subprocesses', [id]) }
  } else {
    const operation = ops.find((item) => item.id === id)
    if (assign) { add('processes', [operation.subprocess.process.id]); add('subprocesses', [operation.subprocess.id]); add('operations', [id]) } else del('operations', [id])
  }
}
const mockUserWithPerms = () => ({
  ...userRow(7),
  processes: MOCK_PROCESSES.filter((item) => mockFlow.processes.includes(item.id)),
  subprocesses: MOCK_PROCESSES.flatMap((item) => item.subprocesses).filter((item) => mockFlow.subprocesses.includes(item.id)),
  operations: MOCK_PROCESSES.flatMap((item) => item.subprocesses.flatMap((sub) => sub.operations)).filter((item) => mockFlow.operations.includes(item.id)),
  permissions: MOCK_ROLES.flatMap((role) => role.permissions).filter((permission) => mockPerms.ids.includes(permission.id)),
  roles: MOCK_ROLES.filter((role) => role.permissions.some((permission) => mockPerms.ids.includes(permission.id))),
})

const handle = (method, url, params, body) => {
  const path = url.replace(/^\//, '').split('?')[0]

  if (path.startsWith('users/find/')) return ok({ user: mockUserWithPerms() })
  if (path === 'workflow/processes/all') return ok({ processes: MOCK_PROCESSES })
  if (path.startsWith('users/workflow/')) {
    const payload = JSON.parse(body || '{}')
    flowAction(payload.model_type, Number(payload.model_id), path.includes('/assign/'))
    return ok({ user: mockUserWithPerms() })
  }
  if (path.startsWith('users/authorization/')) {
    const permissionId = Number(JSON.parse(body || '{}').permission_id)
    mockPerms.ids = path.includes('/assign/') ? [...new Set([...mockPerms.ids, permissionId])] : mockPerms.ids.filter((item) => item !== permissionId)
    return ok({ user: mockUserWithPerms() })
  }

  if (path === 'auth/login') return ok({ user, token: 'mock-token' }, 'Autenticación exitosa')
  if (path === 'auth/user') return ok({ user, navegation }, 'Usuario obtenido')
  if (path === 'auth/logout') return ok({ user })

  if (path === 'audits/all') {
    const audits = Array.from({ length: 12 }, (_, i) => ({
      id: i + 1,
      event: ['created', 'updated', 'deleted', 'restored'][i % 4],
      auditable_name: ['Área', 'Género', 'Usuario', 'Rol'][i % 4],
      created_at: `2026-10-2${(i % 4) + 1}T0${(i % 9) + 1}:15:00Z`,
      user: userRow(1),
    }))
    return { data: { audits, model_types: { 'App\\Models\\Area': 'Área', 'App\\Models\\Role': 'Rol' }, meta: { pagination: { total: 12, count: 10, per_page: 10, current_page: 1, total_pages: 2 } } }, message: 'ok', error: false }
  }
  if (path.startsWith('audits/find/')) return ok({ audit: { id: 1, event: 'updated', ip_address: '127.0.0.1', url: '/api/areas/update/1', user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36', old_values: { name: 'ANTES', wash_tone_id: 189 }, new_values: { name: 'DESPUÉS', wash_tone_id: 191 }, resolved: { wash_tone_id: { 189: 'MEDIO', 191: 'OSCURO PD' } }, created_at: '2026-10-22T10:00:00Z', auditable_name: 'Área', user: userRow(1) } })
  if (path === 'workflow/processes/all') return ok({ processes: reportFixtures.dynamic.processes })
  if (path === 'sizes/all') return ok({ sizes: reportFixtures.dynamic.sizes })
  if (path === 'reports/all') return ok({ reports: REPORTS })
  if (path.startsWith('reports/find/')) return ok(reportFixtures.find[path.split('/').pop()] ?? reportFixtures.find[461])
  if (/^reports\/\d+\/generate/.test(path)) {
    const report = REPORTS.find((item) => path.includes(`/${item.id}/`)) ?? REPORTS[0]
    return ok({ data: reportRowsFor(report), fields: reportLabels(report) })
  }
  if (path === 'users/all') return ok(listOf('users', null, params))
  if (path.startsWith('authorization/roles/all')) {
    return ok({ roles: MOCK_ROLES })
  }
  if (path.startsWith('authorization/roles/find/')) return ok({ role: { id: 1, name: 'admin', title: 'Administrador', description: 'ACCESO TOTAL', permissions: [{ id: 1, name: 'areas.all', title: 'Listar áreas' }] } })
  if (path.startsWith('authorization/permissions/all')) return ok({ permissions: [{ id: 1, name: 'areas.all', title: 'Listar áreas' }, { id: 2, name: 'areas.store', title: 'Crear áreas' }] })

  // Catálogos genéricos: <base>/all, <base>/all/{padre}, <base>/find/{id} y escrituras
  const base = Object.keys(byBase).find((b) => path.startsWith(b.replace(/^\//, '')))
  if (base) {
    const config = byBase[base]
    const rest = path.slice(base.length - 1) // `base` lleva la barra inicial y `path` no
    if (method === 'get' && rest.startsWith('/all')) return ok(listOf(config.listKey, config, params))
    if (method === 'get' && rest.startsWith('/find/')) return ok({ [config.itemKey]: row(Number(rest.split('/')[2]) || 1, config) })
    if (method !== 'get') return ok({ [config.itemKey]: row(1, config) }, 'Operación exitosa (simulada)')
  }

  // Otros listados: la clave es el tramo anterior a "all"
  const segments = path.split('/')
  const allAt = segments.indexOf('all')
  if (method === 'get' && allAt > 0) return ok(listOf(segments[allAt - 1], null, params))
  return ok({})
}

/** Reemplaza el transporte de axios por respuestas simuladas y deja una sesión abierta (solo en la web de desarrollo). */
export const installMock = (api) => {
  if (Platform.OS === 'web') setSecret('kanri_token', 'mock-token')
  api.defaults.adapter = async (config) => {
    try {
      if (/users.(authorization|workflow)/.test(String(config.url))) await new Promise((resolve) => setTimeout(resolve, 900)) // se alcanza a ver el indicador
      const data = handle(String(config.method ?? 'get').toLowerCase(), config.url ?? '', config.params, config.data)
      return { data, status: 200, statusText: 'OK', headers: {}, config, request: {} }
    } catch (error) {
      console.error('[mock]', config.url, error?.message)
      throw error
    }
  }
}

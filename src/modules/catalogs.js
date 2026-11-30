/**
 * Catálogos de KANRI que comparten el mismo CRUD (nombre + descripción, a veces código u otros datos en `settings`).
 * La clave es el `url` del submódulo en el menú del backend sin la barra ('/areas' → 'areas'). Los datos salen de
 * kanri-frontend/src/views/pages/<x>/ y de los controladores del backend.
 *
 *  base       ruta de la API (GET <base>/all, POST <base>/store, …)
 *  listKey    clave de la lista en la respuesta de /all (data.<listKey>)
 *  itemKey    clave del registro en find/store/update (data.<itemKey>)
 *  perm       prefijo de los permisos ('areas.' → areas.store, areas.find, areas.update, areas.delete, areas.restore)
 *  title      título del listado · singular: nombre de uno · gender: 'm' | 'f' (para "el"/"la")
 *  fields     campos extra del formulario además de name y description:
 *             { key: 'settings.code', label, type: 'text' | 'number' | 'switch' | 'date', icon, required }
 *  children   sub-catálogo (por ejemplo, los cargos de un área): { ... mismos datos, parentKey }
 *  noDescription  el catálogo no tiene descripción (módulos, submódulos)
 *  nameUpper      false si el nombre va en minúsculas (roles y permisos); por defecto todo pasa a MAYÚSCULAS
 *  noToggle       no se puede desactivar ni activar (roles y permisos)
 *  listIcon       ícono Feather fijo para todas las tarjetas del listado (en lugar de la inicial del nombre; todos los catálogos lo llevan)
 *  nameLabel      etiqueta del nombre si no es "Nombre"
 *  viewAction     { perms: [...], label? } agrega el botón "Visualizar" (ruta <lista>/<id>/view)
 *  settingsAction  { perm, label?, global? }: botón de configuración. Por registro (bancos: /banks/settings) aparece en la hoja de
 *                  acciones; con `global` (colecciones) es un botón junto al buscador. La pantalla vive en app/(app)/<lista>/settings.js
 *  permissionsAction  agrega "Gestionar permisos" (ruta <lista>/<id>/permissions; permisos <perm>authorization.assign|remove)
 *                  En `settingsAction`, `params: ['iso2']` pasa además esos datos del registro a la pantalla de configuración
 *  `listFlag: 'iso2'` dibuja en el círculo de la tarjeta la bandera del país que da ese campo (utils/countryFlag.js)
 *  Solo lectura (países): `noCreate` sin botón "+", `noEdit` sin "Editar" (el
 *  catálogo no se desactiva). `sorts` reemplaza las columnas del menú de orden, `initialSort` el orden inicial
 *  ({ column, dir }) y `searchPlaceholder` el texto del buscador.
 *  En `fields`, `format: (valor) => texto` cambia cómo se muestra el dato en la tarjeta (indicativo con "+")
 *
 * Tipos de campo extra (`fields`): 'text' | 'number' | 'switch' | 'date' | 'select' | 'icon'
 *  - text: `upper: true` pasa a mayúsculas · `placeholder`
 *  - select: `options: { url, listKey, label, value, flatten }` (ver hooks/useOptions.js) y `valuePath` si al editar el
 *    valor viene de otra ruta (permissions → 'roles.0.id'); `listPath` muestra otro dato en la tarjeta ('role.name')
 *  - text: `slash: true` muestra la "/" fija al inicio y la guarda sin que haya que escribirla (urls de submódulos)
 *  - icon: nombre de ícono Font Awesome 5 del menú (FaTags…)
 *  - `list: false` oculta el campo en la tarjeta del listado
 */
const CODE = { key: 'settings.code', label: 'Código', type: 'number', icon: 'hash', required: true }
// El código de una talla es su identidad (se muestra en reportes y movimientos): único, sin espacios, en mayúsculas.
// Admite números y letras (04, XXS, U), por eso es de texto y no numérico.
const SIZE_CODE = { key: 'settings.code', label: 'Código', type: 'text', upper: true, icon: 'hash', required: true, placeholder: '04, XXS, U' }
const FINISHED = { key: 'settings.finished_product', label: 'Producto terminado', type: 'switch', icon: 'check-square' }

export const CATALOGS = {
  areas: {
    base: '/organizational_structure/areas',
    listKey: 'areas',
    itemKey: 'area',
    perm: 'organizational_structure.areas.',
    title: 'Áreas',
    singular: 'Área',
    gender: 'f',
    listIcon: 'layers',
    children: {
      base: '/organizational_structure/areas/positions',
      listKey: 'positions',
      itemKey: 'position',
      perm: 'organizational_structure.areas.positions.',
      title: 'Cargos',
      singular: 'Cargo',
      gender: 'm',
      listIcon: 'briefcase',
      parentKey: 'area_id',
      label: 'Gestionar Cargos',
      // Botón "Gestionar permisos" del cargo (pantalla modules/positions/PositionPermissions.js)
      permissionsAction: true,
    },
  },
  genders: {
    base: '/genders',
    listKey: 'genders',
    itemKey: 'gender',
    perm: 'genders.',
    title: 'Géneros',
    singular: 'Género',
    gender: 'm',
    listIcon: 'users',
  },
  blood_types: {
    base: '/typification/blood_types',
    listKey: 'blood_types',
    itemKey: 'blood_type',
    perm: 'blood_types.',
    title: 'Tipos de Sangre',
    singular: 'Tipo de Sangre',
    gender: 'm',
    listIcon: 'droplet',
  },
  risk_managers: {
    nameMax: 100,
    base: '/risk_managers',
    listKey: 'risk_managers',
    itemKey: 'risk_manager',
    perm: 'risk_managers.',
    title: 'Administradoras de Riesgos',
    singular: 'Administradora de Riesgos',
    gender: 'f',
    listIcon: 'alert-triangle',
  },
  health_entities: {
    nameMax: 100,
    base: '/health_entities',
    listKey: 'health_entities',
    itemKey: 'health_entity',
    perm: 'health_entities.',
    title: 'Entidades de Salud',
    singular: 'Entidad de Salud',
    gender: 'f',
    listIcon: 'heart',
  },
  compensation_funds: {
    nameMax: 100,
    base: '/compensation_funds',
    listKey: 'compensation_funds',
    itemKey: 'compensation_fund',
    perm: 'compensation_funds.',
    title: 'Cajas de Compensación',
    singular: 'Caja de Compensación',
    gender: 'f',
    listIcon: 'gift',
  },
  pension_funds: {
    nameMax: 100,
    base: '/pension_funds',
    listKey: 'pension_funds',
    itemKey: 'pension_fund',
    perm: 'pension_funds.',
    title: 'Fondos de Pensión',
    singular: 'Fondo de Pensión',
    gender: 'm',
    listIcon: 'umbrella',
  },
  groups: {
    base: '/classification/groups',
    listKey: 'groups',
    itemKey: 'group',
    perm: 'classification.groups.',
    title: 'Grupos',
    singular: 'Grupo',
    gender: 'm',
    listIcon: 'folder',
  },
  subgroups: {
    base: '/classification/subgroups',
    listKey: 'subgroups',
    itemKey: 'subgroup',
    perm: 'classification.subgroups.',
    title: 'Subgrupos',
    singular: 'Subgrupo',
    gender: 'm',
    listIcon: 'git-branch',
  },
  pieces: {
    base: '/pieces',
    listKey: 'pieces',
    itemKey: 'piece',
    perm: 'pieces.',
    title: 'Piezas',
    singular: 'Pieza',
    gender: 'f',
    listIcon: 'scissors',
  },
  categories: {
    base: '/categorization/categories',
    listKey: 'categories',
    itemKey: 'category',
    perm: 'categorization.categories.',
    title: 'Categorías',
    singular: 'Categoría',
    gender: 'f',
    listIcon: 'tag',
    children: {
      base: '/categorization/categories/subcategories',
      listKey: 'subcategories',
      itemKey: 'subcategory',
      perm: 'categorization.categories.subcategories.',
      title: 'Subcategorías',
      singular: 'Subcategoría',
      gender: 'f',
      listIcon: 'tag',
      parentKey: 'category_id',
      label: 'Gestionar Subcategorías',
    },
  },
  garment_types: {
    base: '/typification/garment_types',
    listKey: 'garment_types',
    itemKey: 'garment_type',
    perm: 'garment_types.',
    title: 'Tipos de Prenda',
    singular: 'Tipo de Prenda',
    gender: 'm',
    listIcon: 'shopping-bag',
    fields: [CODE],
  },
  boot_types: {
    base: '/typification/boot_types',
    listKey: 'boot_types',
    itemKey: 'boot_type',
    perm: 'boot_types.',
    title: 'Tipos de Bota',
    singular: 'Tipo de Bota',
    gender: 'm',
    listIcon: 'arrow-down-circle',
    fields: [CODE],
  },
  back_types: {
    base: '/typification/back_types',
    listKey: 'back_types',
    itemKey: 'back_type',
    perm: 'back_types.',
    title: 'Tipos de Trasero',
    singular: 'Tipo de Trasero',
    gender: 'm',
    listIcon: 'square',
    fields: [CODE],
  },
  waistband_types: {
    base: '/typification/waistband_types',
    listKey: 'waistband_types',
    itemKey: 'waistband_type',
    perm: 'waistband_types.',
    title: 'Tipos de Pretina',
    singular: 'Tipo de Pretina',
    gender: 'm',
    listIcon: 'minus',
    fields: [CODE],
  },
  yoke_types: {
    base: '/typification/yoke_types',
    listKey: 'yoke_types',
    itemKey: 'yoke_type',
    perm: 'yoke_types.',
    title: 'Tipos de Cotilla',
    singular: 'Tipo de Cotilla',
    gender: 'm',
    listIcon: 'triangle',
    fields: [CODE],
  },
  wash_tones: {
    base: '/wash_tones',
    listKey: 'wash_tones',
    itemKey: 'wash_tone',
    perm: 'wash_tones.',
    title: 'Tonos de Lavado',
    singular: 'Tono de Lavado',
    gender: 'm',
    listIcon: 'sliders',
    fields: [CODE],
  },
  colors: {
    base: '/colors',
    listKey: 'colors',
    itemKey: 'color',
    perm: 'colors.',
    title: 'Colores',
    singular: 'Color',
    gender: 'm',
    listIcon: 'aperture',
    fields: [CODE, FINISHED],
  },
  sizes: {
    base: '/sizes',
    listKey: 'sizes',
    itemKey: 'size',
    perm: 'sizes.',
    title: 'Tallas',
    singular: 'Talla',
    gender: 'f',
    listIcon: 'maximize',
    fields: [SIZE_CODE, FINISHED],
    nameHint: 'T04, T06… (T + número par), XXS a XXL o U. Descripción: Talla 04; código: 04',
    // "Configurar" de la web (sizes/Settings.js): regex y mensaje del nombre, la descripción y el código de las tallas
    settingsAction: { perm: 'sizes.settings', global: true },
  },
  collections: {
    nameMax: 6,
    base: '/collections',
    listKey: 'collections',
    itemKey: 'collection',
    perm: 'collections.',
    title: 'Colecciones',
    singular: 'Colección',
    gender: 'f',
    listIcon: 'archive',
    // Formato (regex y mensaje) del nombre, la descripción y el código de las colecciones
    settingsAction: { perm: 'collections.settings', global: true },
    fields: [
      { ...CODE },
      { key: 'settings.start_date', label: 'Fecha de inicio', type: 'date', required: true },
      { key: 'settings.end_date', label: 'Fecha de fin', type: 'date', required: true, after: 'settings.start_date' },
    ],
    nameHint: 'Formato C12025 (C + número + año)',
  },
  banks: {
    base: '/banks',
    listKey: 'banks',
    itemKey: 'bank',
    perm: 'banks.',
    title: 'Bancos',
    singular: 'Banco',
    gender: 'm',
    listIcon: 'dollar-sign',
    // Tipos de cuenta que maneja el banco y la regla de cada uno
    settingsAction: { perm: 'banks.settings', label: 'Configurar banco' },
  },
  account_types: {
    base: '/typification/account_types',
    listKey: 'account_types',
    itemKey: 'account_type',
    perm: 'account_types.',
    title: 'Tipos de Cuenta',
    singular: 'Tipo de Cuenta',
    gender: 'm',
    listIcon: 'credit-card',
  },
  file_types: {
    base: '/typification/file_types',
    listKey: 'file_types',
    itemKey: 'file_type',
    perm: 'typification.file_types.',
    title: 'Tipos de Archivo',
    singular: 'Tipo de Archivo',
    gender: 'm',
    listIcon: 'file',
    children: {
      base: '/typification/file_types/file_subtypes',
      listKey: 'file_subtypes',
      itemKey: 'file_subtype',
      perm: 'typification.file_types.file_subtypes.',
      title: 'Subtipos de Archivo',
      singular: 'Subtipo de Archivo',
      gender: 'm',
      listIcon: 'file-text',
      parentKey: 'file_type_id',
      label: 'Gestionar Subtipos',
    },
  },
  person_types: {
    base: '/typification/person_types',
    listKey: 'person_types',
    itemKey: 'person_type',
    perm: 'typification.person_types.',
    title: 'Tipos de Persona',
    singular: 'Tipo de Persona',
    gender: 'm',
    listIcon: 'user',
    children: {
      base: '/typification/person_types/document_types',
      listKey: 'document_types',
      itemKey: 'document_type',
      perm: 'typification.person_types.document_types.',
      title: 'Tipos de Documento',
      singular: 'Tipo de Documento',
      gender: 'm',
      listIcon: 'clipboard',
      parentKey: 'person_type_id',
      label: 'Gestionar Tipos de Documento',
      // "Visualizar" abre las reglas de validación del documento (app/(app)/person_types/[id]/children/[childId]/view.js)
      viewAction: { label: 'Reglas de validación', perms: ['typification.person_types.document_types.settings'] },
    },
  },
  stop_types: {
    base: '/typification/stop_types',
    listKey: 'stop_types',
    itemKey: 'stop_type',
    perm: 'stop_types.',
    title: 'Tipos de Parada',
    singular: 'Tipo de Parada',
    gender: 'm',
    listIcon: 'pause-circle',
    fields: [{ key: 'settings.has_defined_time_range', label: 'Rango de tiempo definido', type: 'switch', icon: 'clock' }],
    children: {
      base: '/typification/stop_types/stops',
      listKey: 'stops',
      itemKey: 'stop',
      perm: 'stop_types.stops.',
      title: 'Paradas',
      singular: 'Parada',
      gender: 'f',
      listIcon: 'pause',
      parentKey: 'stop_type_id',
      label: 'Gestionar Paradas',
      // El rango solo se pide si el tipo de parada lo define: src/modules/stopTypes/StopForm.js
      fields: [{ key: 'settings.range_time', label: 'Rango de tiempo (minutos)', type: 'number', icon: 'clock', required: true, hideEmpty: true }],
    },
  },
  typologies: {
    base: '/typification/typologies',
    listKey: 'typologies',
    itemKey: 'typology',
    perm: 'typification.typologies.',
    title: 'Tipologías',
    singular: 'Tipología',
    gender: 'f',
    listIcon: 'list',
    // El formulario propio (modules/typologies/TypologyForm.js) pide además los procesos asociados
    fields: [CODE],
  },
  // Países (countries/List.js de la web): solo listado, sin crear, editar ni desactivar. Cada país tiene las reglas con
  // las que se valida el teléfono de las personas ("Validaciones del teléfono": modules/countries/PhoneValidations.js)
  countries: {
    base: '/locations/countries',
    listKey: 'countries',
    itemKey: 'country',
    perm: 'locations.countries.',
    title: 'Países',
    singular: 'País',
    gender: 'm',
    // El círculo de cada tarjeta muestra la bandera del país (a partir de su código ISO2); sin código, el globo
    listIcon: 'globe',
    listFlag: 'iso2',
    noDescription: true,
    noCreate: true,
    noEdit: true,
    noToggle: true,
    searchPlaceholder: 'Buscar país, código o indicativo...',
    initialSort: { column: 'name', dir: 'asc' },
    sorts: [
      { column: 'name', label: 'País' },
      { column: 'iso2', label: 'Código' },
      { column: 'phone_code', label: 'Indicativo' },
    ],
    settingsAction: { perm: 'locations.countries.settings', label: 'Validaciones del teléfono', params: ['iso2'] },
    fields: [
      { key: 'iso2', label: 'Código', type: 'text' },
      { key: 'phone_code', label: 'Indicativo', type: 'text', format: (value) => (value ? `+${value}` : '—') },
      {
        key: 'settings.validations',
        label: 'Reglas del teléfono',
        type: 'text',
        format: (value) => {
          const active = (value ?? []).filter((rule) => !rule.deleted_at).length
          return active ? String(active) : 'Sin reglas'
        },
      },
    ],
  },
}

export const OPTIONS_ROLES = {
  url: '/authorization/roles/all',
  listKey: 'roles',
  label: (role) => role.title ?? role.name,
}

export const OPTIONS_PERMISSIONS = {
  url: '/authorization/roles/all',
  listKey: 'roles',
  flatten: 'permissions',
  label: (permission) => `${permission.title ?? permission.name} (${permission.name})`,
}

CATALOGS.roles = {
  base: '/authorization/roles',
  listKey: 'roles',
  itemKey: 'role',
  perm: 'authorization.roles.',
  title: 'Roles',
  singular: 'Rol',
  gender: 'm',
  nameUpper: false,
  noToggle: true,
  nameHint: 'Solo minúsculas y guion bajo, por ejemplo: jefe_planta',
  nameMax: 80,
  // Todos los roles llevan el mismo ícono (Feather) en vez de la inicial, como las tarjetas de reportes
  listIcon: 'shield',
  // Botón "Visualizar": muestra en solo lectura los permisos del rol (components/crud/RolePermissionsView.js)
  viewAction: { perms: ['authorization.roles.find', 'authorization.permissions.all'] },
  fields: [{ key: 'title', label: 'Título', type: 'text', icon: 'bookmark', required: true }],
}

CATALOGS.permissions = {
  base: '/authorization/permissions',
  listKey: 'permissions',
  itemKey: 'permission',
  perm: 'authorization.permissions.',
  title: 'Permisos',
  singular: 'Permiso',
  gender: 'm',
  nameUpper: false,
  noToggle: true,
  nameHint: 'Solo minúsculas, punto y guion bajo, por ejemplo: areas.store',
  nameMax: 80,
  // Todos los permisos llevan el mismo ícono (Feather) en vez de la inicial, igual que los roles
  listIcon: 'key',
  fields: [
    { key: 'title', label: 'Título', type: 'text', icon: 'bookmark', required: true },
    {
      key: 'role_id',
      label: 'Rol',
      type: 'select',
      icon: 'shield',
      required: true,
      options: OPTIONS_ROLES,
      valuePath: 'roles.0.id',
      listPath: 'role.title',
    },
  ],
}

CATALOGS.modules = {
  base: '/navegation/modules',
  listKey: 'modules',
  itemKey: 'module',
  perm: 'navegation.modules.',
  title: 'Módulos',
  singular: 'Módulo',
  gender: 'm',
  noDescription: true,
  nameUpper: false,
  nameHint: 'Máximo 18 letras y espacios',
  nameMax: 18,
  fields: [{ key: 'icon', label: 'Ícono', type: 'icon', icon: 'star', required: true }],
  children: {
    base: '/navegation/modules/submodules',
    listKey: 'submodules',
    itemKey: 'submodule',
    perm: 'navegation.modules.submodules.',
    title: 'Submódulos',
    singular: 'Submódulo',
    gender: 'm',
    parentKey: 'module_id',
    nameMax: 18,
    label: 'Gestionar Submódulos',
    requires: ['find', 'store', 'update', 'delete', 'restore'],
    noDescription: true,
    nameUpper: false,
    fields: [
      { key: 'icon', label: 'Ícono', type: 'icon', icon: 'star', required: true },
      { key: 'url', label: 'URL', type: 'text', icon: 'link', required: true, placeholder: 'areas', slash: true },
      {
        key: 'permission_id',
        label: 'Permiso',
        type: 'select',
        icon: 'lock',
        required: true,
        options: OPTIONS_PERMISSIONS,
        listPath: 'permission.title',
      },
    ],
  },
}

/** Lee un valor con ruta 'settings.code' de un objeto. */
export const getPath = (object, path) => path.split('.').reduce((value, key) => value?.[key], object)

/** Escribe un valor con ruta 'settings.code' y devuelve el objeto (lo crea si hace falta). */
export const setPath = (object, path, value) => {
  const keys = path.split('.')
  let target = object
  keys.slice(0, -1).forEach((key) => {
    target[key] = target[key] ?? {}
    target = target[key]
  })
  target[keys[keys.length - 1]] = value
  return object
}

import { plainText } from '../../utils/notificationText'

/**
 * Lógica del módulo Eventos (tipos de notificación), igual que la web (views/pages/notificationTypes): alertas
 * agrupadas por evento, texto de la condición, catálogos de destinatarios y el HTML del mensaje.
 */
export const DEFAULT_COLOR = '#3B82F6'

export const PALETTE = ['#DC2626', '#EA580C', '#D97706', '#16A34A', '#0D9488', '#2563EB', '#4F46E5', '#9333EA', '#DB2777', '#4B5563', '#3B82F6', '#000000']

export const validColor = (color) => /^#[0-9A-Fa-f]{6}$/.test(color ?? '')

export const colorOf = (color) => (validColor(color) ? color : DEFAULT_COLOR)

// ---- Lista -----------------------------------------------------------------------------------------------------

export const triggerOf = (event, alert) => (event?.settings?.triggers ?? []).find((trigger) => trigger.key === alert?.settings?.trigger)

/** "Siempre" o "Campo = Valor y Campo ≠ Valor", como la columna de condiciones de la web. */
export const conditionText = (event, alert) => {
  const conditions = alert?.settings?.conditions ?? []
  if (conditions.length === 0) return 'Siempre'
  const fields = triggerOf(event, alert)?.fields ?? []
  return conditions
    .map((condition) => {
      const field = fields.find((item) => item.key === condition.field)
      const option = field?.options?.find((item) => (item.value ?? item) === condition.value)
      return `${field?.label ?? condition.field} ${condition.operator === '!=' ? '≠' : '='} ${option?.label ?? option ?? condition.value}`
    })
    .join(' y ')
}

/** Eventos con al menos una alerta, cada uno con sus alertas (como `groups` de List.js de la web). */
export const groupAlerts = (data) =>
  (data?.events ?? [])
    .map((event) => ({
      event,
      alerts: (data?.notification_types ?? []).filter((alert) => alert?.settings?.event === event?.settings?.key),
    }))
    .filter((group) => group.alerts.length > 0)

// ---- Variables y mensaje ---------------------------------------------------------------------------------------

/** Todos los campos de las variables ({ key, label, type, formats }), sin importar la pestaña y el grupo. */
export const fieldsOf = (variables = []) => (variables ?? []).flatMap((tab) => (tab?.groups ?? []).flatMap((group) => group?.fields ?? []))

/**
 * Formato por defecto de una variable al insertarla: el primero de su tipo (los números empiezan sin formato). Si el
 * campo limita sus formatos (`field.formats`), el primero de esos: el backend rechaza un formato que el campo no admite.
 */
export const defaultFormat = (field, formats) => {
  if (!field.type || field.type === 'text') return null
  if (field.type === 'number') return ''
  const allowed = (formats?.[field.type] ?? []).filter((option) => !field.formats || field.formats.includes(option.value))
  return allowed[0]?.value ?? field.formats?.[0] ?? null
}

/** Formatos que se pueden elegir para una variable ({ value, label }); los números admiten "Sin formato". */
export const formatOptions = (field, formats) => {
  if (!field.type || field.type === 'text') return []
  const base = field.formats ? (formats?.[field.type] ?? []).filter((option) => field.formats.includes(option.value)) : (formats?.[field.type] ?? [])
  return field.type === 'number' ? [{ value: '', label: 'Sin formato' }, ...base] : base
}

const TOKEN = /\{\{([a-z0-9_]+)\}\}/g

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const decodeHtml = (text) =>
  text
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')

/**
 * Del HTML que guarda el backend al texto que se edita en el celular: cada párrafo es una línea y cada variable queda
 * como {{clave}} (con su formato en `formats`). `rich` avisa si el mensaje trae formato del editor de la web (negrita,
 * listas, colores…), que el celular no conserva al editar el texto.
 */
export const htmlToText = (html) => {
  const source = String(html ?? '')
  const formats = {}
  const withTokens = source.replace(/<span\b[^>]*data-variable="([^"]+)"[^>]*>[\s\S]*?<\/span>/gi, (chip, key) => {
    const format = /data-format="([^"]*)"/i.exec(chip)?.[1]
    if (format !== undefined) formats[key] = decodeHtml(format)
    return `{{${key}}}`
  })
  const rich = /<(strong|b|em|i|u|s|ul|ol|li|h2|h3)\b/i.test(withTokens) || /<(p|span)\b[^>]*style=/i.test(withTokens)
  const text = decodeHtml(
    withTokens
      .replace(/<li[^>]*>/gi, '• ')
      .replace(/<\/(p|li|h2|h3|ul|ol)>|<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { text, formats, rich }
}

/**
 * Del texto del celular al HTML que arma el editor de la web: un <p> por línea y cada {{clave}} como
 * <span data-variable="clave" data-format="…" class="var-chip">Etiqueta</span>. Las claves que no son variables del
 * evento se descartan.
 */
export const textToHtml = (text, fields, formats = {}) => {
  const byKey = Object.fromEntries(fields.map((field) => [field.key, field]))
  const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n')
  while (lines.length && !lines[0].trim()) lines.shift()
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  return lines
    .map((line) => {
      let html = ''
      let last = 0
      for (const match of line.matchAll(TOKEN)) {
        html += escapeHtml(line.slice(last, match.index))
        last = match.index + match[0].length
        const field = byKey[match[1]]
        if (!field) continue
        const format = formats[field.key] ?? defaultFormat(field, null)
        html += `<span data-variable="${field.key}"${format ? ` data-format="${escapeHtml(format)}"` : ''} class="var-chip">${escapeHtml(field.label)}</span>`
      }
      html += escapeHtml(line.slice(last))
      return `<p>${html}</p>`
    })
    .join('')
}

/** Vista previa: el texto con cada variable como [Etiqueta]. */
export const previewMessage = (text, fields) => {
  const byKey = Object.fromEntries(fields.map((field) => [field.key, field.label]))
  return String(text ?? '').replace(TOKEN, (_, key) => (byKey[key] ? `[${byKey[key]}]` : ''))
}

export const messageToPlain = (html) => plainText(html)

// ---- Variables como chips en el campo del mensaje ---------------------------------------------------------------
// En la web cada variable es un chip con su nombre. Un campo de texto del celular no puede dibujar chips en línea, así que se
// muestra «Nombre» en lugar de {{clave}}; al guardar se vuelve a {{clave}} (y de ahí al <span data-variable>). Si dos
// variables comparten nombre, la segunda lleva su clave para poder distinguirlas.
export const chipLabels = (fields) => {
  const byKey = {}
  const keyByLabel = {}
  fields.forEach((field) => {
    const label = keyByLabel[field.label] && keyByLabel[field.label] !== field.key ? `${field.label} (${field.key})` : field.label
    byKey[field.key] = label
    keyByLabel[label] = field.key
  })
  return { byKey, keyByLabel }
}

/** De {{clave}} a «Nombre» para mostrarlo en el campo. */
export const toDisplay = (raw, labels) => String(raw ?? '').replace(TOKEN, (token, key) => (labels.byKey[key] ? `«${labels.byKey[key]}»` : token))

/** De «Nombre» a {{clave}}; un «…» que no corresponde a ninguna variable (por ejemplo, a medio borrar) queda como texto. */
export const toRaw = (display, labels) => String(display ?? '').replace(/«([^»\n]+)»/g, (chip, label) => (labels.keyByLabel[label] ? `{{${labels.keyByLabel[label]}}}` : chip))

/**
 * Borrado atómico de una variable: si al borrar se quita aunque sea una letra de un «Nombre», se quita la variable completa
 * (como el chip de la web). Devuelve { text, cursor } con el texto mostrado ya corregido, o null si el cambio no fue un borrado
 * que toque una variable.
 */
export const deleteWholeChips = (before, after) => {
  if (after.length >= before.length) return null
  let start = 0
  while (start < after.length && before[start] === after[start]) start += 1
  let end = 0
  while (end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end += 1
  // Solo un borrado puro: lo que quedó es lo de antes sin un tramo
  if (before.slice(0, start) + before.slice(before.length - end) !== after) return null
  let from = start
  let to = before.length - end
  let touched = false
  for (const chip of before.matchAll(/«[^»\n]+»/g)) {
    const chipStart = chip.index
    const chipEnd = chip.index + chip[0].length
    if (chipStart < to && chipEnd > from && (chipStart < from || chipEnd > to)) {
      from = Math.min(from, chipStart)
      to = Math.max(to, chipEnd)
      touched = true
    }
  }
  if (!touched) return null
  return { text: before.slice(0, from) + before.slice(to), cursor: from }
}

/** La vista previa en partes: texto normal y chips (las variables), para dibujarlas como etiquetas. */
export const previewParts = (raw, labels) => {
  const parts = []
  let last = 0
  String(raw ?? '').replace(TOKEN, (token, key, index) => {
    if (index > last) parts.push({ text: raw.slice(last, index) })
    if (labels.byKey[key]) parts.push({ text: labels.byKey[key], chip: true })
    last = index + token.length
    return token
  })
  if (last < String(raw ?? '').length) parts.push({ text: raw.slice(last) })
  return parts
}

// ---- Destinatarios ---------------------------------------------------------------------------------------------

const getPath = (item, path) => path.split('.').reduce((value, segment) => value?.[segment], item)

const labelOf = (item, option) => (Array.isArray(option) ? option.map((path) => getPath(item, path)).filter(Boolean).join(' ') : getPath(item, option))

const listOf = (body) => {
  const list = Array.isArray(body?.data) ? body.data : Object.values(body?.data ?? {}).find(Array.isArray)
  return Array.isArray(list) ? list : []
}

/** Tipos de destinatario que se pueden elegir desde el celular, en el orden de la web. */
export const RECIPIENT_KEYS = ['permission', 'position', 'user', 'process']

export const RECIPIENT_TITLES = { permission: 'Roles', position: 'Áreas', user: 'Usuarios', process: 'Procesos' }

const TAGS = { process: 'Proceso', subprocess: 'Subproceso', operation: 'Operación' }

// Modelos del backend por etiqueta (getModelTypesFromNotifications), por si `model_types` no trajera los ocultos
const MODELS = { process: 'App\\Models\\Process', subprocess: 'App\\Models\\Subprocess', operation: 'App\\Models\\Operation' }

/**
 * Opciones de un tipo de destinatario para MultiSelectField ({ value, label, group }). Roles y áreas se agrupan por su
 * rol o área (los hijos son los permisos y cargos); los procesos, por proceso con sus subprocesos y operaciones, que
 * llevan el prefijo "process:", "subprocess:" u "operation:" para saber qué modelo es cada uno.
 */
export const loadRecipientOptions = async (service, modelTypes, key) => {
  const type = modelTypes[key]
  if (!type?.url) return []
  const list = listOf(await service.catalog(type.url))

  if (type.children) {
    return list.flatMap((process) => {
      const seen = new Set()
      const options = [{ value: `process:${process.id}`, label: `${TAGS.process} completo · ${process.name}`, group: process.name }]
      ;(process.subprocesses ?? []).forEach((subprocess) => {
        options.push({ value: `subprocess:${subprocess.id}`, label: `${TAGS.subprocess} · ${subprocess.name}`, group: process.name })
        ;(subprocess.operations ?? []).forEach((operation) => {
          if (seen.has(operation.id)) return
          seen.add(operation.id)
          options.push({ value: `operation:${operation.id}`, label: `${TAGS.operation} · ${operation.name}`, group: process.name })
        })
      })
      return options
    })
  }

  if (type.group) {
    return list
      .filter((item) => item[type.group]?.length > 0)
      .flatMap((item) =>
        item[type.group].map((child) => ({
          value: child[type.value ?? 'id'],
          label: child.title ?? child.name,
          group: labelOf(item, type.option),
        })),
      )
  }

  return list.map((item) => ({ value: item[type.value ?? 'id'], label: labelOf(item, type.option) }))
}

/** Fila de la lista (`recipients` de find) a la clave del selector: los subprocesos y operaciones van en "process". */
const rowKeyOf = (key) => (key === 'subprocess' || key === 'operation' ? 'process' : key)

/** Lo ya guardado de una alerta (`recipients` de find, por tipo) como selección { clave: [valores] }. */
export const savedSelection = (recipients = {}) => {
  const saved = {}
  Object.entries(recipients)
    .filter(([, items]) => Array.isArray(items) && items.length)
    .forEach(([key, items]) => {
      const rowKey = rowKeyOf(key)
      const values = items.map((item) => (rowKey === 'process' ? `${key}:${item.id}` : item.id))
      saved[rowKey] = [...(saved[rowKey] ?? []), ...values]
    })
  return saved
}

/**
 * `settings.recipients` para el backend: una entrada por modelo ({ model_type, model_ids, by_process }). Los procesos,
 * subprocesos y operaciones van cada uno con su propio modelo (App\Models\Process, Subprocess y Operation, que el
 * backend acepta en `model_type` y resuelve por separado en NotificationService::recipients); la web los manda todos
 * como Proceso, con lo que un id de subproceso se guardaría como proceso.
 */
export const recipientsPayload = (selected, modelTypes, byProcessOf = {}) => {
  const entries = []
  const push = (model, values) => {
    const ids = [...new Set(values.map(Number).filter((id) => Number.isInteger(id) && id > 0))]
    if (model && ids.length) entries.push({ model_type: model, model_ids: ids, by_process: byProcessOf[model] ?? false })
  }
  Object.entries(selected ?? {}).forEach(([key, ids]) => {
    if (!ids?.length) return
    if (key === 'process') {
      const byTag = { process: [], subprocess: [], operation: [] }
      ids.forEach((value) => {
        const [tag, id] = String(value).split(':')
        if (byTag[tag]) byTag[tag].push(id)
      })
      Object.entries(byTag).forEach(([tag, values]) => push(modelTypes[tag]?.model ?? MODELS[tag], values))
      return
    }
    push(modelTypes[key]?.model, ids)
  })
  return entries
}

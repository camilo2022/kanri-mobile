/**
 * Líneas de proceso (utils/processLines.js de la web): arma el árbol Proceso → Subproceso → Operación con sus flechas
 * ("siguientes") a partir de GET /workflow/processes/all (que trae subprocesses, operations, after_*) y los tonos de
 * lavado. La web lo dibuja en un lienzo; en el celular se muestra como pasos en orden (ver ProcessLinesScreen).
 */
const badgeOf = (settings) =>
  settings?.only_after_previous
    ? { badge: 'Solo si hace el anterior', badgeTone: 'warning' }
    : settings?.in_technical_sheet
      ? { badge: 'Según la ficha', badgeTone: 'info' }
      : { badge: 'Siempre', badgeTone: 'success' }

// Condición de un siguiente subproceso: tonos (solo / menos) y "regresa"
const conditionOf = (subprocess, nextId, toneName) => {
  const condition = subprocess.settings?.next_conditions?.[nextId]
  const tones = (condition?.wash_tone_ids ?? []).map((id) => toneName[id] ?? id)
  const label = [condition?.returns && 'Regresa', tones.length > 0 && `${condition?.except ? 'Menos' : 'Solo'} ${tones.join(', ')}`].filter(Boolean).join(' · ')
  return { label: label || null, secondary: tones.length > 0 && !condition?.except, back: !!condition?.returns }
}

// Una operación "abre línea" cuando su siguiente es un subproceso del mismo proceso
const opensLine = (operation, subprocessIds) => (operation.after_subprocesses ?? []).some((next) => subprocessIds.includes(next.id))

const subprocessNode = (subprocess, subprocessIds) => {
  const operations = subprocess.operations ?? []
  const own = operations.filter((operation) => !opensLine(operation, subprocessIds))
  const ownIds = own.map((operation) => operation.id)
  return {
    key: `subprocess-${subprocess.id}`,
    kind: 'subprocess',
    title: subprocess.name,
    color: subprocess.settings?.color,
    ...badgeOf(subprocess.settings),
    children: operations.map((operation) => ({
      key: `operation-${operation.id}`,
      kind: 'operation',
      title: operation.name,
      color: operation.settings?.color,
      detached: opensLine(operation, subprocessIds),
    })),
    edges:
      subprocess.settings?.operation_flow === 'sequence'
        ? own.flatMap((operation) =>
            (operation.after_operations ?? [])
              .filter((next) => ownIds.includes(next.id))
              .map((next) => ({ from: `operation-${operation.id}`, to: `operation-${next.id}`, label: null })),
          )
        : [],
  }
}

const processNode = (process, toneName, collapsed) => {
  const subprocesses = process.subprocesses ?? []
  const subprocessIds = subprocesses.map((subprocess) => subprocess.id)
  const base = {
    key: `process-${process.id}`,
    id: process.id,
    kind: 'process',
    title: process.name,
    color: process.settings?.color,
    collapsible: subprocesses.length > 0,
    collapsed: collapsed.includes(process.id),
  }
  if (!subprocesses.length || base.collapsed) return { ...base, children: [], edges: [] }
  const inSequence = process.settings?.subprocess_flow === 'sequence'
  return {
    ...base,
    children: subprocesses.map((subprocess) => subprocessNode(subprocess, subprocessIds)),
    edges: inSequence
      ? subprocesses.flatMap((subprocess) => [
          ...(subprocess.operations ?? []).flatMap((operation) =>
            (operation.after_subprocesses ?? [])
              .filter((next) => subprocessIds.includes(next.id))
              .map((next) => ({
                from: `subprocess-${subprocess.id}`,
                fromLeaf: `operation-${operation.id}`,
                fromTitle: operation.name,
                to: `subprocess-${next.id}`,
                label: 'Inicio de línea',
                back: true,
                start: true,
              })),
          ),
          ...(subprocess.after_subprocesses ?? [])
            .filter((next) => subprocessIds.includes(next.id))
            .map((next) => ({ from: `subprocess-${subprocess.id}`, to: `subprocess-${next.id}`, ...conditionOf(subprocess, next.id, toneName) })),
        ])
      : [],
  }
}

/**
 * @param {Array} processes - Procesos con subprocesses/operations
 * @param {Array} tones - Tonos de lavado ({ id, name })
 * @param {number|null} processId - Si viene, solo ese proceso; si no, los procesos conectados entre sí
 * @param {Array} collapsed - ids de procesos contraídos
 */
export const buildProcessLines = (processes, tones, processId = null, collapsed = []) => {
  const toneName = Object.fromEntries(tones.map((tone) => [tone.id, tone.name]))
  const allIds = processes.map((process) => process.id)
  const nextOf = (process) => (process.after_processes ?? []).filter((next) => allIds.includes(next.id))
  const connected = new Set(
    processes.flatMap((process) => {
      const next = nextOf(process).map((item) => item.id)
      return next.length ? [process.id, ...next] : []
    }),
  )
  const list = processId ? processes.filter((process) => String(process.id) === String(processId)) : processes.filter((process) => connected.has(process.id))
  const ids = list.map((process) => process.id)
  return {
    key: 'root',
    kind: 'root',
    children: list.map((process) => processNode(process, toneName, collapsed)),
    edges: list.flatMap((process) =>
      nextOf(process)
        .filter((next) => ids.includes(next.id))
        .map((next) => ({ from: `process-${process.id}`, to: `process-${next.id}`, label: null })),
    ),
  }
}

/**
 * Ordena los hijos de un nodo según sus flechas (sin las de regreso) para leerlos como pasos: primero los que no
 * reciben flechas, luego sus siguientes. Los que no están encadenados quedan al final en su orden original.
 */
export const orderByFlow = (children, edges) => {
  const forward = edges.filter((edge) => !edge.back)
  const incoming = Object.fromEntries(children.map((child) => [child.key, 0]))
  forward.forEach((edge) => {
    if (edge.to in incoming) incoming[edge.to] += 1
  })
  const queue = children.filter((child) => !incoming[child.key])
  const done = new Set()
  const ordered = []
  while (queue.length) {
    const node = queue.shift()
    if (done.has(node.key)) continue
    done.add(node.key)
    ordered.push(node)
    forward
      .filter((edge) => edge.from === node.key)
      .forEach((edge) => {
        incoming[edge.to] -= 1
        const target = children.find((child) => child.key === edge.to)
        if (target && incoming[edge.to] <= 0) queue.push(target)
      })
  }
  return [...ordered, ...children.filter((child) => !done.has(child.key))]
}

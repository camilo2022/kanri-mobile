import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import Svg, { Circle, Path } from 'react-native-svg'
import Spinner from '../../components/Spinner'
import EmptyState from '../../components/EmptyState'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import { open } from '../../navigation/params'
import { processesService, washTonesService } from '../../services/processes.service'
import { buildProcessLines, orderByFlow } from './processLines'

/**
 * Líneas de proceso (views/pages/processes/Graph.js y components/ProcessGraph.js de la web). La web dibuja cada proceso
 * como una cajita con flechas hacia los que le siguen. En el celular se hace igual pero de arriba hacia abajo: los
 * pasos se reparten en niveles (los que no dependen de nadie arriba; cada flecha baja al siguiente nivel) y las flechas
 * se dibujan de verdad entre las cajitas, de modo que se ve a cuáles puede ir cada uno (Corte → Alistamiento o Satélite,
 * Satélite → Pretintorería…).
 *
 * Sin `processId` muestra los procesos conectados entre sí (tocar uno abre sus subprocesos); con `processId`, los
 * subprocesos de ese proceso con sus operaciones, en cajitas de ancho fijo; si el gráfico es más ancho que la pantalla se
 * desplaza hacia los lados. Dentro de cada subproceso las operaciones van en el orden de su flujo y, si una depende de
 * otra (Relojera después de Parche), se dibuja la flecha entre ellas (ver OperationFlow). El gráfico va dentro de una
 * tarjeta blanca, como la leyenda. Los tipos de flecha son los de la web: sigue (azul), solo/menos tonos (morada
 * punteada), regresa (rosada punteada) e inicio de línea (turquesa de puntos), con su etiqueta sobre la flecha.
 */
const GAP = 46 // separación vertical entre niveles (por ahí pasan las flechas)
const STACK_GAP = 12 // separación entre pasos sueltos (sin flechas) que se apilan uno debajo del otro
const CARD_WIDTH = 200 // ancho fijo de las cajitas al ver los subprocesos de un proceso (el gráfico se desplaza si no cabe)
const SLOT_PAD = 6 // margen lateral de cada cajita en la línea general
const SLOT_PAD_FIXED = 28 // margen lateral de cada cajita de ancho fijo (separa los carriles)
const OP_GAP = 6 // separación entre las operaciones de un subproceso (por ahí sale la flecha hacia el riel)

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 60 + NAV_SPACE, gap: 14 },
  subtitle: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.infoSoft, borderRadius: radius.input, padding: 12 },
  subtitleText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  graph: { paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  slot: { paddingHorizontal: 6 },
  node: { backgroundColor: t.surface, borderRadius: radius.card, padding: 12, gap: 6, borderWidth: 1.5, ...cardShadow },
  nodeHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  title: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  opText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.gray700 },
  ops: { gap: OP_GAP }, // lista de operaciones de un subproceso (a su izquierda va el riel de las flechas)
  op: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // La operación que abre la línea se ve como una cajita propia (de ahí sale la flecha de inicio de línea)
  opOpens: { backgroundColor: '#f0fdfa', borderWidth: 1.5, borderColor: '#14b8a6', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  opOpensText: { color: '#0f766e', fontFamily: font.interBold },
  next: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  nextText: { flex: 1, fontFamily: font.inter, fontSize: 11, color: t.textMuted },
  nextBack: { color: t.warning },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 10, ...cardShadow },
  legendTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis, marginBottom: 6 },
  legendRow: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.textMuted, lineHeight: 18 },
  legendSection: { fontFamily: font.montserratBold, fontSize: 12, color: t.textEmphasis, marginTop: 4 },
  legendLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  edgeLabel: { fontFamily: font.inter, fontSize: 10, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

/**
 * Marca como "regreso" las flechas que cierran un ciclo (como backEdges de la web): sin esto, dos pasos que se apuntan
 * entre sí nunca encuentran su nivel y el gráfico se rompe. Las flechas con condición de tonos (secundarias) se
 * respetan al final, igual que en la web. Devuelve las flechas con `back: true` en las que cierran ciclo.
 */
const markCycles = (nodes, edges) => {
  const back = new Set(edges.filter((edge) => edge.back))
  const state = {}
  const ordered = edges.filter((edge) => !edge.back).sort((a, b) => Number(!!a.secondary) - Number(!!b.secondary))
  const visit = (key) => {
    state[key] = 'open'
    ordered
      .filter((edge) => edge.from === key)
      .forEach((edge) => {
        if (state[edge.to] === 'open') back.add(edge)
        else if (!state[edge.to]) visit(edge.to)
      })
    state[key] = 'done'
  }
  const targets = new Set(edges.map((edge) => edge.to))
  ;[...nodes.filter((node) => !targets.has(node.key)), ...nodes].forEach((node) => {
    if (!state[node.key]) visit(node.key)
  })
  return edges.map((edge) => (back.has(edge) && !edge.back ? { ...edge, back: true } : edge))
}

/**
 * Reparte los pasos en niveles (de arriba abajo) y en carriles (de izquierda a derecha):
 * - nivel = camino más largo desde un paso sin entradas (las flechas de regreso no cuentan);
 * - carril: si un paso se divide en varios, sus hijos se abren a los lados de él; si varios pasos confluyen en uno,
 *   este queda en el medio de ellos. Así cada camino conserva su carril y una flecha larga (Satélite → Pretintorería)
 *   baja por su propio carril en vez de pasar detrás de las cajitas del otro camino.
 * Devuelve las filas (una por nivel, ordenadas por carril), la posición de cada paso en carriles y cuántos caben de ancho.
 */
const layoutOf = (nodes, edges) => {
  const keys = nodes.map((node) => node.key)
  const forward = edges.filter((edge) => !edge.back && keys.includes(edge.from) && keys.includes(edge.to) && edge.from !== edge.to)
  const parentsOf = Object.fromEntries(keys.map((key) => [key, [...new Set(forward.filter((edge) => edge.to === key).map((edge) => edge.from))]]))
  const childrenOf = Object.fromEntries(keys.map((key) => [key, [...new Set(forward.filter((edge) => edge.from === key).map((edge) => edge.to))]]))
  const level = Object.fromEntries(keys.map((key) => [key, 0]))
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false
    forward.forEach((edge) => {
      if (level[edge.to] < level[edge.from] + 1) {
        level[edge.to] = level[edge.from] + 1
        changed = true
      }
    })
    if (!changed) break
  }
  // Los pasos sin ninguna flecha (en paralelo) no se reparten a lo ancho: se apilan uno debajo del otro
  const isolated = keys.filter((key) => !parentsOf[key].length && !childrenOf[key].length)
  const base = isolated.length < keys.length ? Math.max(...keys.filter((key) => !isolated.includes(key)).map((key) => level[key])) + 1 : 0
  isolated.forEach((key, position) => {
    level[key] = base + position
  })
  const max = Math.max(0, ...Object.values(level))
  const lane = {}
  const rows = []
  let roots = 0
  for (let index = 0; index <= max; index++) {
    const row = nodes.filter((node) => level[node.key] === index)
    row.forEach((node) => {
      const parents = parentsOf[node.key]
      if (!parents.length) {
        lane[node.key] = isolated.includes(node.key) ? 0 : roots++
      } else if (parents.length === 1) {
        const siblings = childrenOf[parents[0]]
        lane[node.key] = (lane[parents[0]] ?? 0) + (siblings.indexOf(node.key) - (siblings.length - 1) / 2)
      } else {
        lane[node.key] = parents.reduce((sum, parent) => sum + (lane[parent] ?? 0), 0) / parents.length
      }
    })
    row.sort((x, y) => lane[x.key] - lane[y.key])
    // Dos pasos del mismo nivel no pueden ocupar el mismo carril
    row.forEach((node, position) => {
      if (position > 0 && lane[node.key] < lane[row[position - 1].key] + 1) lane[node.key] = lane[row[position - 1].key] + 1
    })
    if (row.length) rows.push(row)
  }
  const min = Math.min(...Object.values(lane))
  keys.forEach((key) => {
    lane[key] -= min
  })
  return { rows, lane, isolated, span: Math.max(1, ...Object.values(lane).map((value) => value + 1)) }
}

// Flecha del borde inferior de una cajita al borde superior de otra, con su punta. Si baja varios niveles, primero va
// recta por su carril y recién en el último tramo se acerca a su destino (así no roza las cajitas del medio).
const arrowPath = (from, to) => {
  const far = to.y - from.y > GAP * 2
  const turn = far ? to.y - GAP * 0.8 : from.y
  const bend = Math.max(14, (to.y - turn) / 2)
  return {
    line: far
      ? `M ${from.x} ${from.y} L ${from.x} ${turn} C ${from.x} ${turn + bend}, ${to.x} ${to.y - bend}, ${to.x} ${to.y}`
      : `M ${from.x} ${from.y} C ${from.x} ${from.y + bend}, ${to.x} ${to.y - bend}, ${to.x} ${to.y}`,
    head: `M ${to.x - 5} ${to.y - 8} L ${to.x} ${to.y} L ${to.x + 5} ${to.y - 8}`,
  }
}

// Tipos de flecha, con los mismos colores y trazos de la web (.graph-edge-* de style.scss)
const EDGE_STYLE = {
  normal: { color: '#60a5d8', dash: undefined, width: 2 },
  conditional: { color: '#8b5cf6', dash: '7 5', width: 2 },
  back: { color: '#ec4899', dash: '7 5', width: 2 },
  start: { color: '#14b8a6', dash: '1 6', width: 3 },
}
// Etiqueta sobre la flecha (.graph-edge-label de la web): morada; la de inicio de línea, turquesa
const LABEL_STYLE = {
  conditional: { bg: '#f5f3ff', fg: '#6d28d9', border: '#ddd6fe' },
  back: { bg: '#fdf2f8', fg: '#be185d', border: '#fbcfe8' },
  start: { bg: '#ccfbf1', fg: '#0f766e', border: '#5eead4' },
}
const edgeTone = (edge) => (edge.start ? 'start' : edge.back ? 'back' : edge.label ? 'conditional' : 'normal')

// Camino de segmentos rectos con las esquinas redondeadas (como el smooth de la web)
const roundPath = (points) => {
  const list = points.filter((point, index) => index === 0 || point.x !== points[index - 1].x || point.y !== points[index - 1].y)
  const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
  const toward = (from, to, amount) => {
    const length = distance(from, to) || 1
    return { x: from.x + ((to.x - from.x) / length) * amount, y: from.y + ((to.y - from.y) / length) * amount }
  }
  const corners = list.slice(1, -1).map((point, index) => {
    const before = list[index]
    const after = list[index + 2]
    const radius = Math.min(10, distance(before, point) / 2, distance(point, after) / 2)
    const a = toward(point, before, radius)
    const b = toward(point, after, radius)
    return `L ${a.x} ${a.y} Q ${point.x} ${point.y} ${b.x} ${b.y}`
  })
  const last = list[list.length - 1]
  return `M ${list[0].x} ${list[0].y} ${corners.join(' ')} L ${last.x} ${last.y}`
}

const FlowGraph = ({ nodes, edges: rawEdges, renderNode, cardWidth }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const edges = useMemo(() => markCycles(nodes, rawEdges), [nodes, rawEdges])
  const { rows, lane, isolated, span } = useMemo(() => layoutOf(nodes, edges), [nodes, edges])
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [viewWidth, setViewWidth] = useState(0)
  const [rowPos, setRowPos] = useState({})
  const [boxes, setBoxes] = useState({})
  const [opBoxes, setOpBoxes] = useState({}) // posición de cada operación dentro de su cajita (de dónde sale una flecha de inicio de línea)
  // Lo llama OperationFlow con el alto y la posición de cada operación relativos a la cajita del subproceso
  const measureOp = useCallback((key, box) => {
    setOpBoxes((current) => (current[key]?.y === box.y && current[key]?.height === box.height ? current : { ...current, [key]: box }))
  }, [])

  // Con ancho fijo cada carril mide lo que la cajita más su margen y el gráfico se puede mover hacia los lados
  const fixed = !!cardWidth
  const pad = fixed ? SLOT_PAD_FIXED : SLOT_PAD
  const unit = fixed ? cardWidth + pad * 2 : 0
  const keys = nodes.map((node) => node.key)
  const sideEdges = edges.filter((edge) => (edge.back || edge.start) && keys.includes(edge.from) && keys.includes(edge.to))
  const contentWidth = fixed ? span * unit + (sideEdges.length ? 90 : 0) : 0
  const canvasWidth = fixed ? Math.max(viewWidth, contentWidth) : undefined
  const offset = fixed ? Math.max(0, (viewWidth - contentWidth) / 2) : 0

  // Posición de cada cajita (la tarjeta, sin su margen) dentro del lienzo = posición de su fila + su posición en la fila
  // En el ancho fijo la posición horizontal sale de la cuenta (carril × ancho), no de la medición, para que las flechas
  // siempre queden exactamente donde están las cajitas; solo el alto y la fila se miden.
  const num = (value) => (Number.isFinite(value) ? value : 0)
  const place = (key) => {
    const box = boxes[key]
    const row = rowPos[box?.row]
    if (!box || !row) return null
    if (fixed) return { x: offset + num(lane[key]) * unit + pad, y: num(row.y) + num(box.y), width: cardWidth, height: num(box.height) }
    return { x: num(row.x) + num(box.x) + pad, y: num(row.y) + num(box.y), width: num(box.width) - pad * 2, height: num(box.height) }
  }
  const centerOf = (key) => {
    const box = place(key)
    return box ? box.x + box.width / 2 : 0
  }

  const forward = edges.filter((edge) => !edge.back && !edge.start && edge.from !== edge.to && keys.includes(edge.from) && keys.includes(edge.to))
  const routes = []

  // Cajitas ya medidas: las flechas de ancho fijo se trazan por los pasillos entre carriles, nunca por detrás de ellas
  const cards = keys.map((key) => ({ key, ...place(key) })).filter((card) => card.width)
  const blocked = (x, from, to, ignore) =>
    cards.some((card) => !ignore.includes(card.key) && x + 5 > card.x && x - 5 < card.x + card.width && Math.max(from, to) > card.y && Math.min(from, to) < card.y + card.height)
  const gutters = fixed ? Array.from({ length: Math.ceil(span) + 1 }, (_, k) => offset + k * unit) : []
  const used = {} // cuántas flechas ya pasan por cada pasillo (se reparten dentro de él)
  const gutterFor = (from, to, ignore, near) => {
    const free = gutters.filter((g) => !blocked(g, from, to, ignore)).sort((a, b) => Math.abs(a - near) - Math.abs(b - near))
    const g = free[0] ?? Math.max(...gutters)
    const count = used[g] ?? 0
    used[g] = count + 1
    return g - pad / 2 + count * 8 + 4
  }
  const rowOf = (key) => boxes[key]?.row

  forward.forEach((edge) => {
    const source = place(edge.from)
    const target = place(edge.to)
    if (!source || !target || target.y <= source.y) return
    // Las flechas que salen de (o llegan a) una misma cajita se reparten a lo ancho, en el orden de izquierda a derecha de
    // la cajita del otro extremo, para que no se crucen entre sí
    const outgoing = forward.filter((item) => item.from === edge.from).sort((x, y) => centerOf(x.to) - centerOf(y.to))
    const incoming = forward.filter((item) => item.to === edge.to).sort((x, y) => centerOf(x.from) - centerOf(y.from))
    const spread = (list, item) => (list.indexOf(item) - (list.length - 1) / 2) * 26
    const from = { x: source.x + source.width / 2 + spread(outgoing, edge), y: source.y + source.height }
    const to = { x: target.x + target.width / 2 + spread(incoming, edge), y: target.y }
    const base = { edge, tone: edgeTone(edge), start: from, label: { x: (from.x + to.x) / 2, y: to.y - GAP / 2, align: 'center' } }
    if (fixed && rowOf(edge.to) - rowOf(edge.from) > 1) {
      // Salta niveles: baja por un pasillo libre y solo al final se acerca a su destino
      const gx = gutterFor(from.y, to.y, [edge.from, edge.to], from.x)
      const points = [from, { x: from.x, y: from.y + GAP * 0.4 }, { x: gx, y: from.y + GAP * 0.4 }, { x: gx, y: to.y - GAP * 0.4 }, { x: to.x, y: to.y - GAP * 0.4 }, to]
      routes.push({ ...base, line: roundPath(points), head: `M ${to.x - 5} ${to.y - 8} L ${to.x} ${to.y} L ${to.x + 5} ${to.y - 8}`, label: { x: gx, y: to.y - GAP * 0.4, align: 'center' } })
    } else {
      routes.push({ ...base, ...arrowPath(from, to) })
    }
  })

  const exits = {} // cuántas flechas laterales salen de / entran a cada cajita (se reparten por su costado)
  sideEdges.forEach((edge) => {
    const source = place(edge.from)
    const target = place(edge.to)
    if (!fixed || !source || !target) return
    // Las de inicio de línea salen de la operación que abre la línea (no de todo el subproceso)
    const op = edge.fromLeaf ? opBoxes[edge.fromLeaf] : null
    const sy = op ? source.y + op.y + op.height / 2 : source.y + source.height / 2
    const ty = target.y + target.height / 2
    const below = target.y > source.y
    // Franjas libres entre filas, pegadas a la cajita de origen y a la de destino
    const y1 = Math.max(4, below ? source.y + source.height + 8 : source.y - 8)
    const y2 = Math.max(4, below ? target.y - 8 : target.y + target.height + 8)
    const from = { x: source.x + source.width, y: sy }
    const to = { x: target.x + target.width, y: ty }
    const out = exits[`o${edge.from}`] ?? 0
    const inn = exits[`i${edge.to}`] ?? 0
    exits[`o${edge.from}`] = out + 1
    exits[`i${edge.to}`] = inn + 1
    const ex = from.x + 10 + out * 7 // sale por el costado de su cajita
    const en = to.x + 10 + inn * 7 // y entra por el costado de la otra
    // El tramo largo (vertical) va por un pasillo libre; los horizontales, por las franjas entre filas
    const xv = gutterFor(Math.min(y1, y2), Math.max(y1, y2), [edge.from, edge.to], (ex + en) / 2)
    const points = [from, { x: ex, y: sy }, { x: ex, y: y1 }, { x: xv, y: y1 }, { x: xv, y: y2 }, { x: en, y: y2 }, { x: en, y: ty }, to]
    const width = String(edge.label ?? '').length * 5.5 + 20
    const label =
      Math.abs(xv - ex) >= width
        ? { x: (ex + xv) / 2, y: y1, align: 'center' }
        : Math.abs(xv - en) >= width
          ? { x: (xv + en) / 2, y: y2, align: 'center' }
          : { x: xv + 8, y: (y1 + y2) / 2, align: 'left' }
    routes.push({ edge, tone: edgeTone(edge), start: from, line: roundPath(points), head: `M ${to.x + 8} ${to.y - 5} L ${to.x} ${to.y} L ${to.x + 8} ${to.y + 5}`, label })
  })

  // El área de dibujo de las flechas tiene que cubrir TODO el gráfico (incluidos los pasillos de los costados); si fuera más
  // chica, lo que queda fuera de ella se corta y solo se ven las etiquetas, que no dependen del dibujo.
  const drawWidth = num(Math.max(size.width, canvasWidth ?? 0))
  const drawHeight = num(Math.max(size.height, ...cards.map((card) => card.y + card.height + 40)))
  const canvas = (
    <View style={[styles.graph, fixed && { width: canvasWidth, minWidth: canvasWidth, flexShrink: 0, paddingLeft: offset }]} onLayout={(event) => setSize(event.nativeEvent.layout)}>
      {size.width > 0 ? (
        <Svg width={drawWidth} height={drawHeight} style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible' }} pointerEvents="none">
          {routes.map((route, index) => (
            <Path
              key={`line-${index}`}
              d={route.line}
              stroke={EDGE_STYLE[route.tone].color}
              strokeWidth={EDGE_STYLE[route.tone].width}
              strokeDasharray={EDGE_STYLE[route.tone].dash}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {routes.map((route, index) => (
            <Path key={`head-${index}`} d={route.head} stroke={EDGE_STYLE[route.tone].color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {routes.map((route, index) => (
            <Circle key={`dot-${index}`} cx={route.start.x} cy={route.start.y} r={3.5} fill={theme.surface} stroke={EDGE_STYLE[route.tone].color} strokeWidth={1.5} />
          ))}
        </Svg>
      ) : null}
      {rows.map((row, rowIndex) => (
        <View
          key={rowIndex}
          style={[styles.row, rowIndex < rows.length - 1 && { marginBottom: row.every((node) => isolated.includes(node.key)) && rows[rowIndex + 1].every((node) => isolated.includes(node.key)) ? STACK_GAP : GAP }]}
          onLayout={(event) => {
            const { x, y } = event.nativeEvent.layout
            setRowPos((current) => (current[rowIndex]?.x === x && current[rowIndex]?.y === y ? current : { ...current, [rowIndex]: { x, y } }))
          }}
        >
          {row.map((node, position) => {
            // Cada cajita ocupa un carril y se coloca en el suyo (en porcentaje del ancho de la fila, o en píxeles si es de ancho fijo)
            const previousEnd = position > 0 ? lane[row[position - 1].key] + 1 : 0
            const free = Math.max(0, lane[node.key] - previousEnd)
            const slot = fixed ? { width: unit, marginLeft: free * unit } : { width: `${100 / span}%`, marginLeft: `${free * (100 / span)}%` }
            return (
              <View
                key={node.key}
                style={[styles.slot, { paddingHorizontal: pad }, slot]}
                onLayout={(event) => {
                  const { x, y, width, height } = event.nativeEvent.layout
                  setBoxes((current) => {
                    const old = current[node.key]
                    const same = old && old.x === x && old.y === y && old.width === width && old.height === height && old.row === rowIndex
                    return same ? current : { ...current, [node.key]: { x, y, width, height, row: rowIndex } }
                  })
                }}
              >
                <View style={[styles.node, { borderColor: node.color || theme.border }]}>{renderNode(node, measureOp)}</View>
              </View>
            )
          })}
        </View>
      ))}
      {routes
        .filter((route) => route.edge.label)
        .map((route, index) => {
          const label = LABEL_STYLE[route.tone] ?? LABEL_STYLE.conditional
          const center = route.label.align === 'center'
          return (
            <View key={`label-${index}`} pointerEvents="none" style={center ? { position: 'absolute', left: route.label.x - 100, top: route.label.y - 10, width: 200, alignItems: 'center' } : { position: 'absolute', left: route.label.x, top: route.label.y - 10 }}>
              <Text style={[styles.edgeLabel, { backgroundColor: label.bg, color: label.fg, borderColor: label.border }]} numberOfLines={1}>
                {route.edge.label}
              </Text>
            </View>
          )
        })}
    </View>
  )

  return (
    <View onLayout={(event) => setViewWidth(event.nativeEvent.layout.width)}>
      {fixed ? (
        <ScrollView horizontal showsHorizontalScrollIndicator nestedScrollEnabled>
          {canvas}
        </ScrollView>
      ) : (
        canvas
      )}
    </View>
  )
}

/**
 * Operaciones de un subproceso en el orden de su flujo y con sus dependencias dibujadas (en la web van en columnas con
 * flechas entre las que dependen; aquí, una debajo de otra con un riel a la izquierda): de la operación de la que se
 * depende sale un punto que baja por el riel y entra con una punta de flecha a la que la sigue (Parche → Relojera).
 * Dos flechas que se solapan en el riel van en carriles distintos para que se vea cuál depende de cuál. Las operaciones
 * sin dependencias (y la que abre línea) quedan al final, sin flechas. Avisa a FlowGraph dónde queda cada operación
 * dentro de la cajita del subproceso (de ahí sale la flecha de inicio de línea).
 */
const OperationFlow = ({ operations, edges, measureOp }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [frame, setFrame] = useState({ y: 0, width: 0, height: 0 }) // la lista dentro de la cajita del subproceso
  const [rows, setRows] = useState({}) // cada operación dentro de la lista
  const keys = operations.map((operation) => operation.key)
  const forward = markCycles(operations, edges).filter((edge) => !edge.back && edge.from !== edge.to && keys.includes(edge.from) && keys.includes(edge.to))
  const linked = new Set(forward.flatMap((edge) => [edge.from, edge.to]))
  const ordered = [...orderByFlow(operations.filter((operation) => linked.has(operation.key)), forward), ...operations.filter((operation) => !linked.has(operation.key))]
  const index = Object.fromEntries(ordered.map((operation, position) => [operation.key, position]))

  // Carril del riel de cada flecha: una flecha ocupa el riel desde su operación de origen hasta la de destino; si ese
  // tramo se solapa con el de otra flecha, va un carril más a la izquierda
  const ends = [] // hasta qué operación llega la última flecha de cada carril
  const slotOf = new Map()
  ;[...forward]
    .sort((a, b) => index[a.from] - index[b.from] || index[a.to] - index[b.to])
    .forEach((edge) => {
      const free = ends.findIndex((end) => end <= index[edge.from])
      const slot = free === -1 ? ends.length : free
      ends[slot] = index[edge.to]
      slotOf.set(edge, slot)
    })
  const rail = ends.length ? 12 + ends.length * 6 : 0 // ancho del riel (sangría de la lista); sin flechas no hay riel

  // Las posiciones se avisan relativas a la cajita del subproceso, que es como las usa FlowGraph
  useEffect(() => {
    Object.entries(rows).forEach(([key, row]) => measureOp(key, { y: frame.y + row.y, height: row.height }))
  }, [frame.y, rows, measureOp])

  const routes = forward.flatMap((edge) => {
    const from = rows[edge.from]
    const to = rows[edge.to]
    if (!from || !to || index[edge.to] <= index[edge.from]) return []
    const x = rail - 8 - slotOf.get(edge) * 6
    const start = { x: rail + 6, y: from.y + from.height } // sale por debajo de la operación de origen
    const turn = start.y + OP_GAP / 2
    const end = { x: rail - 2, y: to.y + to.height / 2 } // y entra por el costado izquierdo de la que depende de ella
    return [{ start, line: roundPath([start, { x: start.x, y: turn }, { x, y: turn }, { x, y: end.y }, end]), head: `M ${end.x - 5} ${end.y - 4} L ${end.x} ${end.y} L ${end.x - 5} ${end.y + 4}` }]
  })

  return (
    <View
      style={[styles.ops, { paddingLeft: rail }]}
      onLayout={(event) => {
        const { y, width, height } = event.nativeEvent.layout
        setFrame((current) => (current.y === y && current.width === width && current.height === height ? current : { y, width, height }))
      }}
    >
      {ordered.map((operation) => (
        <View
          key={operation.key}
          style={[styles.op, operation.detached && styles.opOpens]}
          onLayout={(event) => {
            const { y, height } = event.nativeEvent.layout
            setRows((current) => (current[operation.key]?.y === y && current[operation.key]?.height === height ? current : { ...current, [operation.key]: { y, height } }))
          }}
        >
          <Feather name="tool" size={11} color={operation.detached ? '#0f766e' : operation.color || theme.gray500} />
          <Text style={[styles.opText, operation.detached && styles.opOpensText]}>{operation.title}</Text>
        </View>
      ))}
      {routes.length && frame.width > 0 ? (
        <Svg width={frame.width} height={frame.height} style={{ position: 'absolute', top: 0, left: 0 }} pointerEvents="none">
          {routes.map((route, position) => (
            <Path key={`line-${position}`} d={route.line} stroke={EDGE_STYLE.normal.color} strokeWidth={1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {routes.map((route, position) => (
            <Path key={`head-${position}`} d={route.head} stroke={EDGE_STYLE.normal.color} strokeWidth={1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {routes.map((route, position) => (
            <Circle key={`dot-${position}`} cx={route.start.x} cy={route.start.y} r={3} fill={theme.surface} stroke={EDGE_STYLE.normal.color} strokeWidth={1.5} />
          ))}
        </Svg>
      ) : null}
    </View>
  )
}

/** Leyenda de los tipos de flecha, igual a la de la web (ProcessLegend) */
const LEGEND_LINES = [
  { tone: 'normal', text: 'Sigue al siguiente paso' },
  { tone: 'conditional', text: 'Solo con esos tonos («Solo» / «Menos»)' },
  { tone: 'back', text: 'Regresa: vuelve a pasar por ese paso' },
  { tone: 'start', text: 'Inicio de línea: la operación abre ahí' },
]

/**
 * Leyenda de lo que aparece en ESTA pantalla: solo los tipos de flecha y las etiquetas que de verdad se ven (por ejemplo,
 * en un proceso en paralelo no hay flechas y la leyenda no las explica).
 */
const Legend = ({ tones, badges, parallel }) => {
  const styles = useStyles(makeStyles)
  const lines = LEGEND_LINES.filter((line) => tones.has(line.tone))
  const labels = LEGEND_BADGES.filter((item) => badges.has(item.badge))
  if (!lines.length && !labels.length && !parallel) return null
  return (
    <View style={styles.card}>
      <Text style={styles.legendTitle}>¿Qué significa cada cosa?</Text>
      {lines.length ? <Text style={styles.legendSection}>Líneas</Text> : null}
      {lines.map((line) => (
        <View key={line.tone} style={styles.legendLine}>
          <Svg width={40} height={12}>
            <Path d="M 2 6 H 38" stroke={EDGE_STYLE[line.tone].color} strokeWidth={EDGE_STYLE[line.tone].width} strokeDasharray={EDGE_STYLE[line.tone].dash} strokeLinecap="round" fill="none" />
          </Svg>
          <Text style={styles.legendRow}>{line.text}</Text>
        </View>
      ))}
      {labels.length || parallel ? <Text style={styles.legendSection}>Etiquetas</Text> : null}
      {labels.map((item) => (
        <View key={item.badge} style={styles.legendItem}>
          <StatusPill label={item.badge} tone={item.tone} />
          <Text style={styles.legendRow}>{item.text}</Text>
        </View>
      ))}
      {parallel ? (
        <View style={styles.legendItem}>
          <StatusPill label="En paralelo" tone="gray" />
          <Text style={styles.legendRow}>Sin orden entre ellos</Text>
        </View>
      ) : null}
    </View>
  )
}

const LEGEND_BADGES = [
  { badge: 'Según la ficha', tone: 'info', text: 'Solo si la ficha lo trae; si no, se salta' },
  { badge: 'Siempre', tone: 'success', text: 'Todas las referencias pasan' },
  { badge: 'Solo si hace el anterior', tone: 'warning', text: 'Depende del paso anterior' },
]

const ProcessLinesScreen = ({ processId, name }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const router = useRouter()
  const [processes, setProcesses] = useState([])
  const [tones, setTones] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  usePageAction('Líneas de proceso')

  const load = useCallback(async () => {
    try {
      const tonesResponse = await washTonesService.all({ with_trashed: false }).catch(() => null)
      setTones(tonesResponse?.data?.wash_tones ?? [])
      const response = await processesService.all({ with_trashed: false })
      setProcesses(response.data?.processes ?? [])
    } catch (error) {
      setProcesses([])
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo armar la gráfica')
    }
  }, [toast])

  useEffect(() => {
    const run = async () => {
      await load()
      setLoading(false)
    }
    run()
  }, [load])

  const refresh = async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  const tree = useMemo(() => buildProcessLines(processes, tones, processId ?? null, []), [processes, tones, processId])
  // Con `processId` se dibujan los subprocesos de ese proceso; sin él, los procesos conectados
  const scope = processId ? tree.children[0] : tree
  const nodes = scope?.children ?? []
  const edges = scope?.edges ?? []
  // Lo que de verdad se ve en pantalla: tipos de flecha, etiquetas de los subprocesos y pasos en paralelo (sin flechas)
  const keys = nodes.map((node) => node.key)
  const shown = markCycles(nodes, edges).filter((edge) => keys.includes(edge.from) && keys.includes(edge.to))
  // Las flechas entre operaciones dentro de un subproceso son la misma línea azul de "sigue al siguiente paso"
  const opFlow = !!processId && nodes.some((node) => (node.edges ?? []).length > 0)
  const shownTones = new Set([...shown.map(edgeTone), ...(opFlow ? ['normal'] : [])])
  const badges = new Set(processId ? nodes.map((node) => node.badge) : [])
  const parallel = !!processId && nodes.filter((node) => !shown.some((edge) => edge.from === node.key || edge.to === node.key)).length > 1

  const renderNode = (node, measureOp) => {
    return (
      <>
        <PressableScale
          style={styles.nodeHead}
          disabled={!!processId || !node.children.length}
          onPress={() => open(router, '/processes/lines', { processId: node.id, name: node.title })}
          scaleTo={0.97}
        >
          <View style={[styles.dot, { backgroundColor: node.color || theme.gray400 }]} />
          <Text style={styles.title}>{node.title}</Text>
          {!processId && node.children.length ? <Feather name="chevron-right" size={16} color={theme.gray500} /> : null}
        </PressableScale>
        <View style={styles.pills}>
          {processId ? (
            <StatusPill label={node.badge} tone={node.badgeTone} />
          ) : node.children.length ? (
            <StatusPill label={`${node.children.length} ${node.children.length === 1 ? 'subproceso' : 'subprocesos'}`} tone="gray" />
          ) : null}
        </View>
        {processId && node.children?.length ? <OperationFlow operations={node.children} edges={node.edges ?? []} measureOp={measureOp} /> : null}
      </>
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <View style={styles.subtitle}>
        <Feather name="git-branch" size={16} color={theme.navyText} />
        <Text style={styles.subtitleText} numberOfLines={1}>
          {processId ? `Proceso: ${name ?? ''}` : 'Todos los procesos'}
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <Spinner screen>
            <Text style={styles.centerText}>ARMANDO LA GRÁFICA...</Text>
          </Spinner>
        </View>
      ) : nodes.length === 0 ? (
        <EmptyState icon="git-branch" title="Sin líneas para mostrar" text={processId ? 'Este proceso no tiene subprocesos.' : 'Ningún proceso está conectado con otro todavía.'} />
      ) : (
        // El gráfico va en una tarjeta blanca (el desplazamiento lateral queda dentro de ella; FlowGraph mide el ancho que le queda sin el relleno)
        <View style={styles.card}>
          <FlowGraph key={processId ?? 'all'} nodes={nodes} edges={edges} renderNode={renderNode} cardWidth={processId ? CARD_WIDTH : undefined} />
        </View>
      )}

      {!loading && nodes.length ? <Legend tones={shownTones} badges={badges} parallel={parallel} /> : null}
    </ScrollView>
  )
}

export default ProcessLinesScreen

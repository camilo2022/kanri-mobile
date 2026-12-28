import { useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, floatShadow, radius } from '../../theme/layout'
import Dots from '../Dots'
import EmptyState from '../EmptyState'
import ErrorState from '../ErrorState'
import Spinner from '../Spinner'
import MapCanvas from './MapCanvas'
import PointCard from './PointCard'
import { pinColor, splitCollection } from './pins'

/**
 * Mapa de un FeatureCollection del backend: pines (agrupados cuando están juntos), líneas, ficha al tocar un pin, leyenda y
 * los estados cargando, vacío y error. Ocupa el alto que le dé su contenedor (`flex: 1`).
 *
 *   <GeoMap collection={map.collection} loading={map.loading} error={map.error} onRetry={map.reload} fitKey={map.key}
 *     kinds={{ Entrada: { label: 'Entrada', tone: 'success', icon: 'log-in' } }} kindOf={(properties) => properties.type}
 *     describe={(properties, order, total) => ({ title, status, lines, action })} empty={{ title, text }} />
 *
 * @param {Object} kinds - Clases de punto: { label, tone (los de StatusPill), icon (Feather, uno de los de map/page.js),
 *   small (círculo sin agrupar, para muchos puntos seguidos) }. La leyenda muestra las que tengan puntos.
 * @param {Function} kindOf - (properties) => clave de `kinds`
 * @param {Function} [pinOf] - (properties) => { color, icon, ring, flag, note } de ese punto, por encima de lo de su clase:
 *   `icon` puede ser un número (hasta 4 cifras), `ring` el color de un aro (de quién es el punto), `flag` una marca "!" en la
 *   esquina y `note` un texto corto fijo debajo. Debe ser estable (useCallback): cada función nueva redibuja el mapa.
 * @param {Function} describe - (properties, orden, total) => datos de PointCard
 * @param {string} [fitKey] - El mapa se vuelve a ajustar a los datos solo cuando cambia (no al refrescar lo mismo)
 * @param {{ label, dashed, arrows, colorOf, describe }} [line] - Nombre de la línea en la leyenda; `dashed` la dibuja punteada,
 *   `arrows` le pone flechas con el sentido, `colorOf(properties)` le da color a cada una y `describe(properties, vértice)` da
 *   la ficha al tocarla. Una línea con `gap` en sus propiedades es un tramo sin señal y va más tenue. Debe ser estable.
 * @param {{ latitude, longitude, match }} [focus] - Lo elegido en una lista, para ubicarlo: abre el punto que cumpla
 *   `match(properties)` o señala el lugar. Cada objeto nuevo vuelve a ubicarlo.
 * @param {boolean} [legend=true] - false quita la leyenda (cuando la lista de la pantalla ya dice qué es cada color)
 * @param {React.ReactNode} [legendExtra] - Elementos al final de la leyenda (usa LegendItem)
 * @param {Object} empty - Props de EmptyState
 */
const lineColor = pinColor('info')

const makeStyles = (t) => ({
  card: { flex: 1, borderRadius: radius.lg, backgroundColor: t.surface, ...cardShadow },
  clip: { flex: 1, borderRadius: radius.lg, overflow: 'hidden' },
  state: { flexGrow: 1, justifyContent: 'center' },
  center: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  updating: { position: 'absolute', top: 12, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.chip, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: t.surface, ...floatShadow },
  updatingText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.text },
  // Por encima del crédito de OpenStreetMap, que debe verse siempre
  point: { position: 'absolute', left: 10, right: 10, bottom: 30 },
  legend: { flexGrow: 0, borderTopWidth: 1, borderTopColor: t.border },
  legendRow: { gap: 14, paddingHorizontal: 14, minHeight: 42, alignItems: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mark: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dash: { width: 20, height: 4, borderRadius: 2, backgroundColor: lineColor },
  itemText: { fontFamily: font.inter, fontSize: 12, color: t.text },
  count: { fontFamily: font.interBold, fontSize: 12, color: t.textEmphasis },
})

/** Elemento suelto de la leyenda: una marca (nodo) y su texto. */
export const LegendItem = ({ mark, label, count }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.item}>
      {mark}
      <Text style={styles.itemText}>{label}</Text>
      {count === undefined ? null : <Text style={styles.count}>{count.toLocaleString('es-CO')}</Text>}
    </View>
  )
}

const GeoMap = ({ collection, loading = false, error = null, onRetry, fitKey, kinds, kindOf, pinOf, describe, line, legend = true, legendExtra, focus, empty, label }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const map = useRef(null)
  const [selected, setSelected] = useState(null) // { index, points }: al llegar otros datos deja de valer
  const { points, lines } = useMemo(() => splitCollection(collection), [collection])
  const hasData = points.length + lines.length > 0

  const data = useMemo(
    () => ({
      points: points.map((point, index) => {
        const kind = kinds[kindOf(point.properties)] ?? {}
        const pin = pinOf?.(point.properties) ?? {}
        return [index, point.longitude, point.latitude, pin.color ?? pinColor(kind.tone), pin.icon ?? kind.icon ?? 'map-pin', !!kind.small, pin.ring ?? null, !!pin.flag, pin.note ?? null]
      }),
      lines: lines.map(({ path, properties }) => ({ path, color: line?.colorOf?.(properties) ?? lineColor, dash: !!line?.dashed, gap: !!properties.gap, arrows: line?.arrows ? Math.min(8, Math.max(1, Math.round(40 / lines.length))) : 0, tap: !!line?.describe })),
    }),
    [points, lines, kinds, kindOf, pinOf, line],
  )
  // Se ajusta la vista con los primeros datos de cada consulta; al refrescar la misma, se queda donde la dejó la persona
  const [fitted, setFitted] = useState({ data: null, key: undefined, fit: true })
  if (!hasData && fitted.data) setFitted({ data: null, key: undefined, fit: true })
  if (hasData && fitted.data !== data) setFitted({ data, key: fitKey, fit: fitted.data === null || fitted.key !== fitKey })
  const drawn = useMemo(() => ({ ...data, fit: fitted.fit }), [data, fitted.fit])

  const counts = useMemo(() => {
    const total = {}
    points.forEach(({ properties }) => {
      const key = kindOf(properties)
      total[key] = (total[key] ?? 0) + 1
    })
    return total
  }, [points, kindOf])

  const point = selected?.points === points && selected.index !== undefined ? points[selected.index] : null
  const passed = selected?.points === points && selected.line !== undefined ? lines[selected.line] : null

  // Lo elegido en una lista: su ficha se abre aquí y el mapa se mueve en el efecto. Solo al elegir otra cosa: los datos
  // nuevos no vuelven a mover el mapa
  const focused = focus?.match ? points.findIndex((item) => focus.match(item.properties)) : -1
  const [handled, setHandled] = useState(null)
  if (focus && handled !== focus) {
    setHandled(focus)
    setSelected(focused < 0 ? null : { index: focused, points })
  }
  useEffect(() => {
    if (focus) map.current?.send({ type: 'focus', index: focused < 0 ? null : focused, latitude: focus.latitude, longitude: focus.longitude })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])

  const close = () => {
    setSelected(null)
    map.current?.send({ type: 'select', index: null })
  }

  if (!hasData) {
    return (
      <View style={styles.card}>
        <ScrollView contentContainerStyle={styles.state} showsVerticalScrollIndicator={false}>
          {loading ? (
            <Spinner screen>
              <Text style={styles.center}>CARGANDO MAPA...</Text>
            </Spinner>
          ) : error ? (
            <ErrorState error={error} onRetry={onRetry} />
          ) : (
            <EmptyState icon="map" {...empty} />
          )}
        </ScrollView>
      </View>
    )
  }

  return (
    <View style={styles.card}>
      <View style={styles.clip}>
        <View style={{ flex: 1 }}>
          <MapCanvas ref={map} data={drawn} canFit onTap={(index) => setSelected({ index, points })} onLine={(index, vertex) => setSelected({ line: index, vertex, points })} onClear={() => setSelected(null)} label={`${label}: ${points.length} ${points.length === 1 ? 'punto' : 'puntos'}`} />
          {loading ? (
            <View style={styles.updating} pointerEvents="none" accessibilityLiveRegion="polite">
              <Dots />
              <Text style={styles.updatingText}>Actualizando</Text>
            </View>
          ) : null}
          {point ? (
            <View style={styles.point} pointerEvents="box-none">
              <PointCard {...describe(point.properties, selected.index + 1, points.length)} onClose={close} />
            </View>
          ) : null}
          {passed && line?.describe ? (
            <View style={styles.point} pointerEvents="box-none">
              <PointCard {...line.describe(passed.properties, selected.vertex)} onClose={close} />
            </View>
          ) : null}
        </View>
        {legend ? (
          <ScrollView horizontal style={styles.legend} contentContainerStyle={styles.legendRow} showsHorizontalScrollIndicator={false}>
            {Object.entries(kinds)
              .filter(([key]) => counts[key])
              .map(([key, kind]) => (
                <View key={key} style={styles.item}>
                  <View style={[styles.mark, { backgroundColor: pinColor(kind.tone) }]}>
                    <Feather name={kind.icon ?? 'map-pin'} size={11} color={theme.onBrand} />
                  </View>
                  <Text style={styles.itemText}>{kind.label}</Text>
                  <Text style={styles.count}>{counts[key].toLocaleString('es-CO')}</Text>
                </View>
              ))}
            {line && lines.length ? (
              <View style={styles.item}>
                {line.dashed ? <Feather name="more-horizontal" size={20} color={theme.gray600} /> : <View style={styles.dash} />}
                <Text style={styles.itemText}>{line.label}</Text>
              </View>
            ) : null}
            {legendExtra}
          </ScrollView>
        ) : null}
      </View>
    </View>
  )
}

export default GeoMap

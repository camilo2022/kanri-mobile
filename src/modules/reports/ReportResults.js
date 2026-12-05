import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'

/**
 * Resultados del reporte como tabla (igual que la web): encabezado arriba y desplazamiento horizontal cuando las
 * columnas no caben. Con el mismo estilo de las tablas de la ficha técnica. Los colores de cada celda vienen del
 * backend (cell.style) y pintan la celda completa, como en la web.
 *
 * @param {Array<Object>} rows - Registros: cada uno tiene { [columna]: { value, style } }
 * @param {string[]} fields - Nombres de las columnas, en orden
 * @param {Array} selectedFields - Columnas elegidas (para saber cuáles van en mayúsculas: procesos y estado)
 * @param {number[]} [levels] - Nivel de cada fila (`levels` de generate): las de nivel 2 son el detalle del siguiente
 *   total de nivel 1 y quedan ocultas hasta tocar el botón + de ese total (como la web). Sin levels, tabla plana.
 */
const INDEX_WIDTH = 44
// Cada columna se ajusta a su contenido más largo (encabezado o celda), entre un mínimo y 500 px
const MIN_WIDTH = 60
const MAX_WIDTH = 500
const CELL_PAD = 22
// Ancho aproximado del texto (Montserrat 13): las mayúsculas pesan más que las minúsculas
const textWidth = (text, factor = 1) =>
  Array.from(String(text)).reduce((total, char) => total + (/[A-ZÁÉÍÓÚÑ]/.test(char) ? 10.5 : /[0-9]/.test(char) ? 8.5 : 7.8), 0) * factor

const makeStyles = (t) => ({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, paddingVertical: 4 },
  title: { flexShrink: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  badge: { backgroundColor: t.tertiaryBg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontFamily: font.interBold, fontSize: 11, color: t.gray700 },
  // Mismo estilo que las tablas de la ficha técnica (SheetFields): cuadrícula con borde, encabezado gris y letra centrada
  tableBox: { borderWidth: 1, borderColor: t.borderStrong ?? t.border, borderRadius: 12, overflow: 'hidden', backgroundColor: t.surface },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  headRow: { backgroundColor: t.tertiaryBg },
  indexCell: { width: INDEX_WIDTH, padding: 8, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: t.border },
  indexText: { fontFamily: font.montserratBold, fontSize: 12, color: t.textMuted },
  toggle: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  detailRow: { opacity: 0.85 },
  headCell: { paddingHorizontal: 8, paddingVertical: 6, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: t.border },
  headText: { fontFamily: font.montserratBold, fontSize: 12, color: t.textEmphasis, textAlign: 'center' },
  cell: { paddingHorizontal: 8, paddingVertical: 3, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: t.border, backgroundColor: t.surface },
  cellValue: { fontFamily: font.montserrat, fontSize: 13, lineHeight: 17, color: t.textEmphasis, textAlign: 'center' },
  hint: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, textAlign: 'center' },
  center: { alignItems: 'center', paddingVertical: 36, gap: 8 },
  emptyTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  emptyText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center' },
})

// 'borderLeft' del backend es CSS ("3px solid #abc"): se convierte a ancho y color de borde izquierdo
const leftBorder = (css) => {
  const match = /^\s*(\d+(?:\.\d+)?)px\s+\w+\s+(.+?)\s*$/.exec(String(css ?? ''))
  return match ? { borderLeftWidth: Number(match[1]), borderLeftColor: match[2] } : null
}

// Color de letra legible sobre el fondo de la celda. El backend manda fondos pastel (subtotales, colores por proceso) casi
// siempre sin color de letra; con el tema oscuro la letra del tema es blanca y sobre un pastel claro no se ve. Se usa el
// color pedido (backend o tema) si contrasta lo suficiente con el fondo y, si no, negro o blanco, el que más contraste dé.
const rgbOf = (color) => {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color ?? '').trim())?.[1]
  if (!hex) return null
  const full = hex.length === 3 ? [...hex].map((char) => char + char).join('') : hex
  return [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16))
}
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrastOf = (first, second) => {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}
const readableText = (preferred, background) => {
  const back = rgbOf(background)
  if (!back) return preferred
  const wanted = rgbOf(preferred)
  if (wanted && contrastOf(wanted, back) >= 3.5) return preferred
  return contrastOf([17, 24, 39], back) >= contrastOf([255, 255, 255], back) ? '#111827' : '#FFFFFF'
}

// Filas visibles con sus detalles (buildRows de la web): el detalle (nivel 2) va antes de su total (nivel 1)
const buildRows = (rows, levels, openRows) => {
  if (!levels) return rows.map((row, index) => ({ row, index }))
  const result = []
  let details = []
  rows.forEach((row, index) => {
    if (levels[index] === 2) {
      details.push({ row, index, detail: true })
      return
    }
    if (levels[index] === 1) {
      result.push({ row, index, details })
      if (openRows.includes(index)) result.push(...details)
    } else {
      result.push(...details, { row, index })
    }
    details = []
  })
  return [...result, ...details]
}

const COL_STEP = 4 // la ventana de columnas se mueve de a 4 para no redibujar en cada pixel
const COL_SPARE = 4 // columnas de reserva a cada lado de la pantalla
const FIRST_ROWS = 15
const ROWS_STEP = 20

// Una fila de la tabla. Con memo solo se vuelve a dibujar si cambia su propio dato, no toda la tabla
const ReportRow = memo(function ReportRow({ row, index, number, fields, widths, offsets, from, to, upperFields, hasDetails, open, isDetail, onToggle, styles, iconColor, textColor, surface }) {
  return (
    <View style={[styles.row, isDetail && styles.detailRow]}>
      <View style={styles.indexCell}>
        {hasDetails ? (
          <Pressable
            style={styles.toggle}
            onPress={() => onToggle(index)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={open ? 'Ocultar detalle' : 'Ver detalle'}
          >
            <Feather name={open ? 'minus' : 'plus'} size={13} color={iconColor} />
          </Pressable>
        ) : (
          <Text style={styles.indexText}>{number}</Text>
        )}
      </View>
      <View style={{ width: offsets[from] }} />
      {fields.slice(from, to).map((label) => {
        const cell = row[label] ?? {}
        const value = cell.value ?? '-'
        const text = upperFields.has(label) && typeof value === 'string' ? value.toUpperCase() : String(value)
        const style = cell.style ?? {}
        return (
          <View key={label} style={[styles.cell, { width: widths[label] }, style.background ? { backgroundColor: style.background } : null, leftBorder(style.borderLeft)]}>
            <Text style={[styles.cellValue, { color: readableText(style.color ?? textColor, style.background ?? surface) }]}>{text}</Text>
          </View>
        )
      })}
      <View style={{ width: offsets[fields.length] - offsets[to] }} />
    </View>
  )
})

const ReportResults = ({ reportName, rows = [], fields = [], selectedFields = [], levels, pagination, unit = 'registros' }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  // Con paginación el total es el del backend (todas las páginas) y la numeración sigue entre páginas
  const total = pagination?.total ?? rows.length
  const offset = pagination && !levels ? (pagination.current_page - 1) * pagination.per_page : 0
  const unitLabel = total === 1 ? unit.replace(/s$/, '') : unit
  // Totales desplegados; se reinician cuando llegan resultados nuevos (la web limpia openRows al filtrar)
  const [expanded, setExpanded] = useState({ rows, open: [] })
  const openRows = expanded.rows === rows ? expanded.open : []
  const toggleRow = useCallback(
    (index) =>
      setExpanded((prev) => {
        const open = prev.rows === rows ? prev.open : []
        return { rows, open: open.includes(index) ? open.filter((item) => item !== index) : [...open, index] }
      }),
    [rows],
  )
  const visible = buildRows(rows, levels, openRows)
  // Columnas en mayúsculas (procesos y estado): se calculan una vez, no por cada celda
  const upperFields = useMemo(
    () => new Set(fields.filter((label) => selectedFields.some((item) => item.label === label && (item.groupLabel === 'Procesos' || item.label === 'Estado')))),
    [fields, selectedFields],
  )
  // Ancho de cada columna: el del texto más largo que lleva (mayúsculas pesan más), con tope de 500 px
  const widths = useMemo(() => {
    const result = {}
    fields.forEach((label) => {
      let longest = textWidth(label, 1.08)
      rows.forEach((row) => {
        const value = row[label]?.value ?? '-'
        const text = upperFields.has(label) && typeof value === 'string' ? value.toUpperCase() : value
        longest = Math.max(longest, textWidth(text))
      })
      result[label] = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.ceil(longest) + CELL_PAD))
    })
    return result
  }, [fields, rows, upperFields])
  // Columnas dibujadas: solo las que están en pantalla (más unas de reserva a cada lado). Con 70 columnas y 50 filas serían
  // miles de celdas a la vez; los huecos se rellenan con espacios del ancho de las columnas que no se dibujan
  const offsets = useMemo(() => {
    const result = [0]
    fields.forEach((label) => result.push(result[result.length - 1] + widths[label]))
    return result
  }, [fields, widths])
  const { width: screenWidth } = useWindowDimensions()
  const [range, setRange] = useState({ x: 0 })
  const windowOf = (x) => {
    let first = 0
    while (first < fields.length - 1 && offsets[first + 1] <= x) first += 1
    let last = first
    while (last < fields.length && offsets[last] < x + screenWidth) last += 1
    return { from: Math.max(0, Math.floor(first / COL_STEP) * COL_STEP - COL_SPARE), to: Math.min(fields.length, Math.ceil(last / COL_STEP) * COL_STEP + COL_SPARE) }
  }
  const { from, to } = windowOf(range.x)
  const onScrollX = (event) => {
    const x = Math.max(0, event.nativeEvent.contentOffset.x - INDEX_WIDTH)
    const next = windowOf(x)
    if (next.from !== from || next.to !== to) setRange({ x })
  }
  // Se dibujan unas pocas filas primero y el resto por tandas: pintar 50-100 filas con todas sus columnas de una vez
  // congela el celular
  const [progress, setProgress] = useState({ rows, count: FIRST_ROWS })
  const shown = progress.rows === rows ? progress.count : FIRST_ROWS
  useEffect(() => {
    if (shown >= visible.length) return undefined
    const timer = setTimeout(() => setProgress({ rows, count: shown + ROWS_STEP }), 60)
    return () => clearTimeout(timer)
  }, [shown, visible.length, rows])

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={2}>
          {reportName}
        </Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {total} {unitLabel}
          </Text>
        </View>
      </View>

      {rows.length === 0 ? (
        <View style={styles.center}>
          <Feather name="file-text" size={36} color={theme.gray400} />
          <Text style={styles.emptyTitle}>No hay datos para mostrar</Text>
          <Text style={styles.emptyText}>Ajusta los filtros o las columnas y toca Filtrar para generar la información.</Text>
        </View>
      ) : (
        <>
          <View style={styles.tableBox}>
            <ScrollView horizontal showsHorizontalScrollIndicator onScroll={onScrollX} scrollEventThrottle={64}>
              <View>
                <View style={[styles.row, styles.headRow]}>
                  <View style={styles.indexCell}>
                    <Text style={styles.headText}>#</Text>
                  </View>
                  <View style={{ width: offsets[from] }} />
                  {fields.slice(from, to).map((label) => (
                    <View key={label} style={[styles.headCell, { width: widths[label] }]}>
                      <Text style={styles.headText} numberOfLines={2}>
                        {label}
                      </Text>
                    </View>
                  ))}
                  <View style={{ width: offsets[fields.length] - offsets[to] }} />
                </View>
                {visible.slice(0, shown).map(({ row, index, details, detail }) => (
                  <ReportRow
                    key={index}
                    row={row}
                    index={index}
                    number={offset + index + 1}
                    fields={fields}
                    widths={widths}
                    offsets={offsets}
                    from={from}
                    to={to}
                    upperFields={upperFields}
                    hasDetails={details?.length > 0}
                    open={openRows.includes(index)}
                    isDetail={!!detail && !!levels}
                    onToggle={toggleRow}
                    styles={styles}
                    iconColor={theme.navyText}
                    textColor={theme.textEmphasis}
                    surface={theme.surface}
                  />
                ))}
                {shown < visible.length ? <ActivityIndicator style={{ paddingVertical: 12 }} color={theme.navy} /> : null}
              </View>
            </ScrollView>
          </View>
          <Text style={styles.hint}>Desliza hacia los lados para ver todas las columnas</Text>
        </>
      )}
    </View>
  )
}

export default ReportResults

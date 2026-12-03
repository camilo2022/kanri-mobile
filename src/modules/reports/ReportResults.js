import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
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
const CELL_WIDTH = 150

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
  headCell: { width: CELL_WIDTH, padding: 8, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: t.border },
  headText: { fontFamily: font.montserratBold, fontSize: 12, color: t.textEmphasis, textAlign: 'center' },
  cell: { width: CELL_WIDTH, padding: 8, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: t.border, backgroundColor: t.surface },
  cellValue: { fontFamily: font.montserrat, fontSize: 13, color: t.textEmphasis, textAlign: 'center' },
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

const FIRST_ROWS = 15
const ROWS_STEP = 20

// Una fila de la tabla. Con memo solo se vuelve a dibujar si cambia su propio dato, no toda la tabla
const ReportRow = memo(function ReportRow({ row, index, number, fields, upperFields, hasDetails, open, isDetail, onToggle, styles, iconColor }) {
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
      {fields.map((label) => {
        const cell = row[label] ?? {}
        const value = cell.value ?? '-'
        const text = upperFields.has(label) && typeof value === 'string' ? value.toUpperCase() : String(value)
        const style = cell.style ?? {}
        return (
          <View key={label} style={[styles.cell, style.background ? { backgroundColor: style.background } : null, leftBorder(style.borderLeft)]}>
            <Text style={[styles.cellValue, style.color ? { color: style.color } : null]}>{text}</Text>
          </View>
        )
      })}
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
            <ScrollView horizontal showsHorizontalScrollIndicator>
              <View>
                <View style={[styles.row, styles.headRow]}>
                  <View style={styles.indexCell}>
                    <Text style={styles.headText}>#</Text>
                  </View>
                  {fields.map((label) => (
                    <View key={label} style={styles.headCell}>
                      <Text style={styles.headText} numberOfLines={2}>
                        {label}
                      </Text>
                    </View>
                  ))}
                </View>
                {visible.slice(0, shown).map(({ row, index, details, detail }) => (
                  <ReportRow
                    key={index}
                    row={row}
                    index={index}
                    number={offset + index + 1}
                    fields={fields}
                    upperFields={upperFields}
                    hasDetails={details?.length > 0}
                    open={openRows.includes(index)}
                    isDetail={!!detail && !!levels}
                    onToggle={toggleRow}
                    styles={styles}
                    iconColor={theme.navyText}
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

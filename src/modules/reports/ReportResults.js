import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'

/**
 * Resultados del reporte como tabla (igual que la web): encabezado fijo arriba, filas alternadas y desplazamiento
 * horizontal cuando las columnas no caben. Los colores de cada celda vienen del backend (cell.style) y se muestran como
 * una etiqueta de color.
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
  tableBox: { backgroundColor: t.surface, borderRadius: radius.card, overflow: 'hidden', ...cardShadow },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  rowAlt: { backgroundColor: t.tertiaryBg },
  headRow: { backgroundColor: t.navy, minHeight: 42 },
  indexCell: { width: INDEX_WIDTH, paddingHorizontal: 8, alignItems: 'center' },
  indexText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
  toggle: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  detailRow: { opacity: 0.85 },
  headCell: { width: CELL_WIDTH, paddingHorizontal: 10, paddingVertical: 10 },
  headText: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.4, color: t.onBrand, textTransform: 'uppercase' },
  cell: { width: CELL_WIDTH, paddingHorizontal: 10, paddingVertical: 8 },
  cellValue: { fontFamily: font.montserrat, fontSize: 13, color: t.textEmphasis },
  pill: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { fontFamily: font.montserratSemi, fontSize: 12 },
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
  const toggleRow = (index) =>
    setExpanded({ rows, open: openRows.includes(index) ? openRows.filter((item) => item !== index) : [...openRows, index] })
  const visible = buildRows(rows, levels, openRows)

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
                {visible.map(({ row, index, details, detail }, position) => (
                  <View key={index} style={[styles.row, position % 2 === 1 && styles.rowAlt, detail && levels && styles.detailRow]}>
                    <View style={styles.indexCell}>
                      {details?.length > 0 ? (
                        <Pressable
                          style={styles.toggle}
                          onPress={() => toggleRow(index)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={openRows.includes(index) ? 'Ocultar detalle' : 'Ver detalle'}
                        >
                          <Feather name={openRows.includes(index) ? 'minus' : 'plus'} size={13} color={theme.navyText} />
                        </Pressable>
                      ) : (
                        <Text style={styles.indexText}>{offset + index + 1}</Text>
                      )}
                    </View>
                    {fields.map((label) => {
                      const cell = row[label] ?? {}
                      const value = cell.value ?? '-'
                      const selected = selectedFields.find((item) => item.label === label)
                      const upper = (selected?.groupLabel === 'Procesos' || selected?.label === 'Estado') && typeof value === 'string'
                      const text = upper ? value.toUpperCase() : String(value)
                      const style = cell.style ?? {}
                      return (
                        <View key={label} style={[styles.cell, leftBorder(style.borderLeft)]}>
                          {style.background || style.color ? (
                            <View style={[styles.pill, style.background ? { backgroundColor: style.background } : null]}>
                              <Text style={[styles.pillText, style.color ? { color: style.color } : null]}>{text}</Text>
                            </View>
                          ) : (
                            <Text style={styles.cellValue}>{text}</Text>
                          )}
                        </View>
                      )
                    })}
                  </View>
                ))}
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

import { ScrollView, Text, View } from 'react-native'
import { useStyles } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { radius } from '../theme/layout'

/**
 * Tablita de tallas, como la curva de Gestión de Producción: una columna por talla y TOTAL al final, una fila por concepto
 * (Curva, Ingreso, Salida, Saldo…). Las tallas sin unidades en ninguna fila no se muestran (se pasan ya filtradas en `sizes`).
 * Ocupa todo el ancho disponible (las tallas se reparten lo que sobra); si no cabe, se desliza hacia los lados. La primera celda del encabezado dice «Tallas».
 *
 * @param {Array<{id: string|number, name: string}>} sizes - columnas
 * @param {Array<{key: string, label: string, values?: Object, total?: number, strong?: boolean, cell?: (size) => node}>} rows
 *   `values` = cantidad por id de talla; `total` = si no se manda, se suma; `cell` = reemplaza el número de una celda
 *   (por ejemplo, un campo para escribir la cantidad); `strong` = fila resaltada (el saldo, el total)
 * @param {number} [labelWidth] - ancho de la columna del concepto
 * @param {number} [cellWidth] - ancho de cada talla
 */
const makeStyles = (t) => ({
  table: { borderRadius: radius.input, borderWidth: 1, borderColor: t.border, overflow: 'hidden', backgroundColor: t.surface, flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  head: { backgroundColor: t.tertiaryBg },
  strong: { backgroundColor: t.tertiaryBg },
  border: { borderTopWidth: 1, borderTopColor: t.border },
  cell: { paddingVertical: 7, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderRightColor: t.border },
  last: { borderRightWidth: 0 },
  headText: { fontFamily: font.interSemi, fontSize: 10, letterSpacing: 0.5, color: t.gray500, textTransform: 'uppercase', textAlign: 'center' },
  labelText: { fontFamily: font.interSemi, fontSize: 12, color: t.textEmphasis, textAlign: 'center' },
  text: { fontFamily: font.inter, fontSize: 12, color: t.textEmphasis, textAlign: 'center' },
  bold: { fontFamily: font.montserratBold, fontSize: 12, color: t.textEmphasis, textAlign: 'center' },
  zero: { opacity: 0.35 },
})

const SizeTable = ({ sizes, rows, labelWidth = 84, cellWidth = 46 }) => {
  const styles = useStyles(makeStyles)
  const totalWidth = cellWidth + 8
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled contentContainerStyle={{ flexGrow: 1 }}>
      <View style={styles.table}>
        <View style={[styles.row, styles.head]}>
          <View style={[styles.cell, { width: labelWidth }]}>
            <Text style={styles.headText}>Tallas</Text>
          </View>
          {sizes.map((size) => (
            <View key={size.id} style={[styles.cell, { flex: 1, minWidth: cellWidth }]}>
              <Text style={styles.headText}>{size.name}</Text>
            </View>
          ))}
          <View style={[styles.cell, styles.last, { flex: 1, minWidth: totalWidth }]}>
            <Text style={styles.headText}>Total</Text>
          </View>
        </View>
        {rows.map((row) => {
          const total = row.total ?? sizes.reduce((sum, size) => sum + Number(row.values?.[size.id] ?? 0), 0)
          return (
            <View key={row.key} style={[styles.row, styles.border, row.strong && styles.strong]}>
              <View style={[styles.cell, { width: labelWidth }]}>
                <Text style={styles.labelText} numberOfLines={1}>
                  {row.label}
                </Text>
              </View>
              {sizes.map((size) => {
                const value = Number(row.values?.[size.id] ?? 0)
                return (
                  <View key={size.id} style={[styles.cell, { flex: 1, minWidth: cellWidth }]}>
                    {row.cell ? row.cell(size) : <Text style={[row.strong ? styles.bold : styles.text, value === 0 && styles.zero]}>{value === 0 ? '-' : value.toLocaleString('es-CO')}</Text>}
                  </View>
                )
              })}
              <View style={[styles.cell, styles.last, { flex: 1, minWidth: totalWidth }]}>
                <Text style={styles.bold}>{Number(total).toLocaleString('es-CO')}</Text>
              </View>
            </View>
          )
        })}
      </View>
    </ScrollView>
  )
}

export default SizeTable

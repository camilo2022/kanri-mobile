import { Text, View } from 'react-native'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import StatusPill from '../../components/StatusPill'
import { STATUS, countByStatus, statusLabel, statusTone } from './sheetModel'
import { useStatusColors } from './StatusBadge'

/**
 * Resumen del avance de la colección: cuántas fichas hay en cada estado, con una barra apilada y una etiqueta por
 * estado. Resume de un vistazo lo que en la web solo se ve recorriendo la tabla.
 */
const ORDER = [STATUS.APPROVED, STATUS.REVIEW, STATUS.PENDING, STATUS.CANCELLED]

const makeStyles = (t) => ({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 },
  title: { fontFamily: font.poppinsSemi, fontSize: 12, letterSpacing: 0.6, color: t.textMuted },
  total: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: t.gray100 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  count: { fontFamily: font.interBold, fontSize: 13, color: t.textEmphasis },
  note: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 10 },
})

/**
 * @param {Object[]} sheets - fichas cargadas
 * @param {number} [total] - total de fichas de la colección COMPLETA (conteos del árbol del backend); mientras no
 *   estén todas las marcas cargadas, el total sale de aquí y los estados se muestran como "—" (no como 0)
 * @param {boolean} [complete] - ya se cargaron las fichas de todas las marcas
 * @param {string} [note] - avance de la carga ("Cargando estados · 5 de 14 marcas")
 */
const CollectionProgress = ({ sheets, total: treeTotal, complete = true, note }) => {
  const styles = useStyles(makeStyles)
  const colorsOf = useStatusColors()
  const counts = countByStatus(sheets)
  const total = complete ? sheets.length : (treeTotal ?? sheets.length)

  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.title}>AVANCE DE LA COLECCIÓN</Text>
        <Text style={styles.total}>
          {total} {total === 1 ? 'ficha' : 'fichas'}
        </Text>
      </View>
      <View style={styles.bar}>
        {complete && total > 0
          ? ORDER.filter((status) => counts[status] > 0).map((status) => (
              <View key={status} style={{ flex: counts[status], backgroundColor: colorsOf(status).bar }} />
            ))
          : null}
      </View>
      <View style={styles.legend}>
        {ORDER.map((status) => (
          <View key={status} style={styles.item}>
            <StatusPill label={statusLabel(status)} tone={statusTone(status)} />
            <Text style={styles.count}>{complete ? counts[status] : '—'}</Text>
          </View>
        ))}
      </View>
      {!complete && note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  )
}

export default CollectionProgress

import { Text, View } from 'react-native'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import PriorityPill from './PriorityPill'
import { PLACE, placeLabel } from './productionModel'

/**
 * Resumen de la colección: estados, lugares de producción, prioridades y unidades por destino. Los números salen
 * de summarize() (productionModel.js); aquí solo se pintan.
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 14, ...cardShadow },
  title: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.6, color: t.gray500 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metric: { flexBasis: '47%', flexGrow: 1, backgroundColor: t.bg, borderRadius: 12, padding: 12, gap: 2 },
  metricValue: { fontFamily: font.montserratBold, fontSize: 20, color: t.textEmphasis },
  metricLabel: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  priorityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  priorityCount: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  note: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
})

const Metric = ({ value, label }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  )
}

/** `loading`: mientras llegan las fichas los números se muestran como "—" (no como 0, que parecería un dato real). */
const ProductionSummaryCard = ({ summary, levels = [], loading = false }) => {
  const styles = useStyles(makeStyles)
  const { byStatus, byPlace, units } = summary
  const v = (value) => (loading ? '—' : (value ?? 0))
  return (
    <View style={styles.card}>
      <Text style={styles.title}>RESUMEN DE LA PROGRAMACIÓN</Text>
      <View style={styles.grid}>
        <Metric value={v(summary.sheets)} label="Fichas técnicas" />
        <Metric value={v(summary.orders)} label="Órdenes de producción" />
        <Metric value={v(byStatus.Pendiente)} label="Pendientes" />
        <Metric value={v(byStatus.Aprobado)} label="Aprobadas" />
        <Metric value={v(byStatus.Cancelado)} label="Canceladas" />
        <Metric value={v(summary.sheetsWithoutOrders)} label="Fichas sin orden" />
      </View>

      <Text style={styles.title}>UNIDADES POR DESTINO</Text>
      <View style={styles.grid}>
        <Metric value={v(units.NACIONAL)} label="Nacional" />
        <Metric value={v(units.MEDELLIN)} label="Medellín" />
        <Metric value={v(units.STARA)} label="Stara" />
        <Metric value={v(units.total)} label="Total" />
      </View>

      <Text style={styles.title}>LUGAR DE PRODUCCIÓN</Text>
      <Text style={styles.note}>
        {placeLabel(PLACE.BLESS)}: {v(byPlace.BLESS)} · {placeLabel(PLACE.SATELITE)}: {v(byPlace.SATELITE)}
      </Text>

      <Text style={styles.title}>PRIORIDADES</Text>
      <View style={styles.priorityRow}>
        {levels.map((level) => (
          <View key={level.value} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <PriorityPill level={level} />
            <Text style={styles.priorityCount}>{v(summary.byPriority[level.value])}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

export default ProductionSummaryCard

import { useState } from 'react'
import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import PressableScale from '../../components/PressableScale'
import PriorityPill from './PriorityPill'
import { PLACE, placeLabel } from './productionModel'

/**
 * Resumen de la colección: estados, lugares de producción, prioridades y unidades por destino. Los números salen
 * de summarize() (productionModel.js); aquí solo se pintan. Es una tarjeta plegable y arranca cerrada, como
 * "Por programar": ocupa mucho espacio y se consulta de vez en cuando. `subtitle` dice de qué marca es el resumen.
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 14, ...cardShadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headText: { flex: 1, minWidth: 0 },
  headTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  headSubtitle: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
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
const ProductionSummaryCard = ({ summary, levels = [], loading = false, subtitle }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [open, setOpen] = useState(false)
  const { byStatus, byPlace, units } = summary
  const v = (value) => (loading ? '—' : (value ?? 0))
  return (
    <View style={styles.card}>
      <PressableScale
        style={styles.head}
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel="Resumen de la programación"
        accessibilityState={{ expanded: open }}
      >
        <Feather name="bar-chart-2" size={18} color={theme.navyText} />
        <View style={styles.headText}>
          <Text style={styles.headTitle}>Resumen de la programación</Text>
          {subtitle ? (
            <Text style={styles.headSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.gray500} />
      </PressableScale>
      {open ? (
        <>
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
        </>
      ) : null}
    </View>
  )
}

export default ProductionSummaryCard

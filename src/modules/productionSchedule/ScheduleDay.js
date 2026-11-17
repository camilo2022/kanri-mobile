import { Text, View } from 'react-native'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import StatusPill from '../../components/StatusPill'
import { NO_TYPOLOGY, PLACE, formatScheduleDate, placeLabel, typologyGroupsOf } from './scheduleModel'
import { formatNumber } from '../productivity/format'
import { tintFor } from '../../theme/tints'

/**
 * Un día del cronograma: resumen (órdenes, unidades, satélite, Bless), luego cada tipo de prenda con sus procesos y
 * las órdenes programadas en cada uno. Sin tabla: el cronograma de la web se lee en lista para no hacer scroll
 * horizontal. El borde de color de cada orden marca el lugar: azul Satélite, rojo Bless (como la web). Cada orden
 * lleva el chip de su tipología en ese proceso; con `grouped` las órdenes de cada proceso se agrupan por tipología.
 */
const makeStyles = (t) => ({
  section: { gap: 12 },
  header: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 10, ...cardShadow },
  eyebrow: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.6, color: t.gray500 },
  date: { fontFamily: font.montserratBold, fontSize: 19, color: t.textEmphasis },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexBasis: '47%', flexGrow: 1, backgroundColor: t.bg, borderRadius: 12, padding: 10, gap: 2 },
  metricValue: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  metricLabel: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  garment: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 10, ...cardShadow },
  garmentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  garmentName: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  total: { fontFamily: font.interBold, fontSize: 13, color: t.navyText },
  process: { gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: t.border },
  processHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  processName: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.gray700 },
  processTotal: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: t.bg,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderLeftWidth: 4,
  },
  itemBody: { flex: 1, gap: 4 },
  reference: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  units: { fontFamily: font.interBold, fontSize: 14, color: t.textEmphasis },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chip: { alignSelf: 'flex-start', borderRadius: radius.chip, paddingHorizontal: 9, paddingVertical: 3, maxWidth: '100%' },
  chipText: { fontFamily: font.poppinsSemi, fontSize: 11 },
  typologyGroup: { gap: 6, padding: 8, borderRadius: 12, borderWidth: 1, borderColor: t.border },
  typologyName: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.4, color: t.gray600 },
})

const Metric = ({ value, label }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{formatNumber(value)}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  )
}

// Color de una tipología: la posición global del catálogo rota por los tintes del tema (la web usa 10 colores fijos)
const TypologyChip = ({ typology, label }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const tint = typology ? tintFor(theme, typology.position) : { bg: theme.surfaceAlt, fg: theme.textMuted }
  return (
    <View style={[styles.chip, { backgroundColor: tint.bg }]}>
      <Text style={[styles.chipText, { color: tint.fg }]} numberOfLines={1}>
        {label ?? typology?.name ?? NO_TYPOLOGY}
      </Text>
    </View>
  )
}

const ScheduleItem = ({ item }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const satellite = item.place === PLACE.SATELITE
  return (
    <View style={[styles.item, { borderLeftColor: satellite ? theme.blue : theme.danger }]}>
      <View style={styles.itemBody}>
        <Text style={styles.reference} numberOfLines={1}>
          {item.reference}
        </Text>
        <View style={styles.tags}>
          <StatusPill label={placeLabel(item.place)} tone={satellite ? 'info' : 'gray'} />
          <TypologyChip typology={item.typology} />
        </View>
      </View>
      <Text style={styles.units}>{formatNumber(item.units)} uds</Text>
    </View>
  )
}

// Órdenes de un proceso: en lista o, con "Agrupar por tipología", un bloque por tipología con su total
const ProcessItems = ({ process, grouped }) => {
  const styles = useStyles(makeStyles)
  if (!grouped) return process.items.map((item) => <ScheduleItem key={item.id} item={item} />)
  return typologyGroupsOf(process.typologies, process.items).map((group) => (
    <View key={group.typology?.id ?? 'none'} style={styles.typologyGroup}>
      <Text style={styles.typologyName}>{group.typology?.name ?? NO_TYPOLOGY}</Text>
      {group.items.map((item) => (
        <ScheduleItem key={item.id} item={item} />
      ))}
      <TypologyChip typology={group.typology} label={`Total ${formatNumber(group.units)}`} />
    </View>
  ))
}

const ScheduleDay = ({ day, grouped = false }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>PROGRAMACIÓN</Text>
        <Text style={styles.date}>{formatScheduleDate(day.date)}</Text>
        <View style={styles.metrics}>
          <Metric value={day.orders} label="Órdenes" />
          <Metric value={day.units} label="Unidades" />
          <Metric value={day.satellite} label="Satélite" />
          <Metric value={day.bless} label="Bless" />
        </View>
      </View>

      <View style={styles.garment}>
        <View style={styles.garmentHead}>
          <Text style={styles.garmentName}>TOTAL POR PROCESO</Text>
          <Text style={styles.total}>{formatNumber(day.units)} uds</Text>
        </View>
        {day.processTotals.map((process) => (
          <View key={process.processId} style={styles.processHead}>
            <Text style={styles.processName} numberOfLines={2}>
              {process.name}
            </Text>
            <Text style={styles.units}>{formatNumber(process.units)} uds</Text>
          </View>
        ))}
      </View>

      {day.garmentTypes.map((garment) => (
        <View key={garment.id} style={styles.garment}>
          <View style={styles.garmentHead}>
            <Text style={styles.garmentName} numberOfLines={2}>
              {garment.name}
            </Text>
            <Text style={styles.total}>{formatNumber(garment.units)} uds</Text>
          </View>

          {garment.processes.map((process) => (
            <View key={process.processId} style={styles.process}>
              <View style={styles.processHead}>
                <Text style={styles.processName} numberOfLines={2}>
                  {process.name}
                </Text>
                <Text style={styles.processTotal}>{formatNumber(process.units)} uds</Text>
              </View>
              <ProcessItems process={process} grouped={grouped} />
            </View>
          ))}
        </View>
      ))}
    </View>
  )
}

export default ScheduleDay

import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import { tintByKey } from '../../theme/tints'
import EfficiencyFace from '../../components/EfficiencyFace'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'
import { EFFICIENCY_LOOK } from '../dashboards/shiftDashboard'
import CardHead from './CardHead'
import CollapsibleCard from './CollapsibleCard'
import SearchResults from './SearchResults'
import { clockOf, formatNumber } from './workstationModel'
import { personas } from './workstationMetrics'

/*
 * Tarjetas del puesto que llegaron con la programación por grupos de la web (Create.js): trabajos en curso del puesto,
 * referencias programadas para elegir sin escanear, esta referencia en otros módulos, meta de la referencia en curso y aviso de
 * capacidad. Cada una recibe solo lo que muestra.
 */

const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 12, ...cardShadow },
  option: { minHeight: 52, borderRadius: radius.button, borderWidth: 1, borderColor: t.border, backgroundColor: t.surfaceAlt, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  optionBody: { flex: 1, gap: 2 },
  optionTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  optionText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  hint: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, lineHeight: 19 },
  groupTitle: { fontFamily: font.poppinsSemi, fontSize: 11, letterSpacing: 0.8, color: t.textMuted },
  siblingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: 1, borderTopColor: t.border, paddingVertical: 8 },
  siblingName: { flex: 1, fontFamily: font.interSemi, fontSize: 14, color: t.text },
  siblingUnits: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
  hourTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  hourPercent: { fontFamily: font.montserratXBold, fontSize: 40, letterSpacing: -1 },
  hourValue: { fontFamily: font.montserratBold, fontSize: 22, color: t.textEmphasis },
  hourOf: { fontFamily: font.inter, fontSize: 15, color: t.textMuted },
  track: { height: 10, borderRadius: 5, backgroundColor: t.gray200, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5 },
  hourStats: { flexDirection: 'row', gap: 10 },
  hourStat: { flex: 1, backgroundColor: t.surfaceAlt, borderRadius: 12, padding: 10, gap: 2 },
  statLabel: { fontFamily: font.interSemi, fontSize: 11, letterSpacing: 0.6, color: t.gray500 },
  statValue: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  warn: { backgroundColor: t.warningSoft, borderRadius: radius.card, padding: 14, gap: 8 },
  warnTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.warningDark },
  warnText: { fontFamily: font.inter, fontSize: 13, color: t.text, lineHeight: 19 },
})

// Programadas que se ven sin buscar
const SHOWN_SCHEDULED = 5

/**
 * Lotes del puesto, para abrir uno sin escanear su QR. Sin escribir solo se ven unas pocas de las programadas en este
 * turno; las demás (también las que no son del puesto) salen por coincidencia desde 2 letras.
 */
export const ScheduledReferences = ({ options, loading, onPick }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (!options?.length) return null
  const scheduled = options.filter((option) => option.scheduled)
  const row = (option) => (
    <PressableScale key={option.value} style={styles.option} onPress={() => onPick(option.value)} disabled={loading} accessibilityRole="button" accessibilityLabel={`Elegir ${option.label}`}>
      <Feather name={option.scheduled ? 'calendar' : 'package'} size={18} color={theme.gray500} />
      <Text style={[styles.optionTitle, { flex: 1 }]}>{option.label}</Text>
      <Feather name="chevron-right" size={18} color={theme.gray400} />
    </PressableScale>
  )
  return (
    <View style={styles.card}>
      <CardHead icon="calendar" tint="blue" title="Referencias del puesto" subtitle="Elige una sin escanear su QR" />
      <SearchResults
        items={options}
        textOf={(option) => option.label}
        min={2}
        render={row}
        placeholder="Buscar referencia..."
        empty="Ninguna referencia coincide con la búsqueda."
        idle={
          scheduled.length ? (
            <>
              <Text style={styles.groupTitle}>PROGRAMADAS EN ESTE TURNO</Text>
              {scheduled.slice(0, SHOWN_SCHEDULED).map(row)}
              {scheduled.length > SHOWN_SCHEDULED ? (
                <Text style={styles.hint}>Hay {scheduled.length - SHOWN_SCHEDULED} programadas más: búscalas por su nombre.</Text>
              ) : null}
            </>
          ) : null
        }
      />
    </View>
  )
}

/** Trabajos en curso del puesto (un grupo por trabajo): se toca uno para continuar con él. */
export const WorksInProgress = ({ works, busy, onOpen }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (!works?.length) return null
  return (
    <View style={styles.card}>
      <CardHead icon="play-circle" tint="green" title="Trabajos en curso en este puesto" subtitle="Toca el tuyo para continuar" />
      {works.map((row) => (
        <PressableScale key={row.id} style={styles.option} onPress={() => onOpen(row.id)} disabled={busy} accessibilityRole="button">
          <View style={styles.optionBody}>
            <Text style={styles.optionTitle}>{[row.reference?.code, row.production_order?.lot].filter(Boolean).join('-') || 'Referencia'}</Text>
            <Text style={styles.optionText} numberOfLines={2}>
              {(row.employees ?? []).map((employee) => employee.name).join(', ') || 'Sin personas'}
            </Text>
            <Text style={styles.optionText}>
              {formatNumber(row.produced)}
              {row.scheduled?.units !== undefined && row.scheduled?.units !== null ? ` / ${formatNumber(row.scheduled.units)}` : ''} unidades
            </Text>
          </View>
          <Feather name="chevron-right" size={18} color={theme.gray400} />
        </PressableScale>
      ))}
    </View>
  )
}

const siblingStatus = (sibling) => (sibling.end ? 'Terminado' : sibling.settings?.scanned_at ? 'En curso' : 'Programado')

/** Esta referencia en otros módulos del mismo proceso (acordeón): estado y unidades hechas de cada uno. */
export const SiblingsCard = ({ siblings }) => {
  const styles = useStyles(makeStyles)
  if (!siblings?.length) return null
  return (
    <CollapsibleCard icon="layers" tint="purple" title="Esta referencia en otros módulos">
      <View>
        {siblings.map((sibling) => {
          const done = Object.values(sibling.produced ?? {}).reduce((total, units) => total + Number(units), 0)
          const goal = sibling.settings?.scheduled?.units
          const status = siblingStatus(sibling)
          return (
            <View key={sibling.id} style={styles.siblingRow}>
              <Text style={styles.siblingName} numberOfLines={1}>
                {sibling.model?.name}
              </Text>
              <StatusPill label={status} tone={status === 'Terminado' ? 'success' : status === 'En curso' ? 'info' : 'gray'} />
              <Text style={styles.siblingUnits}>
                {formatNumber(done)}
                {goal !== undefined && goal !== null ? ` / ${formatNumber(goal)}` : ''}
              </Text>
            </View>
          )
        })}
      </View>
    </CollapsibleCard>
  )
}

/** Meta de la referencia en curso hasta ahora (hourStatus), con su porcentaje y su carita. */
export const HourCard = ({ hour, bump }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (!hour) return null
  const colors = tintByKey(theme, EFFICIENCY_LOOK[hour.level].tint)
  return (
    <View style={styles.card}>
      <CardHead icon="clock" tint="amber" title="Esta referencia" subtitle={`Iniciaste a las ${clockOf(hour.from)}`} />
      <View style={styles.hourTop}>
        <EfficiencyFace level={hour.level} size={72} bump={bump} />
        <View style={{ flex: 1 }}>
          {hour.percent !== null ? (
            <Text style={[styles.hourPercent, { color: colors.fg }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatNumber(hour.percent)} %
            </Text>
          ) : null}
          <Text style={styles.hourValue}>
            {formatNumber(hour.units)} <Text style={styles.hourOf}>de {formatNumber(hour.goal)}</Text>
          </Text>
          <Text style={styles.hint}>{hour.message}</Text>
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${hour.progress}%`, backgroundColor: colors.fg }]} />
      </View>
      <View style={styles.hourStats}>
        <View style={styles.hourStat}>
          <Text style={styles.statLabel}>META HASTA AHORA</Text>
          <Text style={styles.statValue}>{formatNumber(hour.goal)}</Text>
        </View>
        <View style={styles.hourStat}>
          <Text style={styles.statLabel}>FALTAN</Text>
          <Text style={styles.statValue}>{formatNumber(hour.missing)}</Text>
        </View>
      </View>
    </View>
  )
}

/** Aviso de que la regla no tiene tiempo para las personas elegidas, con las capacidades que sí tiene. */
export const CapacityNotice = ({ notice }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (!notice) return null
  return (
    <View style={styles.warn}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Feather name="info" size={18} color={theme.warningDark} />
        <Text style={[styles.warnTitle, { flex: 1 }]}>{notice.title}</Text>
      </View>
      {notice.detail ? <Text style={styles.warnText}>{notice.detail}</Text> : null}
      {notice.capacities?.length ? (
        <View style={styles.chips}>
          {notice.capacities.map((capacity) => (
            <StatusPill
              key={capacity.people}
              label={`${personas(capacity.people)} · ${formatNumber(capacity.time)} ${capacity.time_unit === 'seg' ? 'seg' : 'min'}`}
              tone={capacity === notice.nearest ? 'success' : 'gray'}
            />
          ))}
        </View>
      ) : null}
    </View>
  )
}

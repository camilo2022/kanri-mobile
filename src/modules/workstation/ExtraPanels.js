import { useState } from 'react'
import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import SearchInput from '../../components/SearchInput'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import { tintByKey } from '../../theme/tints'
import EfficiencyFace from '../../components/EfficiencyFace'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'
import { EFFICIENCY_LOOK } from '../dashboards/shiftDashboard'
import CardHead from './CardHead'
import { clockOf, formatNumber, matchesWords } from './workstationModel'
import { personas } from './workstationMetrics'

/*
 * Tarjetas del puesto que llegaron con la programación por grupos de la web (Create.js): trabajos en curso del puesto,
 * referencias programadas para elegir sin escanear, esta referencia en otros módulos, estado de la hora y aviso de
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
  hourValue: { fontFamily: font.montserratXBold, fontSize: 32, color: t.textEmphasis },
  hourOf: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
  track: { height: 10, borderRadius: 5, backgroundColor: t.gray200, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5 },
  hourStats: { flexDirection: 'row', gap: 10 },
  hourStat: { flex: 1, backgroundColor: t.surfaceAlt, borderRadius: 12, padding: 10, gap: 2 },
  statLabel: { fontFamily: font.interSemi, fontSize: 11, letterSpacing: 0.6, color: t.gray500 },
  statValue: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  previous: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, padding: 10 },
  previousText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  warn: { backgroundColor: t.warningSoft, borderRadius: radius.card, padding: 14, gap: 8 },
  warnTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.warningDark },
  warnText: { fontFamily: font.inter, fontSize: 13, color: t.text, lineHeight: 19 },
})

const LEVEL_TONE = { super: 'info', high: 'success', medium: 'warning', low: 'danger', zero: 'purple' }

/** Lotes del puesto (los programados primero, con su hora): se toca uno y se abre sin escanear su QR. */
export const ScheduledReferences = ({ options, loading, onPick }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [search, setSearch] = useState('')
  if (!options?.length) return null
  // Como el selector de la web: «Programadas en este turno» y «Otras referencias», con búsqueda
  const shown = options.filter((option) => matchesWords(option.label, search))
  const groups = [
    { title: 'PROGRAMADAS EN ESTE TURNO', items: shown.filter((option) => option.scheduled) },
    { title: 'OTRAS REFERENCIAS', items: shown.filter((option) => !option.scheduled) },
  ].filter((group) => group.items.length)
  return (
    <View style={styles.card}>
      <CardHead icon="calendar" tint="blue" title="Referencias del puesto" subtitle="Las programadas van primero. Elige una sin escanear su QR" />
      {options.length > 5 ? <SearchInput placeholder="O busca la referencia..." delay={150} onSearch={setSearch} /> : null}
      {groups.length ? (
        groups.map((group) => (
          <View key={group.title} style={{ gap: 8 }}>
            <Text style={styles.groupTitle}>{group.title}</Text>
            {group.items.map((option) => (
              <PressableScale key={option.value} style={styles.option} onPress={() => onPick(option.value)} disabled={loading} accessibilityRole="button" accessibilityLabel={`Elegir ${option.label}`}>
                <Feather name="package" size={18} color={theme.gray500} />
                <Text style={[styles.optionTitle, { flex: 1 }]}>{option.label}</Text>
                <Feather name="chevron-right" size={18} color={theme.gray400} />
              </PressableScale>
            ))}
          </View>
        ))
      ) : (
        <Text style={styles.hint}>No hay referencias disponibles</Text>
      )}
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

/** Esta referencia en otros módulos del mismo proceso: estado y unidades hechas de cada uno. */
export const SiblingsCard = ({ siblings }) => {
  const styles = useStyles(makeStyles)
  if (!siblings?.length) return null
  return (
    <View style={styles.card}>
      <CardHead icon="layers" tint="purple" title="Esta referencia en otros módulos" />
      <View>
        {siblings.map((sibling) => {
          const done = Object.values(sibling.settings?.produced ?? {}).reduce((total, units) => total + Number(units), 0)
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
    </View>
  )
}

/** Meta de la hora en curso (bloque de una hora desde el inicio oficial) con su carita y la hora anterior. */
export const HourCard = ({ hour, bump }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (!hour) return null
  const look = EFFICIENCY_LOOK[hour.level]
  const colors = tintByKey(theme, look.tint)
  const previousOk = hour.previous && hour.previous.units >= hour.previous.goal
  return (
    <View style={styles.card}>
      <CardHead
        icon="clock"
        tint="amber"
        title="Esta hora"
        subtitle={`${clockOf(hour.from)} a ${clockOf(hour.to)}`}
        aside={<StatusPill label={`${hour.progress} %`} tone={LEVEL_TONE[hour.level]} />}
      />
      <View style={styles.hourTop}>
        <EfficiencyFace level={hour.level} size={56} bump={bump} />
        <View style={{ flex: 1 }}>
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
          <Text style={styles.statLabel}>META</Text>
          <Text style={styles.statValue}>{formatNumber(hour.goal)}</Text>
        </View>
        <View style={styles.hourStat}>
          <Text style={styles.statLabel}>FALTAN</Text>
          <Text style={styles.statValue}>{formatNumber(hour.missing)}</Text>
        </View>
      </View>
      {hour.previous ? (
        <View style={[styles.previous, { backgroundColor: previousOk ? theme.successSoft : theme.dangerSoft }]}>
          <Feather name={previousOk ? 'check-circle' : 'x-circle'} size={16} color={previousOk ? theme.successDark : theme.dangerDark} />
          <Text style={styles.previousText}>
            Hora anterior ({clockOf(hour.previous.from)} a {clockOf(hour.previous.to)}): {formatNumber(hour.previous.units)} de{' '}
            {formatNumber(hour.previous.goal)}
          </Text>
        </View>
      ) : null}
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

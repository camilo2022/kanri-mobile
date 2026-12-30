import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import ProductivityService from '../../services/productivity.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import EfficiencyFace from '../../components/EfficiencyFace'
import PageCard from '../../components/PageCard'
import Spinner from '../../components/Spinner'
import StatTile from '../../components/StatTile'
import StatusPill from '../../components/StatusPill'
import { EFFICIENCY_LOOK, efficiencyLevel } from '../dashboards/shiftDashboard'
import { formatMinutes, formatNumber } from './format'
import { detailMetrics, employeesOf } from './productivityMetrics'

const makeStyles = (t) => ({
  body: { gap: 14 },
  tiles: { flexDirection: 'row', gap: 10 },
  label: { fontFamily: font.poppinsSemi, fontSize: 11, letterSpacing: 0.8, color: t.gray500 },
  track: { height: 10, borderRadius: 5, backgroundColor: t.gray200, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: t.blue },
  text: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  strong: { fontFamily: font.montserratBold, color: t.textEmphasis },
  station: { gap: 6, backgroundColor: t.surfaceAlt, borderRadius: radius.input, padding: 12 },
  stationHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  stationName: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  step: { gap: 6 },
  record: { gap: 8, backgroundColor: t.surface, borderRadius: radius.card, padding: 12, borderWidth: 1, borderColor: t.border, ...cardShadow },
  recordHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  recordTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lineText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.gray700 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  empty: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 16, gap: 8 },
  emptyText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center' },
  live: { fontFamily: font.interBold, fontSize: 11, color: t.successDark },
})

const TONE = { super: 'info', high: 'success', medium: 'warning', low: 'danger', zero: 'gray' }

const toDate = (value) => (value ? new Date(String(value).replace(' ', 'T')) : null)

// "2026-10-24 07:05:00" → "7:05 AM"
const timeOf = (value) => {
  const date = toDate(value)
  if (!date) return ''
  return `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${date.getHours() >= 12 ? 'PM' : 'AM'}`
}

// "07:00:00" → "7:00 AM"
const clockOf = (value) => {
  if (!value) return ''
  const [hours, minutes] = String(value).slice(0, 5).split(':').map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`
}

const dayOf = (value) => String(value ?? '').slice(0, 10).split('-').reverse().join('/')
const has = (value) => value !== null && value !== undefined
const employeeName = (employee) => [employee.person?.names, employee.person?.last_names].filter(Boolean).join(' ') || '—'

// Eficiencia ponderada por tiempo: minutos estándar ÷ minutos trabajados de los registros con tiempo
const weighted = (details) => {
  const timed = details.filter((detail) => Number(detail.worked_minutes) > 0 && has(detail.standard_minutes))
  const worked = timed.reduce((total, detail) => total + Number(detail.worked_minutes), 0)
  const standard = timed.reduce((total, detail) => total + Number(detail.standard_minutes), 0)
  return worked > 0 ? Math.round((standard / worked) * 100) : null
}

const peopleOf = (details) => new Set(details.flatMap((detail) => (detail.employees ?? []).map((employee) => employee.id))).size

/**
 * Productividad en el proceso de un movimiento (components/MovementProductivity.js de la web, en el detalle del
 * movimiento): cuánto se trabajó de esta referencia en el proceso al que entra el movimiento. Indicadores (unidades,
 * eficiencia ponderada, tiempo, personas), avance del destino y de cada paso, resumen por puesto y cada registro de
 * trabajo. Por unidades, lo producido es lo del paso que menos lleva: las unidades se suman dentro de un paso y no entre
 * pasos (son las mismas prendas). Se vuelve a pedir cuando cambia el estado de algún ingreso.
 * GET /productivity/details/movement/{id} trae los registros en crudo; las métricas se calculan aquí.
 *
 * @param {Object} movement - Movimiento (con `id`, `model` y `production_order_detail`)
 */
const MovementProductivity = ({ movement }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const inputs = (movement?.movement_details_input ?? []).map((detail) => `${detail.id}:${detail.status}`).join(',')

  useEffect(() => {
    if (!movement?.id) return
    let active = true
    ProductivityService.movementProductivity(movement.id)
      .then((response) => {
        if (!active) return
        setData(response.data)
        setError(null)
      })
      .catch((failure) => active && setError(failure?.error?.message ?? failure?.message ?? 'No se pudo consultar la productividad del proceso.'))
    return () => {
      active = false
    }
  }, [movement?.id, inputs])

  const destination = movement?.production_order_detail?.destination
  const details = (data?.productivity_details ?? []).map((detail) => ({
    ...detail,
    ...detailMetrics(detail),
    units: detail.units,
    employees: employeesOf(detail),
  }))
  const byUnits = data?.measurement === 'units'
  const stepKey = (step) => `${step?.model_type}:${step?.model_id}`
  const steps = (data?.steps ?? []).map((step) => ({
    ...step,
    units: details.filter((detail) => stepKey(detail.step) === stepKey(step)).reduce((total, detail) => total + Number(detail.units ?? 0), 0),
  }))
  const units =
    byUnits && steps.length
      ? Math.min(...steps.map((step) => step.units), Number(data?.received ?? 0))
      : details.reduce((total, detail) => total + Number(detail.units ?? 0), 0)
  const efficiency = weighted(details)
  const duration = details.reduce((total, detail) => total + Number(detail.duration_minutes ?? 0), 0)
  const borrowed = new Set(details.flatMap((detail) => (detail.employees ?? []).filter((employee) => employee.borrowed_from).map((employee) => employee.id))).size
  const progress = data?.received ? Math.min(Math.round((units / data.received) * 100), 100) : 0
  const level = efficiencyLevel(efficiency)
  const look = EFFICIENCY_LOOK[level]

  const workstations = Object.values(
    details.reduce((groups, detail) => {
      const key = `${detail.model?.id}-${detail.model?.name}`
      groups[key] = groups[key] ?? { key, name: detail.model?.name ?? '—', details: [] }
      groups[key].details.push(detail)
      return groups
    }, {}),
  ).map((group) => ({
    ...group,
    units: group.details.reduce((total, detail) => total + Number(detail.units ?? 0), 0),
    duration: group.details.reduce((total, detail) => total + Number(detail.duration_minutes ?? 0), 0),
    efficiency: weighted(group.details),
    people: peopleOf(group.details),
  }))

  return (
    <PageCard title={`Productividad en el proceso${destination ? ` · ${destination}` : ''}`}>
      {!data && !error ? (
        <View style={styles.empty}>
          <Spinner />
          <Text style={styles.emptyText}>Consultando la productividad...</Text>
        </View>
      ) : error ? (
        <View style={styles.empty}>
          <Feather name="alert-triangle" size={28} color={theme.gray500} />
          <Text style={styles.emptyText}>{error}</Text>
        </View>
      ) : !details.length ? (
        // Como la web: con unidades recibidas falta registrar el trabajo; sin ellas, el proceso todavía espera el ingreso
        <View style={styles.empty}>
          <Feather name={data?.received > 0 ? 'clock' : 'inbox'} size={32} color={data?.received > 0 ? theme.warningDark : theme.gray400} />
          <Text style={styles.label}>{data?.received > 0 ? 'SIN PRODUCTIVIDAD REGISTRADA' : 'ESPERANDO INGRESO'}</Text>
          <Text style={styles.emptyText}>
            {data?.received > 0
              ? `Las unidades ingresaron a ${movement?.model?.name}, pero todavía no hay trabajo registrado de esta referencia en este proceso.`
              : 'La productividad aparecerá cuando ingresen unidades a este proceso y se registre trabajo.'}
          </Text>
        </View>
      ) : (
        <View style={styles.body}>
          <View style={styles.tiles}>
            <StatTile icon="package" tint="blue" value={byUnits || units ? formatNumber(units) : '—'} label="Unidades" hint={byUnits ? `de ${formatNumber(data.received)} recibidas` : units ? 'ingresadas al destino' : 'se trabaja el lote completo'} />
            <StatTile icon={look.icon} tint={look.tint} value={has(efficiency) ? `${efficiency} %` : '—'} label="Eficiencia" hint="ponderada por tiempo" />
          </View>
          <View style={styles.tiles}>
            <StatTile icon="clock" tint="amber" value={formatMinutes(duration)} label="Tiempo" hint={`en ${details.length} ${details.length === 1 ? 'registro' : 'registros'}`} />
            <StatTile icon="users" tint="green" value={formatNumber(peopleOf(details))} label="Personas" hint={borrowed ? `${borrowed} ${borrowed === 1 ? 'prestada' : 'prestadas'}` : 'del puesto'} />
          </View>

          {byUnits && data.received > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>AVANCE DEL DESTINO</Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${progress}%` }]} />
              </View>
              <Text style={styles.text}>
                <Text style={styles.strong}>{formatNumber(units)}</Text> producidas · {formatNumber(Math.max(data.received - units, 0))} por hacer ({progress} %)
              </Text>
            </View>
          ) : null}

          {byUnits && data.received > 0 && steps.length > 1 ? (
            <View style={{ gap: 10 }}>
              <Text style={styles.label}>AVANCE POR PASO</Text>
              {steps.map((step) => (
                <View key={stepKey(step)} style={styles.step}>
                  <View style={styles.stationHead}>
                    <Text style={styles.stationName} numberOfLines={1}>
                      {step.name}
                    </Text>
                    <Text style={styles.text}>
                      {formatNumber(step.units)} de {formatNumber(data.received)}
                    </Text>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${Math.min((step.units / data.received) * 100, 100)}%` }]} />
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
            <Text style={styles.label}>POR PUESTO DE TRABAJO</Text>
            {workstations.map((group) => (
              <View key={group.key} style={styles.station}>
                <View style={styles.stationHead}>
                  <Text style={styles.stationName} numberOfLines={1}>
                    {group.name}
                  </Text>
                  <StatusPill label={has(group.efficiency) ? `${group.efficiency} %` : '—'} tone={TONE[efficiencyLevel(group.efficiency)]} />
                </View>
                <Text style={styles.text}>
                  {group.units || !byUnits ? formatNumber(group.units) : '0'} u · {formatMinutes(group.duration)} · {group.people} {group.people === 1 ? 'persona' : 'personas'}
                </Text>
              </View>
            ))}
          </View>

          <View style={{ gap: 8 }}>
            <Text style={styles.label}>REGISTROS DE TRABAJO</Text>
            {details.map((detail) => {
              return (
                <View key={detail.id} style={styles.record}>
                  <View style={styles.recordHead}>
                    <EfficiencyFace level={efficiencyLevel(detail.efficiency)} size={36} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recordTitle}>
                        {dayOf(detail.productivity?.date)} · {detail.model?.name}
                      </Text>
                      <Text style={styles.text}>
                        Turno {clockOf(detail.productivity?.start_time)} a {clockOf(detail.productivity?.end_time)}
                      </Text>
                    </View>
                    {!detail.end ? <Text style={styles.live}>EN CURSO</Text> : null}
                    <StatusPill label={has(detail.efficiency) ? `${Number(detail.efficiency).toLocaleString('es-CO')} %` : '—'} tone={TONE[efficiencyLevel(detail.efficiency)]} />
                  </View>
                  <View style={styles.line}>
                    <Feather name="clock" size={14} color={theme.gray500} />
                    <Text style={styles.lineText}>
                      {timeOf(detail.start)} → {detail.end ? timeOf(detail.end) : 'ahora'} · {formatMinutes(detail.duration_minutes)}
                    </Text>
                  </View>
                  <View style={styles.line}>
                    <Feather name="pause-circle" size={14} color={theme.gray500} />
                    <Text style={styles.lineText}>{Number(detail.stop_minutes) > 0 ? `${formatMinutes(detail.stop_minutes)} en paradas` : 'Sin paradas'}</Text>
                  </View>
                  <View style={styles.line}>
                    <Feather name="package" size={14} color={theme.gray500} />
                    <Text style={styles.lineText}>
                      {has(detail.units) ? `${formatNumber(detail.units)} unidades` : 'Lote completo'}
                      {Number(detail.other_units) > 0 ? ` · también ${formatNumber(detail.other_units)} de otros destinos` : ''}
                    </Text>
                  </View>
                  <View style={styles.chips}>
                    {(detail.employees ?? []).map((employee) => (
                      <StatusPill
                        key={employee.id}
                        label={`${employeeName(employee)} · ${String(employee.borrowed_from ?? detail.model?.name ?? '').toUpperCase()}`}
                        tone={employee.borrowed_from ? 'warning' : 'gray'}
                        dot={false}
                      />
                    ))}
                  </View>
                </View>
              )
            })}
          </View>
        </View>
      )}
    </PageCard>
  )
}

export default MovementProductivity

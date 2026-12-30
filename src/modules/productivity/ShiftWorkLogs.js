import { useEffect, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import Feather from '@expo/vector-icons/Feather'
import ProductivityService from '../../services/productivity.service'
import { processesService } from '../../services/processes.service'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import Pagination from '../../components/Pagination'
import PageCard from '../../components/PageCard'
import StatusPill from '../../components/StatusPill'
import { formatDuration, formatMinutes, formatNumber, formatPercent, formatTime, percentTone, shiftTone, workLogTone } from './format'
import { detailStatus, detailTone, shiftStatus } from './shiftModel'
import { detailMetrics, destinationsOf, employeesOf, unitsOf } from './productivityMetrics'
import ReprocessSheet from './ReprocessSheet'
import FilterChips from '../../components/FilterChips'
import ShiftSchedule from './ShiftSchedule'
import Appear from '../../components/Appear'

const VIEWS = [
  { value: 'scheduled', label: 'Programado', icon: 'calendar' },
  { value: 'records', label: 'Registros de trabajo', icon: 'clipboard' },
]

const makeStyles = (t) => ({
  tabs: { paddingHorizontal: 12, paddingBottom: 8 },
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 12 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  shiftCard: { backgroundColor: t.infoSoft, borderRadius: radius.card, padding: 16, gap: 6 },
  shiftDate: { fontFamily: font.montserratBold, fontSize: 17, color: t.navyText },
  shiftLine: { fontFamily: font.inter, fontSize: 13, color: t.gray700 },
  sectionTitle: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500, marginTop: 6 },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 8, ...cardShadow },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  pills: { alignItems: 'flex-end', gap: 6 },
  cardTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  cardSub: { fontFamily: font.inter, fontSize: 13, color: t.gray600, marginTop: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lineText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.gray700 },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  toggleText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.navyText },
  detail: { gap: 10, borderTopWidth: 1, borderTopColor: t.border, paddingTop: 12 },
  detailTitle: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1, color: t.gray500 },
  note: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  destination: { gap: 6, backgroundColor: t.tertiaryBg, borderRadius: radius.input, padding: 10 },
  destinationHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  destinationName: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { backgroundColor: t.surface, borderRadius: radius.chip, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: t.border },
  chipText: { fontFamily: font.inter, fontSize: 12, color: t.gray700 },
  total: { fontFamily: font.interBold, fontSize: 12, color: t.textEmphasis },
  stop: { gap: 2 },
  stopName: { fontFamily: font.interBold, fontSize: 13, color: t.textEmphasis },
  stopText: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  empty: { alignItems: 'center', paddingVertical: 36, gap: 10 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
})

// Registro crudo de GET /productivity/details/all/{id} (ProductivityDetailCollection) → lo que pinta la tarjeta. El
// backend ya no calcula unidades, destinos, paradas ni eficiencia: salen de productivityMetrics, como prepare() de
// productivityDetails/List.js de la web. Duración, paradas, minutos y eficiencia solo cuentan en un trabajo terminado.
const toLog = (detail, shift, process) => {
  const metrics = detailMetrics(detail, { process, shift })
  const scanned = !!detail.settings?.scanned_at
  const finished = !!detail.end && scanned
  return {
    ...detail,
    // Estado del registro, igual que productivityDetails/List.js de la web (shiftModel.detailStatus)
    status: detailStatus(detail, shift),
    reference: detail.production_order?.technical_sheet?.product?.code ?? null,
    production_order: { ...detail.production_order, lot: detail.production_order?.cut ?? null },
    garment_type: detail.production_order?.technical_sheet?.garment_type?.name ?? null,
    workstation: detail.model?.name ?? null,
    people: detail.employees?.length ?? null,
    employees: employeesOf(detail),
    destinations: destinationsOf(detail),
    units: unitsOf(detail),
    stops: scanned ? metrics.stops : [],
    duration_minutes: finished ? metrics.duration_minutes : null,
    efficiency: finished ? metrics.efficiency : null,
    stop_minutes: finished ? metrics.stop_minutes : null,
  }
}

// Totales por talla de todos los destinos (fila TOTALES de la tabla de la web), por talla en el orden de su id
const sizeTotals = (destinations) => {
  const sizes = new Map()
  destinations.forEach((destination) =>
    destination.sizes.forEach((size) => {
      const current = sizes.get(size.size_id) ?? { id: size.size_id, name: size.name, total: 0 }
      current.total += Number(size.quantity) || 0
      sizes.set(size.size_id, current)
    }),
  )
  return [...sizes.values()].sort((a, b) => a.id - b.id)
}

const hasValue = (value) => value !== null && value !== undefined

// Minutos en paradas: los calculados del trabajo terminado o, si no, la suma de las paradas (las abiertas no suman)
const stopMinutesOf = (log) =>
  hasValue(log.stop_minutes)
    ? Number(log.stop_minutes)
    : (log.stops ?? []).reduce(
        (total, stop) =>
          total +
          (hasValue(stop.minutes)
            ? Number(stop.minutes)
            : stop.start && stop.end
              ? Math.max(0, (new Date(String(stop.end).replace(' ', 'T')) - new Date(String(stop.start).replace(' ', 'T'))) / 60000)
              : 0),
        0,
      )

// Agrupa los trabajos de una misma orden (cadena de puestos) uno junto al otro, como la tabla de la web
const groupByOrder = (logs) =>
  logs.reduce((groups, log, index) => {
    const key = log.production_order_id ?? log.production_order?.id ?? `row-${index}`
    const group = groups.find((item) => item.key === key)
    if (group) group.logs.push(log)
    else groups.push({ key, logs: [log] })
    return groups
  }, [])

// Producido de una tarjeta: "hecho / programado" si el trabajo estaba programado
const producedText = (log, group = [log]) => {
  // En una cadena en secuencia solo produce el último puesto: lo producido va una sola vez para toda la orden
  const withUnits = group.filter((item) => hasValue(item.units))
  if (group.length > 1 && withUnits.length <= 1 && withUnits[0] && withUnits[0] !== log) return producedText(withUnits[0])
  const scheduled = log.settings?.scheduled
  const done = log.units === null || log.units === undefined ? null : formatNumber(log.units)
  if (scheduled) return `${done ?? 0} / ${formatNumber(scheduled.units)}`
  return done ?? '—'
}

/**
 * Lo trabajado en un turno (la pantalla que la web abre con el ojito del turno). Una tarjeta por trabajo: referencia
 * y lote, tipo de prenda, inicio, fin, tiempo, lo producido y la eficiencia. Al tocarla se despliegan las unidades
 * por destino y talla (con el estado del ingreso) y las paradas. El turno sale de GET /productivity/find/{id} y los
 * registros de GET /productivity/details/all/{id} (clave productivity_details), paginados por el backend.
 *
 * @param {string} id - Turno (productivity.id)
 */
const ShiftWorkLogs = ({ id }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const { can } = useAuth()
  const [process, setProcess] = useState(null)
  const [version, setVersion] = useState(0)
  const [reprocess, setReprocess] = useState(null)
  const [shift, setShift] = useState(null)
  const [details, setDetails] = useState(null)
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(10)
  const [loadingShift, setLoadingShift] = useState(true)
  const [expanded, setExpanded] = useState(null)
  const [view, setView] = useState('records')

  usePageAction('Registros de Trabajo')

  const showError = (error) =>
    toast.error(error?.errors ? Object.values(error.errors)[0]?.[0] : (error?.error?.message ?? error?.message ?? 'No se pudo consultar el trabajo del turno'))

  useEffect(() => {
    let active = true
    ProductivityService.find(id)
      .then(async (found) => {
        // find tampoco trae el estado del turno: se calcula como utils/shiftStatus.js
        const current = found.data?.productivity ? { ...found.data.productivity, status: shiftStatus(found.data.productivity) } : null
        // El proceso da el multiplicador (botones) de la eficiencia y si permite reprocesos; sin él se muestra igual
        const foundProcess = current?.model_id
          ? await processesService
              .find(current.model_id)
              .then((result) => result.data?.process ?? null)
              .catch(() => null)
          : null
        if (!active) return
        setProcess(foundProcess)
        setShift(current)
      })
      .catch((error) => active && showError(error))
      .finally(() => active && setLoadingShift(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Una página de registros; al cambiar de página se sigue viendo la anterior hasta que llega la nueva
  useEffect(() => {
    let active = true
    ProductivityService.workLogs(id, { page, per_page: perPage })
      .then((response) => {
        if (!active) return
        setDetails(response.data?.productivity_details ?? [])
        setPagination(response.data?.meta?.pagination ?? null)
        setExpanded(null)
      })
      .catch((error) => {
        if (!active) return
        setDetails((current) => current ?? [])
        showError(error)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, version, page, perPage])

  const loading = loadingShift || details === null
  const logs = loading ? [] : details.map((detail) => toLog(detail, shift, process))
  const total = Number(pagination?.total ?? logs.length)

  if (loading) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO REGISTROS...</Text>
        </Spinner>
      </View>
    )
  }

  // Personas de todos los trabajos por id, para decir a quién reemplazó cada una (employee.replaces es un id)
  const people = Object.fromEntries(logs.flatMap((log) => log.employees).map((employee) => [employee.id, employee]))
  const replacedName = (employee) =>
    [people[employee.replaces]?.person?.names, people[employee.replaces]?.person?.last_names].filter(Boolean).join(' ') || 'una persona ocupada'
  const groups = groupByOrder(logs)

  const renderDetail = (log) => (
    <View style={styles.detail}>
      {log.status === 'En curso' ? (
        <Text style={styles.note}>Este trabajo sigue en curso: lo producido y la eficiencia se verán cuando se finalice.</Text>
      ) : log.status !== 'Terminada' ? (
        <Text style={styles.note}>
          {log.status === 'Programada' ? 'Programada por el líder: la estación aún no lo inicia.' : 'Programada pero la estación no lo inició en el turno.'}
        </Text>
      ) : null}

      {log.employees?.length ? (
        <View style={{ gap: 6 }}>
          <Text style={styles.detailTitle}>GRUPO DE TRABAJO</Text>
          {log.employees.map((employee) => (
            <Text key={employee.id} style={styles.stopText}>
              {[employee.person?.names, employee.person?.last_names].filter(Boolean).join(' ') || '—'}
              {' · '}
              {employee.borrowed_from ? `REFUERZO DE ${String(employee.borrowed_from).toUpperCase()}` : String(log.workstation ?? '').toUpperCase()}
              {employee.replaces ? ` · reemplazó a ${replacedName(employee)}` : ''}
            </Text>
          ))}
        </View>
      ) : null}
      {log.start ? (
        <Text style={styles.note}>
          Iniciado: {formatTime(log.start)}
          {log.settings?.scanned_at ? ` · escaneado a las ${formatTime(log.settings.scanned_at)}` : ''}
        </Text>
      ) : null}

      {log.destinations?.length ? (
        <>
          <Text style={styles.detailTitle}>UNIDADES POR DESTINO</Text>
          {log.destinations.map((destination) => {
            const total = destination.sizes.reduce((sum, size) => sum + size.quantity, 0)
            return (
              <View key={destination.production_order_detail_id ?? destination.destination} style={styles.destination}>
                <View style={styles.destinationHead}>
                  <Text style={styles.destinationName} numberOfLines={1}>
                    {destination.destination || '-'} · {destination.reference || '-'}
                  </Text>
                  {destination.status ? <StatusPill label={destination.status} tone={workLogTone(destination.status)} /> : null}
                </View>
                <View style={styles.chips}>
                  {destination.sizes.map((size) => (
                    <View key={size.size_id} style={styles.chip}>
                      <Text style={styles.chipText}>
                        {size.name}: {formatNumber(size.quantity)}
                      </Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.total}>Total: {formatNumber(total)} unidades</Text>
              </View>
            )
          })}
          {log.destinations.length > 1 || log.destinations[0]?.sizes?.length ? (
            <View style={styles.destination}>
              <Text style={styles.destinationName}>TOTALES</Text>
              <View style={styles.chips}>
                {sizeTotals(log.destinations).map((size) => (
                  <View key={size.id} style={styles.chip}>
                    <Text style={styles.chipText}>
                      {size.name}: {formatNumber(size.total)}
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.total}>Total: {formatNumber(log.units)} unidades</Text>
            </View>
          ) : null}
        </>
      ) : null}

      {log.stops?.length ? (
        <>
          <Text style={styles.detailTitle}>PARADAS</Text>
          {log.stops.map((stop, index) => (
            <View key={`${stop.stop_id}-${index}`} style={styles.stop}>
              <Text style={styles.stopName}>{stop.name}</Text>
              <Text style={styles.stopText}>
                {stop.type === 'programmed' ? 'Programada' : 'No programada'} · {formatTime(stop.start)} a{' '}
                {stop.end ? formatTime(stop.end) : 'En curso'} · {formatMinutes(stop.minutes)}
              </Text>
            </View>
          ))}
        </>
      ) : null}

      {log.people !== null && log.people !== undefined ? (
        <Text style={styles.note}>
          Personas: {log.people}
          {log.rule?.name ? ` · Regla: ${log.rule.name}` : ''}
        </Text>
      ) : null}

      {process?.settings?.reprocesses && log.settings?.scanned_at ? (
        <Button title="Reproceso" icon="rotate-ccw" variant="light" size="sm" disabled={!can('productivity.reprocess')} onPress={() => setReprocess(log)} />
      ) : null}
    </View>
  )

  // Como la web (RecordsProductivity.js): en procesos por unidades hay pestañas «Programado» (la programación en solo
  // lectura, la misma pantalla puesto por puesto) y «Registros de trabajo»
  const tabs = process?.settings?.productivity_measurement === 'units' && !!shift
  if (tabs && view === 'scheduled') {
    return (
      <View style={{ flex: 1 }}>
        <View style={styles.tabs}>
          <FilterChips options={VIEWS} value={view} onChange={setView} />
        </View>
        <ShiftSchedule key={`view-${shift.id}`} id={id} shift={shift} processName={process?.name} readOnly />
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {tabs ? <FilterChips options={VIEWS} value={view} onChange={setView} /> : null}
      {shift ? (
        <View style={styles.shiftCard}>
          <Text style={styles.shiftDate}>Turno del {shift.date}</Text>
          <Text style={styles.shiftLine}>
            {formatTime(shift.start_time)} a {formatTime(shift.end_time)} · {formatDuration(shift.duration_hours)}
          </Text>
          <Text style={styles.shiftLine}>Meta día: {formatNumber(shift.goal_day)} unidades</Text>
          <View style={{ alignSelf: 'flex-start', marginTop: 4 }}>
            <StatusPill label={shift.deleted_at ? 'Inactivo' : shift.status} tone={shiftTone(shift)} />
          </View>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>TRABAJOS</Text>
      <Text style={styles.count}>
        {total} {total === 1 ? 'trabajo' : 'trabajos'}
      </Text>

      {logs.length === 0 ? (
        <PageCard>
          <View style={styles.empty}>
            <Feather name="inbox" size={40} color={theme.gray400} />
            <Text style={styles.emptyText}>En este turno todavía no se ha registrado trabajo.</Text>
          </View>
        </PageCard>
      ) : (
        groups.flatMap((group) => group.logs.map((log) => ({ log, group: group.logs }))).map(({ log, group }) => {
          const index = logs.indexOf(log)
          const stopMinutes = stopMinutesOf(log)
          const open = expanded === index
          const inProgress = log.status === 'En curso'
          const title = [log.reference, log.production_order?.lot].filter(Boolean).join('-') || '—'
          const sub = [log.garment_type, log.workstation].filter(Boolean).join(' · ')
          return (
            <Pressable key={`${log.start}-${index}`} style={[styles.card, log.model?.settings?.color ? { borderLeftWidth: 4, borderLeftColor: log.model.settings.color } : null]} onPress={() => setExpanded(open ? null : index)}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle} numberOfLines={2}>
                    {title}
                  </Text>
                  {sub ? (
                    <Text style={styles.cardSub} numberOfLines={2}>
                      {sub}
                    </Text>
                  ) : null}
                  {(log.settings?.reprocesses ?? []).length > 0 ? (
                    <Text style={styles.note}>Reproceso: {log.settings.reprocesses.reduce((total, item) => total + Number(item.units ?? 0), 0)} u</Text>
                  ) : null}
                </View>
                {/* Estado del registro (Programada, No ejecutada, En curso, Terminada) y, si terminó, su eficiencia */}
                <View style={styles.pills}>
                  <StatusPill label={log.status} tone={detailTone(log.status)} />
                  {log.status === 'Terminada' && log.efficiency !== null && log.efficiency !== undefined ? (
                    <StatusPill label={formatPercent(log.efficiency)} tone={percentTone(log.efficiency)} dot={false} />
                  ) : null}
                </View>
              </View>
              <View style={styles.line}>
                <Feather name="clock" size={14} color={theme.gray500} />
                <Text style={styles.lineText}>
                  {formatTime(log.start)} a {log.end ? formatTime(log.end) : inProgress ? 'En curso' : '—'}
                  {log.duration_minutes !== null && log.duration_minutes !== undefined ? ` · ${formatMinutes(log.duration_minutes)}` : ''}
                </Text>
              </View>
              {stopMinutes > 0 ? (
                <View style={styles.line}>
                  <Feather name="pause-circle" size={14} color={theme.gray500} />
                  <Text style={styles.lineText}>
                    En paradas: {formatMinutes(stopMinutes)} · {log.stops.length} {log.stops.length === 1 ? 'parada' : 'paradas'}
                  </Text>
                </View>
              ) : null}
              <View style={styles.line}>
                <Feather name="package" size={14} color={theme.gray500} />
                <Text style={styles.lineText}>
                  Producido: {producedText(log, group)} {producedText(log, group) === '—' ? '' : 'unidades'}
                </Text>
              </View>
              <View style={styles.toggle}>
                <Text style={styles.toggleText}>{open ? 'Ocultar detalle' : 'Ver detalle'}</Text>
                <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={theme.navyText} />
              </View>
              <Appear visible={open}>{renderDetail(log)}</Appear>
            </Pressable>
          )
        })
      )}
      {total > 10 ? (
        <Pagination
          current={page}
          last={Number(pagination?.total_pages ?? 1)}
          perPage={perPage}
          total={total}
          onPage={setPage}
          onPerPage={(value) => {
            setPerPage(value)
            setPage(1)
          }}
        />
      ) : null}
      {reprocess ? <ReprocessSheet detail={reprocess} onClose={() => setReprocess(null)} onChanged={() => setVersion((value) => value + 1)} /> : null}
    </ScrollView>
  )
}

export default ShiftWorkLogs

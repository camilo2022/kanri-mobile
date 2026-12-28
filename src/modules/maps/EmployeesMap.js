import { useCallback, useMemo, useState } from 'react'
import { Text, View } from 'react-native'
import { SelectField } from '../../components/forms'
import GeoMap, { LegendItem } from '../../components/map/GeoMap'
import { pinColor } from '../../components/map/pins'
import useGeoJson from '../../hooks/useGeoJson'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import FilterBar from './FilterBar'
import PeriodField from './PeriodField'
import SideList from './SideList'
import ZoneFields from './ZoneFields'
import { ROUTE_KINDS, VISIT_KINDS, colorAt, count, formatDay, formatHour, formatMinutes, stay, visitedName } from './format'
import { datesOf, periodError, periodText } from './period'

/**
 * Visitas y recorrido de los vendedores o de las mercaderistas entre dos fechas (maps/EmployeesMap.js de la web). Cada
 * persona tiene un color: el del aro de sus visitas y el de la línea punteada de su recorrido. El relleno y el signo de cada
 * visita son su estado, "!" la marca como hecha sin programar y debajo va cuánto estuvo en el sitio.
 */
const NONE = []
const MAX_DAYS = 31
const DAY = 24 * 60 * 60 * 1000
const KINDS = { ...VISIT_KINDS, ...ROUTE_KINDS }
const KIND_COLORS = Object.fromEntries(Object.entries(VISIT_KINDS).map(([status, kind]) => [status, pinColor(kind.tone)]))
const kindOf = (properties) => properties.kind ?? properties.status

const invalid = (filters) => {
  if (!filters.from || !filters.to) return 'Elige la fecha inicial y la final.'
  // Se cuentan los dos extremos: del 1 al 31 son 31 días
  if ((new Date(filters.to) - new Date(filters.from)) / DAY >= MAX_DAYS) return `El rango no puede pasar de ${MAX_DAYS} días.`
  return periodError(filters)
}

// «Hoy», «Ayer» y «Este mes» se calculan al consultar: si la app queda abierta de un día para otro, no se quedan en la fecha vieja
const rangeOf = (filters) => (filters.period === 'range' ? { from: filters.from, to: filters.to } : datesOf(filters.period))

// Si llegó un día distinto del programado, se dice cuál
const arrival = ({ started_at, scheduled_date }) => (started_at.slice(0, 10) === scheduled_date ? formatHour(started_at) : `el ${formatDay(started_at)} a las ${formatHour(started_at)}`)

const makeStyles = (t) => ({
  status: { fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.textMuted, paddingHorizontal: 4 },
  strong: { fontFamily: font.interBold, color: t.textEmphasis },
  flag: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f172a' }, // el mismo de la marca en el mapa, también en oscuro
  flagText: { fontFamily: font.interBold, fontSize: 11, lineHeight: 14, color: '#fff' },
})

// Las personas que se pueden elegir dependen de la zona. Mientras sea la ya aplicada se usan las que trajo el mapa; al
// cambiarla en la hoja se piden con un solo día, que es liviano: no hace falta el recorrido del rango
const Fields = ({ load, person, draft, change, applied, loaded }) => {
  const same = loaded && draft.zone_id === applied.zone_id && draft.subzone_id === applied.subzone_id
  const fetched = useGeoJson(load, same ? null : { zone_id: draft.zone_id, subzone_id: draft.subzone_id, ...datesOf('today') })
  const data = same ? loaded : fetched.collection
  return (
    <>
      <PeriodField required options={['today', 'yesterday', 'month', 'range']} value={draft} onChange={change} />
      <ZoneFields zones={data?.zones} value={draft} onChange={(zone_id, subzone_id = null) => change({ zone_id, subzone_id, employee_id: null })} />
      <SelectField
        icon="user"
        label={person}
        options={(data?.options ?? NONE).map((item) => ({ value: item.id, label: item.name }))}
        value={draft.employee_id}
        onChange={(employee_id) => change({ employee_id: employee_id ?? null })}
        placeholder="Todos"
        clearable
      />
    </>
  )
}

const EmployeesMap = ({ load, person, people }) => {
  const styles = useStyles(makeStyles)
  const [initial] = useState(() => ({ zone_id: null, subzone_id: null, employee_id: null, period: 'today', ...datesOf('today') }))
  const [filters, setFilters] = useState(initial)
  const [sheet, setSheet] = useState(false)
  const [opened, setOpened] = useState(null)
  const [focus, setFocus] = useState(null)
  const [day, setDay] = useState(null)
  const map = useGeoJson(load, { zone_id: filters.zone_id, subzone_id: filters.subzone_id, employee_id: filters.employee_id, ...rangeOf(filters) })
  const data = map.collection

  // Con una persona abierta el mapa muestra solo lo suyo, y solo un día si se eligió: así se lee un mes de varias personas
  const shown = useMemo(() => {
    if (!data?.map || !opened) return data?.map
    const dateOf = ({ date, at, started_at, scheduled_date }) => (date ?? at ?? started_at ?? scheduled_date).slice(0, 10)
    return { ...data.map, features: data.map.features.filter(({ properties }) => properties.employee_id === opened && (!day || dateOf(properties) === day)) }
  }, [data, opened, day])
  const apply = (next) => {
    setFilters(next)
    setOpened(null)
    setDay(null)
    setFocus(null)
  }
  const options = data?.options ?? NONE
  const employees = data?.employees ?? NONE
  const summary = data?.summary
  const active = [filters.zone_id, filters.subzone_id, filters.employee_id, filters.period !== initial.period].filter(Boolean).length
  const unscheduled = shown?.features.filter(({ properties }) => properties.unscheduled).length ?? 0

  // El color de cada persona es fijo mientras no cambie la lista de quienes se pueden elegir
  const colorOf = useMemo(() => {
    const order = new Map(options.map((item, index) => [item.id, index]))
    return (employee_id) => colorAt(order.get(employee_id) ?? 0)
  }, [options])
  const names = useMemo(() => new Map(options.map((item) => [item.id, item.name])), [options])
  const pinOf = useCallback(
    (point) => ({ ring: colorOf(point.employee_id), flag: !!point.unscheduled, note: point.kind ? null : stay(point) }),
    [colorOf],
  )
  // Al tocar el recorrido: a qué hora pasó por ahí o, en un tramo sin señal, entre qué horas no hubo puntos
  const line = useMemo(
    () => ({
      label: 'Recorrido (tócalo para ver la hora)',
      dashed: true,
      arrows: true,
      colorOf: (route) => colorOf(route.employee_id),
      describe: (route, vertex) => {
        const hour = (time) => formatHour(`${route.date} ${time}:00`)
        return {
          title: names.get(route.employee_id) ?? person,
          status: route.gap ? { label: 'Sin señal', tone: 'gray' } : undefined,
          lines: [
            { icon: 'calendar', text: formatDay(route.date) },
            { icon: 'clock', text: route.gap ? `Entre ${hour(route.times[0])} y ${hour(route.times[1])} no hubo puntos: no se sabe por dónde pasó.` : `Pasó por aquí a las ${hour(route.times[vertex])}` },
          ],
        }
      },
    }),
    [colorOf, names, person],
  )

  const describe = useCallback(
    (point) =>
      point.kind
        ? {
            title: ROUTE_KINDS[point.kind].label,
            lines: [
              { icon: 'user', text: names.get(point.employee_id) },
              { icon: 'clock', text: `${formatDay(point.at)}, ${formatHour(point.at)}` },
            ],
          }
        : {
            title: visitedName(point) || 'Visita',
            status: { label: point.status, tone: VISIT_KINDS[point.status]?.tone },
            lines: [
              { icon: 'user', text: names.get(point.employee_id) },
              { icon: 'map-pin', text: point.detected ? `Estaba en ${point.detected}` : null },
              { icon: 'calendar', text: `Programada para el ${formatDay(point.scheduled_date)}` },
              { icon: 'clock', text: [point.started_at && `Llegó ${arrival(point)}`, point.ended_at && `salió ${formatHour(point.ended_at)}`, point.minutes !== null && `estuvo ${formatMinutes(point.minutes)}`].filter(Boolean).join(', ') },
              { icon: 'alert-circle', text: point.unscheduled ? 'Sin programar: se creó el mismo día en que se hizo' : null },
            ],
          },
    [names],
  )

  const person_opened = employees.find((employee) => employee.id === opened)

  const items = useMemo(
    () =>
      employees.map((employee) => ({
        key: employee.id,
        color: colorOf(employee.id),
        title: employee.name,
        chevron: true,
        onPress: () => {
          setOpened(employee.id)
          setDay(null)
          setFocus(null)
        },
        lines: [
          [count(employee.visits, 'visita', 'visitas'), employee.minutes > 0 && `${formatMinutes(employee.minutes)} en los sitios`].filter(Boolean).join(' · '),
          [
            ...Object.entries(VISIT_KINDS).map(([status, kind]) => employee.statuses[status] > 0 && `${employee.statuses[status]} ${employee.statuses[status] === 1 ? kind.label.toLowerCase() : kind.many}`),
            employee.unscheduled > 0 && `${employee.unscheduled} sin programar`,
            employee.unlocated > 0 && `${employee.unlocated} sin ubicación`,
          ]
            .filter(Boolean)
            .join(' · '),
        ],
      })),
    [employees, colorOf],
  )

  // Historial de paso de la persona elegida, por día: tocar un renglón lo ubica en el mapa
  const history = useMemo(
    () =>
      (person_opened?.days ?? NONE).flatMap((item) => [
        { key: item.date, header: true, title: formatDay(item.date), aside: day === item.date ? 'Ver todos los días' : 'Ver solo este día', onPress: () => setDay(day === item.date ? null : item.date) },
        ...item.events.map((event, index) => {
          const located = event.latitude !== null
          const row = { key: `${item.date}-${index}`, time: formatHour(event.from) ?? '—', onPress: located ? () => setFocus({ latitude: event.latitude, longitude: event.longitude, match: event.type === 'visit' ? (point) => point.id === event.id : undefined }) : undefined }
          if (event.type === 'start') return { ...row, title: 'Inicio del recorrido' }
          if (event.type === 'end') return { ...row, title: 'Último punto del recorrido' }
          if (event.type === 'transit') return { ...row, title: `En camino, ${formatMinutes(event.minutes)}`, lines: [`Hasta ${formatHour(event.to)}${event.gap ? ` · sin señal durante ${formatMinutes(event.gap)}` : ''}`] }
          return {
            ...row,
            color: KIND_COLORS[event.status],
            title: visitedName(event) || 'Visita',
            lines: [
              [
                event.detected && `Estaba en ${event.detected}`,
                event.from ? `Llegó ${formatHour(event.from)}` : 'Sin iniciar',
                event.to && `salió ${formatHour(event.to)}`,
                event.minutes !== null && `estuvo ${formatMinutes(event.minutes)}`,
                event.status,
                event.unscheduled && 'Sin programar',
                !located && 'Sin ubicación',
              ]
                .filter(Boolean)
                .join(' · '),
            ],
          }
        }),
      ]),
    [person_opened, day],
  )

  const fields = useCallback((draft, change) => <Fields load={load} person={person} draft={draft} change={change} applied={filters} loaded={data} />, [load, person, filters, data])
  const zone = (data?.zones ?? NONE).find((item) => item.id === filters.zone_id)
  const filtered = [periodText(filters), options.find((item) => item.id === filters.employee_id)?.name ?? `Todos los ${people}`, zone?.name, zone?.subzones.find((item) => item.id === filters.subzone_id)?.name].filter(Boolean)
  const openSheet = () => setSheet(true)

  return (
    <>
      <FilterBar open={sheet} onOpen={openSheet} onClose={() => setSheet(false)} value={filters} initial={initial} onApply={apply} active={active} summary={filtered.join(' · ')} invalid={invalid} fields={fields} />
      {summary ? (
        <Text style={styles.status} accessibilityLiveRegion="polite">
          <Text style={styles.strong}>{count(summary.visits, 'visita', 'visitas')}</Text>
          {summary.unlocated > 0 ? ` · ${count(summary.unlocated, 'no se puede', 'no se pueden')} poner en el mapa: sin iniciar y sin un punto donde ubicarla (sucursal sin ubicación, o visita a un cliente o a una razón social).` : '.'}
        </Text>
      ) : null}
      <View style={{ flex: 3 }}>
        <GeoMap
          collection={shown}
          loading={map.loading}
          error={map.error}
          onRetry={map.reload}
          fitKey={map.key}
          kinds={KINDS}
          kindOf={kindOf}
          pinOf={pinOf}
          describe={describe}
          line={line}
          focus={focus}
          legendExtra={
            unscheduled > 0 ? (
              <LegendItem
                mark={
                  <View style={styles.flag}>
                    <Text style={styles.flagText}>!</Text>
                  </View>
                }
                label="Sin programar"
                count={unscheduled}
              />
            ) : null
          }
          label={`Mapa de ${people}`}
          empty={{
            title: 'Sin visitas ni recorrido en esas fechas',
            text: options.length ? 'Prueba con otras fechas, otra zona u otra persona.' : `No hay ${people} con estos filtros.`,
            actionLabel: 'Cambiar filtros',
            onAction: openSheet,
            compact: true,
          }}
        />
      </View>
      {employees.length ? (
        <View style={{ flex: 2 }}>
          {person_opened ? (
            <SideList title={`Historial de paso de ${person_opened.name}`} items={history} onBack={() => {
                setOpened(null)
                setDay(null)
              }}
            />
          ) : (
            <SideList title={`${people.charAt(0).toUpperCase()}${people.slice(1)}: toca a una persona para ver su historial`} items={items} />
          )}
        </View>
      ) : null}
    </>
  )
}

export default EmployeesMap

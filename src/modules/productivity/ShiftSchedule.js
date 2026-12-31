import { useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import ProductivityService from '../../services/productivity.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import IconBadge from '../../components/IconBadge'
import MultiSelectField from '../../components/MultiSelectField'
import PageCard from '../../components/PageCard'
import PressableScale from '../../components/PressableScale'
import Reveal from '../../components/Reveal'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'
import { InputField, SelectField } from '../../components/forms'
import { TimeField } from './TimeField'
import ScheduleEmployeesSheet from './ScheduleEmployeesSheet'
import { formatNumber, formatTime, shiftTone } from './format'
import { shiftStatus } from './shiftModel'
import { workstationsOf } from './processWorkstations'
import {
  alignStarts,
  busyLabel,
  canCross,
  chainErrorsOf,
  chainRelations,
  clock,
  computeRows,
  crossedLot,
  errorMessage,
  estimateOf,
  fieldError,
  formatClock,
  formatDay,
  formatHours,
  fromRow,
  changedPayloadOf,
  payloadOf,
  referenceLabel,
  signature,
  toDate,
  typedOf,
  workstationKey,
  workstationOf,
} from './scheduleModel'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { isNoChanges } from '../../utils/changedFields'

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE, gap: 0 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: radius.lg, padding: 16, marginBottom: 16, ...cardShadow },
  summaryBody: { flex: 1, gap: 2 },
  summaryTitle: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  summaryText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: t.infoSoft, borderRadius: radius.card, padding: 12, marginBottom: 16 },
  noticeText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.text, lineHeight: 19 },
  item: { backgroundColor: t.surfaceAlt, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, padding: 14, marginBottom: 12, gap: 12 },
  itemError: { borderColor: t.danger },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexGrow: 1, flexBasis: '30%', backgroundColor: t.surface, borderRadius: radius.sm, paddingVertical: 8, paddingHorizontal: 10, gap: 2 },
  statLabel: { fontFamily: font.poppinsSemi, fontSize: 10, letterSpacing: 0.6, color: t.textMuted },
  statValue: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  statDanger: { color: t.danger },
  statHint: { fontFamily: font.inter, fontSize: 11, color: t.danger },
  calcError: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: t.dangerSoft, borderRadius: radius.sm, padding: 10 },
  calcErrorText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.dangerDark, lineHeight: 17 },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.chip, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: t.infoSoft },
  personBorrowed: { backgroundColor: t.tints.purple.bg },
  personText: { fontFamily: font.interSemi, fontSize: 12, color: t.text },
  personFrom: { fontFamily: font.inter, fontSize: 11, color: t.tints.purple.fg },
  actions: { flexDirection: 'row', gap: 10 },
  remove: { borderRadius: 22 },
  errorText: { fontFamily: font.inter, fontSize: 12, color: t.danger, lineHeight: 17 },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginBottom: 12 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 12,
    backgroundColor: t.surface,
    borderTopWidth: 1,
    borderTopColor: t.border,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
})

const EDITABLE = ['Por iniciar', 'En curso']

/**
 * Programación del turno (Schedule.js + ScheduleProductivity.js de la web) en tarjetas por puesto, para procesos que
 * se miden por unidades. Por cada puesto se agregan referencias con su hora de inicio y su grupo de trabajo (los del
 * puesto o prestados de otro puesto, `borrowed_from`), y el multiplicador si el puesto lo pide. Las unidades, el
 * tiempo estimado y la hora de fin se calculan en el celular igual que en la web. Los cambios se juntan y se guardan
 * de una vez (store / update / delete por fila); las filas que fallan quedan marcadas en rojo con el error del
 * servidor. Las filas que la estación ya inició no se editan.
 *
 * @param {string} id - Turno (productivity.id)
 * @param {Object} [shift] - Turno del listado (si no llega se consulta con find)
 * @param {string} [processName]
 * @param {boolean} [readOnly] - Solo consulta (pestaña «Programado» de los registros de trabajo): nunca se edita
 */
const ShiftSchedule = ({ id, shift: initialShift, processName, readOnly = false }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const confirm = useConfirm()
  const { can } = useAuth()

  const [shift, setShift] = useState(initialShift ?? null)
  const [rows, setRows] = useState(null)
  const [options, setOptions] = useState(null)
  const [items, setItems] = useState([])
  const [busy, setBusy] = useState(false)
  const [staffing, setStaffing] = useState(null)
  // Puestos que se agregaron a mano en esta sesión (los que ya tienen filas guardadas se ven siempre)
  const [shown, setShown] = useState([])
  const [now, setNow] = useState(() => new Date())
  const sequence = useRef(0)

  usePageAction(readOnly ? 'Registros de Trabajo' : 'Programación del Turno')

  // Hora actual para el estado del turno y las filas en curso (cada 30 s)
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])

  // Sin el turno en memoria (por ejemplo, se abrió desde otro lado) se consulta
  useEffect(() => {
    if (shift) return
    let active = true
    ProductivityService.find(id)
      .then((response) => active && setShift(response.data?.productivity ?? null))
      .catch((error) => {
        if (!active) return
        toast.error(errorMessage(error, 'No se pudo consultar el turno'))
        setRows([])
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const status = shift ? shiftStatus(shift, now) : null
  const running = status === 'En curso'
  const editable = !readOnly && !!shift && EDITABLE.includes(status) && !shift.deleted_at
  const shiftStart = shift ? toDate(`${shift.date} ${shift.start_time}`) : null
  const shiftEnd = shift ? toDate(`${shift.date} ${shift.end_time}`) : null

  // Filas guardadas y, si se puede programar, las opciones (referencias, puestos, estimados y ocupados)
  const fetchSchedule = (canEdit) => Promise.all([ProductivityService.workLogs(id), canEdit ? fetchOptions() : Promise.resolve(null)])
  // El backend solo trae los ocupados (options.busy): los puestos salen del proceso del turno (workstationsOf) y, por
  // puesto, las referencias con su estimado vienen de production_orders/all (como Schedule.js de la web). Se arma el
  // mismo objeto { busy, references, workstations, estimates } que usan los cálculos del celular
  const fetchOptions = async () => {
    const stations = workstationsOf(shift?.model)
    // Como la web: si las referencias de un puesto no se pueden consultar, ese puesto queda sin referencias (no se cae todo)
    let failedStations = 0
    const [busy, ...lists] = await Promise.all([
      ProductivityService.scheduleOptions(id),
      ...stations.map((station) =>
        ProductivityService.scheduleReferences(shift.model_id, station.model_type, station.model_id, shift.id).catch(() => {
          failedStations += 1
          return null
        }),
      ),
    ])
    if (failedStations) toast.error('No se pudieron consultar las referencias de algún puesto de trabajo')
    const orders = lists.map((response) => response?.data?.production_orders ?? [])
    return {
      data: {
        busy: busy.data?.busy ?? [],
        // Primer proceso sin cadena: se programa por lote, con la hora de fin que digita quien programa
        by_lot: !!busy.data?.by_lot,
        // Referencias que se pueden programar en cada puesto (con la fecha que les puso Gestión de Producción)
        // `previous`: puestos anteriores de la cadena para esa referencia (PARCHE antes que RELOJERA)
        orders: Object.fromEntries(stations.map((station, index) => [workstationKey(station.model_type, station.model_id), orders[index].map((order) => ({ value: order.id, label: referenceLabel(order), planned_date: order.planned_date, previous_missing: order.previous_missing ?? [], previous: order.previous ?? [] }))])),
        // Puestos que un mismo grupo puede trabajar a la vez (grupos paralelos del proceso)
        parallel_groups: busy.data?.parallel_groups ?? [],
        workstations: stations,
        references: [...new Map(orders.flat().map((order) => [order.id, { production_order: order }])).values()],
        estimates: stations.flatMap((station, index) =>
          orders[index].map((order) => ({ ...order.estimate, allowed: true, production_order_id: order.id, model_type: station.model_type, model_id: station.model_id })),
        ),
      },
    }
  }
  // Las filas guardadas traen lo del puesto dentro de `settings`; la pantalla las lee planas (scanned_at, scheduled, multiplier)
  const flatRow = (row) => ({ ...row, scanned_at: row.settings?.scanned_at ?? null, scheduled: row.settings?.scheduled ?? null, multiplier: row.settings?.multiplier ?? null })
  const applySchedule =
    (build = (list) => list.map(fromRow)) =>
    ([details, available]) => {
      const list = (details.data?.productivity_details ?? []).map(flatRow)
      setRows(list)
      setOptions(available?.data ?? null)
      setItems(build(list))
    }
  const failSchedule = (error) => {
    setRows((current) => current ?? [])
    toast.error(errorMessage(error, 'No se pudo consultar la programación'))
  }
  const load = (build) => fetchSchedule(editable).then(applySchedule(build)).catch(failSchedule)

  // Se carga cuando se conoce el turno y otra vez si deja de poderse editar (por ejemplo, terminó con la pantalla
  // abierta: ya no se piden las opciones). Sin setState antes de la respuesta
  const shiftId = shift?.id
  useEffect(() => {
    if (!shiftId) return
    fetchSchedule(editable).then(applySchedule()).catch(failSchedule)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shiftId, editable])

  const workstations = options?.workstations ?? []
  // Etiqueta de la referencia elegida en una fila: la de la lista del puesto o, si ya no está disponible, la de la fila
  // guardada (como selectedReference de la web)
  const labelOfItem = (item) =>
    item.production_order_id
      ? ((options?.orders?.[item.workstation] ?? []).find((option) => option.value === item.production_order_id)?.label ?? referenceLabel(item.row?.production_order))
      : ''

  // Anteriores de la cadena donde la referencia aún no está programada en esta pantalla (previous_missing del servidor)
  const missingOf = (productionOrderId, workstation, list) =>
    ((options?.orders?.[workstation] ?? []).find((option) => option.value === productionOrderId)?.previous_missing ?? []).filter(
      (previous) =>
        !list.some(
          (other) =>
            !other.removed &&
            other.production_order_id === productionOrderId &&
            // Con uno de los puestos donde se cumple el paso basta (`workstations`)
            [previous, ...(previous.workstations ?? [])].some((item) => other.workstation === workstationKey(item.model_type, item.model_id)),
        ),
    )

  // Si una fila se queda sin su anterior (se quitó la referencia de Parche), la que dependía de ella (Relojera) sale también
  const dropOrphans = (list) => {
    const orphan = list.find((item) => !item.removed && item.production_order_id && missingOf(item.production_order_id, item.workstation, list).length)
    if (!orphan) return list
    return dropOrphans(orphan.id ? list.map((item) => (item.key === orphan.key ? { ...item, removed: true } : item)) : list.filter((item) => item.key !== orphan.key))
  }
  const active = items.filter((item) => !item.removed).sort((a, b) => a.seq - b.seq)
  const calcs = shift ? computeRows(active, options, shift, now) : {}
  // Cadena de puestos (anteriores de cada referencia) y grupos paralelos, para acomodar horas y validar cruces
  const relations = chainRelations(options)
  const changes =
    items.filter((item) => !item.id).length + items.filter((item) => item.id && (item.removed || signature(item) !== item.original)).length

  // Al cambiar una fila se acomodan solas las horas de inicio que nadie ha editado a mano (alignStarts de la web)
  const changeItem = (key, values) =>
    setItems((current) => {
      const next = dropOrphans(current.map((item) => (item.key === key ? { ...item, ...values, errors: {}, touched: item.touched || !('start' in values) } : item)))
      return alignStarts(
        next,
        computeRows(next.filter((item) => !item.removed).sort((a, b) => a.seq - b.seq), options, shift, now),
        (workstation) => !!options?.by_lot || typedOf(options, workstation),
        (item, other) => other.workstation === item.workstation || estimateOf(options, item.production_order_id, item.workstation)?.step === estimateOf(options, other.production_order_id, other.workstation)?.step,
        running ? clock(new Date()) : '',
        relations.isAncestor,
        relations.isShared,
        { key, values },
      )
    })

  // Nueva fila en el puesto: empieza cuando termina la última del puesto (o al inicio del turno / en un minuto si ya
  // está en curso) y con el mismo grupo de la fila anterior o los empleados del puesto
  const addItem = (key) => {
    const module = active.filter((item) => item.workstation === key)
    const ends = module.map((item) => calcs[item.key]?.end).filter(Boolean)
    const next = new Date()
    next.setSeconds(0, 0)
    next.setMinutes(next.getMinutes() + 1)
    const floor = running && next > shiftStart ? next : shiftStart
    const last = ends.length ? new Date(Math.max(floor, ...ends)) : floor
    const previous = module[module.length - 1]
    sequence.current += 1
    setItems((current) => [
      ...current,
      {
        key: `new-${sequence.current}`,
        seq: 1e9 + sequence.current,
        id: null,
        workstation: key,
        production_order_id: null,
        start: clock(last > shiftStart ? last : shiftStart),
        defaultStart: clock(last > shiftStart ? last : shiftStart),
        units: '',
        end: '',
        employees: previous ? previous.employees : (workstationOf(options, key)?.employees ?? []).map((employee) => employee.id),
        multiplier: '',
        removed: false,
        errors: {},
      },
    ])
  }

  const removeItem = (item) =>
    item.id ? changeItem(item.key, { removed: true }) : setItems((current) => dropOrphans(current.filter((other) => other.key !== item.key)))

  // Puestos del selector «Puestos de trabajo»: se ven los que se agregaron y los que ya tienen filas (sin quitar)
  const visible = (key) => shown.includes(key) || items.some((item) => item.workstation === key && !item.dropped)
  const hasStarted = (key) => items.some((item) => item.workstation === key && item.locked)
  const hasSaved = (key) => items.some((item) => item.workstation === key && item.id)
  const programmedCount = (key) => active.filter((item) => item.workstation === key && item.production_order_id).length

  const addWorkstation = (key) => {
    setShown((current) => [...current, key])
    setItems((current) => current.map((item) => (item.workstation === key && item.dropped ? { ...item, removed: false, dropped: false, errors: {} } : item)))
  }

  // Retirar un puesto: lo guardado se marca para quitar (se borra al guardar) y lo nuevo se descarta
  const removeWorkstation = (key) => {
    setShown((current) => current.filter((other) => other !== key))
    setItems((current) =>
      current.filter((item) => item.workstation !== key || item.id).map((item) => (item.workstation === key ? { ...item, removed: true, dropped: true, errors: {} } : item)),
    )
  }

  // Selector de puestos: al marcar uno se agrega; al desmarcarlo se avisa si tenía referencias programadas. No se
  // puede retirar uno que la estación ya inició ni, sin permiso productivity.productivity_details.delete, uno con filas guardadas
  const changeWorkstations = async (keys) => {
    const added = keys.find((key) => !visible(key))
    if (added) {
      addWorkstation(added)
      return
    }
    const retired = workstations.map((item) => workstationKey(item.model_type, item.model_id)).find((key) => visible(key) && !keys.includes(key))
    if (!retired) return
    if (hasStarted(retired) || (hasSaved(retired) && !can('productivity.productivity_details.delete'))) {
      toast.error('No se puede retirar: ya se empezó a trabajar o no tienes permiso')
      return
    }
    const count = programmedCount(retired)
    if (count) {
      const name = workstationOf(options, retired)?.name
      const ok = await confirm({
        icon: 'warning',
        title: 'Retirar puesto de trabajo',
        message: `${name} tiene ${count === 1 ? 'una referencia programada' : `${count} referencias programadas`} y esa programación se va a perder.`,
        question: '¿Seguro que deseas retirarlo?',
        confirmText: 'Sí, retirar',
        cancelText: 'Cancelar',
        danger: true,
      })
      if (!ok) return
    }
    removeWorkstation(retired)
  }

  // Datos de la hoja de empleados de la fila abierta
  const staffingItem = items.find((item) => item.key === staffing?.key)
  const staffingContext = staffingItem
    ? (() => {
        const module = workstationOf(options, staffingItem.workstation)
        const others = workstations.filter((item) => workstationKey(item.model_type, item.model_id) !== staffingItem.workstation)
        const range = calcs[staffingItem.key]
        const busyOf = (employeeId) => busyLabel(staffingItem, employeeId, { active, calcs, options, isShared: relations.isShared })
        return {
          module: module?.name,
          reference: labelOfItem(staffingItem),
          range: range?.start && range?.end ? `${formatClock(range.start)} a ${formatClock(range.end)}` : null,
          own: (module?.employees ?? []).map((employee) => ({ ...employee, busy: busyOf(employee.id) })),
          others: others.flatMap((item) => item.employees.map((employee) => ({ ...employee, module: item.name }))),
          modules: others.map((item) => ({ name: item.name, employees: item.employees.map((employee) => ({ ...employee, busy: busyOf(employee.id) })) })),
        }
      })()
    : null

  const toggleStaff = (employeeId) =>
    setStaffing((current) => ({
      ...current,
      employees: current.employees.includes(employeeId) ? current.employees.filter((item) => item !== employeeId) : [...current.employees, employeeId],
    }))

  const applyStaff = () => {
    changeItem(staffing.key, { employees: staffing.employees })
    setStaffing(null)
  }

  // Guarda todo: primero lo quitado, luego lo cambiado y al final lo nuevo (igual que la web)
  const saveAll = async () => {
    const pending = [
      ...items.filter((item) => item.id && item.removed),
      // Cambiadas y nuevas, primero las que tienen menos anteriores en la cadena (Parche antes que Relojera), como la web
      ...[...items.filter((item) => item.id && !item.removed && signature(item) !== item.original), ...items.filter((item) => !item.id)]
        .map((item, index) => ({ item, index }))
        .sort((a, b) => {
          const chainDepth = (item) =>
            (options?.orders?.[item.workstation] ?? []).find((option) => option.value === item.production_order_id)?.previous?.length ?? 0
          return chainDepth(a.item) - chainDepth(b.item) || a.index - b.index
        })
        .map(({ item }) => item),
    ]
    const pendingEmployees = Object.fromEntries(pending.filter((item) => item.id && !item.removed).map((item) => [item.id, item.employees]))
    const failed = {}
    setBusy(true)
    for (const item of pending) {
      const settings = { typed: typedOf(options, item.workstation), byLot: !!options?.by_lot, pending: pendingEmployees }
      // Fila guardada: solo lo que cambió (si no cambió nada, no se llama); fila nueva: el cuerpo completo
      const changes = item.id && !item.removed ? changedPayloadOf(item, settings) : null
      if (changes && Object.keys(changes).length === 1) continue
      const payload = changes ?? payloadOf(item, id, settings)
      try {
        if (item.removed) await ProductivityService.scheduleRemove(item.id)
        else if (item.id) await ProductivityService.scheduleUpdate(item.id, payload)
        else await ProductivityService.scheduleStore(payload)
      } catch (error) {
        // «Sin cambios» (llave fields) no es un fallo: la fila ya estaba así
        if (isNoChanges(error)) continue
        failed[item.key] = error?.errors ?? { id: [errorMessage(error, 'No se pudo guardar')] }
      }
    }
    await load((list) => [
      ...list.map(fromRow).map((item) => {
        const failure = pending.find((other) => other.key === item.key && failed[other.key])
        if (!failure) return item
        return failure.removed ? { ...item, errors: failed[failure.key] } : { ...failure, original: item.original, errors: failed[failure.key] }
      }),
      ...pending.filter((item) => !item.id && failed[item.key]).map((item) => ({ ...item, errors: failed[item.key] })),
    ])
    setBusy(false)
    const count = Object.keys(failed).length
    if (count) toast.error(`${count === 1 ? 'Un cambio no se guardó' : `${count} cambios no se guardaron`}; revisa las tarjetas marcadas en rojo`)
    else toast.success('Programación guardada')
  }

  const discard = async () => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Descartar cambios',
      message: 'Se perderán los cambios que no has guardado en la programación.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, descartar',
      cancelText: 'No, seguir editando',
      danger: true,
    })
    if (ok) setItems(rows.map(fromRow))
  }

  const multiplierOf = (item) => {
    const multiplier = estimateOf(options, item.production_order_id, item.workstation)?.multiplier
    return multiplier?.mode === 'manual' ? multiplier : null
  }

  // Fin calculado: en rojo con aviso si se pasa del fin del turno
  const endStat = (end) => (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>FIN</Text>
      <Text style={[styles.statValue, end && end > shiftEnd && styles.statDanger]}>{end ? formatClock(end) : '—'}</Text>
      {end && end > shiftEnd ? <Text style={styles.statHint}>Fuera del turno</Text> : null}
    </View>
  )

  const peopleOf = (item, row) => {
    const list = row
      ? (row.employees ?? []).map((employee) => ({
          id: employee.id,
          name: [employee.person?.names, employee.person?.last_names].filter(Boolean).join(' ') || '—',
          from: employee.borrowed_from,
        }))
      : item.employees.map((employeeId) => {
          const own = workstationOf(options, item.workstation)?.employees?.find((employee) => employee.id === employeeId)
          if (own) return { id: employeeId, name: own.name, from: null }
          const other = workstations.find((module) => module.employees.some((employee) => employee.id === employeeId))
          return { id: employeeId, name: other?.employees.find((employee) => employee.id === employeeId)?.name ?? `#${employeeId}`, from: other?.name }
        })
    if (!list.length) return <Text style={styles.errorText}>Sin grupo de trabajo.</Text>
    return (
      <View style={styles.people}>
        {list.map((person) => (
          <View key={person.id} style={[styles.person, person.from && styles.personBorrowed]}>
            <Text style={styles.personText} numberOfLines={1}>
              {person.name}
            </Text>
            {person.from ? <Text style={styles.personFrom}>· {String(person.from).toUpperCase()}</Text> : null}
          </View>
        ))}
      </View>
    )
  }

  // Fila guardada que no se edita (ya iniciada en la estación, o turno sin edición)
  const lockedCard = (row, index) => (
    <Reveal key={`row-${row.id}`} index={index}>
      <View style={styles.item}>
        <View style={styles.itemHead}>
          <Text style={styles.itemTitle} numberOfLines={1}>
            {referenceLabel(row.production_order) || '—'}
          </Text>
          {row.scanned_at ? <StatusPill label={row.end ? 'Terminado' : 'En curso'} tone={row.end ? 'gray' : 'success'} /> : null}
        </View>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>UNIDADES</Text>
            <Text style={styles.statValue}>{formatNumber(row.scheduled?.units)}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>INICIO</Text>
            <Text style={styles.statValue}>{formatClock(toDate(row.scheduled?.start ?? row.start)) || '—'}</Text>
          </View>
          {endStat(toDate(row.scheduled?.end))}
          <View style={styles.stat}>
            <Text style={styles.statLabel}>TIEMPO</Text>
            <Text style={styles.statValue}>{formatHours(row.scheduled?.minutes) || '—'}</Text>
          </View>
        </View>
        {peopleOf(null, row)}
      </View>
    </Reveal>
  )

  // Fila editable
  const editCard = (item, index) => {
    const calc = calcs[item.key] ?? {}
    const errors = item.errors ?? {}
    const hasErrors = Object.keys(errors).length > 0
    // Referencias del puesto (sin las que esperan un anterior de la cadena que aún no está programado): primero las
    // programadas para el día del turno y después las demás, y a estas últimas se les dice para cuándo estaban
    const all = (options?.orders?.[item.workstation] ?? []).filter((option) => !missingOf(option.value, item.workstation, items).length)
    const planned = all.filter((option) => option.planned_date === shift.date)
    const describe = (option) => ({
      ...option,
      summary: option.label,
      label: option.planned_date === shift.date ? option.label : `${option.label} · ${option.planned_date ? `Programada para el ${formatDay(option.planned_date)}` : 'Sin fecha'}`,
    })
    const listed = planned.length
      ? [
          ...planned.map((option) => ({ ...describe(option), groups: [`Programadas para el ${formatDay(shift.date)}`] })),
          ...all.filter((option) => option.planned_date !== shift.date).map((option) => ({ ...describe(option), groups: ['Otras referencias'] })),
        ]
      : all.map(describe)
    // Una referencia elegida que ya no está disponible se sigue mostrando con la etiqueta de la fila
    const available =
      item.production_order_id && !listed.some((option) => option.value === item.production_order_id)
        ? [...listed, { value: item.production_order_id, label: labelOfItem(item), summary: labelOfItem(item), groups: listed.some((option) => option.groups) ? ['Otras referencias'] : undefined }]
        : listed
    const typed = typedOf(options, item.workstation)
    const chainErrors = chainErrorsOf(item, active, calcs, options, relations, shift.date)
    const lotErrors = crossedLot(item, active, calcs, (a, b) => canCross(options, a, b, relations)).map(
      (other) =>
        `${labelOfItem(item)} está programada en ${workstationOf(options, other.workstation)?.name ?? 'otro puesto'} de ${formatClock(calcs[other.key].start)} a ${calcs[other.key].end ? formatClock(calcs[other.key].end) : '(sin hora fin)'} con otro grupo. Programa ${workstationOf(options, item.workstation)?.name ?? 'este puesto'} con el mismo grupo${calcs[other.key].end ? ` o después de las ${formatClock(calcs[other.key].end)}` : ''}.`,
    )
    const multiplier = multiplierOf(item)
    const general = fieldError(errors, 'model_id', 'model_type', 'productivity_id', 'id')
    return (
      <Reveal key={item.key} index={index}>
        <View style={[styles.item, hasErrors && styles.itemError]}>
          <View style={styles.itemHead}>
            <Text style={styles.itemTitle} numberOfLines={1}>
              {labelOfItem(item) || 'Nueva referencia'}
            </Text>
            {!item.id ? <StatusPill label="Sin guardar" tone="warning" /> : signature(item) !== item.original ? <StatusPill label="Modificada" tone="warning" /> : null}
          </View>

          <SelectField
            icon="tag"
            label="Referencia"
            required
            options={available}
            value={item.production_order_id}
            onChange={(value) =>
              changeItem(item.key, {
                production_order_id: value ?? null,
                multiplier: estimateOf(options, value ?? null, item.workstation)?.last_multiplier ?? item.multiplier,
              })
            }
            errors={fieldError(errors, 'production_order_id')}
            placeholder="Seleccionar referencia..."
          />
          <TimeField label="Hora de inicio" required value={item.start} onChange={(value) => changeItem(item.key, { start: value, startEdited: true })} errors={[...fieldError(errors, 'start'), ...lotErrors, ...chainErrors]} />
          {options?.by_lot ? <TimeField label="Hora de fin" required value={item.end ?? ''} onChange={(value) => changeItem(item.key, { end: value })} errors={fieldError(errors, 'end')} /> : null}
          {typed ? (
            <InputField
              icon="hash"
              label="Unidades de la tanda"
              required
              keyboardType="number-pad"
              value={String(item.units ?? '')}
              onChangeText={(text) => changeItem(item.key, { units: text.replace(/[^0-9]/g, '') })}
              errors={fieldError(errors, 'units')}
              placeholder="Unidades"
            />
          ) : null}
          {multiplier ? (
            <InputField
              icon="x"
              label={multiplier.label}
              required
              keyboardType="number-pad"
              value={String(item.multiplier ?? '')}
              onChangeText={(text) => changeItem(item.key, { multiplier: text.replace(/[^0-9.]/g, '') })}
              errors={fieldError(errors, 'multiplier')}
              placeholder="1"
            />
          ) : null}

          <View style={styles.stats}>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>UNIDADES</Text>
              <Text style={styles.statValue}>{calc.units === null || calc.units === undefined ? '—' : formatNumber(calc.units)}</Text>
            </View>
            {endStat(calc.end)}
            <View style={styles.stat}>
              <Text style={styles.statLabel}>TIEMPO</Text>
              <Text style={styles.statValue}>{calc.error ? '—' : formatHours(calc.minutes) || '—'}</Text>
            </View>
          </View>
          {calc.error ? (
            <View style={styles.calcError}>
              <Feather name="alert-triangle" size={14} color={theme.dangerDark} style={{ marginTop: 2 }} />
              <Text style={styles.calcErrorText}>{calc.error}</Text>
            </View>
          ) : null}

          {peopleOf(item, null)}
          {fieldError(errors, 'employees').map((message, position) => (
            <Text key={`e-${position}`} style={styles.errorText}>
              {message}
            </Text>
          ))}
          {general.map((message, position) => (
            <Text key={`g-${position}`} style={styles.errorText}>
              {message}
            </Text>
          ))}

          <View style={styles.actions}>
            <Button
              title="Empleados"
              icon="users"
              variant="add"
              size="sm"
              disabled={busy || (!!item.id && !can('productivity.productivity_details.update'))}
              onPress={() => setStaffing({ key: item.key, employees: item.employees })}
              style={{ flex: 1 }}
            />
            <PressableScale
              scaleTo={0.9}
              style={[styles.remove, (busy || (!!item.id && !can('productivity.productivity_details.delete'))) && { opacity: 0.45 }]}
              disabled={busy || (!!item.id && !can('productivity.productivity_details.delete'))}
              onPress={() => removeItem(item)}
              accessibilityRole="button"
              accessibilityLabel="Quitar referencia"
            >
              <IconBadge icon="trash-2" tone="danger" size={42} round />
            </PressableScale>
          </View>
        </View>
      </Reveal>
    )
  }

  if (!shift || rows === null) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CONSULTANDO LA PROGRAMACIÓN...</Text>
        </Spinner>
      </View>
    )
  }

  const planning = editable && !!options
  // Puestos: al programar, todos los del proceso (aunque no tengan filas); si no, los que tienen filas guardadas
  const modules = planning
    ? workstations
        .filter((item) => visible(workstationKey(item.model_type, item.model_id)))
        .map((item) => {
          const key = workstationKey(item.model_type, item.model_id)
          return { key, name: item.name, count: item.employees.length, list: active.filter((other) => other.workstation === key) }
        })
    : rows.reduce((groups, row) => {
        const key = workstationKey(row.model_type, row.model_id)
        const group = groups.find((item) => item.key === key)
        if (group) group.list.push(row)
        else groups.push({ key, name: row.model?.name ?? '', list: [row] })
        return groups
      }, [])

  const title = processName ?? shift.model?.name ?? 'Turno'

  return (
    <FormScreen dirty={editable && changes > 0 && !busy}>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.summary}>
          <IconBadge icon="calendar" tint="blue" size={48} />
          <View style={styles.summaryBody}>
            <Text style={styles.summaryTitle}>{title}</Text>
            <Text style={styles.summaryText}>
              Turno del {shift.date} · {formatTime(shift.start_time)} a {formatTime(shift.end_time)}
            </Text>
          </View>
          <StatusPill label={shift.deleted_at ? 'Inactivo' : status} tone={shiftTone({ ...shift, status })} />
        </View>

        {!editable && !readOnly ? (
          <View style={styles.notice}>
            <Feather name="info" size={16} color={theme.blue} style={{ marginTop: 2 }} />
            <Text style={styles.noticeText}>
              {shift.deleted_at ? 'El turno está desactivado: ' : 'El turno ya terminó: '}la programación solo se puede consultar.
            </Text>
          </View>
        ) : null}

        {planning ? (
          <View pointerEvents={busy || !can('productivity.productivity_details.store') ? 'none' : 'auto'} style={(busy || !can('productivity.productivity_details.store')) && { opacity: 0.6 }}>
            <MultiSelectField
              icon="grid"
              label={`Puestos de trabajo (${modules.length})`}
              options={workstations.map((item) => ({ value: workstationKey(item.model_type, item.model_id), label: item.group ? `${item.group} · ${item.name}` : item.name }))}
              value={workstations.map((item) => workstationKey(item.model_type, item.model_id)).filter(visible)}
              onChange={changeWorkstations}
              placeholder="Elige los puestos que vas a programar"
            />
          </View>
        ) : null}

        {modules.length === 0 ? (
          <PageCard>
            <EmptyState
              icon="calendar"
              title="Sin programación"
              text={planning ? 'Agrega los puestos de trabajo que vas a programar en este turno.' : 'Aún no hay referencias programadas en este turno.'}
              compact
            />
          </PageCard>
        ) : (
          modules.map((module) => (
            <PageCard
              key={module.key}
              title={module.name}
              aside={<StatusPill label={`${module.list.length} ${module.list.length === 1 ? 'referencia' : 'referencias'}`} tone={module.list.length ? 'info' : 'gray'} />}
            >
              {module.list.length === 0 ? <Text style={styles.empty}>Sin referencias programadas en este puesto.</Text> : null}
              {module.list.map((entry, index) => {
                if (!planning) return lockedCard(entry, index)
                if (entry.locked) return lockedCard(entry.row, index)
                return editCard(entry, index)
              })}
              {planning ? (
                <Button
                  title="Agregar referencia"
                  icon="plus"
                  variant="add"
                  size="sm"
                  disabled={busy || !can('productivity.productivity_details.store')}
                  onPress={() => addItem(module.key)}
                />
              ) : null}
            </PageCard>
          ))
        )}
      </FormScroll>

      {planning && changes > 0 ? (
        <FormFooter style={styles.footer}>
          <Button title="Descartar" variant="light" disabled={busy} onPress={discard} style={{ flex: 1 }} />
          <Button title={`Guardar (${changes})`} icon="save" variant="save" loading={busy} disabled={busy} onPress={saveAll} style={{ flex: 1.4 }} />
        </FormFooter>
      ) : null}

      <ScheduleEmployeesSheet
        staffing={staffing}
        context={staffingContext}
        onToggle={toggleStaff}
        onBorrow={(employeeId) => setStaffing((current) => ({ ...current, employees: [...current.employees, employeeId] }))}
        onClose={() => setStaffing(null)}
        onApply={applyStaff}
      />
    </FormScreen>
  )
}

export default ShiftSchedule

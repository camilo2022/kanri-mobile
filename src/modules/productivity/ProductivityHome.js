import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import ProductivityService from '../../services/productivity.service'
import { open } from '../../navigation/params'
import { processesService } from '../../services/processes.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import Fab from '../../components/Fab'
import FilterChips from '../../components/FilterChips'
import IconBadge from '../../components/IconBadge'
import PageCard from '../../components/PageCard'
import PressableScale from '../../components/PressableScale'
import Reveal from '../../components/Reveal'
import StatusPill from '../../components/StatusPill'
import { DateField, SelectField } from '../../components/forms'
import { formatDuration, formatNumber, formatPercent, formatTime, percentTone, shiftTone } from './format'
import { withShiftData } from './shiftModel'
import { errorMessage } from './scheduleModel'

// Filtros del listado: el servidor trae los turnos del proceso (en el rango de fechas elegido, incluidos los
// desactivados) y aquí se separan por estado, que se calcula en el celular
const FILTERS = [
  { value: 'all', label: 'Todos' },
  { value: 'Por iniciar', label: 'Por iniciar' },
  { value: 'En curso', label: 'En curso' },
  { value: 'Terminado', label: 'Terminados' },
  { value: 'inactive', label: 'Inactivos' },
]

// Orden del listado (columnas que acepta el backend; la web ordena por estas tres)
const SORTS = [
  { value: 'date', label: 'Fecha' },
  { value: 'start_time', label: 'Hora inicio' },
  { value: 'end_time', label: 'Hora fin' },
]

// Los turnos cuelgan de un proceso: así lo espera el backend en model_type
const MODEL_TYPE = 'App\\Models\\Process'

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  intro: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginBottom: 14 },
  placeholderBox: { alignItems: 'center', paddingVertical: 36, gap: 10 },
  placeholderTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis, textAlign: 'center' },
  placeholderText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center' },
  processCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.infoSoft, borderRadius: radius.card, padding: 16 },
  processIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  processBody: { flex: 1, gap: 2 },
  processLabel: { fontFamily: font.poppinsSemi, fontSize: 11, letterSpacing: 1, color: t.navyText },
  processName: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  processDescription: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  sectionTitle: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500, marginTop: 6 },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  dates: { flexDirection: 'row', gap: 10 },
  dateCol: { flex: 1 },
  clearDates: { alignSelf: 'flex-start', marginTop: -6 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 10, ...cardShadow },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardInactive: { opacity: 0.6 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  date: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  idText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted, marginTop: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lineText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.gray700 },
  compliance: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 2 },
  complianceText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
})

/**
 * Gestión de productividad (Productivity.js de la web): se elige un proceso, se ven sus turnos y, por cada turno,
 * una hoja de acciones con Ver registros de trabajo, Editar y Desactivar/Activar. El botón "+" programa un turno.
 * El puesto de trabajo con QR es otra pantalla (/productivity/workstation).
 */
const ProductivityHome = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()

  const [processes, setProcesses] = useState(null)
  const [processId, setProcessId] = useState(null)
  const [process, setProcess] = useState(null)
  const [loadingProcess, setLoadingProcess] = useState(false)
  const [shifts, setShifts] = useState([])
  const [loadingShifts, setLoadingShifts] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState('all')
  // Rango de fechas del listado (date_from / date_to de la web)
  const [dates, setDates] = useState({ from: '', to: '' })
  const [selected, setSelected] = useState(null)
  // Orden: tocar la columna activa invierte la dirección; otra columna empieza en descendente (como la web)
  const [sort, setSort] = useState({ column: 'date', dir: 'desc' })

  usePageAction('Eficiencia')

  // Solo cuenta la última petición: si se cambia de proceso mientras llega otra respuesta, se descarta la vieja
  const request = useRef(0)
  const loadShifts = useCallback(
    async (id, { silent = false } = {}) => {
      const current = ++request.current
      if (!silent) setLoadingShifts(true)
      try {
        // Igual que la web: más recientes primero y, si hay, el rango de fechas. with_trashed trae los desactivados
        // para el filtro "Inactivos" y la acción Activar
        const response = await ProductivityService.all({
          model_type: MODEL_TYPE,
          model_id: id,
          column: sort.column,
          dir: sort.dir,
          date_from: dates.from,
          date_to: dates.to,
          with_trashed: 1,
        })
        if (current !== request.current) return
        // El backend ya no manda status / produced / compliance: se calculan con productivity_details (shiftModel)
        const now = new Date()
        setShifts((response.data?.productivities ?? []).map((row) => withShiftData(row, now)))
      } catch (error) {
        if (current !== request.current) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar los turnos')
      } finally {
        if (current === request.current) {
          setLoadingShifts(false)
          setRefreshing(false)
        }
      }
    },
    [toast, dates, sort],
  )

  // Procesos con orden de producción (los que tienen turnos), una sola vez al abrir la pantalla
  useEffect(() => {
    processesService
      .all({ in_production_order: true })
      .then((response) => setProcesses((response.data?.processes ?? []).map((item) => ({ label: item.name, value: item.id }))))
      .catch((error) => {
        setProcesses([])
        toast.error(error?.error?.message ?? 'No se pudieron cargar los procesos')
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Al volver a la pantalla (por ejemplo, después de programar o editar un turno) se vuelve a pedir el listado
  useFocusEffect(
    useCallback(() => {
      if (processId) loadShifts(processId, { silent: true })
    }, [processId, loadShifts]),
  )

  const chooseProcess = async (id) => {
    setProcessId(id)
    setProcess(null)
    setShifts([])
    setFilter('all')
    if (!id) return
    // Los turnos los pide el efecto de la pantalla al cambiar el proceso (un solo pedido); aquí solo se marca la carga
    setLoadingShifts(true)
    setLoadingProcess(true)
    try {
      const response = await processesService.find(id)
      setProcess(response.data?.process ?? null)
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudo cargar el proceso')
      setProcessId(null)
    } finally {
      setLoadingProcess(false)
    }
  }

  // Desactivar o activar un turno, con confirmación (mismo texto que la web)
  const toggleShift = async (row) => {
    const active = !row.deleted_at
    const ok = await confirm({
      icon: 'warning',
      title: `${active ? 'Desactivar' : 'Activar'} Turno`,
      message: `Estás a punto de ${active ? 'desactivar' : 'activar'} el turno del`,
      emphasis: `${row.date} (${formatTime(row.start_time)} a ${formatTime(row.end_time)})`,
      question: '¿Deseas continuar?',
      confirmText: `Sí, ${active ? 'desactivar' : 'activar'}`,
      cancelText: 'No, cancelar',
      danger: active,
      success: !active,
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    try {
      const response = await (active ? ProductivityService.remove(row.id) : ProductivityService.restore(row.id))
      toast.success(response.message ?? `Turno ${active ? 'desactivado' : 'activado'} con éxito`)
      loadShifts(processId, { silent: true })
    } catch (error) {
      // El backend responde 422 con el motivo (ya inició, ya terminó o tiene programación / trabajo registrado):
      // se muestra ese mensaje, como la web, y no el genérico «Error de validación.»
      toast.error(errorMessage(error, 'No se pudo completar la acción'))
    }
  }

  // Las mismas acciones y permisos que la fila de la web
  const actionsFor = (row) => {
    const inactive = !!row.deleted_at
    return [
      // Historial de cambios del turno (el botón del reloj de la web, con el permiso productivity.audit)
      {
        icon: 'clock',
        label: 'Ver historial de cambios',
        disabled: !row.has_audits || !can('productivity.audit'),
        onPress: () => open(router, '/audit_timeline', { path: '/productivity', permission: 'productivity.audit', id: row.id, title: `Turno #${row.id}` }),
      },
      // Tablero del turno: solo si el turno ya tiene registros, programados o iniciados (como el botón de la web)
      ...((row.productivity_details ?? []).length > 0
        ? [
            {
              icon: 'layout',
              label: 'Tablero del turno',
              disabled: !can('productivity.find'),
              onPress: () => open(router, '/productivity/board', { id: row.id, processName: process?.name }),
            },
          ]
        : []),
      {
        icon: 'eye',
        label: 'Ver registros de trabajo',
        disabled: !can('productivity.find'),
        onPress: () => open(router, '/productivity/work-logs/view', { id: row.id }),
      },
      // Programación: procesos por unidades o por lotes (Corte se programa en cadena), turno activo y no terminado
      // (como el botón de la web)
      ...(['units', 'lots'].includes(process?.settings?.productivity_measurement) && !inactive && row.status !== 'Terminado'
        ? [
            {
              icon: 'calendar',
              label: 'Programación del turno',
              disabled: !can('productivity.store'),
              onPress: () => open(router, '/productivity/schedule', { id: row.id, shift: row, processName: process?.name }),
            },
          ]
        : []),
      {
        icon: 'edit-2',
        label: 'Editar turno',
        // Terminado o desactivado no se edita; en curso se abre y solo deja cambiar la hora de fin
        disabled: inactive || row.status === 'Terminado' || !can('productivity.find') || !can('productivity.update'),
        onPress: () => open(router, '/productivity/shift/edit', { id: row.id }),
      },
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar turno', success: true, disabled: !can('productivity.restore'), onPress: () => toggleShift(row) }
        : {
            icon: 'trash-2',
            label: 'Desactivar turno',
            danger: true,
            // Solo se puede desactivar antes de que inicie (el backend además exige que no tenga programación ni
            // trabajo registrado: ese caso llega como 422 con su mensaje, como en la web)
            disabled: row.status !== 'Por iniciar' || !can('productivity.delete'),
            onPress: () => toggleShift(row),
          },
    ]
  }

  const isLots = process?.settings?.productivity_measurement === 'lots'
  const visible = shifts.filter((row) => {
    if (filter === 'all') return true
    if (filter === 'inactive') return !!row.deleted_at
    return !row.deleted_at && row.status === filter
  })

  const renderCard = (row, index) => {
    const inactive = !!row.deleted_at
    const hasCompliance = isLots && row.compliance !== null && row.compliance !== undefined
    return (
      <Reveal key={row.id} index={index}>
        <PressableScale
          style={[styles.card, inactive && styles.cardInactive]}
          onPress={() => setSelected(row)}
          accessibilityRole="button"
          accessibilityLabel={`Turno del ${row.date}`}
        >
          <View style={styles.cardHead}>
            <IconBadge icon="clock" tone={shiftTone(row)} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={styles.date}>{row.date}</Text>
              <Text style={styles.idText}>
                #{row.id} · {formatTime(row.start_time)} a {formatTime(row.end_time)} · {formatDuration(row.duration_hours)}
              </Text>
            </View>
            <StatusPill label={inactive ? 'Inactivo' : row.status} tone={shiftTone(row)} />
          </View>
          {isLots ? (
            <View style={styles.line}>
              <Feather name="target" size={14} color={theme.gray500} />
              <Text style={styles.lineText}>
                Meta hora: {formatNumber(row.settings?.goal_hour)} · Meta día: {formatNumber(row.goal_day)} unidades
              </Text>
            </View>
          ) : null}
          {hasCompliance ? (
            <View style={styles.compliance}>
              <Text style={styles.complianceText}>
                {formatNumber(row.produced)} de {formatNumber(row.goal_day)} producidas
              </Text>
              <StatusPill label={formatPercent(row.compliance)} tone={percentTone(row.compliance)} />
            </View>
          ) : !isLots ? (
            <View style={styles.line}>
              <Feather name="package" size={14} color={theme.gray500} />
              <Text style={styles.lineText}>Producido: {formatNumber(row.produced)} unidades</Text>
            </View>
          ) : null}
        </PressableScale>
      </Reveal>
    )
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              if (!processId) {
                setRefreshing(false)
                return
              }
              setRefreshing(true)
              loadShifts(processId, { silent: true })
            }}
          />
        }
      >
        <PageCard>
          <Text style={styles.intro}>Selecciona el proceso del que deseas consultar sus registros de eficiencia.</Text>
          <SelectField
            icon="folder"
            label="Proceso"
            options={processes ?? []}
            value={processId}
            onChange={chooseProcess}
            placeholder={processes === null ? 'Cargando procesos...' : 'Seleccionar proceso...'}
          />
          {can('productivity.workstation') ? (
            <Button variant="primary" icon="camera" title="Escanear QR del puesto" onPress={() => router.push('/productivity/workstation')} />
          ) : null}
        </PageCard>

        {!processId ? (
          <EmptyState icon="folder" title="Ningún proceso seleccionado" text="Elige un proceso para comenzar la gestión." />
        ) : loadingProcess || !process ? (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO PROCESO...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            <View style={styles.processCard}>
              <View style={styles.processIcon}>
                <Feather name="folder" size={22} color={theme.onBrand} />
              </View>
              <View style={styles.processBody}>
                <Text style={styles.processLabel}>PROCESO ACTIVO</Text>
                <Text style={styles.processName}>{process.name}</Text>
                {process.description ? <Text style={styles.processDescription}>{process.description}</Text> : null}
              </View>
            </View>

            <Text style={styles.sectionTitle}>TURNOS</Text>
            <View style={styles.dates}>
              <View style={styles.dateCol}>
                <DateField
                  label="Desde"
                  value={dates.from}
                  onChange={(value) => setDates((current) => ({ ...current, from: value }))}
                  maximumDate={dates.to ? new Date(`${dates.to}T12:00:00`) : undefined}
                />
              </View>
              <View style={styles.dateCol}>
                <DateField
                  label="Hasta"
                  value={dates.to}
                  onChange={(value) => setDates((current) => ({ ...current, to: value }))}
                  minimumDate={dates.from ? new Date(`${dates.from}T12:00:00`) : undefined}
                />
              </View>
            </View>
            {dates.from || dates.to ? (
              <Button variant="ghost" size="sm" icon="x" title="Limpiar fechas" onPress={() => setDates({ from: '', to: '' })} style={styles.clearDates} />
            ) : null}
            <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
            <FilterChips
              options={SORTS.map((option) => ({
                ...option,
                icon: sort.column === option.value ? (sort.dir === 'asc' ? 'arrow-up' : 'arrow-down') : 'minus',
              }))}
              value={sort.column}
              onChange={(column) => setSort((current) => ({ column, dir: current.column === column && current.dir === 'desc' ? 'asc' : 'desc' }))}
            />
            {!loadingShifts ? (
              <Text style={styles.count}>
                {visible.length} {visible.length === 1 ? 'turno' : 'turnos'}
              </Text>
            ) : null}

            {loadingShifts ? (
              <View style={styles.center}>
                <Spinner />
                <Text style={styles.centerText}>CARGANDO REGISTROS...</Text>
              </View>
            ) : visible.length === 0 ? (
              <EmptyState
                icon="inbox"
                title="Sin turnos"
                text={
                  shifts.length === 0
                    ? dates.from || dates.to
                      ? 'No hay turnos en el rango de fechas elegido.'
                      : `No se han registrado turnos para el proceso "${process.name}".`
                    : 'No hay turnos con este filtro.'
                }
                compact
              />
            ) : (
              visible.map(renderCard)
            )}
          </>
        )}
      </ScrollView>

      {processId && process && can('productivity.store') ? (
        <Fab label="Programar turno" onPress={() => open(router, '/productivity/shift/create', { process: processId })} />
      ) : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Turno del ${selected.date}` : ''}
        subtitle={selected ? `${formatTime(selected.start_time)} a ${formatTime(selected.end_time)} · ${formatDuration(selected.duration_hours)}` : ''}
        actions={selected ? actionsFor(selected) : []}
      />
    </View>
  )
}

export default ProductivityHome

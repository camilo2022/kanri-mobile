import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useIsFocused } from 'expo-router'
import Spinner from '../../components/Spinner'
import EmptyState from '../../components/EmptyState'
import FilterChips from '../../components/FilterChips'
import PageCard from '../../components/PageCard'
import { DateField, SelectField } from '../../components/forms'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import ProductivityService from '../../services/productivity.service'
import { processesService } from '../../services/processes.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { WORKFLOW_TYPES } from '../../utils/workflowTypes'
import { formatTime } from '../productivity/format'
import ShiftBoard from './ShiftBoard'
import { IN_PROGRESS, shiftStatus, today } from './shiftDashboard'
import { NAV_SPACE } from '../../theme/layout'

/**
 * Tableros (/dashboards; views/pages/Dashboards.js de la web): se elige un proceso de la orden de producción y una
 * fecha, se listan los turnos de ese día y se arma el tablero del turno elegido con sus registros de trabajo. Mientras
 * el turno está en curso se vuelve a consultar cada minuto; también se puede tirar hacia abajo para refrescar.
 *
 * Permisos: la pantalla no tiene uno propio ni en la web ni en el backend; consume GET /workflow/processes/all y
 * /find (workflow.processes.*) y GET /productivity/all y /find (productivity.all, productivity.find). Sin estos dos
 * últimos no hay nada que mostrar, así que se avisa en vez de dejar fallar las peticiones.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  intro: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginBottom: 14 },
  sectionTitle: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  center: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

const REFRESH_MS = 60000

const DashboardsScreen = () => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const { can } = useAuth()

  usePageAction('Tableros')

  const [processes, setProcesses] = useState(null)
  const [processId, setProcessId] = useState(null)
  const [date, setDate] = useState(today)
  const [process, setProcess] = useState(null)
  const [shifts, setShifts] = useState(null) // null = consultando
  const [shiftId, setShiftId] = useState(null)
  const [board, setBoard] = useState({ data: null, updatedAt: null })
  const [refreshing, setRefreshing] = useState(false)

  const allowed = can('productivity.all') && can('productivity.find')

  // Procesos con orden de producción (los que tienen turnos), una sola vez
  useEffect(() => {
    if (!allowed) return
    let active = true
    processesService
      .all({ in_production_order: true })
      .then((response) => active && setProcesses((response.data?.processes ?? []).map((item) => ({ label: item.name, value: item.id }))))
      .catch((error) => {
        if (!active) return
        setProcesses([])
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar los procesos')
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed])

  // Proceso (con subprocesos y operaciones para las pestañas) y turnos del día; solo cuenta la última petición.
  // Los manejadores de proceso y fecha dejan `shifts` en null (consultando) antes de que corra este efecto
  const request = useRef(0)
  useEffect(() => {
    if (!processId) return
    const current = ++request.current
    Promise.all([
      processesService.find(processId),
      ProductivityService.all({ model_type: WORKFLOW_TYPES.process, model_id: processId, date, column: 'start_time', dir: 'asc' }),
    ])
      .then(([found, list]) => {
        if (current !== request.current) return
        const rows = (list.data?.productivities ?? []).filter((row) => !row.deleted_at)
        setProcess(found.data?.process ?? null)
        setShifts(rows)
        // Se conserva el turno elegido si sigue en la lista; si no, el que está en curso o el primero
        setShiftId((previous) => (rows.some((row) => row.id === previous) ? previous : ((rows.find((row) => (row.status ?? shiftStatus(row)) === IN_PROGRESS) ?? rows[0])?.id ?? null)))
      })
      .catch((error) => {
        if (current !== request.current) return
        setShifts([])
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar los turnos')
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processId, date])

  // Tablero del turno: se pide al elegirlo y, si está en curso, cada minuto
  const loadBoard = useCallback(
    async (id, { silent = false } = {}) => {
      try {
        const response = await ProductivityService.find(id)
        setBoard({ data: response.data?.productivity ?? null, updatedAt: Date.now() })
      } catch (error) {
        if (!silent) toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el tablero del turno')
      }
    },
    [toast],
  )

  // Solo con la pantalla enfocada: al abrir otra encima se detiene la consulta cada minuto y al volver se refresca
  const focused = useIsFocused()
  useEffect(() => {
    if (!shiftId || !focused) return
    let active = true
    const load = () => active && loadBoard(shiftId, { silent: true })
    load()
    const shift = (shifts ?? []).find((row) => row.id === shiftId)
    const timer = (shift?.status ?? shiftStatus(shift)) === IN_PROGRESS ? setInterval(load, REFRESH_MS) : null
    return () => {
      active = false
      if (timer) clearInterval(timer)
    }
  }, [shiftId, shifts, loadBoard, focused])

  const onRefresh = async () => {
    if (!shiftId) return
    setRefreshing(true)
    await loadBoard(shiftId)
    setRefreshing(false)
  }

  if (!allowed) {
    return (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <EmptyState icon="lock" tint="amber" title="Sin permiso para ver los tableros" text="Necesitas los permisos de productividad (consultar turnos) para armar el tablero. Pídelos al administrador." />
      </View>
    )
  }

  const current = board.data?.id === shiftId ? board.data : null
  const selected = processes?.find((item) => item.value === processId)

  const renderBody = () => {
    if (!processId) {
      return <EmptyState icon="layout" title="Ningún proceso seleccionado" text="Elige un proceso y una fecha para ver su tablero." />
    }
    if (shifts === null) {
      return (
        <View style={styles.center}>
          <Spinner />
          <Text style={styles.centerText}>CONSULTANDO LOS TURNOS...</Text>
        </View>
      )
    }
    if (shifts.length === 0) {
      return <EmptyState icon="calendar" tint="gray" title="Sin turnos" text={`No hay turnos de ${selected?.label ?? 'este proceso'} en esta fecha.`} compact />
    }
    return (
      <>
        {shifts.length > 1 ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.sectionTitle}>TURNOS</Text>
            <FilterChips
              options={shifts.map((row) => ({ value: row.id, label: `${formatTime(row.start_time)} a ${formatTime(row.end_time)}` }))}
              value={shiftId}
              onChange={(id) => {
                setShiftId(id)
                setBoard({ data: null, updatedAt: null })
              }}
            />
          </View>
        ) : null}
        {current ? (
          <ShiftBoard shift={current} process={process} updatedAt={board.updatedAt} />
        ) : (
          <View style={styles.center}>
            <Spinner />
            <Text style={styles.centerText}>ARMANDO EL TABLERO DEL TURNO...</Text>
          </View>
        )}
      </>
    )
  }

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={shiftId ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
    >
      <PageCard>
        <Text style={styles.intro}>Lo que se trabajó hora a hora en cada puesto: unidades, metas, eficiencia y referencias.</Text>
        <SelectField
          icon="folder"
          label="Proceso"
          options={processes ?? []}
          value={processId}
          onChange={(id) => {
            setProcessId(id)
            setProcess(null)
            setShifts(id ? null : [])
            setShiftId(null)
            setBoard({ data: null, updatedAt: null })
          }}
          placeholder={processes === null ? 'Cargando procesos...' : 'Seleccionar proceso...'}
        />
        <DateField
          label="Fecha"
          value={date}
          onChange={(value) => {
            setDate(value || today())
            if (processId) setShifts(null)
            setShiftId(null)
            setBoard({ data: null, updatedAt: null })
          }}
        />
        {processId && process ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Feather name="info" size={13} color={theme.gray500} />
            <Text style={styles.centerText}>{process.settings?.productivity_measurement === 'lots' ? 'MEDICIÓN POR LOTE' : 'MEDICIÓN POR UNIDADES'}</Text>
          </View>
        ) : null}
      </PageCard>

      {renderBody()}
    </ScrollView>
  )
}

export default DashboardsScreen

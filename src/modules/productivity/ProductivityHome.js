import { useCallback, useMemo, useRef, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import ProductivityService from '../../services/productivity.service'
import { open } from '../../navigation/params'
import { processesService } from '../../services/processes.service'
import WorkstationService from '../../services/workstation.service'
import { MY_WORKSTATIONS_PATH } from '../../utils/homePath'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import Fab from '../../components/Fab'
import IconBadge from '../../components/IconBadge'
import ListRow from '../../components/ListRow'
import PageCard from '../../components/PageCard'
import PressableScale from '../../components/PressableScale'
import Pagination from '../../components/Pagination'
import Reveal from '../../components/Reveal'
import StatusPill from '../../components/StatusPill'
import { DateField, SelectField } from '../../components/forms'
import { formatDuration, formatNumber, formatPercent, formatTime, complianceTone, shiftTone } from './format'
import { withShiftData } from './shiftModel'
import { errorMessage } from './scheduleModel'
import { referenceLabel } from '../dashboards/shiftDashboard'
import WorkstationScanner from '../workstation/WorkstationScanner'
import { workstationTokenFromText } from '../workstation/workstationModel'

// Los turnos cuelgan de un proceso: así lo espera el backend en model_type
const MODEL_TYPE = 'App\\Models\\Process'

// Permisos con los que se gestionan los procesos del usuario en esta pantalla
const PROCESS_PERMISSIONS = ['productivity.all', 'productivity.store', 'productivity.update']

const SCAN_HELP = 'Escanear otro puesto de trabajo'

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  // Franjas de la entrada: título en mayúsculas pequeñas grises y una línea fina
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  stripText: { fontFamily: font.poppinsSemi, fontSize: 11, letterSpacing: 1, color: t.gray500 },
  stripLine: { flex: 1, height: 1, backgroundColor: t.border },
  workRow: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  workCard: { flex: 1, minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: t.navy, borderRadius: radius.card, padding: 16, ...cardShadow },
  workBody: { flex: 1, gap: 2 },
  workLabel: { fontFamily: font.inter, fontSize: 12, color: t.onBrandMuted },
  workName: { fontFamily: font.montserratBold, fontSize: 16, color: t.onBrand },
  workPath: { fontFamily: font.inter, fontSize: 13, color: t.onBrandMuted },
  workLoading: { flex: 1, minHeight: 76, alignItems: 'center', justifyContent: 'center' },
  scanButton: { width: 76, minHeight: 76, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, ...cardShadow },
  // Sin puesto propio, escanear ocupa el lugar de la tarjeta del puesto: ancho completo con ícono y texto
  scanWide: { flex: 1, minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: t.surface, borderRadius: radius.card, borderWidth: 1.5, borderStyle: 'dashed', borderColor: t.navyText, padding: 16 },
  scanWideIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  scanWideTitle: { fontFamily: font.montserratBold, fontSize: 16, color: t.navyText },
  scanWideText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  runningStart: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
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

const Strip = ({ title }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.strip}>
      <Text style={styles.stripText} accessibilityRole="header" accessibilityLabel={title}>
        {title.toUpperCase()}
      </Text>
      <View style={styles.stripLine} />
    </View>
  )
}

/**
 * Entrada a Productividad (Productivity.js de la web), con hasta tres franjas:
 * - Registrar mi trabajo (permiso productivity.workstation): su puesto fijo y el lector de QR para entrar a otro. Con
 *   un trabajo en curso no aparece: solo se puede continuar.
 * - Trabajos en curso: los que tiene iniciados, en su puesto o prestado en otro.
 * - Gestionar un proceso: se elige uno de sus procesos, se ven sus turnos y, por cada turno, una hoja de acciones con Ver
 *   registros de trabajo, Editar y Desactivar/Activar. El botón "+" programa un turno.
 * Con un proceso elegido no aparece el puesto. Nunca entra sola a un puesto: la vista del puesto es otra pantalla
 * (/productivity/workstation) y siempre se abre con un toque.
 */
const ProductivityHome = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { user, can } = useAuth()

  // Procesos del usuario con orden de producción (los que tienen turnos): vienen en auth/user, así que cambian con
  // «Actualizar permisos». Sin permiso para gestionarlos, la lista queda vacía
  const processes = useMemo(
    () =>
      PROCESS_PERMISSIONS.some(can)
        ? (user?.processes ?? []).filter((item) => item.settings?.in_production_order).map((item) => ({ value: item.id, label: item.name }))
        : [],
    [user, can],
  )
  const [chosenId, setChosenId] = useState(null)
  // Si el proceso elegido ya no está en la lista, es como no haber elegido ninguno
  const processId = processes.some((item) => item.value === chosenId) ? chosenId : null
  const [process, setProcess] = useState(null)
  const [loadingProcess, setLoadingProcess] = useState(false)
  const [shifts, setShifts] = useState([])
  const [loadingShifts, setLoadingShifts] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  // Rango de fechas del listado (date_from / date_to de la web)
  const [dates, setDates] = useState({ from: '', to: '' })
  const [selected, setSelected] = useState(null)
  // Paginado como la web: página y registros por página; la respuesta trae meta.pagination
  const [paging, setPaging] = useState({ page: 1, per_page: 10 })
  const [pagination, setPagination] = useState({ total: 0, current_page: 1, total_pages: 1 })
  const changeDates = (next) => {
    setDates(next)
    setPaging((current) => ({ ...current, page: 1 }))
  }

  // Puesto fijo (own) y trabajos en curso (running) del usuario; null = todavía cargando
  const canWork = can('productivity.workstation')
  const [work, setWork] = useState(null)
  const [scanning, setScanning] = useState(false)

  usePageAction(scanning ? 'Escanear puesto de trabajo' : 'Eficiencia')

  const workRequest = useRef(0)
  const loadWork = useCallback(async () => {
    if (!canWork) return
    const current = ++workRequest.current
    const response = await WorkstationService.mine()
    if (current !== workRequest.current) return
    if (response.success) {
      setWork({ own: response.data.own, running: response.data.running })
      return
    }
    setWork((previous) => previous ?? { own: [], running: [] })
    toast.error(errorMessage(response.error, 'No se pudieron cargar tus puestos'))
  }, [canWork, toast])

  // Al abrir y al volver de la vista del puesto: pudo iniciar o terminar un trabajo
  useFocusEffect(
    useCallback(() => {
      loadWork()
    }, [loadWork]),
  )

  const openWorkstation = (token) => router.push({ pathname: '/productivity/workstation', params: { token } })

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
          page: paging.page,
          per_page: paging.per_page,
          column: 'date',
          dir: 'desc',
          date_from: dates.from,
          date_to: dates.to,
          with_trashed: 1,
        })
        if (current !== request.current) return
        // El backend ya no manda status / produced / compliance: se calculan con productivity_details (shiftModel)
        const now = new Date()
        setShifts((response.data?.productivities ?? []).map((row) => withShiftData(row, now)))
        setPagination(response.data?.meta?.pagination ?? { total: 0, current_page: 1, total_pages: 1 })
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
    [toast, dates, paging],
  )

  // Al volver a la pantalla (por ejemplo, después de programar o editar un turno) se vuelve a pedir el listado
  useFocusEffect(
    useCallback(() => {
      if (processId) loadShifts(processId, { silent: true })
    }, [processId, loadShifts]),
  )

  const chooseProcess = async (id) => {
    setChosenId(id)
    setProcess(null)
    setShifts([])
    setPaging((current) => ({ ...current, page: 1 }))
    if (!id) return
    // Los turnos los pide el efecto de la pantalla al cambiar el proceso (un solo pedido); aquí solo se marca la carga
    setLoadingShifts(true)
    setLoadingProcess(true)
    try {
      const response = await processesService.find(id)
      setProcess(response.data?.process ?? null)
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudo cargar el proceso')
      setChosenId(null)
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
      toast.info('Acción cancelada')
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
              disabled: !can('productivity.productivity_details.all'),
              onPress: () => open(router, '/productivity/board', { id: row.id, processName: process?.name }),
            },
          ]
        : []),
      {
        icon: 'eye',
        label: 'Ver registros de trabajo',
        disabled: !can('productivity.productivity_details.all'),
        onPress: () => open(router, '/productivity/work-logs/view', { id: row.id }),
      },
      // Programación: procesos por unidades o por lotes (Corte se programa en cadena), turno activo y no terminado
      // (como el botón de la web)
      ...(['units', 'lots'].includes(process?.settings?.productivity_measurement) && !inactive && row.status !== 'Terminado'
        ? [
            {
              icon: 'calendar',
              label: 'Programación del turno',
              disabled: !can('productivity.productivity_details.store'),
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
              <StatusPill label={formatPercent(row.compliance)} tone={complianceTone(row.compliance)} />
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

  const own = work?.own ?? []
  const running = work?.running ?? []
  const single = own.length === 1 ? own[0] : null
  // Quien registra trabajo y no tiene procesos solo ve las franjas de trabajo
  const showProcesses = !canWork || processes.length > 0

  if (scanning) {
    return (
      <WorkstationScanner
        target="el puesto"
        accept={(text) => (workstationTokenFromText(text).token ? null : 'Ese código no es de un puesto de trabajo.')}
        onScan={(text) => {
          setScanning(false)
          openWorkstation(workstationTokenFromText(text).token)
        }}
        onCancel={() => setScanning(false)}
      />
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
            onRefresh={async () => {
              setRefreshing(true)
              if (!processId) {
                await loadWork()
                setRefreshing(false)
                return
              }
              loadShifts(processId, { silent: true })
            }}
          />
        }
      >
        {canWork && !processId ? (
          <>
            {!running.length ? (
              <>
                <Strip title="Registrar mi trabajo" />
                <View style={styles.workRow}>
                  {work === null ? (
                    <View style={styles.workLoading}>
                      <Spinner />
                    </View>
                  ) : own.length ? (
                    <PressableScale
                      style={styles.workCard}
                      onPress={() => (single ? openWorkstation(single.token) : router.push(MY_WORKSTATIONS_PATH))}
                      accessibilityRole="button"
                      accessibilityLabel={`Mi puesto de trabajo: ${single ? single.name : 'elegir puesto'}`}
                    >
                      <Feather name="tool" size={24} color={theme.onBrand} />
                      <View style={styles.workBody}>
                        <Text style={styles.workLabel}>Mi puesto de trabajo</Text>
                        <Text style={styles.workName}>{single ? single.name : 'Elegir puesto'}</Text>
                        {single?.path ? <Text style={styles.workPath}>{single.path}</Text> : null}
                      </View>
                    </PressableScale>
                  ) : null}
                  {/* Con puesto propio, solo ícono: la ayuda se lee con el lector de pantalla o dejando el dedo sobre el botón */}
                  {work === null ? null : own.length ? (
                    <PressableScale
                      style={styles.scanButton}
                      onPress={() => setScanning(true)}
                      onLongPress={() => toast.info(SCAN_HELP)}
                      accessibilityRole="button"
                      accessibilityLabel={SCAN_HELP}
                    >
                      <Ionicons name="qr-code-outline" size={30} color={theme.navyText} />
                    </PressableScale>
                  ) : (
                    <PressableScale style={styles.scanWide} onPress={() => setScanning(true)} accessibilityRole="button" accessibilityLabel="Escanear puesto de trabajo">
                      <View style={styles.scanWideIcon}>
                        <Ionicons name="qr-code-outline" size={26} color={theme.onBrand} />
                      </View>
                      <View style={styles.workBody}>
                        <Text style={styles.scanWideTitle}>Escanear puesto de trabajo</Text>
                        <Text style={styles.scanWideText}>No tienes un puesto asignado: escanea el QR del puesto donde vas a trabajar</Text>
                      </View>
                    </PressableScale>
                  )}
                </View>
              </>
            ) : null}

            {running.length ? <Strip title="Trabajos en curso" /> : null}
            {running.map((item) => (
              <ListRow
                key={item.productivity_detail_id}
                icon="play-circle"
                tint="green"
                title={referenceLabel(item.production_order)}
                subtitle={[item.path, item.name].filter(Boolean).join(' › ')}
                right={<Button variant="success" size="sm" title="Continuar" onPress={() => openWorkstation(item.token)} />}
              >
                <Text style={styles.runningStart}>Desde las {item.start}</Text>
              </ListRow>
            ))}
          </>
        ) : null}

        {showProcesses ? (
          <>
            {canWork && !processId ? <Strip title="Gestionar un proceso" /> : null}
            <PageCard>
              <Text style={styles.intro}>Selecciona el proceso del que deseas consultar sus registros de eficiencia.</Text>
              {/* Con la X se quita el proceso y se vuelve a la entrada */}
              <SelectField
                icon="folder"
                label="Proceso"
                options={processes}
                value={processId}
                onChange={chooseProcess}
                clearable
                placeholder="Seleccionar proceso..."
              />
            </PageCard>
          </>
        ) : null}

        {!showProcesses ? null : !processId ? (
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
                  onChange={(value) => changeDates({ ...dates, from: value })}
                  maximumDate={dates.to ? new Date(`${dates.to}T12:00:00`) : undefined}
                />
              </View>
              <View style={styles.dateCol}>
                <DateField
                  label="Hasta"
                  value={dates.to}
                  onChange={(value) => changeDates({ ...dates, to: value })}
                  minimumDate={dates.from ? new Date(`${dates.from}T12:00:00`) : undefined}
                />
              </View>
            </View>
            {dates.from || dates.to ? (
              <Button variant="ghost" size="sm" icon="x" title="Limpiar fechas" onPress={() => changeDates({ from: '', to: '' })} style={styles.clearDates} />
            ) : null}
            {!loadingShifts ? (
              <Text style={styles.count}>
                {pagination.total} {pagination.total === 1 ? 'turno' : 'turnos'}
              </Text>
            ) : null}

            {loadingShifts ? (
              <View style={styles.center}>
                <Spinner />
                <Text style={styles.centerText}>CARGANDO REGISTROS...</Text>
              </View>
            ) : shifts.length === 0 ? (
              <EmptyState
                icon="inbox"
                title="Sin turnos"
                text={dates.from || dates.to ? 'No hay turnos en el rango de fechas elegido.' : `No se han registrado turnos para el proceso "${process.name}".`}
                compact
              />
            ) : (
              shifts.map(renderCard)
            )}

            {!loadingShifts && pagination.total > 0 ? (
              <Pagination
                current={pagination.current_page}
                last={pagination.total_pages}
                perPage={paging.per_page}
                total={pagination.total}
                onPage={(page) => setPaging((current) => ({ ...current, page }))}
                onPerPage={(per_page) => setPaging({ page: 1, per_page })}
              />
            ) : null}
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

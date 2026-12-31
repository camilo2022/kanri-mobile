import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLocalSearchParams, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../../../context/AuthContext'
import WorkstationService from '../../../../services/workstation.service'
import { useToast } from '../../../../context/ToastContext'
import { useHiddenNav, usePageAction } from '../../../../context/ChromeContext'
import { useStyles } from '../../../../theme/ThemeContext'
import { font } from '../../../../theme/fonts'
import { cardShadow, radius, navInsetOf } from '../../../../theme/layout'
import useKeyboard from '../../../../hooks/useKeyboard'
import Button from '../../../../components/Button'
import FormScreen, { FormScroll } from '../../../../components/FormScreen'
import useWorkstation from '../../../../modules/workstation/useWorkstation'
import WorkstationScanner from '../../../../modules/workstation/WorkstationScanner'
import StopPicker from '../../../../modules/workstation/StopPicker'
import FinishModal from '../../../../modules/workstation/FinishModal'
import EmployeePicker, { TeamCard } from '../../../../modules/workstation/EmployeePicker'
import GroupPicker from '../../../../modules/workstation/GroupPicker'
import { HourCard, ScheduledReferences, SiblingsCard, WorksInProgress } from '../../../../modules/workstation/ExtraPanels'
import { capacityNotice, hourStatus, ruleInfo, stopSecondsOf } from '../../../../modules/workstation/workstationMetrics'
import { isOperator, MY_WORKSTATIONS_PATH } from '../../../../utils/homePath'
import UnitCounter from '../../../../modules/workstation/UnitCounter'
import {
  NextShiftCard,
  Notice,
  ReferenceCard,
  ResultCard,
  RuleCard,
  StationHero,
  StopBanner,
  StopsCard,
  WorkCard,
} from '../../../../modules/workstation/WorkstationPanels'
import {
  activeOpenStop,
  formatDateTime,
  productionOrderUuidFromText,
  startBlock,
  pendingReplacements,
  toDate,
  workstationTokenFromText,
} from '../../../../modules/workstation/workstationModel'

/**
 * Registro de trabajo en un puesto (/productivity/workstation?token=<uuid>), con el QR del puesto de la web.
 *
 * 1. Sin `token`: se escanea el QR del puesto (la URL …/productivity?qr=<uuid> de la web trae el mismo uuid).
 * 2. Con el puesto abierto: se escanea la ficha técnica, se ve la regla estándar y se inicia el trabajo.
 * 3. Durante el trabajo: unidades y meta de la referencia, paradas y finalizar con las unidades por destino y talla.
 *
 * Toda la lógica del flujo (estados, permisos, mensajes del backend) está en modules/workstation.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, gap: 16 },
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  centerCard: { backgroundColor: t.surface, borderRadius: radius.card, padding: 24, alignItems: 'center', gap: 12, width: '100%', ...cardShadow },
  iconBadge: { width: 64, height: 64, borderRadius: 32, backgroundColor: t.infoSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.text, textAlign: 'center' },
  text: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center', lineHeight: 21 },
  loadingText: { fontFamily: font.interSemi, fontSize: 14, color: t.gray500 },
})

// «Volver» a la entrada de Productividad y, si la persona tiene más de un puesto, «Mi puesto» para elegir otro
const StationBar = ({ onBack, onChange }) => (
  <View style={{ flexDirection: 'row', gap: 10 }}>
    <Button title="Volver" icon="arrow-left" variant="back" size="sm" onPress={onBack} style={{ flex: 1 }} />
    {onChange ? <Button title="Mi puesto" icon="repeat" variant="light" size="sm" onPress={onChange} style={{ flex: 1 }} /> : null}
  </View>
)

const WorkstationView = ({ token }) => {
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const toast = useToast()
  const { can, permissions } = useAuth()
  const canWork = can('productivity.workstation')
  const keyboardOpen = useKeyboard().open
  const operator = isOperator(permissions)

  usePageAction('Registrar Trabajo')
  // Toda la pantalla va sin el menú de abajo: tapaba los botones del pie y el «Cancelar» del escáner
  useHiddenNav()

  // ¿Tiene más de un puesto? (los de su programación y los fijos, sin repetir, como la lista de Mis puestos)
  const [severalWorkstations, setSeveralWorkstations] = useState(false)
  useEffect(() => {
    if (!canWork) return undefined
    let active = true
    WorkstationService.mine().then((response) => {
      if (!active || !response.success) return
      const list = [...(response.data?.workstations ?? []), ...(response.data?.own ?? [])]
      setSeveralWorkstations(new Set(list.map((item) => item.token)).size > 1)
    })
    return () => {
      active = false
    }
  }, [canWork])

  // Paso al siguiente puesto después de finalizar: se cancela al salir de la pantalla o al seguir trabajando en ella
  const nextTimer = useRef(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(nextTimer.current)
    }
  }, [])

  // Qué se está escaneando ahora: el puesto ('station') o la ficha técnica ('reference'); null = la pantalla
  const [scanMode, setScanMode] = useState(null)
  const [stopOpen, setStopOpen] = useState(false)
  const [faceBump, setFaceBump] = useState(0)
  const [finishOpen, setFinishOpen] = useState(false)
  const [finishError, setFinishError] = useState(null)
  const [finishErrors, setFinishErrors] = useState({})

  const ws = useWorkstation(token, () => {
    setStopOpen(false)
    setFinishOpen(false)
    toast.info('Este trabajo ya se finalizó en otra pantalla.')
  })
  const { station, work, scanned, result, busy } = ws

  // Hora actual: cada segundo con un trabajo en curso (cronómetro); si no, cada minuto (avance del turno)
  const [now, setNow] = useState(() => new Date())
  const hasWork = !!work
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), hasWork ? 1000 : 60000)
    return () => clearInterval(timer)
  }, [hasWork])

  // Lo que se muestra en Referencia y Regla: el trabajo en curso o la ficha recién escaneada
  const current = work ?? scanned
  const rule = current?.rule
  const people = ws.employees.length
  const info = ruleInfo(work, scanned, people)
  const capacity = !hasWork && scanned ? capacityNotice(scanned, people) : null
  const hour = hourStatus(work, work?.stops ?? [], now)
  // Motivo por el que no se puede iniciar (secuencia, lote ya trabajado, sin programación, sin personas)
  const block = !hasWork
    ? startBlock(scanned, people, pendingReplacements(scanned, ws.replacements).length, {
        process: station?.process?.name,
        workstation: station?.workstation?.name,
        removed: ws.removedEmployees.length > 0,
        pickingGroup: ws.pickingGroup,
      })
    : null
  const canStart = !!station && !!scanned && !!rule && !busy && !hasWork && !block && !ws.pickingGroup
  // Puestos que el mismo grupo trabaja a la vez (PARCHE + RELOJERA): van en el nombre y no se repiten como hermanos
  const together = current?.companions ?? []
  const siblings = current?.siblings?.filter((sibling) => !together.some((companion) => companion.id === sibling.id))
  const workstationNames = [station?.workstation?.name, ...together.map((row) => row.name)].filter(Boolean).join(' + ')
  // Parada abierta que se muestra (una programada deja de contar al llegar su fin) y fin de turno del trabajo
  const openStop = activeOpenStop(work, now)
  const shiftOver = !!work?.shift_end && now >= toDate(work.shift_end)

  const notify = (outcome) => {
    if (outcome.ok) toast.success(outcome.message)
    else if (outcome.info) toast.info(outcome.message)
    else toast.error(outcome.message)
  }

  const onStationScanned = (text) => {
    const { token: scannedToken } = workstationTokenFromText(text)
    setScanMode(null)
    // Mismo screen con otro token: el hook vuelve a cargar el puesto
    router.replace({ pathname: '/productivity/workstation', params: { token: scannedToken } })
  }

  const onReferenceScanned = (text) => {
    setScanMode(null)
    const { uuid, error } = productionOrderUuidFromText(text)
    if (error) {
      ws.setReferenceError(error)
      return
    }
    ws.scanReference(uuid)
  }

  const startScan = (mode) => {
    clearTimeout(nextTimer.current)
    ws.setReferenceError(null)
    ws.clearResult()
    setScanMode(mode)
  }

  const handleStart = async () => notify(await ws.startWork())

  const handleStop = async (stopId) => {
    const outcome = await ws.stopStart(stopId)
    notify(outcome)
    if (outcome.ok) setStopOpen(false)
  }

  const handleEndStop = async () => notify(await ws.stopEnd())

  // Antes de abrir Finalizar se pide el trabajo otra vez para tener la hora de fin al momento
  const openFinish = async () => {
    const outcome = await ws.refreshForFinish()
    if (!outcome.ok) {
      notify(outcome)
      return
    }
    setFinishError(null)
    setFinishErrors({})
    setFinishOpen(true)
  }

  // Al marcar la última unidad del lote se abre solo el formulario de finalizar
  const handlePlus = async () => {
    setFaceBump((current) => current + 1)
    if (await ws.plusUnit()) openFinish()
  }

  // Operario: al terminar, la web lo lleva a su siguiente puesto o lo deja elegir entre varios (después de 2,5 s)
  const goToNextWorkstation = async () => {
    if (!operator) return
    const response = await WorkstationService.mine()
    if (!response.success || !mounted.current) return
    const list = response.data?.workstations ?? []
    if (list.length > 1) {
      nextTimer.current = setTimeout(() => router.replace(MY_WORKSTATIONS_PATH), 2500)
    } else if (list.length === 1 && list[0].token !== token) {
      nextTimer.current = setTimeout(() => {
        toast.info(list[0].start ? `Tu siguiente trabajo es ${list[0].name} a las ${list[0].start}` : `Vuelves a tu puesto: ${list[0].name}`)
        router.replace({ pathname: '/productivity/workstation', params: { token: list[0].token } })
      }, 2500)
    }
  }

  const openWork = async (id) => {
    clearTimeout(nextTimer.current)
    const outcome = await ws.openWork(id)
    if (!outcome.ok) notify(outcome)
  }

  const pickReference = (uuid) => {
    clearTimeout(nextTimer.current)
    ws.setReferenceError(null)
    ws.clearResult()
    ws.scanReference(uuid)
  }

  const handleFinish = async (quantities, units, rolls, lotComplete) => {
    setFinishError(null)
    setFinishErrors({})
    const outcome = await ws.finishWork(quantities, units, rolls, lotComplete)
    if (outcome.ok) {
      setFinishOpen(false)
      toast.success(outcome.message)
      goToNextWorkstation()
    } else {
      // Lo de la pregunta y los rollos se marca en su campo; lo demás va en el aviso del final
      const located = Object.keys(outcome.errors ?? {}).some((key) => key === 'lot_complete' || /^rolls\.\d+\./.test(key))
      setFinishErrors(outcome.errors ?? {})
      setFinishError(located ? null : outcome.message)
    }
  }

  // Sin permiso no hay nada que registrar (la API también lo rechaza con 403)
  if (!canWork) {
    return (
      <View style={styles.center}>
        <View style={styles.centerCard}>
          <View style={styles.iconBadge}>
            <Feather name="lock" size={28} color="#0934a8" />
          </View>
          <Text style={styles.title}>Sin permiso</Text>
          <Text style={styles.text}>No tienes permiso para registrar trabajo en los puestos.</Text>
        </View>
      </View>
    )
  }

  if (scanMode === 'station') {
    return (
      <WorkstationScanner
        target="el puesto"
        accept={(text) => workstationTokenFromText(text).error ?? null}
        onScan={onStationScanned}
        onCancel={() => setScanMode(null)}
      />
    )
  }

  if (scanMode === 'reference') {
    return (
      <WorkstationScanner
        target="la ficha técnica"
        accept={(text) => productionOrderUuidFromText(text).error ?? null}
        onScan={onReferenceScanned}
        onCancel={() => setScanMode(null)}
      />
    )
  }

  const bar = (
    <StationBar onBack={() => router.dismissTo('/productivity')} onChange={severalWorkstations ? () => router.replace(MY_WORKSTATIONS_PATH) : null} />
  )

  // Sin puesto: primero se escanea su QR
  if (!token) {
    return (
      <View style={styles.center}>
        <View style={styles.centerCard}>
          <View style={styles.iconBadge}>
            <Feather name="maximize" size={28} color="#0934a8" />
          </View>
          <Text style={styles.title}>Escanea el QR del puesto</Text>
          <Text style={styles.text}>Escanea el QR del puesto para registrar trabajo.</Text>
          <Button title="Escanear QR del puesto" icon="camera" variant="save" onPress={() => startScan('station')} />
        </View>
        {bar}
      </View>
    )
  }

  if (ws.loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0934a8" />
        <Text style={styles.loadingText}>Abriendo el puesto de trabajo...</Text>
      </View>
    )
  }

  // Sin turno abierto: el puesto con la tarjeta del próximo turno (la web hace lo mismo), no un error de texto
  if (ws.closed && !station) {
    return (
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 40 + navInsetOf(insets) }]}>
        {bar}
        <StationHero closed={ws.closed} now={now} />
        <NextShiftCard closed={ws.closed} now={now} />
        <Button title="Actualizar" icon="refresh-cw" variant="save" onPress={ws.load} />
        <Button title="Escanear otro QR" icon="camera" variant="light" onPress={() => startScan('station')} />
      </ScrollView>
    )
  }

  if (ws.loadError || !station) {
    return (
      <View style={styles.center}>
        <View style={styles.centerCard}>
          <View style={styles.iconBadge}>
            <Feather name="alert-triangle" size={28} color="#856404" />
          </View>
          <Text style={styles.title}>No se puede registrar trabajo</Text>
          <Text style={styles.text}>{ws.loadError ?? 'No se pudo abrir el puesto de trabajo.'}</Text>
          <Button title="Reintentar" icon="refresh-cw" variant="save" onPress={ws.load} />
          <Button title="Escanear otro QR" icon="camera" variant="light" onPress={() => startScan('station')} />
        </View>
        {bar}
      </View>
    )
  }

  const footerPadding = { paddingBottom: navInsetOf(insets) + 12 }
  const catalog = station.stops ?? { programmed: [], unprogrammed: [] }

  return (
    <FormScreen sheet>
      <FormScroll contentContainerStyle={[styles.scroll, { paddingBottom: keyboardOpen ? 24 : 100 + navInsetOf(insets) }]}>
        {bar}

        <StationHero station={station} now={now} title={workstationNames} />

        {result ? <ResultCard result={result} /> : null}

        <ReferenceCard
          current={current}
          hasWork={hasWork}
          scanning={false}
          loading={ws.referenceLoading}
          error={ws.referenceError}
          hasResult={!!result}
          onScan={() => startScan('reference')}
        />

        {/* Puestos programados: trabajos en curso de otros grupos */}
        {!hasWork && !scanned ? <WorksInProgress works={ws.works} busy={busy} onOpen={openWork} /> : null}

        <RuleCard current={current} info={info} capacity={capacity} work={work} now={now} stopSeconds={stopSecondsOf(work, now)} />
        {block && (rule || scanned?.sequence?.ready === false) ? (
          <Notice text={block} error={!!scanned?.registered || scanned?.sequence?.ready === false} />
        ) : null}
        {scanned && !work && rule && !block && !ws.pickingGroup ? <Notice icon="clock" text={`El registro de trabajo iniciará a las ${formatDateTime(scanned.start)}.`} /> : null}

        {/* Durante el trabajo: tiempos, meta de la referencia, parada en curso y +1 / −1, todo junto */}
        {work ? <WorkCard work={work} now={now} /> : null}
        {hour ? <HourCard hour={hour} bump={faceBump} /> : null}
        {work ? <StopBanner work={work} now={now} busy={busy} onEndStop={handleEndStop} /> : null}
        {work?.counters ? <UnitCounter work={work} now={now} busy={ws.acting} onPlus={handlePlus} onMinus={ws.minusUnit} tapError={ws.tapError} quota={info.quota} stationName={station.workstation?.name} /> : null}
        {work ? <StopsCard work={work} shift={station.shift} /> : null}

        {!hasWork && !ws.referenceLoading ? <ScheduledReferences options={ws.referenceOptions} loading={ws.referenceLoading} onPick={pickReference} /> : null}
        <SiblingsCard siblings={siblings} />

        {/* Grupo de trabajo, al final. Antes de iniciar se elige (el backend valida la capacidad según cuántos son) */}
        {/* Lote programado para varios grupos: primero "¿Qué grupo eres?"; luego se puede volver a elegir */}
        {scanned && !work && ws.pickingGroup ? (
          <GroupPicker groups={scanned.groups} busy={busy || ws.referenceLoading} onPick={ws.pickGroup} />
        ) : null}
        {scanned && !work && !ws.pickingGroup && (scanned.groups ?? []).length > 1 ? (
          <Button title="Cambiar grupo" icon="refresh-ccw" variant="light" size="sm" disabled={busy} onPress={ws.changeGroup} />
        ) : null}
        {scanned && !work && !ws.pickingGroup ? (
          <EmployeePicker
            key={`${scanned.production_order?.uuid}-${scanned.group?.id ?? scanned.group ?? ''}`}
            scanned={scanned}
            removed={ws.removedEmployees}
            added={ws.addedEmployees}
            onToggle={ws.toggleEmployee}
            replacements={ws.replacements}
            onReplace={ws.setReplacement}
            busy={busy}
            attention={!!capacity}
          />
        ) : null}
        {work ? <TeamCard employees={work.employees} stationName={station.workstation?.name} /> : null}
      </FormScroll>

      {/* Con el teclado abierto (buscadores) el pie se quita para dejar ver las coincidencias */}
      {keyboardOpen ? null : (
        <View style={[styles.footer, footerPadding]}>
          {hasWork ? (
            <>
              <Button
                title="Registrar parada"
                icon="pause-circle"
                variant="light"
                disabled={busy || !!openStop || shiftOver}
                onPress={() => setStopOpen(true)}
                style={{ flex: 1 }}
              />
              <Button
                title="Finalizar"
                icon="check-circle"
                variant="success"
                disabled={busy || (!!openStop && !openStop.automatic)}
                onPress={openFinish}
                style={{ flex: 1 }}
              />
            </>
          ) : (
            <Button
              title="Iniciar trabajo"
              icon="play"
              variant="save"
              loading={busy}
              disabled={!canStart}
              onPress={handleStart}
              style={{ flex: 1 }}
            />
          )}
        </View>
      )}

      <StopPicker
        visible={stopOpen}
        onClose={() => setStopOpen(false)}
        stops={station.unprogrammed_stops ?? []}
        programmed={catalog.programmed}
        shiftEnd={work?.shift_end ? new Date(String(work.shift_end).replace(' ', 'T')) : null}
        now={now}
        busy={busy}
        onSelect={handleStop}
      />

      {finishOpen && work ? (
        <FinishModal
          onClose={() => setFinishOpen(false)}
          work={work}
          busy={busy}
          error={finishError}
          errors={finishErrors}
          onConfirm={handleFinish}
        />
      ) : null}
    </FormScreen>
  )
}

// Un puesto distinto es otra pantalla: se vuelve a montar (key) para empezar sin datos del anterior
const WorkstationScreen = () => {
  const params = useLocalSearchParams()
  const token = Array.isArray(params.token) ? params.token[0] : params.token
  return <WorkstationView key={token ?? ''} token={token} />
}

export default WorkstationScreen

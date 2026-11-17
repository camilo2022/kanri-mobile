import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, Switch, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import api, { toApiError } from '../../api/api'
import UsersService from '../../services/users.service'
import SearchInput from '../../components/SearchInput'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import UserSummary from './UserSummary'
import Spinner from '../../components/Spinner'
import Dots from '../../components/Dots'
import { WORKFLOW_TYPES } from '../../utils/workflowTypes'
import Appear from '../../components/Appear'

/**
 * Gestionar procesos de un usuario (user/ManagementProcesses.js de la web): árbol proceso › subproceso ›
 * operación con un switch en cada nivel (POST /users/workflow/assign|remove/{id} con { model_type, model_id }).
 * El backend asigna y retira en cascada, así que un proceso queda "completo" cuando él, sus subprocesos y sus
 * operaciones están asignados. Cada respuesta trae el usuario actualizado (data.user).
 * Requiere users.workflow.assign y users.workflow.remove (la web comprueba por error los de authorization).
 */
const TYPES = WORKFLOW_TYPES

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 40 + NAV_SPACE, gap: 12 },
  loading: { alignItems: 'center', paddingVertical: 64, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  summary: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 10, ...cardShadow },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  summaryTitle: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  summaryText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 1 },
  bar: { height: 8, borderRadius: 4, backgroundColor: t.gray200, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: t.navy },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.warningSoft, borderRadius: 12, padding: 12 },
  warningText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.warningDark },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  headingText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 14, color: t.textEmphasis },
  headingCount: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  box: { backgroundColor: t.surface, borderRadius: radius.card, overflow: 'hidden', ...cardShadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingLeft: 14, paddingRight: 14, minHeight: 64 },
  headOpen: { backgroundColor: t.surface },
  stateIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stateOn: { backgroundColor: t.successSoft },
  stateOff: { backgroundColor: t.dangerSoft },
  title: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  body: { borderTopWidth: 1, borderTopColor: t.border },
  sub: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 14, minHeight: 56, borderTopWidth: 1, borderTopColor: t.border },
  subOpen: { backgroundColor: t.surface },
  subTitle: { fontFamily: font.montserratSemi, fontSize: 13, color: t.blue },
  op: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 30, paddingRight: 14, minHeight: 52, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.gray50 },
  opTitle: { fontFamily: font.interSemi, fontSize: 13, color: t.textEmphasis },
  chevron: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  muted: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, paddingVertical: 12, paddingHorizontal: 14 },
  empty: { alignItems: 'center', paddingVertical: 32, gap: 8 },
})

const includes = (item, text) => [item.name, item.description].some((value) => String(value ?? '').toLowerCase().includes(text))

const UserProcesses = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [user, setUser] = useState(null)
  const [processes, setProcesses] = useState(null)
  const [openProcesses, setOpenProcesses] = useState([])
  const [openSubprocesses, setOpenSubprocesses] = useState([])
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState(null) // 'operation:7': el nodo que se está guardando ahora (solo uno a la vez)
  const [busy, setBusy] = useState(false)
  const canManage = can('users.workflow.assign') && can('users.workflow.remove')

  usePageAction('Gestionar Procesos')

  useEffect(() => {
    let active = true
    Promise.all([UsersService.find(id), api.get('/workflow/processes/all')])
      .then(([userResponse, processesResponse]) => {
        if (!active) return
        setUser(userResponse.data?.user)
        setProcesses(processesResponse.data?.data?.processes ?? [])
      })
      .catch((error) => {
        if (!active) return
        toast.error(error?.error?.message ?? toApiError(error)?.error?.message ?? 'No se pudo cargar la información')
        router.back()
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const hasProcess = (item) => (user?.processes ?? []).some((value) => value.id === item.id)
  const hasSubprocess = (item) => (user?.subprocesses ?? []).some((value) => value.id === item.id)
  const hasOperation = (item) => (user?.operations ?? []).some((value) => value.id === item.id)
  const subprocessComplete = (subprocess) => hasSubprocess(subprocess) && (subprocess.operations ?? []).every(hasOperation)
  const processComplete = (process) => hasProcess(process) && (process.subprocesses ?? []).every(subprocessComplete)

  // Resumen: procesos asociados al usuario sobre el total de procesos
  const totals = useMemo(() => {
    const owned = (processes ?? []).filter(hasProcess).length
    return { owned, processes: (processes ?? []).length }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processes, user])

  // Búsqueda: se conservan los procesos cuyo nombre coincide o que tienen algún subproceso u operación que coincide
  const text = query.trim().toLowerCase()
  const visible = useMemo(() => {
    if (!text) return processes ?? []
    return (processes ?? [])
      .map((process) => {
        if (includes(process, text)) return process
        const subprocesses = (process.subprocesses ?? [])
          .map((subprocess) => {
            if (includes(subprocess, text)) return subprocess
            const operations = (subprocess.operations ?? []).filter((operation) => includes(operation, text))
            return operations.length ? { ...subprocess, operations } : null
          })
          .filter(Boolean)
        return subprocesses.length ? { ...process, subprocesses } : null
      })
      .filter(Boolean)
  }, [processes, text])

  const toggleIn = (setter) => (key) => setter((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))
  const isOpen = (list, key) => !!text || list.includes(key)

  // Asigna o retira un nodo del árbol (el backend lo hace en cascada hacia abajo y hacia arriba)
  // Pasos para asignar o retirar un nodo, uno por uno (como los permisos): se trabaja operación por operación y cada una
  // muestra sus puntitos. El backend, al asignar una operación, asigna también su subproceso y su proceso; al retirar,
  // solo retira lo que se le pide, así que primero van las operaciones, luego los subprocesos y al final el proceso.
  const stepsFor = (type, model, assign) => {
    const step = (kind, node, container = false) => ({ type: kind, model: node, container })
    const ofSubprocess = (subprocess) => {
      const operations = (subprocess.operations ?? []).map((operation) => step('operation', operation))
      return assign ? (operations.length ? operations : [step('subprocess', subprocess)]) : [...operations, step('subprocess', subprocess, operations.length > 0)]
    }
    if (type === 'operation') return [step('operation', model)]
    if (type === 'subprocess') return ofSubprocess(model)
    const subprocesses = model.subprocesses ?? []
    if (!subprocesses.length) return [step('process', model)]
    const inner = subprocesses.flatMap(ofSubprocess)
    return assign ? inner : [...inner, step('process', model, true)]
  }

  const owns = { operation: hasOperation, subprocess: hasSubprocess, process: hasProcess }
  // Lo que muestra el switch de cada nivel (un subproceso con operaciones a medias está asignado pero su switch aparece apagado)
  const shown = { operation: hasOperation, subprocess: subprocessComplete, process: processComplete }

  const change = async (type, model, assign) => {
    if (busy) return
    // Se abren los niveles de lo que se va a tocar para que se vea el avance
    if (type === 'process') {
      setOpenProcesses((list) => (list.includes(model.id) ? list : [...list, model.id]))
      setOpenSubprocesses((list) => [...new Set([...list, ...(model.subprocesses ?? []).filter((item) => (item.operations ?? []).length).map((item) => item.id)])])
    }
    if (type === 'subprocess') setOpenSubprocesses((list) => (list.includes(model.id) ? list : [...list, model.id]))

    setBusy(true)
    try {
      const steps = stepsFor(type, model, assign)
        .filter((item) => owns[item.type](item.model) !== assign)
        // Los puntitos salen solo en lo que de verdad se asigna o retira (operaciones, o el nodo sin hijos). Retirar el
        // subproceso o el proceso después de sus operaciones es limpieza y se hace sin mostrar nada
        .map((item) => ({ ...item, visible: !item.container && shown[item.type](item.model) !== assign }))
      for (const item of steps) {
        setCurrent(item.visible ? `${item.type}:${item.model.id}` : null)
        const data = { model_type: TYPES[item.type], model_id: item.model.id }
        // Secuencial: cada respuesta trae el usuario completo y es lo que se muestra
        const response = await (assign ? UsersService.assignWorkflow(id, data) : UsersService.revokeWorkflow(id, data))
        if (response.data?.user) setUser(response.data.user)
      }
      // Mismo aviso de la web al terminar de asignar o retirar un proceso, subproceso u operación
      const noun = { process: 'Proceso', subprocess: 'Subproceso', operation: 'Operación' }[type]
      const feminine = type === 'operation'
      toast.success(`${noun} ${assign ? (feminine ? 'asignada' : 'asignado') : feminine ? 'removida' : 'removido'} correctamente`)
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo actualizar la asignación')
    } finally {
      setCurrent(null)
      setBusy(false)
    }
  }

  // `key` identifica el nodo: sus puntitos salen mientras se guarda. El toque lo recibe un Pressable propio (así no abre ni
  // cierra la fila en la web); con `passive` lo recibe la fila que lo contiene.
  const renderSwitch = (value, onPress, key, passive = false) => {
    const control = (
      <View pointerEvents="none">
        <Switch value={value} disabled={!canManage || busy} trackColor={{ false: theme.gray300, true: theme.blue }} thumbColor="#fff" activeThumbColor="#fff" />
      </View>
    )
    return (
      <>
        {current === key ? <Dots /> : null}
        {passive ? control : (
          <Pressable onPress={onPress} disabled={!canManage || busy} hitSlop={8} accessibilityRole="switch" accessibilityState={{ checked: value }}>
            {control}
          </Pressable>
        )}
      </>
    )
  }

  if (!user || !processes) {
    return (
      <View style={styles.loading}>
        <Spinner screen>
          <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  const progress = totals.processes ? totals.owned / totals.processes : 0

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <UserSummary user={user} />

      <View style={styles.summary}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryIcon}>
            <Feather name="settings" size={20} color={theme.navyText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>
              {totals.owned} de {totals.processes} {totals.processes === 1 ? 'proceso asociado' : 'procesos asociados'}
            </Text>
          </View>
        </View>
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      </View>

      {!canManage ? (
        <View style={styles.warning}>
          <Feather name="lock" size={16} color={theme.warningDark} />
          <Text style={styles.warningText}>No tienes permiso para asignar o retirar procesos. Solo puedes consultarlos.</Text>
        </View>
      ) : null}

      {processes.length > 0 ? <SearchInput placeholder="Buscar proceso, subproceso u operación..." onSearch={setQuery} delay={250} /> : null}

      <View style={styles.heading}>
        <Feather name="git-branch" size={16} color={theme.red} />
        <Text style={styles.headingText}>Procesos</Text>
        <Text style={styles.headingCount}>
          {visible.length} de {processes.length}
        </Text>
      </View>

      {processes.length === 0 ? (
        <View style={styles.empty}>
          <Feather name="inbox" size={36} color={theme.gray400} />
          <Text style={styles.muted}>No hay datos para mostrar</Text>
        </View>
      ) : visible.length === 0 ? (
        <View style={styles.empty}>
          <Feather name="search" size={36} color={theme.gray400} />
          <Text style={styles.muted}>Nada coincide con la búsqueda</Text>
        </View>
      ) : null}

      {visible.map((process) => {
        const hasChildren = (process.subprocesses ?? []).length > 0
        const opened = hasChildren && isOpen(openProcesses, process.id)
        const complete = processComplete(process)
        const subprocesses = process.subprocesses ?? []
        return (
          <View key={process.id} style={styles.box}>
            <Pressable style={[styles.head, opened && styles.headOpen]} disabled={!hasChildren} onPress={() => toggleIn(setOpenProcesses)(process.id)} accessibilityRole="button">
              <View style={[styles.stateIcon, complete ? styles.stateOn : styles.stateOff]}>
                <Feather name={complete ? 'check-circle' : 'x-circle'} size={18} color={complete ? theme.success : theme.danger} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{process.name}</Text>
                {process.description ? <Text style={styles.description}>{process.description}</Text> : null}
              </View>
              {renderSwitch(complete, () => change('process', process, !complete), `process:${process.id}`)}
              <View style={styles.chevron}>
                {hasChildren ? <Feather name={opened ? 'chevron-up' : 'chevron-down'} size={18} color={theme.gray500} /> : null}
              </View>
            </Pressable>

              <Appear visible={opened} style={styles.body}>
                {subprocesses.length === 0 ? <Text style={styles.muted}>Este proceso no tiene subprocesos registrados.</Text> : null}
                {subprocesses.map((subprocess) => {
                  const operations = subprocess.operations ?? []
                  const hasOperations = operations.length > 0
                  const subOpened = hasOperations && isOpen(openSubprocesses, subprocess.id)
                  const subComplete = subprocessComplete(subprocess)
                  return (
                    <View key={subprocess.id}>
                      <Pressable style={[styles.sub, subOpened && styles.subOpen]} disabled={!hasOperations} onPress={() => toggleIn(setOpenSubprocesses)(subprocess.id)} accessibilityRole="button">
                        <Feather name="corner-down-right" size={14} color={theme.gray400} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.subTitle}>{subprocess.name}</Text>
                          <Text style={styles.description}>{subprocess.description || 'Sin descripción'}</Text>
                        </View>
                        {renderSwitch(subComplete, () => change('subprocess', subprocess, !subComplete), `subprocess:${subprocess.id}`)}
                        <View style={styles.chevron}>
                          {hasOperations ? <Feather name={subOpened ? 'chevron-up' : 'chevron-down'} size={18} color={theme.gray500} /> : null}
                        </View>
                      </Pressable>
                      {subOpened
                        ? operations.length === 0
                          ? (
                            <View style={styles.op}>
                              <Text style={styles.description}>Este subproceso no tiene operaciones registradas.</Text>
                            </View>
                          )
                          : operations.map((operation) => {
                            const owned = hasOperation(operation)
                            return (
                              <Pressable
                                key={operation.id}
                                style={styles.op}
                                disabled={!canManage || busy}
                                onPress={() => change('operation', operation, !owned)}
                                accessibilityRole="switch"
                                accessibilityState={{ checked: owned }}
                              >
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.opTitle}>{operation.name}</Text>
                                  <Text style={styles.description}>{operation.description || 'Sin descripción'}</Text>
                                </View>
                                {renderSwitch(owned, undefined, `operation:${operation.id}`, true)}
                                <View style={styles.chevron} />
                              </Pressable>
                            )
                          })
                        : null}
                    </View>
                  )
                })}
              </Appear>
          </View>
        )
      })}
    </ScrollView>
  )
}

export default UserProcesses

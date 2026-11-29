import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useIsFocused, useRouter } from 'expo-router'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import { processesService } from '../../services/processes.service'
import ProductivityService from '../../services/productivity.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Spinner from '../../components/Spinner'
import ShiftBoard from '../dashboards/ShiftBoard'
import { shiftStatus } from '../dashboards/shiftDashboard'
import { formatTime } from './format'
import { NAV_SPACE } from '../../theme/layout'

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  sub: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

const REFRESH_MS = 60000

/**
 * Tablero de un turno abierto desde el listado de turnos (DashboardProductivity.js de la web, botón «Tablero del turno»):
 * el mismo tablero hora a hora de Tableros, pero del turno elegido. Mientras el turno está en curso se vuelve a consultar
 * cada minuto; también se puede tirar hacia abajo para refrescar.
 *
 * @param {string} id - Turno (productivity.id)
 * @param {string} [processName] - Nombre del proceso, para el subtítulo
 */
const ShiftBoardScreen = ({ id, processName }) => {
  const styles = useStyles(makeStyles)
  const toast = useToast()
  const router = useRouter()
  const [process, setProcess] = useState(null)
  const [board, setBoard] = useState({ data: null, updatedAt: null })
  const [refreshing, setRefreshing] = useState(false)
  const focused = useIsFocused()
  // Pantalla montada y consulta en curso: al salir no se pinta nada y la consulta cada minuto no se encima a otra
  const mounted = useRef(true)
  const loading = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  usePageAction('Tablero del Turno')

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (loading.current) return
      loading.current = true
      try {
        const response = await ProductivityService.find(id)
        if (mounted.current) setBoard({ data: response.data?.productivity ?? null, updatedAt: Date.now() })
      } catch (error) {
        if (!silent && mounted.current) toast.error(error?.errors ? Object.values(error.errors)[0]?.[0] : (error?.error?.message ?? error?.message ?? 'No se pudo cargar el tablero del turno'))
      } finally {
        loading.current = false
      }
    },
    [id, toast],
  )

  // El tablero se pide al abrir y, si el turno está en curso, cada minuto
  const status = board.data ? shiftStatus(board.data) : null
  useEffect(() => {
    let active = true
    ProductivityService.find(id)
      .then((response) => active && setBoard({ data: response.data?.productivity ?? null, updatedAt: Date.now() }))
      .catch((error) => {
        if (!active) return
        toast.error(error?.errors ? Object.values(error.errors)[0]?.[0] : (error?.error?.message ?? error?.message ?? 'No se pudo cargar el tablero del turno'))
        // Como la web (DashboardProductivity): si el tablero no se pudo armar, se vuelve al listado de turnos
        router.back()
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, toast])
  // Solo con la pantalla enfocada: si se abre otra encima (o se va a otra pestaña) se detiene, y al volver se reanuda
  useEffect(() => {
    if (status !== 'En curso' || !focused) return undefined
    const timer = setInterval(() => load({ silent: true }), REFRESH_MS)
    return () => clearInterval(timer)
  }, [status, load, focused])

  // El proceso (con subprocesos y operaciones) arma las pestañas del tablero
  const processId = board.data?.model_id
  useEffect(() => {
    if (!processId) return
    let active = true
    processesService
      .find(processId)
      .then((response) => active && setProcess(response.data?.process ?? null))
      .catch(() => null)
    return () => {
      active = false
    }
  }, [processId])

  const onRefresh = async () => {
    setRefreshing(true)
    await load()
    if (mounted.current) setRefreshing(false)
  }

  const shift = board.data

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {shift ? (
        <Text style={styles.sub}>
          {processName ?? process?.name ?? ''}
          {processName ?? process?.name ? ' · ' : ''}Turno del {String(shift.date).slice(0, 10)} de {formatTime(shift.start_time)} a {formatTime(shift.end_time)}
        </Text>
      ) : null}
      {shift ? (
        <ShiftBoard shift={shift} process={process} updatedAt={board.updatedAt} />
      ) : (
        <View style={styles.center}>
          <Spinner />
          <Text style={styles.centerText}>ARMANDO EL TABLERO DEL TURNO...</Text>
        </View>
      )}
    </ScrollView>
  )
}

export default ShiftBoardScreen

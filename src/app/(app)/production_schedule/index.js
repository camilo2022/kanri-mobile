import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../../components/Spinner'
import Feather from '@expo/vector-icons/Feather'
import { useToast } from '../../../context/ToastContext'
import { usePageAction } from '../../../context/ChromeContext'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import ProductionScheduleService from '../../../services/productionSchedule.service'
import ScheduleDay from '../../../modules/productionSchedule/ScheduleDay'
import ScheduleFilters from '../../../modules/productionSchedule/ScheduleFilters'
import {
  buildSchedule,
  orderedRange,
  processCatalogOf,
  scheduleParams,
  validateRange,
} from '../../../modules/productionSchedule/scheduleModel'
import { NAV_SPACE } from '../../../theme/layout'

/**
 * Cronograma de Producción (/production_schedule). Replica la pantalla de la web: se eligen el rango de fechas y los
 * procesos, y se listan por día las órdenes programadas, agrupadas por tipo de prenda y proceso. Los datos vienen de
 * GET /technical_sheets/production_orders/all; la web no tiene endpoint propio. Solo lectura.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  intro: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
})

const ScheduleScreen = () => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()

  usePageAction('Cronograma de producción')

  // Lo que el usuario escribe en los filtros
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [processIds, setProcessIds] = useState([])
  // Tipologías elegidas ("procesoId_tipologiaId") y agrupación: se aplican al instante, sin volver a consultar
  const [typologyKeys, setTypologyKeys] = useState([])
  const [grouped, setGrouped] = useState(false)
  const [errors, setErrors] = useState({})

  const [processes, setProcesses] = useState([])
  const [orders, setOrders] = useState(null) // null = todavía no se ha consultado (la web muestra "Elige los criterios")
  const [applied, setApplied] = useState(null) // filtros de la última consulta exitosa
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  // Lista de procesos para los chips (solo los que van en producción, como la web)
  useEffect(() => {
    let active = true
    ProductionScheduleService.processes({ in_production_order: true, with_typologies: 1 })
      .then((response) => {
        if (!active) return
        setProcesses(processCatalogOf(Array.isArray(response.data?.processes) ? response.data.processes : []))
      })
      .catch((error) => {
        if (active) toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar los procesos')
      })
    return () => {
      active = false
    }
  }, [toast])

  // Pide las órdenes con los filtros dados; los filtros aplicados solo se guardan si la consulta sale bien
  const consult = useCallback(
    async (criteria) => {
      setLoading(true)
      try {
        const response = await ProductionScheduleService.orders(scheduleParams(criteria))
        setOrders(response.data?.production_orders ?? [])
        setApplied(criteria)
        setErrors({})
      } catch (error) {
        // El 422 trae los errores por campo (fechas); el resto, un mensaje para el toast
        if (error?.errors) setErrors(error.errors)
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo consultar la programación')
      } finally {
        setLoading(false)
      }
    },
    [toast],
  )

  const onSearch = () => {
    const found = validateRange({ startDate, endDate })
    setErrors(found)
    if (Object.keys(found).length) return
    const range = orderedRange({ startDate, endDate })
    setStartDate(range.startDate)
    setEndDate(range.endDate)
    consult({ ...range, processIds })
  }

  const onRefresh = async () => {
    if (!applied) return
    setRefreshing(true)
    await consult(applied)
    setRefreshing(false)
  }

  // Filtra por fecha y proceso detalle por detalle (el backend devuelve la orden completa) y agrupa por día
  const days = useMemo(
    () => (applied && orders ? buildSchedule(orders, { ...applied, typologyKeys }, processes) : []),
    [orders, applied, processes, typologyKeys],
  )

  const renderResults = () => {
    if (loading && !refreshing) {
      return (
        <View style={styles.center}>
          <Spinner screen>
            <Text style={styles.centerText}>CONSULTANDO ÓRDENES...</Text>
          </Spinner>
        </View>
      )
    }

    if (orders === null) {
      return (
        <View style={styles.center}>
          <Feather name="calendar" size={40} color={theme.gray400} />
          <Text style={styles.emptyText}>Elige el rango de fechas y pulsa Consultar para ver la programación</Text>
        </View>
      )
    }

    if (days.length === 0) {
      return (
        <View style={styles.center}>
          <Feather name="search" size={40} color={theme.gray400} />
          <Text style={styles.emptyText}>No hay programaciones asociadas</Text>
        </View>
      )
    }

    return (
      <>
        <Text style={styles.count}>
          {days.length} {days.length === 1 ? 'día' : 'días'} con programación · ordenados por fecha
        </Text>
        {days.map((day) => (
          <ScheduleDay key={day.date} day={day} grouped={grouped} />
        ))}
      </>
    )
  }

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={applied ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
    >
      <Text style={styles.intro}>Administra las programaciones disponibles por rango de fechas y proceso.</Text>

      <ScheduleFilters
        startDate={startDate}
        endDate={endDate}
        onStartDate={(value) => {
          setStartDate(value)
          setErrors({})
        }}
        onEndDate={(value) => {
          setEndDate(value)
          setErrors({})
        }}
        processes={processes}
        processIds={processIds}
        onProcessIds={setProcessIds}
        typologyKeys={typologyKeys}
        onTypologyKeys={setTypologyKeys}
        grouped={grouped}
        onGrouped={setGrouped}
        errors={errors}
        loading={loading}
        onSearch={onSearch}
      />

      {renderResults()}
    </ScrollView>
  )
}

export default ScheduleScreen

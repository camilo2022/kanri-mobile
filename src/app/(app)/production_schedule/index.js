import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { FlatList, RefreshControl, Text, View } from 'react-native'
import Spinner from '../../../components/Spinner'
import Feather from '@expo/vector-icons/Feather'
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
import ErrorState from '../../../components/ErrorState'
import { NAV_SPACE } from '../../../theme/layout'

/**
 * Cronograma de Producción (/production_schedule). Replica la pantalla de la web: se eligen el rango de fechas y los
 * procesos, y se listan por día las órdenes programadas, agrupadas por tipo de prenda y proceso. Los datos vienen de
 * GET /technical_sheets/production_orders/all; la web no tiene endpoint propio. Solo lectura.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  header: { gap: 14 },
  intro: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
})

const ScheduleScreen = () => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()

  usePageAction('Cronograma de producción')

  // Lo que el usuario escribe en los filtros
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [processIds, setProcessIds] = useState([])
  // Tipologías elegidas ("procesoId_tipologiaId"): se aplican con Consultar, como los demás filtros. La agrupación es al instante
  const [typologyKeys, setTypologyKeys] = useState([])
  const [grouped, setGrouped] = useState(false)
  // Buscador por referencia: filtra al instante lo consultado, sin volver al servidor
  const [reference, setReference] = useState('')
  const searchedReference = useDeferredValue(reference)
  const [errors, setErrors] = useState({})

  const [processes, setProcesses] = useState([])
  const [processesError, setProcessesError] = useState(null) // no se pudieron cargar los procesos: se muestra con Reintentar
  const [queryError, setQueryError] = useState(null) // la última consulta falló (sin ser un error de las fechas)
  const [orders, setOrders] = useState(null) // null = todavía no se ha consultado (la web muestra "Elige los criterios")
  const [applied, setApplied] = useState(null) // filtros de la última consulta exitosa
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  // Lista de procesos para los chips (solo los que van en producción, como la web)
  const loadProcesses = useCallback(async () => {
    setProcessesError(null)
    try {
      const response = await ProductionScheduleService.processes({ in_production_order: true, with_typologies: 1 })
      setProcesses(processCatalogOf(Array.isArray(response.data?.processes) ? response.data.processes : []))
    } catch (error) {
      setProcessesError(error?.error?.message ?? error?.message ?? 'No se pudieron cargar los procesos.')
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadProcesses()
  }, [loadProcesses])

  // Pide las órdenes con los filtros dados; los filtros aplicados solo se guardan si la consulta sale bien
  const consult = useCallback(
    async (criteria) => {
      setLoading(true)
      try {
        const response = await ProductionScheduleService.orders(scheduleParams(criteria))
        setOrders(response.data?.production_orders ?? [])
        setApplied(criteria)
        setErrors({})
        setQueryError(null)
      } catch (error) {
        // Lo de una consulta anterior no se deja a la vista: el error de las fechas va en su campo y cualquier otro, en pantalla
        setOrders(null)
        setApplied(null)
        setErrors(error?.errors ?? {})
        const inDates = error?.errors?.start_date || error?.errors?.end_date
        setQueryError(inDates ? null : (Object.values(error?.errors ?? {}).flat()[0] ?? error?.error?.message ?? error?.message ?? 'No se pudo consultar la programación.'))
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  const onSearch = () => {
    const found = validateRange({ startDate, endDate })
    setErrors(found)
    if (Object.keys(found).length) return
    const range = orderedRange({ startDate, endDate })
    setStartDate(range.startDate)
    setEndDate(range.endDate)
    consult({ ...range, processIds, typologyKeys })
  }

  const onRefresh = async () => {
    if (!applied) return
    setRefreshing(true)
    await consult(applied)
    setRefreshing(false)
  }

  // Filtra por fecha y proceso detalle por detalle (el backend devuelve la orden completa) y agrupa por día
  const days = useMemo(
    () => (applied && orders ? buildSchedule(orders, { ...applied, reference: searchedReference }, processes) : []),
    [orders, applied, processes, searchedReference],
  )

  // Lo que va debajo de los filtros cuando no hay días que listar
  const renderEmpty = () => {
    if (loading && !refreshing) {
      return (
        <View style={styles.center}>
          <Spinner screen>
            <Text style={styles.centerText}>CONSULTANDO ÓRDENES...</Text>
          </Spinner>
        </View>
      )
    }

    if (queryError) return <ErrorState error={queryError} onRetry={onSearch} />

    if (orders === null) {
      return (
        <View style={styles.center}>
          <Feather name="calendar" size={40} color={theme.gray400} />
          <Text style={styles.emptyText}>Elige el rango de fechas y pulsa Consultar para ver la programación</Text>
        </View>
      )
    }

    return (
      <View style={styles.center}>
        <Feather name="search" size={40} color={theme.gray400} />
        <Text style={styles.emptyText}>No hay programaciones asociadas</Text>
      </View>
    )
  }

  if (processesError) return <ErrorState error={processesError} onRetry={loadProcesses} />

  // Lista virtual: un rango de años tiene cientos de días y solo se dibujan los cercanos a la pantalla
  return (
    <FlatList
      data={loading && !refreshing ? [] : days}
      keyExtractor={(day) => day.date}
      renderItem={({ item }) => <ScheduleDay day={item} grouped={grouped} />}
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      windowSize={7}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={applied ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
      ListHeaderComponent={
        <View style={styles.header}>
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
            reference={reference}
            onReference={setReference}
            grouped={grouped}
            onGrouped={setGrouped}
            errors={errors}
            loading={loading}
            onSearch={onSearch}
          />
          {!loading && days.length > 0 ? (
            <Text style={styles.count}>
              {days.length} {days.length === 1 ? 'día' : 'días'} con programación · ordenados por fecha
            </Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={renderEmpty}
    />
  )
}

export default ScheduleScreen

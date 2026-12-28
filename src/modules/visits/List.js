import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import ActionSheet from '../../components/ActionSheet'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import Fab from '../../components/Fab'
import PageCard from '../../components/PageCard'
import Pagination from '../../components/Pagination'
import Reveal from '../../components/Reveal'
import SearchInput from '../../components/SearchInput'
import Spinner from '../../components/Spinner'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import useCrudList from '../../hooks/useCrudList'
import { open } from '../../navigation/params'
import VisitsService from '../../services/visits.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, radius, size } from '../../theme/layout'
import { formatDate } from '../people/List'
import VisitCard from './VisitCard'
import useVisitFlow from './useVisitFlow'
import { canFinish, canTakeOrder, canVisit, formatDateTime, isOpen, visitedName } from './visit'

/**
 * Agenda de visitas (Visits.js de la web): cada quien ve y gestiona las suyas. Arriba queda siempre la que esté en curso.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: size.touch, paddingHorizontal: 12, borderRadius: radius.button },
  sortText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.navyText },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  current: { marginBottom: 0 },
  currentName: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  currentButtons: { gap: 10 },
  currentText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginTop: 2, marginBottom: 12 },
})

const VisitsList = () => {
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const session = useAuth()
  const { can, user } = session
  const [selected, setSelected] = useState(null)
  const [current, setCurrent] = useState(null)
  const list = useCrudList(VisitsService.all, 'visits', undefined, { column: 'scheduled_date', dir: 'desc' })
  const { params, rows, pagination, loading } = list
  const employeeId = user?.employee_id

  usePageAction('Listar Visitas')

  const loadCurrent = useCallback(() => {
    if (!employeeId) return
    // Un pedido deja la visita efectiva sin cerrarla: también sigue en curso
    VisitsService.started()
      .then((visits) => setCurrent(visits.find((visit) => visit.status === 'En curso') ?? visits.find(isOpen) ?? null))
      .catch(() => setCurrent(null)) // la lista ya avisa si no hay conexión
  }, [employeeId])

  const reload = () => {
    list.reload()
    loadCurrent()
  }
  const flow = useVisitFlow(reload)

  // Al volver de programar, cambiar la fecha o ver una visita, se refresca
  const firstFocus = useRef(true)
  const listReload = list.reload
  useFocusEffect(
    useCallback(() => {
      loadCurrent()
      if (firstFocus.current) firstFocus.current = false
      else listReload()
    }, [loadCurrent, listReload]),
  )

  const show = (visit) => open(router, '/visits/show', { id: visit.id })
  const actionsFor = (visit) => [{ icon: 'eye', label: 'Ver detalle', disabled: !canVisit(session, 'find', visit), onPress: () => show(visit) }, ...flow.actionsOf(visit)]

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={list.refreshing}
            onRefresh={() => {
              list.refresh()
              loadCurrent()
            }}
          />
        }
      >
        {current ? (
          <PageCard title="Visita en curso" style={styles.current}>
            <Text style={styles.currentName}>{visitedName(current)}</Text>
            <Text style={styles.currentText}>Iniciada el {formatDateTime(current.started_at)}</Text>
            <View style={styles.currentButtons}>
              {canTakeOrder(session, current) ? <Button variant="save" icon="shopping-bag" title="Crear pedido" onPress={() => flow.takeOrder(current)} /> : null}
              {canFinish(session, current) ? <Button variant={canTakeOrder(session, current) ? 'light' : 'save'} icon="flag" title="Finalizar visita" onPress={() => flow.ask('finish', current)} /> : null}
            </View>
          </PageCard>
        ) : null}

        <SearchInput placeholder="Buscar cliente, razón social o sucursal..." onSearch={list.setSearch} />

        {!loading && !(list.error && rows.length === 0) ? (
          <View style={styles.countRow}>
            <Text style={styles.count}>
              {pagination.total} {pagination.total === 1 ? 'visita' : 'visitas'}
            </Text>
            <Pressable style={styles.sort} onPress={() => list.setSort('scheduled_date', params.dir === 'asc' ? 'desc' : 'asc')} accessibilityRole="button" accessibilityLabel="Cambiar el orden por fecha">
              <Feather name={params.dir === 'asc' ? 'arrow-up' : 'arrow-down'} size={14} color={theme.navyText} />
              <Text style={styles.sortText}>{params.dir === 'asc' ? 'Más antiguas primero' : 'Más recientes primero'}</Text>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : list.error && rows.length === 0 ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : rows.length === 0 ? (
          <EmptyState icon="calendar" title="No hay visitas" text={params.search ? 'Ninguna coincide con la búsqueda.' : 'Aquí aparecen las visitas que programes.'} />
        ) : (
          rows.map((visit, index) => (
            <Reveal key={visit.id} index={index}>
              <VisitCard visit={visit} onPress={() => setSelected(visit)} />
            </Reveal>
          ))
        )}

        <Pagination current={pagination.current_page} last={pagination.total_pages} perPage={params.per_page} total={pagination.total} onPage={list.setPage} onPerPage={list.setPerPage} />
      </ScrollView>

      {can('visits.store') || can('visits.store.seller') ? <Fab label="Programar visita" onPress={() => router.push('/visits/create')} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? visitedName(selected) : ''}
        subtitle={selected ? `${selected.status} · ${formatDate(selected.scheduled_date)}` : undefined}
        actions={selected ? actionsFor(selected) : []}
      />
      {flow.sheet}
    </View>
  )
}

export default VisitsList

import { useCallback, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import Button from '../../components/Button'
import ErrorState from '../../components/ErrorState'
import InfoLine from '../../components/InfoLine'
import ListRow from '../../components/ListRow'
import PageCard from '../../components/PageCard'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { open } from '../../navigation/params'
import VisitsService from '../../services/visits.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, navInsetOf, radius } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import { personName } from '../../utils/personName'
import { STATUS_TONES as ORDER_TONES, canSeeOrders } from '../orders/order'
import { formatDate } from '../people/List'
import useVisitFlow from './useVisitFlow'
import { STATUS_TONES, VISITED_LABELS, canFinish, canObserve, canStart, canTakeOrder, formatDateTime, formatDistance, startNote, visitedLevels } from './visit'

/**
 * Ficha de una visita (visits/Detail.js de la web): iniciar, finalizar y observar con botones grandes, los datos de la
 * visita y sus observaciones.
 *
 * @param {string|number} id
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, flexGrow: 1 },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  kind: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  name: { fontFamily: font.montserratBold, fontSize: 20, color: t.textEmphasis, marginTop: 2, marginBottom: 10 },
  note: { flexDirection: 'row', gap: 10, borderRadius: radius.input, padding: 12, marginTop: 14 },
  noteText: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 19 },
  actions: { gap: 10, marginBottom: 16 },
  text: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  observation: { borderTopWidth: 1, borderTopColor: t.border, paddingVertical: 12, gap: 4 },
  observationText: { fontFamily: font.inter, fontSize: 14, lineHeight: 21, color: t.text },
})

const point = (latitude, longitude) => (latitude === null || longitude === null ? null : `${latitude}, ${longitude}`)

const VisitShow = ({ id }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const session = useAuth()
  const router = useRouter()
  const [visit, setVisit] = useState(null)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)

  usePageAction('Detalle de la visita')

  const load = useCallback(
    () =>
      VisitsService.find(id)
        .then((response) => {
          setVisit(response.data?.visit ?? null)
          setError(null)
        })
        .catch((failure) => setError(errorReason(failure, 'No se pudo cargar la visita')))
        .finally(() => setRefreshing(false)),
    [id],
  )

  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const flow = useVisitFlow(load)

  const refresh = () => {
    setRefreshing(true)
    load()
  }

  const container = [styles.scroll, { paddingBottom: 24 + NAV_SPACE + navInsetOf(insets) }]

  if (!visit) {
    return (
      <ScrollView contentContainerStyle={container}>
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        )}
      </ScrollView>
    )
  }

  const seller = personName(visit.employee?.person) || `Empleado #${visit.employee_id}`
  const address = visit.visited_type === 'branch' ? [visit.visited?.address, visit.visited?.neighborhood].filter(Boolean).join(', ') : null
  const observations = visit.observations ?? []
  const orders = visit.orders ?? []
  const note = startNote(visit)
  const noteColor = note?.tone === 'success' ? theme.successDark : theme.warningDark
  // Iniciar, finalizar y observar ya tienen su botón; `find` no dice si hay historial, así que ese queda en la lista
  const others = flow.actionsOf(visit).filter((action) => ['Cambiar la fecha', 'Cancelar visita'].includes(action.label))

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={container} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        <PageCard>
          <Text style={styles.kind}>{VISITED_LABELS[visit.visited_type]}</Text>
          {visitedLevels(visit).map(({ label, value }, index) => (
            <Text key={label} style={index ? styles.kind : styles.name}>
              {index ? `${label}: ${value}` : value}
            </Text>
          ))}
          <StatusPill label={visit.status} tone={STATUS_TONES[visit.status]} size="md" />
          {note ? (
            <View style={[styles.note, { backgroundColor: note.tone === 'success' ? theme.successSoft : theme.warningSoft }]}>
              <Feather name={note.tone === 'success' ? 'check-circle' : 'alert-triangle'} size={18} color={noteColor} />
              <Text style={[styles.noteText, { color: noteColor }]}>{note.text}</Text>
            </View>
          ) : null}
        </PageCard>

        <View style={styles.actions}>
          {canStart(session, visit) ? <Button variant="save" icon="play" title="Iniciar visita" onPress={() => flow.ask('start', visit)} /> : null}
          {canTakeOrder(session, visit) ? <Button variant="save" icon="shopping-bag" title={orders.length ? 'Crear otro pedido' : 'Crear pedido'} onPress={() => flow.takeOrder(visit)} /> : null}
          {canFinish(session, visit) ? <Button variant={canTakeOrder(session, visit) ? 'light' : 'save'} icon="flag" title="Finalizar visita" onPress={() => flow.ask('finish', visit)} /> : null}
          {canObserve(session, visit) ? <Button variant="light" icon="message-square" title="Agregar observación" onPress={() => flow.ask('observation', visit)} /> : null}
        </View>

        {orders.length ? (
          <PageCard title="Pedidos" aside={<Text style={styles.text}>{orders.length}</Text>}>
            {orders.map((order, index) => (
              <ListRow
                key={order.id}
                card={false}
                first={index === 0}
                icon="shopping-bag"
                title={order.consecutive}
                subtitle={`Cartera: ${order.status_managed}`}
                right={<StatusPill label={order.status_seller} tone={ORDER_TONES[order.status_seller]} />}
                onPress={canSeeOrders(session) ? () => open(router, '/orders/show', { id: order.id }) : undefined}
              />
            ))}
          </PageCard>
        ) : null}

        <PageCard title="Datos de la visita">
          <InfoLine first icon="calendar" label="Fecha programada" value={formatDate(visit.scheduled_date)} />
          <InfoLine icon="user" label="Vendedor" value={seller} />
          {address ? <InfoLine icon="map-pin" label="Dirección" value={address} /> : null}
          <InfoLine icon="play" label="Inicio" value={formatDateTime(visit.started_at)} />
          <InfoLine icon="flag" label="Fin" value={formatDateTime(visit.ended_at)} />
          {visit.started_at ? (
            <>
              <InfoLine icon="navigation" label="Distancia al iniciar" value={formatDistance(visit.distance)} />
              <InfoLine icon="crosshair" label="Ubicación de inicio" value={point(visit.start_latitude, visit.start_longitude)} />
            </>
          ) : null}
          {visit.ended_at ? <InfoLine icon="crosshair" label="Ubicación de fin" value={point(visit.end_latitude, visit.end_longitude)} /> : null}
        </PageCard>

        <PageCard title="Observaciones" aside={<Text style={styles.text}>{observations.length}</Text>}>
          {observations.length ? (
            [...observations].reverse().map((observation, index) => (
              <View key={index} style={styles.observation}>
                <Text style={styles.observationText}>{observation.text}</Text>
                <Text style={styles.text}>{`${observation.employee_id === visit.employee_id ? seller : `Empleado #${observation.employee_id}`} · ${formatDateTime(observation.created_at)}`}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.text}>Sin observaciones.</Text>
          )}
        </PageCard>

        {others.length ? (
          <PageCard title="Más acciones">
            {others.map((action, index) => (
              <ListRow key={action.label} card={false} first={index === 0} icon={action.icon} title={action.label} danger={action.danger} disabled={action.disabled} onPress={action.onPress} />
            ))}
          </PageCard>
        ) : null}
      </ScrollView>
      {flow.sheet}
    </View>
  )
}

export default VisitShow

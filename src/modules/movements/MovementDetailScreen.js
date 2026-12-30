import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import InfoLine from '../../components/InfoLine'
import PageCard from '../../components/PageCard'
import StatusPill from '../../components/StatusPill'
import { useRouteParams } from '../../navigation/params'
import MovementsService, { isCanceled } from '../../services/movements.service'
import { NETWORK_MESSAGE } from '../../api/api'
import MovementProductivity from '../productivity/MovementProductivity'
import MovementDecisionSheet from './MovementDecisionSheet'
import MovementTransfer from './MovementTransfer'
import {
  canDecline,
  curveBySize,
  decisionPayload,
  detailTone,
  failureMessages,
  formatDate,
  formatDateTime,
  groupTotals,
  movementTone,
  notPendingMessage,
  personName,
  quantityForSize,
  quantityOf,
  sumValues,
  withProductivityOrigins,
  PENDING,
} from './movementModel'
import Appear from '../../components/Appear'
import SizeTable from '../../components/SizeTable'

/**
 * Detalle de un movimiento (/movements/{id}, como Show.js de la web). Arriba la referencia y sus datos; luego la curva
 * por talla en tarjetas (la web usa una tabla ancha de tallas); el traslado de unidades; y los ingresos y las salidas
 * agrupados por estado (Pendiente, Aprobado, Rechazado, Cancelado), con sus totales por talla y quién los registró.
 *
 * Acciones (mismos permisos y regla de proceso asignado que SummaryMovementSection.js de la web):
 * - una a una: aprobar o rechazar un ingreso pendiente, cancelar una salida pendiente (hoja de confirmación);
 * - masivas, en la cabecera del grupo "Pendiente": "Aprobar todo", "Rechazar todo" y "Cancelar todo". Se confirman
 *   como en la web y se envían una por una; al final se avisa cuántas salieron bien y cuántas fallaron, y se recarga.
 *   Los ingresos de productividad no se rechazan (ya se trabajaron): solo se aprueban.
 *   Mientras corre una masiva, el resto de acciones queda bloqueado (`bulkActionLoading` de la web).
 * - si el servidor no acepta una acción, el motivo queda en la tarjeta de ese traslado y el grupo dice cuántos fallaron.
 */

// Textos de las confirmaciones masivas (SummaryMovementSection.js: handleConfirmAllApprove / Decline / Cancel)
const BULK = {
  approve: { title: 'Aprobar Traslados', verb: 'aprobar', status: 'APROBADO', noun: 'aprobado', confirm: 'Sí, aprobar', done: 'aprobados', one: 'traslado aprobado', many: 'traslados aprobados', fail: 'No fue posible aprobar el traslado.' },
  decline: { title: 'Rechazar Traslados', verb: 'rechazar', status: 'RECHAZADO', noun: 'rechazo', confirm: 'Sí, rechazar', done: 'rechazados', one: 'traslado rechazado', many: 'traslados rechazados', fail: 'No fue posible rechazar el traslado.' },
  cancel: { title: 'Cancelar Traslados', verb: 'cancelar', status: 'CANCELADO', noun: 'cancelado', confirm: 'Sí, cancelar', done: 'cancelados', one: 'traslado cancelado', many: 'traslados cancelados', fail: 'No fue posible cancelar el traslado.' },
}
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 16 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12, paddingHorizontal: 24 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
  hero: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center', ...cardShadow },
  heroIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  heroBody: { flex: 1, gap: 4 },
  heroReference: { fontFamily: font.montserratBold, fontSize: 19, color: t.textEmphasis },
  heroText: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  totals: { flexDirection: 'row', gap: 8 },
  total: { flex: 1, borderRadius: 12, backgroundColor: t.tertiaryBg, paddingVertical: 10, alignItems: 'center' },
  totalLabel: { fontFamily: font.interBold, fontSize: 9, letterSpacing: 0.6, color: t.gray500 },
  totalValue: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, marginTop: 2 },
  sizes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  size: { width: '48%', flexGrow: 1, borderRadius: 14, borderWidth: 1, borderColor: t.border, padding: 12, gap: 6 },
  sizeName: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, marginBottom: 2 },
  sizeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sizeLabel: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  sizeValue: { fontFamily: font.interSemi, fontSize: 14, color: t.gray700 },
  sizeSaldo: { marginTop: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: t.border },
  sizeSaldoValue: { fontFamily: font.montserratBold, fontSize: 16, color: t.blueAccent },
  sectionTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis, marginTop: 14, marginBottom: 8 },
  group: { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 10, marginTop: 6 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  groupCount: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  groupTotal: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  groupSizes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4, marginBottom: 4 },
  groupSize: { borderRadius: 999, backgroundColor: t.tertiaryBg, paddingHorizontal: 10, paddingVertical: 4 },
  groupSizeText: { fontFamily: font.interSemi, fontSize: 12, color: t.gray700 },
  bulk: { flexDirection: 'row', gap: 8, marginTop: 6, marginBottom: 4 },
  bulkButton: { flex: 1, minHeight: 44 },
  detail: { backgroundColor: t.tertiaryBg, borderRadius: 12, padding: 12, gap: 6, marginTop: 8 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  action: { flex: 1, minHeight: 44 },
  detailFailed: { backgroundColor: t.dangerSoft, borderWidth: 1, borderColor: t.danger },
  failure: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  failureText: { flex: 1, fontFamily: font.interSemi, fontSize: 12, lineHeight: 18, color: t.dangerDark },
  detailTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailKind: { flex: 1, fontFamily: font.interBold, fontSize: 10, letterSpacing: 0.8, color: t.gray500 },
  detailName: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  detailRef: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  chip: { borderRadius: 999, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontFamily: font.interSemi, fontSize: 12, color: t.gray700 },
  chipTotal: { backgroundColor: t.navy, borderColor: t.navy },
  chipTotalText: { color: t.onBrand },
  note: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  meta: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, marginTop: 2 },
  denied: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  notice: { borderRadius: 12, backgroundColor: t.infoSoft, padding: 14, gap: 6, alignItems: 'center' },
  noticeTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.blueAccent, textAlign: 'center' },
  noticeText: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.gray600, textAlign: 'center' },
})

const Total = ({ label, value }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.total}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={styles.totalValue}>{value}</Text>
    </View>
  )
}

// Curva por talla en tarjetas: curva, ingreso, salida y saldo (lo que queda para trasladar)
const CurveGrid = ({ sizes, curve }) => {
  const styles = useStyles(makeStyles)
  const totals = {
    original: sumValues(curve.original),
    ingreso: sumValues(curve.ingreso),
    salida: sumValues(curve.salida),
    saldo: sumValues(curve.saldo),
  }
  return (
    <>
      <View style={styles.totals}>
        <Total label="CURVA" value={totals.original} />
        <Total label="INGRESO" value={totals.ingreso} />
        <Total label="SALIDA" value={totals.salida} />
        <Total label="SALDO" value={totals.saldo} />
      </View>
      <View style={{ marginTop: 16 }}>
        <SizeTable
          sizes={sizes.filter((size) => [curve.original, curve.ingreso, curve.salida, curve.saldo].some((values) => Number(values[size.id]) !== 0))}
          rows={[
            { key: 'original', label: 'Curva', values: curve.original },
            { key: 'ingreso', label: 'Ingreso', values: curve.ingreso },
            { key: 'salida', label: 'Salida', values: curve.salida },
            { key: 'saldo', label: 'Saldo', values: curve.saldo, strong: true },
          ]}
        />
      </View>
    </>
  )
}

// Un ingreso o una salida: origen/destino, cantidades por talla, redistribuciones y quién lo registró.
// Ingreso: el otro proceso es `model` (el origen). Salida: el otro proceso es `movement` (el destino), porque la salida
// es un detalle del movimiento destino que apunta a este movimiento como origen.
const DetailCard = ({ detail, kind, sizeNames, actions = [], onAction, actionsDisabled = false, failure = null }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const target = kind === 'input' ? detail.model : detail.movement
  const order = target?.production_order_detail
  // Marca y colección: la web las toma siempre del origen del detalle (`model`), en ingresos y en salidas
  const originOrder = detail.model?.production_order_detail
  const trademark = originOrder?.model?.trademark?.name
  const originDestination = originOrder?.destination
  const collection = originOrder?.production_order?.technical_sheet?.collection
  const total = quantityOf(detail)
  const shown = Object.keys(sizeNames).filter((sizeId) => quantityForSize(detail, sizeId) > 0)
  const updater = personName(detail.updated_by)

  return (
    <View style={[styles.detail, failure && styles.detailFailed]}>
      {failure ? (
        <View style={styles.failure}>
          <Feather name="alert-circle" size={15} color={theme.dangerDark} style={{ marginTop: 1 }} />
          <Text style={styles.failureText}>No se pudo completar: {failure.join(' ')}</Text>
        </View>
      ) : null}
      <View style={styles.detailTop}>
        <Text style={styles.detailKind}>{kind === 'input' ? 'INGRESO · DESDE' : 'SALIDA · HACIA'}</Text>
        <StatusPill label={detail.status ?? PENDING} tone={detailTone(detail.status)} />
      </View>
      <Text style={styles.detailName}>{target?.model?.name ?? '—'}</Text>
      <Text style={styles.detailRef}>
        {`${order?.model?.code ?? '-'}-${order?.production_order?.cut ?? '-'} | ${order?.destination ?? '-'}`}
      </Text>
      {trademark || collection || originDestination ? (
        <Text style={styles.note}>
          {[
            trademark,
            collection ? `${collection.name ?? ''} - ${collection.description ?? ''}` : null,
            originDestination ? `Destino ${originDestination}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      ) : null}

      <SizeTable
        sizes={shown.map((sizeId) => ({ id: sizeId, name: sizeNames[sizeId] }))}
        rows={[{ key: 'units', label: kind === 'input' ? 'Ingresó' : 'Salió', values: Object.fromEntries(shown.map((sizeId) => [sizeId, quantityForSize(detail, sizeId)])), total }]}
        labelWidth={70}
      />

      {(detail.movement_detail_redistributions ?? []).map((item) => (
        <Text key={item.id ?? `${item.input_size_id}-${item.output_size_id}`} style={styles.note}>
          Redistribución: de talla {sizeNames[item.output_size_id] ?? '—'} a talla {sizeNames[item.input_size_id] ?? '—'},{' '}
          {item.quantity}
        </Text>
      ))}

      {detail.observation ? <Text style={styles.note}>Observación: {detail.observation}</Text> : null}

      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((action) => (
            <Button
              key={action.key}
              title={action.label}
              icon={action.icon}
              variant={action.variant}
              style={styles.action}
              disabled={actionsDisabled}
              onPress={() => onAction(action.key, detail)}
            />
          ))}
        </View>
      ) : null}

      <Text style={styles.meta}>
        Registró {personName(detail.created_by)} · {formatDateTime(detail.created_at)}
      </Text>
      {updater !== '—' ? (
        <Text style={styles.meta}>
          Actualizó {updater} · {formatDateTime(detail.updated_at)}
        </Text>
      ) : null}
    </View>
  )
}

// Grupo de detalles de un mismo estado; empieza plegado, como en la web. La cabecera trae el total del grupo y, al
// abrirlo, las unidades por talla (la fila "TOTAL <ESTADO>" de la web). En "Pendiente" van las acciones masivas.
const StatusGroup = ({ status, items, kind, sizes, sizeNames, actionsFor, onAction, bulkActions = [], onBulk, bulkLoading, failures }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [open, setOpen] = useState(false)
  const totals = groupTotals(items, sizes)
  const failed = items.filter((item) => failures[item.id]).length
  return (
    <View style={styles.group}>
      <Pressable style={styles.groupHead} onPress={() => setOpen((value) => !value)} accessibilityRole="button">
        <StatusPill label={status} tone={detailTone(status)} />
        <Text style={styles.groupCount}>
          {items.length} {items.length === 1 ? 'detalle' : 'detalles'}
        </Text>
        {failed > 0 ? <StatusPill label={`${failed} con error`} tone="danger" /> : null}
        <Text style={styles.groupTotal}>{totals.total.toLocaleString('es-CO')} und</Text>
        <Feather name={open ? 'chevron-down' : 'chevron-right'} size={18} color={theme.gray500} />
      </Pressable>
        <Appear visible={open}>
          <SizeTable
            sizes={sizes.filter((size) => Number(totals.bySize[size.id] ?? 0) !== 0)}
            rows={[{ key: 'total', label: 'Total', values: totals.bySize, total: totals.total, strong: true }]}
            labelWidth={70}
          />
          {bulkActions.length > 0 ? (
            <View style={styles.bulk}>
              {bulkActions.map((action) => (
                <Button
                  key={action.key}
                  title={action.label}
                  icon={action.icon}
                  variant={action.variant}
                  size="sm"
                  style={styles.bulkButton}
                  loading={bulkLoading === action.key}
                  disabled={bulkLoading !== null}
                  onPress={() => onBulk(action.key, items)}
                />
              ))}
            </View>
          ) : null}
          {items.map((detail) => (
            <DetailCard
              key={detail.id}
              detail={detail}
              kind={kind}
              sizeNames={sizeNames}
              actions={actionsFor(kind, detail)}
              actionsDisabled={bulkLoading !== null}
              onAction={onAction}
              failure={failures[detail.id]}
            />
          ))}
        </Appear>
    </View>
  )
}

// Los detalles de un tipo (ingresos o salidas) agrupados por los estados que devuelve el backend
const DetailGroups = ({ details, statuses, kind, sizes, sizeNames, actionsFor, bulkActionsFor, onAction, onBulk, bulkLoading, failures }) => {
  const styles = useStyles(makeStyles)
  const groups = statuses
    .map((status) => ({ status, items: details.filter((item) => (item.status ?? PENDING) === status) }))
    .filter((group) => group.items.length > 0)

  if (groups.length === 0) {
    return (
      <Text style={styles.emptyText}>
        {kind === 'input' ? 'No hay ingresos registrados.' : 'Aún no hay movimientos de salida. Los que se registren aparecerán aquí.'}
      </Text>
    )
  }
  return groups.map((group) => (
    <StatusGroup
      key={group.status}
      status={group.status}
      items={group.items}
      kind={kind}
      sizes={sizes}
      sizeNames={sizeNames}
      actionsFor={actionsFor}
      bulkActions={group.status === PENDING ? bulkActionsFor(kind, group.items) : []}
      onAction={onAction}
      onBulk={onBulk}
      bulkLoading={bulkLoading}
      failures={failures}
    />
  ))
}

const MovementDetailScreen = () => {
  const { id } = useRouteParams(['id'])
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const confirm = useConfirm()
  const { can, user } = useAuth()
  const allowed = can('movements.find')

  const [movement, setMovement] = useState(null)
  const [findSizes, setFindSizes] = useState(null)
  const [statuses, setStatuses] = useState([])
  const [holdingProcesses, setHoldingProcesses] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  // Acción elegida sobre un detalle (aprobar, rechazar o cancelar); abre la hoja de confirmación
  const [decision, setDecision] = useState(null)
  // Acción masiva en curso ('approve' | 'decline' | 'cancel'); mientras corre se bloquean las demás acciones
  const [bulkLoading, setBulkLoading] = useState(null)
  // Motivo del servidor por traslado que falló: { [id del detalle]: mensajes }; se quita al volver a intentarlo
  const [failures, setFailures] = useState({})
  const setFailure = (detailId, messages) => setFailures((current) => ({ ...current, [detailId]: messages }))

  usePageAction('Visualizar Movimiento')

  // Recargar = subir el contador: el efecto de abajo vuelve a pedir el movimiento (sirve para reintentar y refrescar)
  const [version, setVersion] = useState(0)
  // Ya hay un movimiento en pantalla (las recargas que fallan por red no avisan)
  const shown = useRef(false)
  const reload = useCallback(() => setVersion((value) => value + 1), [])
  // Tras guardar un traslado o decidir uno, la recarga SÍ debe avisar si falla: si no, se queda en pantalla el saldo viejo
  // ("8 de 8") como si el traslado no hubiera pasado
  const mustRefresh = useRef(false)
  const reloadAfterChange = useCallback(() => {
    mustRefresh.current = true
    setVersion((value) => value + 1)
  }, [])

  useEffect(() => {
    if (!allowed) return undefined
    // Cada carga tiene su propio AbortController: al salir de la pantalla o al pedir otra recarga se cancela la
    // anterior, y una petición cancelada u obsoleta no muestra aviso ni pinta nada
    const controller = new AbortController()
    const run = async () => {
      try {
        // find reintenta una vez si falla la red, antes de dar el error
        const response = await MovementsService.find(id, { signal: controller.signal })
        if (controller.signal.aborted) return
        shown.current = true
        mustRefresh.current = false
        setMovement(withProductivityOrigins(response.data.movement))
        setFindSizes(response.data.sizes ?? null)
        setStatuses(response.data.statuses ?? [])
        setHoldingProcesses(response.data.holding_processes ?? [])
      } catch (error) {
        if (controller.signal.aborted || isCanceled(error)) return
        // Recarga en segundo plano con datos ya en pantalla: un fallo de red o de tiempo no se avisa (M-28: salía el
        // falso "No hay conexión" con la red activa); se sigue viendo lo cargado y se puede deslizar para reintentar
        const network = !!error?.error?.timeout || error?.error?.message === NETWORK_MESSAGE
        if (network && shown.current && !mustRefresh.current) return
        // En una recarga (deslizar hacia abajo, tras aprobar o trasladar) que falla se conserva lo que ya se veía:
        // solo se avisa (no se borra el movimiento). Sin datos previos se muestra la pantalla de "Reintentar"
        toast.error(mustRefresh.current ? 'El cambio se guardó, pero no se pudo actualizar la pantalla. Desliza hacia abajo para recargar.' : (error?.error?.message ?? error?.message ?? 'No se pudo cargar el movimiento'))
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }
    run()
    return () => controller.abort()
  }, [allowed, id, toast, version])

  const sizes = useMemo(() => findSizes || movement?.production_order_detail?.model?.trademark?.sizes || [], [findSizes, movement])
  const sizeNames = useMemo(() => Object.fromEntries(sizes.map((size) => [size.id, size.name])), [sizes])
  const curve = useMemo(() => (movement ? curveBySize(movement, sizes) : null), [movement, sizes])

  if (!allowed) {
    return (
      <View style={styles.denied}>
        <Text style={styles.emptyText}>No tienes permiso para ver este movimiento.</Text>
      </View>
    )
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  if (!movement) {
    return (
      <View style={styles.center}>
        <Feather name="alert-circle" size={40} color={theme.gray400} />
        <Text style={styles.emptyText}>No se pudo cargar el movimiento.</Text>
        <Button
          title="Reintentar"
          icon="refresh-cw"
          onPress={() => {
            setLoading(true)
            reload()
          }}
        />
      </View>
    )
  }

  // Acciones de un detalle pendiente. Misma regla que la web: el permiso y que el usuario tenga asignado el proceso de
  // este movimiento (movement.model_id). Ingresos: aprobar o rechazar. Salidas: cancelar.
  const processOk = (user?.processes ?? []).some((item) => Number(item.id) === Number(movement.model_id))
  const actionsFor = (kind, item) => {
    if (item.status !== PENDING || !processOk) return []
    if (kind === 'output') {
      return can('movements.cancel') ? [{ key: 'cancel', label: 'Cancelar', icon: 'slash', variant: 'danger' }] : []
    }
    return [
      can('movements.decline') && canDecline(item) ? { key: 'decline', label: 'Rechazar', icon: 'x', variant: 'danger' } : null,
      can('movements.approve') ? { key: 'approve', label: 'Aprobar', icon: 'check', variant: 'success' } : null,
    ].filter(Boolean)
  }
  const onAction = (key, item) => {
    setFailure(item.id, undefined)
    setDecision({ kind: key, detail: item })
  }

  // Acciones masivas del grupo "Pendiente" (mismos permisos que las de una en una): ingresos → rechazar y aprobar
  // todo; salidas → cancelar todo
  const bulkActionsFor = (kind, items) => {
    if (!processOk) return []
    if (kind === 'output') {
      return can('movements.cancel') ? [{ key: 'cancel', label: 'Cancelar todo', icon: 'slash', variant: 'danger' }] : []
    }
    return [
      can('movements.decline') && items.some(canDecline) ? { key: 'decline', label: 'Rechazar todo', icon: 'x', variant: 'danger' } : null,
      can('movements.approve') ? { key: 'approve', label: 'Aprobar todo', icon: 'check', variant: 'success' } : null,
    ].filter(Boolean)
  }

  // Igual que la web: se confirma una vez, se envía cada traslado por separado (aprobar con las cantidades
  // registradas) y al final se informa cuántos salieron bien y cuántos fallaron; luego se recarga el movimiento
  const onBulk = async (kind, group) => {
    const texts = BULK[kind]
    const items = kind === 'decline' ? group.filter(canDecline) : group
    const units = items.reduce((total, item) => total + quantityOf(item), 0)
    const ok = await confirm({
      icon: 'warning',
      title: texts.title,
      message: `Estás a punto de ${texts.verb} ${items.length} ${items.length === 1 ? 'TRASLADO' : 'TRASLADOS'} pendientes. Esta acción cambiará el estado de los traslados seleccionados a ${texts.status}.${kind === 'approve' ? ` Unidades: ${units.toLocaleString('es-CO')}.` : ''}`,
      question: `¿Deseas continuar con el ${texts.noun} masivo?`,
      confirmText: texts.confirm,
      cancelText: 'Cancelar',
      danger: kind !== 'approve',
      success: kind === 'approve',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    if (bulkLoading) return
    setBulkLoading(kind)
    let successful = 0
    const failed = []
    // Los que ya no estaban pendientes (resueltos en otro lado) se avisan aparte, no como error
    const notPending = []
    for (const item of items) {
      setFailure(item.id, undefined)
      try {
        await MovementsService[kind](decisionPayload({ kind, detail: item, movement }))
        successful += 1
      } catch (error) {
        const message = notPendingMessage(error)
        if (message) notPending.push(message)
        else {
          failed.push(item.id)
          setFailure(item.id, failureMessages(error, texts.fail))
        }
      }
    }
    setBulkLoading(null)
    if (notPending.length > 0) {
      const done = successful > 0 ? `${successful} ${texts.done}. ` : ''
      const errors = failed.length > 0 ? ` ${failed.length} con error.` : ''
      toast.warning(
        notPending.length === items.length
          ? notPending[0]
          : `${done}${notPending.length} ${notPending.length === 1 ? 'ya no estaba pendiente' : 'ya no estaban pendientes'}.${errors}`,
      )
    } else if (successful > 0 && failed.length === 0) {
      toast.success(`${successful} ${successful === 1 ? texts.one : texts.many} correctamente`)
    } else if (successful > 0) {
      toast.warning(`${successful} ${texts.done} y ${failed.length} con error: el motivo está en cada tarjeta`)
    } else {
      toast.error(`${failed.length} con error: el motivo está en cada tarjeta`)
    }
    reload()
  }

  const detail = movement.production_order_detail ?? {}
  const model = detail.model ?? {}
  const sheet = model.technical_sheet ?? detail.production_order?.technical_sheet ?? {}
  const reference = `${model.code ?? '-'}-${detail.production_order?.cut ?? '-'}`

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true)
            reload()
          }}
        />
      }
    >
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Feather name="repeat" size={22} color={theme.onBrand} />
        </View>
        <View style={styles.heroBody}>
          <Text style={styles.heroReference}>{reference}</Text>
          <Text style={styles.heroText}>
            Movimiento #{movement.id} · registrado {formatDateTime(movement.created_at)}
          </Text>
          <View>
            <StatusPill label={movement.status ?? '-'} tone={movementTone(movement.status)} />
          </View>
        </View>
      </View>

      <PageCard title="Información del movimiento">
        <InfoLine first icon="tag" label="Marca" value={model.trademark?.name} />
        <InfoLine icon="folder" label="Colección" value={`${sheet.collection?.name ?? '-'} - ${sheet.collection?.description ?? ''}`} />
        <InfoLine icon="scissors" label="Tipo de prenda" value={sheet.garment_type?.name} />
        <InfoLine icon="layers" label="Proceso" value={movement.model?.name} />
        <InfoLine icon="map-pin" label="Destino" value={detail.destination} />
        <InfoLine icon="hash" label="Referencia" value={reference} />
        <InfoLine icon="calendar" label="Fecha de registro" value={formatDate(movement.created_at)} />
      </PageCard>

      <PageCard title="Curva por talla">
        {sizes.length > 0 && curve ? (
          <CurveGrid sizes={sizes} curve={curve} />
        ) : (
          <Text style={styles.emptyText}>Esta referencia no tiene tallas registradas.</Text>
        )}
      </PageCard>

      <PageCard title="Traslado de unidades">
        {curve && sumValues(curve.saldo) === 0 ? (
          // Igual que la web: sin saldo, o las unidades que ingresaron ya salieron, o todavía no ha ingresado ninguna
          sumValues(curve.ingreso ?? {}) > 0 ? (
            <View style={styles.notice}>
              <Feather name="check-circle" size={24} color={theme.success} />
              <Text style={styles.noticeTitle}>UNIDADES YA TRASLADADAS</Text>
              <Text style={styles.noticeText}>
                Las {sumValues(curve.ingreso).toLocaleString('es-CO')} unidades que ingresaron a {movement.model?.name} ya fueron trasladadas a un proceso
                posterior o reasignadas a otras referencias. Aquí no queda nada por trasladar.
              </Text>
            </View>
          ) : (
            <View style={styles.notice}>
              <Feather name="minus-circle" size={24} color={theme.gray500} />
              <Text style={styles.noticeTitle}>NADA POR TRASLADAR</Text>
              <Text style={styles.noticeText}>Todavía no han ingresado unidades de esta referencia a {movement.model?.name}.</Text>
            </View>
          )
        ) : (
          <MovementTransfer
            movement={movement}
            sizes={sizes}
            saldo={curve?.saldo ?? {}}
            received={curve?.ingreso ?? {}}
            holdingProcesses={holdingProcesses}
            canSave={can('movements.save')}
            onSaved={reloadAfterChange}
          />
        )}
      </PageCard>

      <PageCard title="Resumen de movimientos">
        <Text style={styles.sectionTitle}>Ingresos</Text>
        <DetailGroups
          details={movement.movement_details_input ?? []}
          statuses={statuses}
          kind="input"
          sizes={sizes}
          sizeNames={sizeNames}
          actionsFor={actionsFor}
          bulkActionsFor={bulkActionsFor}
          onAction={onAction}
          onBulk={onBulk}
          bulkLoading={bulkLoading}
          failures={failures}
        />

        <Text style={styles.sectionTitle}>Salidas</Text>
        <DetailGroups
          details={movement.movement_details_output ?? []}
          statuses={statuses}
          kind="output"
          sizes={sizes}
          sizeNames={sizeNames}
          actionsFor={actionsFor}
          bulkActionsFor={bulkActionsFor}
          onAction={onAction}
          onBulk={onBulk}
          bulkLoading={bulkLoading}
          failures={failures}
        />
      </PageCard>

      <MovementProductivity movement={movement} />

      {decision ? (
        <MovementDecisionSheet
          key={`${decision.kind}-${decision.detail.id}`}
          kind={decision.kind}
          detail={decision.detail}
          movement={movement}
          sizes={sizes}
          onClose={() => setDecision(null)}
          onDone={() => {
            setDecision(null)
            reloadAfterChange()
          }}
          onFailed={(messages) => {
            if (messages) setFailure(decision.detail.id, messages)
            setDecision(null)
            reload()
          }}
        />
      ) : null}
    </ScrollView>
  )
}

export default MovementDetailScreen

import { useCallback, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import ActionSheet from '../../components/ActionSheet'
import Button from '../../components/Button'
import ErrorState from '../../components/ErrorState'
import InfoLine from '../../components/InfoLine'
import ListRow from '../../components/ListRow'
import PageCard from '../../components/PageCard'
import SizeTable from '../../components/SizeTable'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import useOpenPdf from '../../hooks/useOpenPdf'
import { open } from '../../navigation/params'
import DispatchOrdersService from '../../services/dispatchOrders.service'
import PackingOrdersService from '../../services/packingOrders.service'
import PickingOrdersService from '../../services/pickingOrders.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, navInsetOf } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import { nameWithCode } from '../../utils/nameWithCode'
import { formatDateTime } from '../visits/visit'
import InvoicesSheet from './InvoicesSheet'
import Steps from './Steps'
import { LINE_TONES, PICKING_TONES, STATUS_TONES, actionsOf, branchName, invoiceNumber, invoicesOf, isLiveLine, sizesOf, sumOf, systemLabel, unitsBySize, unitsText, userName } from './dispatch'

/**
 * Ficha de una orden de despacho: en qué paso va, el botón de lo que sigue según el estado y los permisos, sus referencias
 * por talla, las facturas y las demás acciones.
 *
 * @param {string|number} id
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, flexGrow: 1 },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  consecutive: { fontFamily: font.montserratBold, fontSize: 20, color: t.textEmphasis },
  company: { fontFamily: font.interSemi, fontSize: 15, color: t.textEmphasis, marginTop: 2 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted },
  pill: { marginTop: 10 },
  actions: { gap: 10, marginBottom: 16 },
  line: { borderTopWidth: 1, borderTopColor: t.border, paddingVertical: 14, gap: 6 },
  first: { borderTopWidth: 0, paddingTop: 0 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  code: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
})

// Confirmación de cada cambio de estado de la orden
const MOVES = {
  picking: { title: 'Pasar a Alistar', message: 'Las referencias preparadas pasan a alistamiento y ya no se le agregan más desde el filtro:', done: 'La orden pasó a Alistando' },
  preparing: { title: 'Volver a Preparar', message: 'La orden vuelve a Preparando para agregarle o quitarle referencias:', done: 'La orden volvió a Preparando' },
  packing: { title: 'Pasar a Empacar', message: 'El alistamiento ya está aprobado. La orden pasa a empaque:', done: 'La orden pasó a Empacando' },
  invoicing: { title: 'Pasar a Facturar', message: 'El empaque ya está aprobado. La orden pasa a facturación:', done: 'La orden pasó a Facturando' },
  dispatch: { title: 'Marcar como Despachado', message: 'La orden y sus referencias quedarán despachadas. Esto no se puede deshacer:', done: 'Orden despachada' },
  cancel: { title: 'Cancelar Orden', message: 'La orden y sus referencias quedarán canceladas, también en el pedido (las que estén pendientes no se tocan). Esto no se puede deshacer:', done: 'Orden cancelada', danger: true },
}

const LINE_MOVES = {
  pending: { title: 'Dejar Pendiente', message: 'La referencia sale de la orden y su pedido vuelve a quedar aprobado para filtrarla de nuevo:', done: 'La referencia quedó pendiente' },
  cancel: { title: 'Cancelar Referencia', message: 'La referencia quedará cancelada en la orden y en el pedido. Esto no se puede deshacer:', done: 'Referencia cancelada', danger: true },
}

const Line = ({ line, first, onActions }) => {
  const styles = useStyles(makeStyles)
  const detail = line.order_detail
  const rows = line.quantities ?? []
  const sizes = sizesOf(rows)
  return (
    <View style={[styles.line, first && styles.first]}>
      <View style={styles.head}>
        <Text style={styles.code}>{detail?.product?.code ?? `Referencia #${line.id}`}</Text>
        <StatusPill label={line.status} tone={LINE_TONES[line.status]} />
      </View>
      <Text style={styles.text}>{[detail?.order?.consecutive && `Pedido ${detail.order.consecutive}`, nameWithCode(detail?.warehouse)].filter(Boolean).join(' · ')}</Text>
      {line.filtered_audit ? <Text style={styles.text}>{`Filtró: ${[userName(line.filtered_audit.user), formatDateTime(line.filtered_audit.created_at)].filter(Boolean).join(' · ')}`}</Text> : null}
      {sizes.length ? <SizeTable sizes={sizes} rows={[{ key: 'units', label: 'Unidades', values: unitsBySize(rows) }]} /> : null}
      {onActions ? <Button variant="light" size="sm" icon="more-horizontal" title="Cambiar referencia" onPress={onActions} /> : null}
    </View>
  )
}

const Show = ({ id }) => {
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const session = useAuth()
  const confirm = useConfirm()
  const toast = useToast()
  const openPdf = useOpenPdf()
  const [order, setOrder] = useState(null)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState(null)
  const [line, setLine] = useState(null)
  const [invoicing, setInvoicing] = useState(false)

  usePageAction('Orden de Despacho')

  const load = useCallback(
    () =>
      DispatchOrdersService.find(id)
        .then((response) => {
          setOrder(response.data?.dispatch_order ?? null)
          setError(null)
        })
        .catch((failure) => setError(errorReason(failure, 'No se pudo cargar la orden de despacho')))
        .finally(() => setRefreshing(false)),
    [id],
  )

  // También al volver del alistamiento o del empaque
  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const container = [styles.scroll, { paddingBottom: 24 + NAV_SPACE + navInsetOf(insets) }]

  if (!order) {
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

  // Confirma y ejecuta un cambio; si el backend lo rechaza, la orden pudo cambiar en otro celular: se vuelve a pedir
  const run = async ({ key, title, message, done, danger, emphasis }, request) => {
    if (busy) return
    const ok = await confirm({
      icon: danger ? 'warning' : 'question',
      title,
      message,
      emphasis,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, continuar',
      cancelText: 'No, volver',
      danger,
    })
    if (!ok) return
    setBusy(key)
    try {
      const response = await request()
      setOrder(response.data?.dispatch_order ?? order)
      toast.success(done)
    } catch (failure) {
      toast.error(errorReason(failure))
      load()
    } finally {
      setBusy(null)
    }
  }

  const move = (step) => run({ ...MOVES[step], key: step, emphasis: order.consecutive }, () => DispatchOrdersService.move(step, order.id))
  const moveLine = (step, item) => run({ ...LINE_MOVES[step], key: `line-${step}`, emphasis: item.order_detail?.product?.code }, () => DispatchOrdersService.moveLine(step, item.id))

  // Crea el alistamiento o el empaque (queda a nombre de quien lo inicia) y lo abre
  const start = async (kind) => {
    if (busy) return
    const picking = kind === 'picking'
    setBusy(`start-${kind}`)
    try {
      const response = await (picking ? PickingOrdersService : PackingOrdersService).store(order.id)
      const created = picking ? response.data?.picking_order : response.data?.packing_order
      open(router, `/dispatch_orders/${kind}`, { id: created.id })
    } catch (failure) {
      toast.error(errorReason(failure))
      load()
    } finally {
      setBusy(null)
    }
  }

  const pdf = async (kind) => {
    if (busy) return
    setBusy(kind)
    try {
      // La dirección del rótulo solo viene al consultar el empaque
      const url = kind === 'pdf' ? order.pdf_url : (await PackingOrdersService.find(order.packing_order.id)).data?.packing_order?.pdf_url
      await openPdf(url)
    } catch (failure) {
      toast.error(errorReason(failure, 'No se pudo abrir el PDF'))
    } finally {
      setBusy(null)
    }
  }

  const actions = actionsOf(session, order)
  const { picking_order: picking, packing_order: packing } = order
  const invoices = invoicesOf(order)
  const lines = order.details ?? []
  const active = lines.filter((item) => !['Pendiente', 'Cancelado'].includes(item.status)).flatMap((item) => item.quantities ?? [])
  const pickingOpen = ['Pendiente', 'En revisión'].includes(picking?.status)
  const packingOpen = packing?.status === 'Pendiente'

  // Lo que sigue, con botones grandes
  const buttons = [
    actions.picking && { key: 'picking', icon: 'check-square', title: 'Pasar a alistar', onPress: () => move('picking') },
    actions.startPicking && { key: 'start-picking', icon: 'play', title: 'Iniciar alistamiento', onPress: () => start('picking') },
    order.status === 'Alistando' && pickingOpen && actions.seePicking && { key: 'see-picking', icon: 'check-square', title: picking.status === 'Pendiente' ? 'Continuar alistamiento' : 'Revisar alistamiento', onPress: () => open(router, '/dispatch_orders/picking', { id: picking.id }) },
    actions.packing && { key: 'packing', icon: 'package', title: 'Pasar a empacar', onPress: () => move('packing') },
    actions.startPacking && { key: 'start-packing', icon: 'play', title: 'Iniciar empaque', onPress: () => start('packing') },
    order.status === 'Empacando' && packingOpen && actions.seePacking && { key: 'see-packing', icon: 'package', title: 'Continuar empaque', onPress: () => open(router, '/dispatch_orders/packing', { id: packing.id }) },
    actions.invoicing && { key: 'invoicing', icon: 'file-text', title: 'Pasar a facturar', onPress: () => move('invoicing') },
    actions.invoices && { key: 'invoices', icon: 'file-text', title: invoices.length ? 'Cambiar facturas y guía' : 'Registrar facturas y guía', variant: actions.ready ? 'light' : 'save', onPress: () => setInvoicing(true) },
    actions.dispatch && { key: 'dispatch', icon: 'truck', title: 'Marcar como despachado', variant: 'success', disabled: !actions.ready, onPress: () => move('dispatch') },
  ].filter(Boolean)

  const others = [
    { key: 'pdf', icon: 'printer', title: 'PDF de la orden', disabled: !order.pdf_url, onPress: () => pdf('pdf') },
    actions.label && { key: 'label', icon: 'tag', title: 'Rótulo de los paquetes', onPress: () => pdf('label') },
    actions.seePicking && !(order.status === 'Alistando' && pickingOpen) && { key: 'open-picking', icon: 'check-square', title: 'Ver alistamiento', onPress: () => open(router, '/dispatch_orders/picking', { id: picking.id }) },
    actions.seePacking && !(order.status === 'Empacando' && packingOpen) && { key: 'open-packing', icon: 'package', title: 'Ver empaque', onPress: () => open(router, '/dispatch_orders/packing', { id: packing.id }) },
    session.can('dispatch_orders.audit') && {
      key: 'audit',
      icon: 'clock',
      title: 'Ver historial de cambios',
      onPress: () => open(router, '/audit_timeline', { path: '/dispatch_orders', permission: 'dispatch_orders.audit', id: order.id, title: order.consecutive }),
    },
    actions.preparing && { key: 'preparing', icon: 'corner-up-left', title: 'Volver a preparar', onPress: () => move('preparing') },
    actions.cancel && { key: 'cancel', icon: 'x-circle', title: 'Cancelar orden', danger: true, onPress: () => move('cancel') },
  ].filter(Boolean)

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              load()
            }}
          />
        }
      >
        <PageCard>
          <Text style={styles.consecutive}>{order.consecutive}</Text>
          <Text style={styles.company}>{order.branch?.company?.name}</Text>
          <Text style={styles.text}>{`Sucursal: ${branchName(order.branch)}`}</Text>
          {order.branch?.address ? <Text style={styles.text}>{[order.branch.address, order.branch.neighborhood].filter(Boolean).join(', ')}</Text> : null}
          <StatusPill label={order.status} tone={STATUS_TONES[order.status]} size="md" style={styles.pill} />
        </PageCard>

        {buttons.length ? (
          <View style={styles.actions}>
            {buttons.map(({ key, ...button }) => (
              <Button key={key} variant="save" {...button} loading={busy === key} disabled={button.disabled || (!!busy && busy !== key)} />
            ))}
            {actions.dispatch && !actions.ready ? <Text style={styles.text}>{invoices.some((invoice) => !invoice.verified) ? 'Para despachar, todas las facturas deben estar verificadas en su sistema.' : 'Para despachar faltan las facturas, la transportadora y la guía.'}</Text> : null}
          </View>
        ) : null}

        <PageCard title="Recorrido">
          <Steps order={order} />
        </PageCard>

        {picking || packing ? (
          <PageCard title="Alistamiento y empaque">
            {picking ? <ListRow card={false} first icon="check-square" title="Alistamiento" subtitle={userName(picking.created_by)} right={<StatusPill label={picking.status} tone={PICKING_TONES[picking.status]} />} /> : null}
            {packing ? (
              <ListRow
                card={false}
                first={!picking}
                icon="package"
                title="Empaque"
                subtitle={[userName(packing.created_by), `${packing.packages?.length ?? 0} ${packing.packages?.length === 1 ? 'paquete' : 'paquetes'}`].filter(Boolean).join(' · ')}
                right={<StatusPill label={packing.status} tone={PICKING_TONES[packing.status]} />}
              />
            ) : null}
          </PageCard>
        ) : null}

        {invoices.length || order.carrier || order.guide ? (
          <PageCard title="Facturas y guía">
            {invoices.map((invoice, index) => (
              <ListRow
                key={`${invoice.system}-${invoiceNumber(invoice)}`}
                card={false}
                first={index === 0}
                icon="file-text"
                title={invoiceNumber(invoice)}
                subtitle={[systemLabel(invoice.system), invoice.message].filter(Boolean).join(' · ')}
                right={<StatusPill label={invoice.verified ? 'Verificada' : 'Sin verificar'} tone={invoice.verified ? 'success' : 'warning'} />}
              />
            ))}
            <InfoLine first={!invoices.length} icon="truck" label="Transportadora" value={order.carrier?.name} />
            <InfoLine icon="hash" label="Guía" value={order.guide} />
            {order.invoiced_at ? <InfoLine icon="user" label="Registró" value={[userName(order.invoiced_by), formatDateTime(order.invoiced_at)].filter(Boolean).join(' · ')} /> : null}
          </PageCard>
        ) : null}

        <PageCard title="Referencias" aside={<Text style={styles.text}>{lines.length}</Text>}>
          {lines.map((item, index) => (
            <Line key={item.id} line={item} first={index === 0} onActions={isLiveLine(item) && (actions.linePending || actions.lineCancel) ? () => setLine(item) : undefined} />
          ))}
          {active.length ? (
            <View style={styles.line}>
              <View style={styles.head}>
                <Text style={styles.code}>Total de la orden</Text>
                <Text style={styles.text}>{unitsText(sumOf(active))}</Text>
              </View>
              <SizeTable sizes={sizesOf(active)} rows={[{ key: 'total', label: 'Total', values: unitsBySize(active), strong: true }]} />
              {lines.some((item) => ['Pendiente', 'Cancelado'].includes(item.status)) ? <Text style={styles.text}>Sin las referencias pendientes ni canceladas.</Text> : null}
            </View>
          ) : null}
        </PageCard>

        <PageCard title="Más acciones">
          {others.map(({ key, ...action }, index) => (
            <ListRow key={key} card={false} first={index === 0} {...action} disabled={action.disabled || !!busy} />
          ))}
        </PageCard>
      </ScrollView>

      <ActionSheet
        visible={!!line}
        onClose={() => setLine(null)}
        title={line?.order_detail?.product?.code ?? ''}
        subtitle={line ? `${line.status} · ${unitsText(sumOf(line.quantities ?? []))}` : undefined}
        actions={
          line
            ? [
                { icon: 'corner-up-left', label: 'Dejar pendiente', disabled: !actions.linePending, onPress: () => moveLine('pending', line) },
                { icon: 'x-circle', label: 'Cancelar referencia', danger: true, disabled: !actions.lineCancel, onPress: () => moveLine('cancel', line) },
              ]
            : []
        }
      />

      {invoicing ? (
        <InvoicesSheet
          order={order}
          onClose={() => setInvoicing(false)}
          onDone={(updated) => {
            setInvoicing(false)
            if (updated) setOrder(updated)
            else load()
          }}
        />
      ) : null}
    </View>
  )
}

export default Show

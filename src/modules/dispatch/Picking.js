import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import Button from '../../components/Button'
import ErrorState from '../../components/ErrorState'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import PageCard from '../../components/PageCard'
import SizeStepper, { STEPPER_WIDTH } from '../../components/SizeStepper'
import SizeTable from '../../components/SizeTable'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import PickingOrdersService from '../../services/pickingOrders.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, size } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import { formatDateTime } from '../visits/visit'
import GarmentScanner from './GarmentScanner'
import { Alert } from './Sheet'
import { LINE_TONES, PICKING_TONES, branchName, sizesOf, sumOf, unitsBySize, userName } from './dispatch'
import { parseGarment, sameReference, sameSize } from './garmentCode'
import usePickingCount from './usePickingCount'

/**
 * Alistamiento de una orden de despacho: lo filtrado contra lo alistado, por talla. Pendiente lo cuenta solo quien lo inició
 * (a mano o con la cámara) y lo aprueba si cuadra; si no, lo manda a revisión, donde el líder ajusta y aprueba.
 *
 * @param {string|number} id
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4 },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  consecutive: { flex: 1, fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted },
  big: { fontFamily: font.montserratBold, fontSize: 26, color: t.textEmphasis, marginTop: 10 },
  track: { height: 8, borderRadius: radius.chip, backgroundColor: t.gray100, overflow: 'hidden', marginVertical: 8 },
  bar: { height: 8, borderRadius: radius.chip, backgroundColor: t.blue },
  barDone: { backgroundColor: t.success },
  saved: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  line: { borderTopWidth: 1, borderTopColor: t.border },
  first: { borderTopWidth: 0 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: size.touch + 12, paddingVertical: 8 },
  code: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  body: { paddingBottom: 14, gap: 6 },
  diff: { fontFamily: font.montserratBold, fontSize: 13 },
  footer: { flexDirection: 'row', gap: 10 },
})

const differenceText = (difference) => (difference === 0 ? '0' : difference > 0 ? `+${difference}` : String(difference))

const Line = ({ detail, open, onToggle, first, valueOf, onChange }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const line = detail.dispatch_order_detail
  const rows = detail.quantities.map((row) => ({ ...row, counted: valueOf(row) }))
  const expected = sumOf(rows, 'expected')
  const counted = sumOf(rows, 'counted')
  const matches = rows.every((row) => row.counted === row.expected)
  const over = rows.some((row) => row.counted > row.expected)
  const out = line?.status !== 'Alistado' && onChange
  const rowOf = (item) => rows.find((row) => row.size_id === item.id)
  const colorOf = (difference) => (difference === 0 ? theme.successDark : difference > 0 ? theme.dangerDark : theme.warningDark)

  return (
    <View style={[styles.line, first && styles.first]}>
      <Pressable style={styles.toggle} onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.code}>{line?.order_detail?.product?.code}</Text>
          {line?.order_detail?.order?.consecutive ? <Text style={styles.text}>{`Pedido ${line.order_detail.order.consecutive}`}</Text> : null}
        </View>
        {out ? <StatusPill label={line?.status} tone={LINE_TONES[line?.status]} /> : <StatusPill label={`${counted} de ${expected}`} tone={matches ? 'success' : over ? 'danger' : counted ? 'warning' : 'gray'} />}
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.gray500} />
      </Pressable>
      {open ? (
        <View style={styles.body}>
          {out ? <Text style={styles.text}>Esta referencia salió de la orden: ya no se cuenta.</Text> : null}
          <SizeTable
            sizes={sizesOf(rows)}
            cellWidth={onChange && !out ? STEPPER_WIDTH + 9 : 46}
            rows={[
              { key: 'expected', label: 'Filtrado', values: unitsBySize(rows, 'expected') },
              {
                key: 'counted',
                label: 'Alistado',
                values: unitsBySize(rows, 'counted'),
                strong: true,
                cell: onChange && !out ? (item) => <SizeStepper label={`talla ${item.name}`} value={rowOf(item).counted} onChange={(quantity) => onChange(detail, rowOf(item), quantity)} invalid={rowOf(item).counted > rowOf(item).expected} /> : undefined,
              },
              {
                key: 'difference',
                label: 'Diferencia',
                values: {},
                total: counted - expected,
                cell: (item) => {
                  const difference = rowOf(item).counted - rowOf(item).expected
                  return <Text style={[styles.diff, { color: colorOf(difference) }]}>{differenceText(difference)}</Text>
                },
              },
            ]}
          />
        </View>
      ) : null}
    </View>
  )
}

const Picking = ({ id }) => {
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { can, user } = useAuth()
  const confirm = useConfirm()
  const toast = useToast()
  const [picking, setPicking] = useState(null)
  const [error, setError] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [busy, setBusy] = useState(null)
  const lastRead = useRef(null)
  const count = usePickingCount(picking, setPicking)

  usePageAction('Alistamiento')

  const load = useCallback(
    () =>
      PickingOrdersService.find(id)
        .then((response) => {
          setPicking(response.data?.picking_order ?? null)
          setError(null)
        })
        .catch((failure) => setError(errorReason(failure, 'No se pudo cargar el alistamiento'))),
    [id],
  )
  useEffect(() => {
    load()
  }, [load])

  if (!picking) {
    return (
      <ScrollView contentContainerStyle={styles.scroll}>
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

  const order = picking.dispatch_order
  const mine = picking.created_by?.id === user?.id
  const pending = picking.status === 'Pendiente'
  const reviewing = picking.status === 'En revisión'
  const lead = can('picking_orders.lead')
  const picksOrder = order?.status === 'Alistando'
  const canCount = picksOrder && ((pending && mine && can('picking_orders.update')) || (reviewing && lead))
  const canApprove = picksOrder && ((pending && mine && can('picking_orders.approve')) || (reviewing && lead))
  const canReview = pending && mine && can('picking_orders.review')
  const canCancel = (pending && mine && can('picking_orders.cancel')) || (reviewing && lead)

  const details = picking.details ?? []
  const counting = details.filter((detail) => detail.dispatch_order_detail?.status === 'Alistado')
  const all = details.flatMap((detail) => detail.quantities).map((row) => ({ ...row, counted: count.valueOf(row) }))
  const shown = canCount ? counting.flatMap((detail) => detail.quantities).map((row) => ({ ...row, counted: count.valueOf(row) })) : all
  const expected = sumOf(shown, 'expected')
  const counted = sumOf(shown, 'counted')
  // Como lo valida el backend: sin las referencias que ya salieron de la orden (pendientes o canceladas)
  const matches = counting.flatMap((detail) => detail.quantities).every((row) => count.valueOf(row) === row.expected)
  const percent = expected ? Math.min(100, Math.round((counted / expected) * 100)) : 0

  // Suma una unidad a la primera línea de esa referencia y talla a la que todavía le falten
  const read = (code) => {
    const garment = parseGarment(code)
    if (!garment) return { ok: false, title: 'Código no válido', text: `«${code}» no es la etiqueta de una prenda (REFERENCIA-TALLA-COLOR).` }
    const lines = counting.filter((detail) => sameReference(detail.dispatch_order_detail.order_detail?.product?.code, garment.reference))
    if (!lines.length) return { ok: false, title: `${garment.reference} no es de esta orden`, text: 'Aparta la prenda: no se sumó.' }
    const cells = lines.flatMap((detail) => detail.quantities.filter((row) => sameSize(row.size, garment.size)).map((row) => ({ detail, row })))
    if (!cells.length) return { ok: false, title: `${garment.reference} · talla ${garment.size}`, text: 'Esa talla no se filtró para esta orden: no se sumó.' }
    const cell = cells.find(({ row }) => count.current(row) < row.expected)
    const name = `${cells[0].detail.dispatch_order_detail.order_detail.product.code} · ${cells[0].row.size?.name ?? garment.size}`
    if (!cell) return { ok: false, title: `${name} ya está completa`, text: 'No se sumó. Si de verdad alistas de más, súmala a mano con el botón +.' }
    const quantity = count.current(cell.row) + 1
    count.change(cell.detail, cell.row, quantity)
    lastRead.current = { ...cell, name }
    setOpenId(cell.detail.id)
    return { ok: true, title: name, text: `Van ${quantity} de ${cell.row.expected}` }
  }

  const undo = () => {
    const last = lastRead.current
    if (!last) return null
    lastRead.current = null
    const quantity = Math.max(0, count.current(last.row) - 1)
    count.change(last.detail, last.row, quantity)
    return `${last.name}: quedan ${quantity} de ${last.row.expected}`
  }

  const move = async (step, { title, message, done, danger }) => {
    if (busy) return
    const ok = await confirm({
      icon: danger ? 'warning' : 'question',
      title,
      message,
      emphasis: order?.consecutive,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, continuar',
      cancelText: 'No, volver',
      danger,
    })
    if (!ok) return
    setBusy(step)
    // Primero queda guardado lo último que se contó
    const flushed = await count.flush()
    if (step === 'cancel') count.discard()
    else if (!flushed) {
      setBusy(null)
      toast.error('No se pudo guardar el conteo; inténtalo de nuevo.')
      return
    }
    try {
      const response = await PickingOrdersService.move(step, picking.id)
      toast.success(done)
      if (step === 'review') {
        setPicking(response.data?.picking_order ?? picking)
        setBusy(null)
      } else router.back()
    } catch (failure) {
      setBusy(null)
      toast.error(errorReason(failure))
      load()
    }
  }

  const approve = () =>
    move('approve', {
      title: 'Aprobar Alistamiento',
      message: matches ? `Las ${counted} unidades alistadas coinciden con lo filtrado. La orden pasa a empaque:` : `Se alistaron ${counted} de ${expected} unidades. La orden se despacha con lo alistado; una referencia en cero vuelve a quedar pendiente por filtrar:`,
      done: 'Alistamiento aprobado: la orden pasó a Empacando',
    })
  const review = () => move('review', { title: 'Mandar a Revisión', message: 'El líder de bodega ajusta las cantidades y lo aprueba. Ya no podrás seguir contando:', done: 'Alistamiento enviado a revisión' })
  const cancel = () => move('cancel', { title: 'Cancelar Alistamiento', message: 'Lo contado queda solo como historial y habrá que alistar de nuevo:', done: 'Alistamiento cancelado', danger: true })

  return (
    <FormScreen dirty={!!count.error}>
      <FormScroll contentContainerStyle={styles.scroll}>
        <PageCard>
          <View style={styles.head}>
            <Text style={styles.consecutive}>{order?.consecutive}</Text>
            <StatusPill label={picking.status} tone={PICKING_TONES[picking.status]} size="md" />
          </View>
          <Text style={styles.text}>{branchName(order?.branch)}</Text>
          <Text style={styles.text}>{`Alista: ${[userName(picking.created_by), formatDateTime(picking.created_at)].filter(Boolean).join(' · ')}`}</Text>
          {picking.approved_at ? <Text style={styles.text}>{`Aprobó: ${[userName(picking.approved_by), formatDateTime(picking.approved_at)].filter(Boolean).join(' · ')}`}</Text> : null}
          <Text style={styles.big}>{`${counted} de ${expected}`}</Text>
          <View style={styles.track}>
            <View style={[styles.bar, matches && styles.barDone, { width: `${percent}%` }]} />
          </View>
          {canCount ? (
            <>
              <View style={styles.saved}>
                <Text style={styles.text}>{count.error ? 'Hay conteo sin guardar' : count.pending ? 'Guardando...' : 'El conteo se guarda solo'}</Text>
              </View>
              {count.error ? <Alert>{count.error}</Alert> : null}
              {count.error ? <Button variant="light" size="sm" icon="refresh-cw" title="Guardar de nuevo" onPress={count.flush} style={{ marginBottom: 12 }} /> : null}
              <Button variant="save" icon="camera" title="Leer con la cámara" onPress={() => setScanning(true)} />
            </>
          ) : reviewing ? (
            <Text style={styles.text}>Está en revisión: solo el líder de bodega puede ajustarlo.</Text>
          ) : null}
        </PageCard>

        <PageCard title="Referencias" aside={<Text style={styles.text}>{details.length}</Text>}>
          {details.map((detail, index) => (
            <Line key={detail.id} detail={detail} first={index === 0} open={openId === detail.id} onToggle={() => setOpenId((current) => (current === detail.id ? null : detail.id))} valueOf={count.valueOf} onChange={canCount && !busy ? count.change : undefined} />
          ))}
        </PageCard>

        {shown.length ? (
          <PageCard title="Total por talla">
            <SizeTable
              sizes={sizesOf(shown)}
              rows={[
                { key: 'expected', label: 'Filtrado', values: unitsBySize(shown, 'expected') },
                { key: 'counted', label: 'Alistado', values: unitsBySize(shown, 'counted'), strong: true },
              ]}
            />
          </PageCard>
        ) : null}

        {canCancel ? <Button variant="outline-danger" icon="x-circle" title="Cancelar alistamiento" loading={busy === 'cancel'} disabled={!!busy} onPress={cancel} /> : null}
      </FormScroll>

      {canReview || canApprove ? (
        <FormFooter>
          <View style={styles.footer}>
            {canReview ? <Button variant={matches && canApprove ? 'light' : 'save'} icon="eye" title="A revisión" style={{ flex: 1 }} loading={busy === 'review'} disabled={!!busy} onPress={review} /> : null}
            {canApprove && (reviewing || matches) ? <Button variant="success" icon="check" title="Aprobar" style={{ flex: 1 }} loading={busy === 'approve'} disabled={!!busy} onPress={approve} /> : null}
          </View>
        </FormFooter>
      ) : null}

      {scanning ? (
        <GarmentScanner
          onRead={read}
          onUndo={undo}
          onClose={() => {
            setScanning(false)
            lastRead.current = null
          }}
        />
      ) : null}
    </FormScreen>
  )
}

export default Picking

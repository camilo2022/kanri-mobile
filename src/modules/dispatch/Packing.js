import { useCallback, useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import ActionSheet from '../../components/ActionSheet'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import PageCard from '../../components/PageCard'
import SizeStepper, { STEPPER_WIDTH } from '../../components/SizeStepper'
import SizeTable from '../../components/SizeTable'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'
import { InputField, SelectField } from '../../components/forms'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import useOpenPdf from '../../hooks/useOpenPdf'
import useOptions from '../../hooks/useOptions'
import PackingOrdersService from '../../services/packingOrders.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { errorReason } from '../../utils/errorReason'
import { decimal } from '../../utils/numberText'
import { formatDateTime } from '../visits/visit'
import Sheet from './Sheet'
import { PICKING_TONES, branchName, sizesOf, sumOf, unitsBySize, unitsText, userName } from './dispatch'

/**
 * Empaque de una orden de despacho: se abre un paquete, se le meten las unidades que faltan por talla y se cierra con su peso.
 * Con todo empacado y los paquetes cerrados se finaliza. Mientras está Pendiente solo lo trabaja quien lo inició.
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
  line: { borderTopWidth: 1, borderTopColor: t.border, paddingVertical: 14, gap: 8 },
  first: { borderTopWidth: 0, paddingTop: 0 },
  code: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexGrow: 1 },
})

const PACKAGE_TYPES = { url: '/package_types/all', params: { with_trashed: false, column: 'name', dir: 'asc' }, listKey: 'package_types' }

/** Contenido de un paquete agrupado por referencia (línea de la orden). */
const contentsOf = (pack) => {
  const lines = new Map()
  for (const row of pack.details ?? []) {
    const line = lines.get(row.dispatch_order_detail_id) ?? { id: row.dispatch_order_detail_id, product: row.dispatch_order_detail?.order_detail?.product?.code, rows: [] }
    line.rows.push(row)
    lines.set(line.id, line)
  }
  return [...lines.values()]
}

/** Las tallas pendientes llegan con el nombre suelto; se dejan como las demás filas. */
const pendingRows = (line) => (line?.sizes ?? []).map((row) => ({ ...row, size: { name: row.size } }))

/** Unidades por talla de una referencia en el paquete abierto: hasta lo que falta más lo que ya tiene este paquete. */
const FillSheet = ({ pack, line, onSave, onClose }) => {
  const [units, setUnits] = useState(() => unitsBySize(line.inside))
  const [busy, setBusy] = useState(false)
  const [alert, setAlert] = useState(null)
  const limits = unitsBySize([...line.inside, ...line.pending])
  const sizes = sizesOf([...line.inside, ...line.pending])
  const left = Object.fromEntries(sizes.map((item) => [item.id, limits[item.id] - (units[item.id] ?? 0)]))

  const save = async () => {
    setBusy(true)
    const problem = await onSave(sizes.map((item) => ({ size_id: item.id, quantity: units[item.id] ?? 0 })))
    if (problem) {
      setAlert(problem)
      setBusy(false)
    }
  }

  return (
    <Sheet title={line.product} text={`Unidades que van en el paquete ${pack.number}.`} alert={alert} busy={busy} onClose={onClose} action={{ title: 'Guardar', icon: 'save', onPress: save }}>
      <View style={{ marginBottom: 16, gap: 12 }}>
        <SizeTable
          sizes={sizes}
          cellWidth={STEPPER_WIDTH + 9}
          rows={[
            {
              key: 'units',
              label: 'En paquete',
              values: units,
              strong: true,
              cell: (item) => <SizeStepper label={`talla ${item.name}`} value={units[item.id] ?? 0} max={limits[item.id]} disabled={busy} onChange={(quantity) => setUnits((current) => ({ ...current, [item.id]: quantity }))} />,
            },
            { key: 'left', label: 'Falta', values: left },
          ]}
        />
        <Button variant="light" size="sm" icon="download" title="Meter todo lo que falta" disabled={busy} onPress={() => setUnits(limits)} />
      </View>
    </Sheet>
  )
}

const OpenSheet = ({ onSave, onClose }) => {
  const { options, loading } = useOptions(PACKAGE_TYPES)
  const [type, setType] = useState(null)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState(null)
  const save = async () => {
    setBusy(true)
    const problem = await onSave(type)
    if (problem) {
      setErrors([problem])
      setBusy(false)
    }
  }
  return (
    <Sheet title="Abrir paquete" busy={busy} onClose={onClose} action={{ title: 'Abrir', icon: 'package', onPress: save, disabled: !type }}>
      <SelectField
        icon="package"
        label="Tipo de empaque"
        required
        options={options}
        value={type}
        onChange={(value) => {
          setType(value)
          setErrors(null)
        }}
        errors={errors}
        disabled={loading}
        placeholder={loading ? 'Cargando...' : 'Seleccione un tipo de empaque'}
      />
    </Sheet>
  )
}

const CloseSheet = ({ pack, onSave, onClose }) => {
  const [weight, setWeight] = useState(pack.weight ? String(pack.weight) : '')
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState(null)
  const save = async () => {
    setBusy(true)
    const problem = await onSave(Number(weight))
    if (problem) {
      setErrors([problem])
      setBusy(false)
    }
  }
  return (
    <Sheet title={`Cerrar paquete ${pack.number}`} text={`${pack.package_type?.name ?? ''} con ${unitsText(sumOf(pack.details ?? []))}.`} busy={busy} onClose={onClose} action={{ title: 'Cerrar paquete', icon: 'lock', onPress: save, disabled: !(Number(weight) > 0) }}>
      <InputField
        icon="bar-chart"
        label="Peso (kg)"
        required
        value={weight}
        onChangeText={(text) => {
          setWeight(decimal(text))
          setErrors(null)
        }}
        errors={errors}
        keyboardType="decimal-pad"
        placeholder="Ej: 12.5"
        maxLength={8}
      />
    </Sheet>
  )
}

const Packing = ({ id }) => {
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { can, user } = useAuth()
  const confirm = useConfirm()
  const toast = useToast()
  const openPdf = useOpenPdf()
  const [packing, setPacking] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null)
  const [sheet, setSheet] = useState(null) // { kind: 'open' | 'fill' | 'close', … }
  const [menu, setMenu] = useState(null) // referencia dentro de un paquete

  usePageAction('Empaque')

  const load = useCallback(
    () =>
      PackingOrdersService.find(id)
        .then((response) => {
          setPacking(response.data?.packing_order ?? null)
          setError(null)
        })
        .catch((failure) => setError(errorReason(failure, 'No se pudo cargar el empaque'))),
    [id],
  )
  useEffect(() => {
    load()
  }, [load])

  if (!packing) {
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

  const order = packing.dispatch_order
  const packages = packing.packages ?? []
  const pending = packing.pending ?? []
  const works = packing.status === 'Pendiente' && packing.created_by?.id === user?.id
  const allowed = (perm) => works && can(`packing_orders.packages.${perm}`)
  const opened = packages.find((pack) => pack.status === 'Abierto')
  const missing = pending.reduce((total, line) => total + sumOf(line.sizes), 0)
  const packed = packages.reduce((total, pack) => total + sumOf(pack.details ?? []), 0)
  const finished = !pending.length && packages.length > 0 && !opened

  // Hace el cambio y vuelve a pedir el empaque; devuelve el motivo si no se pudo
  const apply = async (request, done) => {
    try {
      await request()
      setSheet(null)
      await load()
      if (done) toast.success(done)
      return null
    } catch (failure) {
      return errorReason(failure)
    }
  }

  const run = async (key, request, done) => {
    if (busy) return
    setBusy(key)
    const problem = await apply(request, done)
    if (problem) {
      toast.error(problem)
      await load()
    }
    setBusy(null)
  }

  const ask = (title, message, emphasis, danger) =>
    confirm({ icon: danger ? 'warning' : 'question', title, message, emphasis, question: '¿Deseas continuar?', confirmText: 'Sí, continuar', cancelText: 'No, volver', danger })

  const insideOf = (lineId) => (opened?.details ?? []).filter((row) => row.dispatch_order_detail_id === lineId)
  const fill = (lineId, product) => setSheet({ kind: 'fill', line: { id: lineId, product, inside: insideOf(lineId), pending: pendingRows(pending.find((item) => item.dispatch_order_detail_id === lineId)) } })

  // Todo lo que falta de la referencia, más lo que ya tenga este paquete (la cantidad que se envía reemplaza)
  const fillAll = (line) => {
    const units = unitsBySize([...insideOf(line.dispatch_order_detail_id), ...line.sizes])
    return run(`fill-${line.dispatch_order_detail_id}`, () =>
      PackingOrdersService.fill(
        opened.id,
        line.dispatch_order_detail_id,
        Object.entries(units).map(([size_id, quantity]) => ({ size_id: Number(size_id), quantity })),
      ),
    )
  }

  const removePackage = async (pack) => {
    if (await ask('Eliminar Paquete', 'Lo que tiene vuelve a quedar por empacar:', `Paquete ${pack.number}`, true)) run(`remove-${pack.id}`, () => PackingOrdersService.removePackage(pack.id), 'Paquete eliminado')
  }

  const finish = async (step) => {
    if (busy) return
    const approve = step === 'approve'
    const ok = approve
      ? await ask('Finalizar Empaque', `${packages.length} ${packages.length === 1 ? 'paquete' : 'paquetes'} con ${unitsText(packed)}. La orden pasa a facturación:`, order?.consecutive)
      : await ask('Cancelar Empaque', 'Los paquetes quedan solo como historial y habrá que empacar de nuevo:', order?.consecutive, true)
    if (!ok) return
    setBusy(step)
    try {
      await PackingOrdersService.move(step, packing.id)
      toast.success(approve ? 'Empaque finalizado: la orden pasó a Facturando' : 'Empaque cancelado')
      router.back()
    } catch (failure) {
      toast.error(errorReason(failure))
      setBusy(null)
      load()
    }
  }

  const label = async () => {
    setBusy('label')
    try {
      await openPdf(packing.pdf_url)
    } catch (failure) {
      toast.error(errorReason(failure, 'No se pudo abrir el rótulo'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <FormScreen>
      <FormScroll contentContainerStyle={styles.scroll}>
        <PageCard>
          <View style={styles.head}>
            <Text style={styles.consecutive}>{order?.consecutive}</Text>
            <StatusPill label={packing.status} tone={PICKING_TONES[packing.status]} size="md" />
          </View>
          <Text style={styles.text}>{branchName(order?.branch)}</Text>
          <Text style={styles.text}>{`Empaca: ${[userName(packing.created_by), formatDateTime(packing.created_at)].filter(Boolean).join(' · ')}`}</Text>
          {packing.approved_at ? <Text style={styles.text}>{`Finalizó: ${[userName(packing.approved_by), formatDateTime(packing.approved_at)].filter(Boolean).join(' · ')}`}</Text> : null}
          <Text style={[styles.code, { marginTop: 10, marginBottom: 12 }]}>{`${unitsText(packed)} en ${packages.length} ${packages.length === 1 ? 'paquete' : 'paquetes'}${missing ? ` · faltan ${missing}` : ''}`}</Text>
          {packing.pdf_url && packages.length ? <Button variant="light" icon="tag" title="Rótulo de los paquetes" loading={busy === 'label'} disabled={!!busy} onPress={label} /> : null}
        </PageCard>

        {works ? (
          <PageCard title="Falta por empacar" aside={<Text style={styles.text}>{missing}</Text>}>
            {pending.length === 0 ? <Text style={styles.text}>Todo está en los paquetes.</Text> : null}
            {pending.length && !opened ? <Text style={[styles.text, { marginBottom: 14 }]}>Abre un paquete para meter las prendas.</Text> : null}
            {pending.map((line, index) => {
              const rows = pendingRows(line)
              return (
                <View key={line.dispatch_order_detail_id} style={[styles.line, index === 0 && styles.first]}>
                  <Text style={styles.code}>{line.product}</Text>
                  <SizeTable sizes={sizesOf(rows)} rows={[{ key: 'left', label: 'Falta', values: unitsBySize(rows) }]} />
                  {opened && allowed('details.save') ? (
                    <View style={styles.buttons}>
                      <Button style={styles.action} variant="save" size="sm" icon="download" title="Meter todo" loading={busy === `fill-${line.dispatch_order_detail_id}`} disabled={!!busy} onPress={() => fillAll(line)} />
                      <Button style={styles.action} variant="light" size="sm" icon="edit-2" title="Por talla" disabled={!!busy} onPress={() => fill(line.dispatch_order_detail_id, line.product)} />
                    </View>
                  ) : null}
                </View>
              )
            })}
          </PageCard>
        ) : null}

        {allowed('store') && !opened && pending.length ? <Button variant="save" icon="plus" title="Abrir paquete" disabled={!!busy} onPress={() => setSheet({ kind: 'open' })} style={{ marginBottom: 16 }} /> : null}

        {packages.length === 0 && !works ? <EmptyState icon="package" title="Sin paquetes" /> : null}
        {[...packages]
          .sort((a, b) => (a.status === b.status ? b.number - a.number : a.status === 'Abierto' ? -1 : 1))
          .map((pack) => {
            const contents = contentsOf(pack)
            const isOpen = pack.status === 'Abierto'
            return (
              <PageCard key={pack.id} title={`Paquete ${pack.number}`} aside={<StatusPill label={pack.status} tone={isOpen ? 'warning' : 'success'} />}>
                <Text style={[styles.text, { marginBottom: 12 }]}>{[pack.package_type?.name, unitsText(sumOf(pack.details ?? [])), !isOpen && pack.weight && `${Number(pack.weight).toLocaleString('es-CO')} kg`].filter(Boolean).join(' · ')}</Text>
                {contents.map((line, index) => (
                  <View key={line.id} style={[styles.line, index === 0 && styles.first]}>
                    <Text style={styles.code}>{line.product}</Text>
                    <SizeTable sizes={sizesOf(line.rows)} rows={[{ key: 'units', label: 'Unidades', values: unitsBySize(line.rows) }]} />
                    {isOpen && (allowed('details.save') || allowed('details.delete')) ? <Button variant="light" size="sm" icon="more-horizontal" title="Cambiar o sacar" disabled={!!busy} onPress={() => setMenu({ ...line, pack })} /> : null}
                  </View>
                ))}
                {works ? (
                  <View style={[styles.buttons, { marginTop: 4 }]}>
                    {isOpen && allowed('close') ? <Button style={styles.action} variant="success" size="sm" icon="lock" title="Cerrar paquete" disabled={!!busy || !contents.length} onPress={() => setSheet({ kind: 'close', pack })} /> : null}
                    {!isOpen && !opened && allowed('open') ? <Button style={styles.action} variant="light" size="sm" icon="unlock" title="Reabrir" loading={busy === `open-${pack.id}`} disabled={!!busy} onPress={() => run(`open-${pack.id}`, () => PackingOrdersService.openPackage(pack.id), 'Paquete abierto')} /> : null}
                    {allowed('delete') ? <Button style={styles.action} variant="outline-danger" size="sm" icon="trash-2" title="Eliminar" loading={busy === `remove-${pack.id}`} disabled={!!busy} onPress={() => removePackage(pack)} /> : null}
                  </View>
                ) : null}
              </PageCard>
            )
          })}

        {works && can('packing_orders.cancel') ? <Button variant="outline-danger" icon="x-circle" title="Cancelar empaque" loading={busy === 'cancel'} disabled={!!busy} onPress={() => finish('cancel')} /> : null}
      </FormScroll>

      {works && can('packing_orders.approve') ? (
        <FormFooter>
          <Button variant="success" icon="check" title={finished ? 'Finalizar empaque' : missing ? `Faltan ${unitsText(missing)}` : 'Falta cerrar el paquete'} loading={busy === 'approve'} disabled={!finished || !!busy} onPress={() => finish('approve')} />
        </FormFooter>
      ) : null}

      <ActionSheet
        visible={!!menu}
        onClose={() => setMenu(null)}
        title={menu?.product ?? ''}
        subtitle={menu ? `Paquete ${menu.pack.number} · ${unitsText(sumOf(menu.rows))}` : undefined}
        actions={
          menu
            ? [
                { icon: 'edit-2', label: 'Cambiar cantidades', disabled: !allowed('details.save'), onPress: () => fill(menu.id, menu.product) },
                { icon: 'corner-up-left', label: 'Sacar del paquete', danger: true, disabled: !allowed('details.delete'), onPress: () => run(`line-${menu.id}`, () => PackingOrdersService.removeLine(menu.pack.id, menu.id), 'La referencia salió del paquete') },
              ]
            : []
        }
      />

      {sheet?.kind === 'open' ? <OpenSheet onClose={() => setSheet(null)} onSave={(type) => apply(() => PackingOrdersService.addPackage(packing.id, type), 'Paquete abierto')} /> : null}
      {sheet?.kind === 'fill' && opened ? <FillSheet pack={opened} line={sheet.line} onClose={() => setSheet(null)} onSave={(quantities) => apply(() => PackingOrdersService.fill(opened.id, sheet.line.id, quantities))} /> : null}
      {sheet?.kind === 'close' ? <CloseSheet pack={sheet.pack} onClose={() => setSheet(null)} onSave={(weight) => apply(() => PackingOrdersService.closePackage(sheet.pack.id, weight), 'Paquete cerrado')} /> : null}
    </FormScreen>
  )
}

export default Packing

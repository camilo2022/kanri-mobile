import { useEffect, useMemo, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import { SelectField } from '../../components/forms'
import ProductionOrderDetailsService from '../../services/productionOrderDetails.service'
import { NETWORK_MESSAGE } from '../../api/api'
import MovementsService from '../../services/movements.service'
import TransferDistributionSheet from './TransferDistributionSheet'
import {
  buildRedistributions,
  deriveTransfer,
  movementsForSize,
  pruneDistribution,
  reconcileDistribution,
} from './transferModel'
import FormScreen, { FormScroll } from '../../components/FormScreen'
import useKeyboard from '../../hooks/useKeyboard'
import { navInsetOf } from '../../theme/layout'

/**
 * Traslado de unidades por talla (la sección "Traslado de Unidades" de Show.js y UnitTransferSection.js de la web).
 *
 * - Cada talla tiene una fila: lo que queda disponible, cuántas unidades trasladar (teclado numérico) y de dónde salen
 *   o a dónde van las unidades (el resumen por talla).
 * - Si una talla pide más de lo que tiene, hay que redistribuir: tomar unidades de otras tallas (hoja aparte).
 * - Se puede trasladar a un proceso anterior o siguiente en la misma referencia, o reasignar a otra referencia
 *   (la misma referencia del proceso, con su lista de tallas) con el proceso actual.
 * - `transferable` (lo trae GET /movements/find): tope de unidades que se pueden llevar a otro proceso, las que ya
 *   pasaron por todos los puestos que exige la ficha técnica. `null` cuando el proceso no mide productividad (sin
 *   tope). Igual que la web, el tope no aplica al reasignar; el backend lo valida en /movements/save.
 * - Al tocar un proceso se confirma con una observación opcional, como la ventana de la web.
 */
const makeStyles = (t) => ({
  notice: { borderRadius: 12, borderWidth: 1, borderColor: t.infoSoft, backgroundColor: t.infoSoft, padding: 12, gap: 6 },
  noticeText: { fontFamily: font.inter, fontSize: 13, color: t.gray700 },
  noticeStrong: { fontFamily: font.interSemi, color: t.gray900 },
  block: { gap: 8, marginTop: 14 },
  label: { fontFamily: font.interBold, fontSize: 10, letterSpacing: 0.8, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  warnText: { fontFamily: font.interSemi, fontSize: 12, color: t.warningDark },
  capNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 12, backgroundColor: t.warningSoft, padding: 12 },
  capText: { flex: 1, fontFamily: font.inter, fontSize: 12, lineHeight: 18, color: t.warningDark },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 14, minHeight: 40, backgroundColor: t.navy },
  chipText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.onBrand },
  chipOff: { opacity: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: t.border },
  rowBody: { flex: 1, gap: 2 },
  rowName: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  rowInfo: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  rowLocked: { opacity: 0.45 },
  input: {
    width: 88,
    height: 48,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    textAlign: 'center',
    fontFamily: font.montserratBold,
    fontSize: 17,
    color: t.textEmphasis,
    backgroundColor: t.surface,
  },
  totals: { flexDirection: 'row', gap: 8, marginTop: 10 },
  total: { flex: 1, borderRadius: 12, backgroundColor: t.tertiaryBg, paddingVertical: 10, alignItems: 'center' },
  totalLabel: { fontFamily: font.interBold, fontSize: 9, letterSpacing: 0.6, color: t.gray500 },
  totalValue: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, marginTop: 2 },
  fix: { marginTop: 8, alignSelf: 'flex-start' },
  // Hoja de confirmación
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 20, maxHeight: '90%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  body: { fontFamily: font.inter, fontSize: 14, lineHeight: 21, color: t.gray600, marginTop: 6 },
  bold: { fontFamily: font.interSemi, color: t.gray900 },
  textarea: {
    minHeight: 80,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    padding: 12,
    fontFamily: font.inter,
    fontSize: 14,
    color: t.textEmphasis,
    textAlignVertical: 'top',
    marginTop: 10,
  },
  counter: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, textAlign: 'right', marginTop: 4 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 16, paddingBottom: 4 },
  button: { flex: 1 },
})

const num = (value) => Number(value || 0)
const PROCESS_TYPE = 'App\\Models\\Process'

// Opciones del selector de referencia (igual que la web): "código-corte | destino", con las tallas de su marca
const referenceOptions = (items) =>
  items.map((item) => ({
    label: `${item.model?.code ?? '-'}-${item.production_order?.cut ?? '-'} | ${item.destination ?? '-'}`,
    value: item.id,
    sizes: (item.model?.trademark?.sizes ?? []).map((size) => size.id),
  }))

const MovementTransfer = ({ movement, sizes, saldo, transferable = null, canSave, onSaved }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()

  const current = movement.model ?? {}
  const before = current.before_processes ?? []
  const after = current.after_processes ?? []

  const [requested, setRequested] = useState({})
  const [distribution, setDistribution] = useState({})
  const [reassigning, setReassigning] = useState(false)
  const [reference, setReference] = useState(null)
  const [options, setOptions] = useState([])
  const [target, setTarget] = useState(null) // talla a la que le falta (redistribuir)
  const [chosen, setChosen] = useState(null) // proceso elegido, mientras se confirma
  const [observation, setObservation] = useState('')
  const [saving, setSaving] = useState(false)

  // Referencias donde se puede reasignar (permiso de guardar; sin él no hay nada que cargar)
  useEffect(() => {
    if (!canSave) return undefined
    let active = true
    let timer = null
    // Petición secundaria (opciones de reasignar): si falla la red se reintenta en silencio; un fallo de red o de tiempo
    // NO muestra el aviso "No hay conexión" (M-28: salía con la red activa al bajar en Visualizar Movimiento)
    const params = { has_destination: true, production_order_detail_id: movement.production_order_detail_id }
    const isNetwork = (error) => !!error?.error?.timeout || !!error?.error?.canceled || error?.error?.message === NETWORK_MESSAGE
    const load = (attempt) =>
      ProductionOrderDetailsService.all(params)
        .then((response) => {
          if (active) setOptions(referenceOptions(response.data?.production_order_details ?? []))
        })
        .catch((error) => {
          if (!active) return
          if (isNetwork(error)) {
            if (attempt < 2) timer = setTimeout(() => load(attempt + 1), 1500 * (attempt + 1))
            return
          }
          toast.error(error?.error?.message ?? 'No se pudieron cargar las referencias')
        })
    load(0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [canSave, movement.production_order_detail_id, toast])

  const totals = useMemo(
    () => deriveTransfer(sizes, saldo, requested, distribution),
    [sizes, saldo, requested, distribution],
  )

  // Tope de traslado a otro proceso (igual que transferCap de UnitTransferSection.js): solo fuera de la reasignación
  // y cuando el backend manda un número. Lo que se puede escribir es el menor entre el saldo y el tope.
  const transferCap = !reassigning && transferable !== null && transferable !== undefined ? Number(transferable) : null
  const availableTotal = transferCap === null ? totals.availableTotal : Math.min(totals.availableTotal, transferCap)

  const allowed = reference ? new Set(reference.sizes.map(String)) : null
  const locked = (sizeId) => allowed !== null && !allowed.has(String(sizeId))
  const pending = totals.pendingTargets.length > 0
  const canTransferNormal = totals.requestedTotal > 0 && !pending
  const canTransferReassign = Boolean(reference) && canTransferNormal
  const canTransferProcess = canSave && (reassigning ? canTransferReassign : canTransferNormal)

  // Escribir lo que se traslada, sin pasar del saldo total (igual que handleTransferChange de la web)
  const changeRequested = (size, text) => {
    if (text !== '' && !/^\d+$/.test(text)) return
    const currentValue = num(requested[size.id])
    const numeric = text === '' ? 0 : Number(text)
    const otherTotal = totals.requestedTotal - currentValue
    const limited = Math.min(numeric, Math.max(0, availableTotal - otherTotal))
    const nextRequested = { ...requested, [size.id]: limited }
    setRequested(nextRequested)
    setDistribution(reconcileDistribution(sizes, saldo, nextRequested, distribution))
  }

  // Elegir la referencia destino: se quitan las tallas que no tiene (igual que handleReferenceChange)
  const changeReference = (option) => {
    if (!option) {
      setReference(null)
      return
    }
    const allowedIds = new Set(option.sizes.map(String))
    const nextRequested = { ...requested }
    sizes.forEach((size) => {
      if (!allowedIds.has(String(size.id))) nextRequested[size.id] = 0
    })
    setRequested(nextRequested)
    setDistribution(reconcileDistribution(sizes, saldo, nextRequested, pruneDistribution(distribution, allowedIds)))
    setReference(option)
    setTarget(null)
  }

  const stopReassign = () => {
    setReassigning(false)
    setReference(null)
  }

  const saveDistribution = (clean) => {
    setDistribution((current) => ({ ...current, [target]: clean }))
    setTarget(null)
  }

  const reset = () => {
    setRequested({})
    setDistribution({})
    setTarget(null)
    setChosen(null)
    setObservation('')
    if (reassigning) {
      setReassigning(false)
      setReference(null)
    }
  }

  // Envía el traslado (mismo cuerpo que la web): origen = este proceso; destino = proceso elegido y referencia
  const submit = async () => {
    const selected = reassigning ? reference : null
    const payload = {
      movement_origin_id: movement.id,
      origin: {
        production_order_detail_id: movement.production_order_detail_id,
        process: { model_type: PROCESS_TYPE, model_id: current.id },
      },
      destination: {
        production_order_detail_id: selected ? selected.value : movement.production_order_detail_id,
        process: { model_type: PROCESS_TYPE, model_id: chosen.id },
      },
      quantities: sizes
        .filter((size) => num(requested[size.id]) > 0)
        .map((size) => ({ id: null, size_id: size.id, quantity: num(requested[size.id]) })),
      redistributions: buildRedistributions(distribution),
      observation: observation.trim() || null,
    }

    setSaving(true)
    try {
      const response = await MovementsService.save(payload)
      toast.success(response?.message || 'Traslado realizado correctamente')
      reset()
      onSaved()
    } catch (error) {
      const fieldError = error?.errors ? Object.values(error.errors).flat()[0] : null
      toast.error(fieldError ?? error?.error?.message ?? error?.message ?? 'No fue posible realizar el traslado')
    } finally {
      setSaving(false)
    }
  }

  const chipColor = (process) => process.settings?.color || theme.navy
  const referenceName = reference?.label
  const originLabel = `${movement.production_order_detail?.model?.code ?? '-'}-${movement.production_order_detail?.production_order?.cut ?? '-'} | ${movement.production_order_detail?.destination ?? '-'}`

  // `icon`: como la web, los procesos anteriores (p. ej. devolver a Terminación) llevan la flecha hacia atrás y el
  // actual (al reasignar) la de recargar
  const processChip = (process, icon = 'arrow-right') => (
    <Pressable
      key={process.id}
      disabled={!canTransferProcess || saving}
      onPress={() => {
        setObservation('')
        setChosen(process)
      }}
      style={[styles.chip, { backgroundColor: chipColor(process) }, !canTransferProcess && styles.chipOff]}
      accessibilityRole="button"
      accessibilityLabel={`Trasladar a ${process.name}`}
    >
      {icon === 'arrow-left' ? <Feather name={icon} size={14} color={theme.onBrand} /> : null}
      <Text style={styles.chipText}>{process.name}</Text>
      {icon === 'arrow-left' ? null : <Feather name={icon} size={14} color={theme.onBrand} />}
    </Pressable>
  )

  const targetSize = sizes.find((size) => String(size.id) === String(target))

  return (
    <View>
      {/* Reasignación a otra referencia del mismo proceso */}
      <View style={styles.block}>
        <Text style={styles.label}>REASIGNACIÓN</Text>
        {!reassigning ? (
          <>
            <Button
              title="Reasignar a otra referencia"
              icon="shuffle"
              variant="light"
              disabled={!canSave || pending || totals.requestedTotal === 0}
              onPress={() => setReassigning(true)}
            />
            <Text style={styles.hint}>Primero indica las unidades por talla; luego puedes llevarlas a otra referencia.</Text>
          </>
        ) : (
          <>
            <SelectField
              label="Referencia destino"
              value={reference?.value ?? null}
              options={options}
              onChange={(value) => changeReference(options.find((item) => item.value === value) ?? null)}
              placeholder="Seleccione..."
            />
            <Button title="Quitar reasignación" icon="x" variant="light" onPress={stopReassign} />
          </>
        )}
      </View>

      {/* Procesos destino: anteriores, el actual (solo al reasignar) y siguientes */}
      <View style={styles.block}>
        {before.length > 0 ? (
          <>
            <Text style={styles.label}>ANTERIORES</Text>
            <View style={styles.chips}>{before.map((process) => processChip(process, 'arrow-left'))}</View>
          </>
        ) : null}
        {reassigning ? (
          <>
            <Text style={styles.label}>ACTUAL</Text>
            <View style={styles.chips}>{processChip(current, 'refresh-cw')}</View>
          </>
        ) : null}
        {after.length > 0 ? (
          <>
            <Text style={styles.label}>SIGUIENTES</Text>
            <View style={styles.chips}>{after.map((process) => processChip(process))}</View>
          </>
        ) : null}
        {before.length === 0 && after.length === 0 && !reassigning ? (
          <Text style={styles.hint}>Este proceso no tiene procesos anteriores ni siguientes.</Text>
        ) : null}
        {!canSave ? <Text style={styles.hint}>No tienes permiso para trasladar unidades.</Text> : null}
        {pending ? (
          <Text style={styles.warnText}>Hay unidades pendientes de redistribuir: resuélvelas antes de trasladar.</Text>
        ) : null}
      </View>

      {/* Una fila por talla: disponible, lo que se traslada y de dónde sale o a dónde va */}
      <View style={styles.block}>
        <Text style={styles.label}>TALLAS</Text>
        {sizes.map((size) => {
          const isLocked = locked(size.id)
          const short = totals.shortage[size.id] ?? 0
          const inputDisabled = !canSave || isLocked || (pending && !short)
          const moves = movementsForSize(sizes, size.id, totals.used, distribution)
          return (
            <View key={size.id} style={[styles.row, isLocked && styles.rowLocked]}>
              <View style={styles.rowBody}>
                <Text style={styles.rowName}>{size.name}</Text>
                <Text style={styles.rowInfo}>
                  Disponible {totals.remaining[size.id] ?? 0} de {num(saldo[size.id])}
                </Text>
                {moves.map((move) => (
                  <Text key={move.key} style={styles.rowInfo}>
                    {move.label}: {move.quantity}
                  </Text>
                ))}
                {short > 0 ? (
                  <>
                    <Text style={styles.warnText}>Faltan {short} por redistribuir</Text>
                    <Button
                      title="Redistribuir"
                      icon="sliders"
                      variant="light"
                      style={styles.fix}
                      disabled={!canSave}
                      onPress={() => setTarget(size.id)}
                    />
                  </>
                ) : null}
              </View>
              <TextInput
                style={[styles.input, inputDisabled && { opacity: 0.45 }]}
                value={num(requested[size.id]) ? String(requested[size.id]) : ''}
                onChangeText={(text) => changeRequested(size, text)}
                keyboardType="number-pad"
                editable={!inputDisabled}
                selectTextOnFocus
                placeholder="0"
                placeholderTextColor={theme.gray400}
                accessibilityLabel={`Unidades a trasladar de la talla ${size.name}`}
              />
            </View>
          )
        })}

        <View style={styles.totals}>
          <View style={styles.total}>
            <Text style={styles.totalLabel}>TRASLADAR</Text>
            <Text style={styles.totalValue}>{totals.requestedTotal}</Text>
          </View>
          <View style={styles.total}>
            <Text style={styles.totalLabel}>DISPONIBLE DESPUÉS</Text>
            <Text style={styles.totalValue}>{totals.remainingTotal}</Text>
          </View>
        </View>
        <Text style={styles.hint}>Saldo disponible para trasladar: {availableTotal} unidades.</Text>

        {transferCap !== null && transferCap < totals.availableTotal ? (
          // Mismo aviso que la web cuando el tope de productividad es menor que el saldo
          <View style={styles.capNotice}>
            <Feather name="alert-triangle" size={16} color={theme.warningDark} />
            <Text style={styles.capText}>
              {transferCap > 0 ? (
                <>
                  Solo puedes trasladar <Text style={styles.noticeStrong}>{transferCap}</Text> unidades a otro proceso: las
                  que ya pasaron por todos los puestos que exige la ficha técnica.
                </>
              ) : (
                'Aún no hay unidades para trasladar a otro proceso: el lote no ha pasado por todos los puestos que exige la ficha técnica.'
              )}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Confirmación del traslado */}
      <Modal visible={chosen !== null} transparent animationType="slide" onRequestClose={() => setChosen(null)} statusBarTranslucent>
        <FormScreen sheet contentStyle={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => !saving && setChosen(null)} />
          <View style={[styles.sheet, { paddingBottom: keyboard.open ? 12 : navInsetOf(insets) + 12 }]}>
            <View style={styles.grabber} />
            <FormScroll keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.title}>Trasladar Unidades</Text>
              <Text style={styles.body}>
                {reassigning && reference ? (
                  <>
                    Se trasladarán las unidades seleccionadas desde el proceso <Text style={styles.bold}>{current.name}</Text>{' '}
                    de la referencia <Text style={styles.bold}>{originLabel}</Text> hacia el proceso{' '}
                    <Text style={styles.bold}>{chosen?.name}</Text> de la referencia <Text style={styles.bold}>{referenceName}</Text>.
                  </>
                ) : (
                  <>
                    Se trasladarán las unidades seleccionadas desde el proceso <Text style={styles.bold}>{current.name}</Text>{' '}
                    hacia el proceso <Text style={styles.bold}>{chosen?.name}</Text>.
                  </>
                )}
              </Text>
              <Text style={styles.body}>
                Unidades: <Text style={styles.bold}>{totals.requestedTotal}</Text>
                {sizes
                  .filter((size) => num(requested[size.id]) > 0)
                  .map((size) => ` · ${size.name} ${requested[size.id]}`)
                  .join('')}
              </Text>

              <TextInput
                style={styles.textarea}
                value={observation}
                onChangeText={(text) => setObservation(text.toUpperCase().slice(0, 500))}
                placeholder="Escribe una observación sobre el traslado (opcional)..."
                placeholderTextColor={theme.gray400}
                multiline
                accessibilityLabel="Observación del traslado"
              />
              <Text style={styles.counter}>{observation.length}/500 caracteres</Text>

              <Text style={[styles.body, styles.bold]}>¿Deseas continuar con el traslado?</Text>

              <View style={styles.buttons}>
                <Button title="Cancelar" variant="light" style={styles.button} disabled={saving} onPress={() => setChosen(null)} />
                <Button title="Sí, trasladar" variant="save" style={styles.button} loading={saving} onPress={submit} />
              </View>
            </FormScroll>
          </View>
        </FormScreen>
      </Modal>

      {targetSize ? (
        <TransferDistributionSheet
          key={targetSize.id}
          target={targetSize}
          shortage={totals.shortage[targetSize.id] ?? 0}
          sizes={sizes}
          remaining={totals.remaining}
          distribution={distribution}
          onSave={saveDistribution}
          onClose={() => setTarget(null)}
        />
      ) : null}
    </View>
  )
}

export default MovementTransfer

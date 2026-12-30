import { useMemo, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import MovementsService from '../../services/movements.service'
import { decisionPayload, failureMessages, notPendingMessage, quantityForSize } from './movementModel'
import FormScreen, { FormScroll } from '../../components/FormScreen'
import SizeTable from '../../components/SizeTable'
import useKeyboard from '../../hooks/useKeyboard'
import { navInsetOf } from '../../theme/layout'

/**
 * Confirmación de aprobar, rechazar o cancelar un detalle: es el paso de confirmación, como las ventanas de la web
 * (Swal). Aprobar deja bajar las cantidades, nunca subirlas (máximo lo registrado, como en la web). Rechazar y cancelar
 * llevan una observación opcional en mayúsculas, máximo 255 caracteres.
 *
 * Si el servidor no la acepta, `onFailed(mensajes)` deja el motivo en la tarjeta del traslado (sin mensajes, solo se recarga).
 *
 * Se monta solo cuando hay una acción elegida (la pantalla le pone una `key`), así el formulario empieza limpio.
 */
const KINDS = {
  approve: {
    title: 'Aprobar traslado',
    verb: 'APROBADO',
    question: '¿Deseas aprobar este traslado?',
    confirm: 'Sí, aprobar',
    cancel: 'Cancelar',
    variant: 'success',
    status: 'Aprobado',
    done: 'Traslado aprobado correctamente',
    fail: 'No fue posible aprobar el traslado.',
  },
  decline: {
    title: 'Rechazar traslado',
    verb: 'RECHAZADO',
    question: '¿Deseas rechazar este traslado?',
    confirm: 'Sí, rechazar',
    cancel: 'Cancelar',
    variant: 'danger',
    status: 'Rechazado',
    done: 'Traslado rechazado correctamente',
    fail: 'No fue posible rechazar el traslado.',
  },
  cancel: {
    title: 'Cancelar traslado',
    verb: 'CANCELADO',
    question: '¿Deseas cancelar este traslado?',
    confirm: 'Sí, cancelar',
    cancel: 'Volver',
    variant: 'danger',
    status: 'Cancelado',
    done: 'Traslado cancelado correctamente',
    fail: 'No fue posible cancelar el traslado.',
  },
}

const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 20, maxHeight: '90%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  body: { fontFamily: font.inter, fontSize: 14, lineHeight: 21, color: t.gray600, marginTop: 8 },
  bold: { fontFamily: font.interSemi, color: t.gray900 },
  ref: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 4 },
  label: { fontFamily: font.interSemi, fontSize: 13, color: t.gray700, marginTop: 16, marginBottom: 8 },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.border },
  sizeName: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  sizeMax: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  input: {
    width: 84,
    height: 46,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    textAlign: 'center',
    fontFamily: font.montserratBold,
    fontSize: 16,
    color: t.textEmphasis,
    backgroundColor: t.surface,
  },
  tableInput: { width: 46, height: 36, borderWidth: 1, borderColor: t.border, borderRadius: 8, textAlign: 'center', padding: 0, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis, backgroundColor: t.surface },
  total: { fontFamily: font.interSemi, fontSize: 13, color: t.gray700, marginTop: 10 },
  difference: { color: t.danger },
  textarea: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    padding: 12,
    fontFamily: font.inter,
    fontSize: 14,
    color: t.textEmphasis,
    textAlignVertical: 'top',
  },
  counter: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, textAlign: 'right', marginTop: 4 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 18, paddingBottom: 4 },
  button: { flex: 1 },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginTop: 8 },
})

const MovementDecisionSheet = ({ kind, detail, movement, sizes, onDone, onFailed, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const toast = useToast()
  const config = KINDS[kind]
  const [saving, setSaving] = useState(false)
  const [observation, setObservation] = useState('')

  // Cantidades que se pueden aprobar: solo las tallas con unidades registradas (la web deshabilita las demás)
  const lines = useMemo(
    () =>
      sizes
        .map((size) => {
          const record = (detail.movement_detail_quantities ?? []).find((item) => Number(item.size_id) === Number(size.id))
          return { size, record: record ?? null, original: quantityForSize(detail, size.id) }
        })
        .filter((line) => line.original > 0),
    [sizes, detail],
  )

  // Valores escritos por talla (texto, para poder borrar el campo); arrancan con lo registrado
  const [values, setValues] = useState(() => Object.fromEntries(lines.map((line) => [line.size.id, String(line.original)])))

  const approvedTotal = lines.reduce((total, line) => total + Number(values[line.size.id] || 0), 0)
  const registeredTotal = lines.reduce((total, line) => total + line.original, 0)

  // Solo dígitos, y nunca más de lo registrado en esa talla
  const changeValue = (line, text) => {
    if (text !== '' && !/^\d+$/.test(text)) return
    const next = text === '' ? '' : String(Math.min(Number(text), line.original))
    setValues((current) => ({ ...current, [line.size.id]: next }))
  }

  const origin = detail.model?.model?.name ?? '—'
  const destination = detail.movement?.model?.name ?? '—'
  const originOrder = detail.model?.production_order_detail
  const destinationOrder = detail.movement?.production_order_detail
  const otherOrder = detail.model?.production_order_detail_id !== detail.movement?.production_order_detail_id

  // Mismo cuerpo que la web (ver decisionPayload en movementModel.js: allí está la nota sobre movement_origin_id).
  // Aprobar manda lo escrito por talla; rechazar y cancelar, las cantidades registradas y la observación en mayúsculas
  const buildPayload = () =>
    decisionPayload({
      kind,
      detail,
      movement,
      quantities:
        kind === 'approve'
          ? lines.map((line) => ({
              id: line.record?.id ?? null,
              size_id: line.record?.size_id ?? line.size.id,
              quantity: Number(values[line.size.id] || 0),
            }))
          : undefined,
      observation: observation.trim().toUpperCase() || null,
    })

  const confirm = async () => {
    if (kind === 'approve' && approvedTotal === 0) {
      toast.error('Indica al menos una cantidad para aprobar.')
      return
    }
    setSaving(true)
    try {
      const response = await MovementsService[kind](buildPayload())
      toast.success(response?.message || config.done)
      onDone()
    } catch (error) {
      // «Ya no está pendiente» (lo resolvieron en otro lado): se muestra como aviso, no como error, y se recarga el movimiento
      const notPending = notPendingMessage(error)
      if (notPending) {
        toast.warning(notPending)
        onFailed?.()
        return
      }
      // El motivo del servidor queda en la tarjeta del traslado, como en la fila de la web.
      // Igual que la web (Movements.js): tras un error se vuelve a pedir el movimiento, porque el backend recalcula el
      // estado del movimiento de origen y el saldo por talla, y el detalle puede haber cambiado de estado
      onFailed?.(failureMessages(error, config.fail))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <FormScreen sheet contentStyle={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: keyboard.open ? 12 : navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <FormScroll keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>{config.title}</Text>
            <Text style={styles.body}>
              El traslado desde el proceso <Text style={styles.bold}>{origin}</Text>{' '}
              hacia el proceso <Text style={styles.bold}>{destination}</Text> será marcado como{' '}
              <Text style={styles.bold}>{config.verb}</Text>.
            </Text>
            {otherOrder ? (
              <Text style={styles.ref}>
                Referencia {`${originOrder?.model?.code ?? '-'}-${originOrder?.production_order?.cut ?? '-'}`} hacia{' '}
                {`${destinationOrder?.model?.code ?? '-'}-${destinationOrder?.production_order?.cut ?? '-'}`}
              </Text>
            ) : null}

            {kind === 'approve' ? (
              <>
                <Text style={styles.label}>Cantidades a aprobar (máximo lo registrado)</Text>
                {lines.length === 0 ? <Text style={styles.empty}>Este detalle no tiene unidades.</Text> : null}
                {lines.length > 0 ? (
                  <SizeTable
                    sizes={lines.map((line) => line.size)}
                    labelWidth={76}
                    cellWidth={56}
                    rows={[
                      { key: 'registered', label: 'Registrado', values: Object.fromEntries(lines.map((line) => [line.size.id, line.original])) },
                      {
                        key: 'approve',
                        label: 'A aprobar',
                        strong: true,
                        total: approvedTotal,
                        cell: (size) => {
                          const line = lines.find((item) => item.size.id === size.id)
                          return (
                            <TextInput
                              style={styles.tableInput}
                              value={values[size.id] ?? ''}
                              onChangeText={(text) => changeValue(line, text)}
                              keyboardType="number-pad"
                              selectTextOnFocus
                              accessibilityLabel={`Cantidad a aprobar de la talla ${size.name}`}
                            />
                          )
                        },
                      },
                    ]}
                  />
                ) : null}
                <Text style={styles.total}>
                  {approvedTotal === registeredTotal
                    ? `Unidades: ${registeredTotal.toLocaleString('es-CO')}`
                    : `Enviadas: ${registeredTotal.toLocaleString('es-CO')} · Se reciben: ${approvedTotal.toLocaleString('es-CO')} · `}
                  {approvedTotal === registeredTotal ? null : (
                    <Text style={styles.difference}>Diferencia: {(registeredTotal - approvedTotal).toLocaleString('es-CO')}</Text>
                  )}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.label}>Observación (opcional)</Text>
                <TextInput
                  style={styles.textarea}
                  value={observation}
                  onChangeText={(text) => setObservation(text.slice(0, 255))}
                  placeholder="Escribe una observación..."
                  placeholderTextColor={theme.gray400}
                  multiline
                  autoCapitalize="characters"
                  accessibilityLabel="Observación"
                />
                <Text style={styles.counter}>{observation.length}/255 caracteres</Text>
              </>
            )}

            <Text style={[styles.body, styles.bold]}>{config.question}</Text>

            <View style={styles.buttons}>
              <Button title={config.cancel} variant="light" style={styles.button} onPress={onClose} disabled={saving} />
              <Button
                title={config.confirm}
                variant={config.variant}
                style={styles.button}
                loading={saving}
                disabled={kind === 'approve' && approvedTotal === 0}
                onPress={confirm}
              />
            </View>
          </FormScroll>
        </View>
      </FormScreen>
    </Modal>
  )
}

export default MovementDecisionSheet

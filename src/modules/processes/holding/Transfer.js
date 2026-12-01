import { useEffect, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useToast } from '../../../context/ToastContext'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { navInsetOf } from '../../../theme/layout'
import Button from '../../../components/Button'
import FormScreen, { FormScroll } from '../../../components/FormScreen'
import useKeyboard from '../../../hooks/useKeyboard'
import MovementsService from '../../../services/movements.service'

/**
 * Devolver unidades desde el resguardo (HoldingTransferModal.js de la web): se elige el proceso por donde ya pasó el
 * lote, la cantidad por talla (máximo lo que hay) y una observación. El traslado queda pendiente de aprobar.
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 20, maxHeight: '90%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  body: { fontFamily: font.inter, fontSize: 14, lineHeight: 21, color: t.gray600, marginTop: 6 },
  block: { gap: 8, marginTop: 14 },
  label: { fontFamily: font.interBold, fontSize: 10, letterSpacing: 0.8, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 14, minHeight: 40, backgroundColor: t.surfaceAlt },
  chipOn: { backgroundColor: t.navy },
  chipText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.gray700 },
  chipTextOn: { color: t.onBrand },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: t.border },
  rowBody: { flex: 1, gap: 2 },
  rowName: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  rowInfo: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  rowError: { fontFamily: font.interSemi, fontSize: 12, color: t.danger },
  input: { width: 88, height: 48, borderWidth: 1, borderColor: t.border, borderRadius: 12, textAlign: 'center', fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis, backgroundColor: t.surface },
  textarea: { minHeight: 80, borderWidth: 1, borderColor: t.border, borderRadius: 12, padding: 12, fontFamily: font.inter, fontSize: 14, color: t.textEmphasis, textAlignVertical: 'top', marginTop: 10 },
  counter: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, textAlign: 'right', marginTop: 4 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 16, paddingBottom: 4 },
  button: { flex: 1 },
})

const PROCESS_TYPE = 'App\\Models\\Process'
const messageOf = (error, fallback) => Object.values(error?.errors ?? {})?.[0]?.[0] || error?.error?.message || error?.message || fallback

const HoldingTransfer = ({ row, processId, processName, onClose, onSaved }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const [options, setOptions] = useState([])
  const [loadingOptions, setLoadingOptions] = useState(true)
  const [destinationId, setDestinationId] = useState(null)
  const [quantities, setQuantities] = useState({})
  const [observation, setObservation] = useState('')
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const detailId = row?.movement?.production_order_detail?.id

  // Procesos por donde ya pasó el lote, sin los de resguardo y sin repetir
  useEffect(() => {
    if (!detailId) return
    let active = true
    MovementsService.all({ production_order_detail_id: detailId })
      .then((response) => {
        if (!active) return
        const models = response.data.movements.map((movement) => movement.model).filter((model) => model && !model.settings?.holding)
        setOptions([...new Map(models.map((model) => [model.id, model])).values()].sort((a, b) => a.id - b.id))
      })
      .catch((error) => {
        if (!active) return
        toast.error(messageOf(error, 'No se pudieron consultar los procesos del lote'))
        onClose()
      })
      .finally(() => active && setLoadingOptions(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailId])

  const stock = row?.stock ?? []
  const sent = stock.filter((size) => Number(quantities[size.id] || 0) > 0)
  const total = sent.reduce((sum, size) => sum + Number(quantities[size.id]), 0)

  const sizeError = (sizeId) => {
    const index = sent.findIndex((size) => size.id === sizeId)
    return index === -1 ? null : errors?.[`quantities.${index}.quantity`]?.[0]
  }

  const changeQuantity = (size, text) => {
    const digits = text.replace(/\D/g, '')
    setQuantities((prev) => ({ ...prev, [size.id]: Math.min(digits === '' ? 0 : Number(digits), size.available) }))
  }

  const submit = async () => {
    setSaving(true)
    try {
      const response = await MovementsService.save({
        movement_origin_id: row.movement.id,
        origin: { production_order_detail_id: detailId, process: { model_type: PROCESS_TYPE, model_id: Number(processId) } },
        destination: { production_order_detail_id: detailId, process: { model_type: PROCESS_TYPE, model_id: Number(destinationId) } },
        quantities: sent.map((size) => ({ id: null, size_id: size.id, quantity: Number(quantities[size.id]) })),
        redistributions: [],
        observation: observation.trim().toUpperCase() || null,
      })
      toast.success(response?.message || 'Traslado creado, queda pendiente de aprobar')
      onSaved()
      onClose()
    } catch (error) {
      setErrors(error?.errors ?? {})
      toast.error(messageOf(error, 'No fue posible realizar el traslado'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <FormScreen sheet contentStyle={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => !saving && onClose()} />
        <View style={[styles.sheet, { paddingBottom: keyboard.open ? 12 : navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <FormScroll keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>Devolver unidades</Text>
            <Text style={styles.body}>
              {row?.reference} desde {processName ?? 'el resguardo'}
            </Text>

            <View style={styles.block}>
              <Text style={styles.label}>PROCESO AL QUE SE REINCORPORAN</Text>
              <View style={styles.chips}>
                {options.map((option) => {
                  const on = option.id === destinationId
                  return (
                    <Pressable key={option.id} style={[styles.chip, on && styles.chipOn]} onPress={() => setDestinationId(option.id)}>
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{option.name}</Text>
                    </Pressable>
                  )
                })}
              </View>
              {loadingOptions ? <Text style={styles.hint}>Cargando...</Text> : null}
              {errors?.['destination.process.model_id']?.[0] ? <Text style={styles.rowError}>{errors['destination.process.model_id'][0]}</Text> : null}
            </View>

            <View style={styles.block}>
              <Text style={styles.label}>TALLAS</Text>
              {stock.map((size) => (
                <View key={size.id} style={styles.row}>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowName}>{size.name}</Text>
                    <Text style={styles.rowInfo}>En resguardo {size.available}</Text>
                    {sizeError(size.id) ? <Text style={styles.rowError}>{sizeError(size.id)}</Text> : null}
                  </View>
                  <TextInput
                    style={[styles.input, size.available === 0 && { opacity: 0.45 }]}
                    value={Number(quantities[size.id] || 0) ? String(quantities[size.id]) : ''}
                    onChangeText={(text) => changeQuantity(size, text)}
                    keyboardType="number-pad"
                    editable={size.available > 0}
                    selectTextOnFocus
                    placeholder="0"
                    placeholderTextColor={theme.gray400}
                    accessibilityLabel={`Unidades a devolver de la talla ${size.name}`}
                  />
                </View>
              ))}
              {errors?.quantities?.[0] ? <Text style={styles.rowError}>{errors.quantities[0]}</Text> : null}
            </View>

            <TextInput
              style={styles.textarea}
              value={observation}
              onChangeText={(text) => setObservation(text.toUpperCase().slice(0, 255))}
              placeholder="Escribe una observación (opcional)..."
              placeholderTextColor={theme.gray400}
              multiline
              accessibilityLabel="Observación del traslado"
            />
            <Text style={styles.counter}>{observation.length}/255 caracteres</Text>

            <View style={styles.buttons}>
              <Button title="Cancelar" variant="light" style={styles.button} disabled={saving} onPress={onClose} />
              <Button
                title={total > 0 ? `Trasladar ${total}` : 'Trasladar'}
                variant="save"
                style={styles.button}
                loading={saving}
                disabled={loadingOptions || destinationId === null || total === 0}
                onPress={submit}
              />
            </View>
          </FormScroll>
        </View>
      </FormScreen>
    </Modal>
  )
}

export default HoldingTransfer

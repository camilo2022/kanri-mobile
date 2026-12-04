import { useEffect, useState } from 'react'
import { Modal, Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import ProductivityService from '../../services/productivity.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, navInsetOf } from '../../theme/layout'
import Button from '../../components/Button'
import Spinner from '../../components/Spinner'
import { InputField } from '../../components/forms'
import { formatNumber } from './format'
import FormScreen, { FormScroll } from '../../components/FormScreen'
import useKeyboard from '../../hooks/useKeyboard'

const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 20, gap: 12, maxHeight: '90%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 4 },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  sub: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  section: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.2, color: t.gray500, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surfaceAlt, borderRadius: radius.input, padding: 12 },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: font.interSemi, fontSize: 14, color: t.text },
  rowText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: radius.input, borderWidth: 1.5, borderColor: t.border, paddingHorizontal: 12 },
  stepOn: { borderColor: t.blue, backgroundColor: t.infoSoft },
  stepBody: { flex: 1 },
  stepName: { fontFamily: font.interSemi, fontSize: 14, color: t.text },
  stepText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  error: { fontFamily: font.inter, fontSize: 12, color: t.dangerDark },
  center: { alignItems: 'center', paddingVertical: 28, gap: 10 },
  centerText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
})

const messageOf = (error, fallback) => Object.values(error?.errors ?? {})?.[0]?.[0] || error?.error?.message || error?.message || fallback

/**
 * Reproceso de un registro de trabajo (ModalReprocess de la web): se devuelven unidades a pasos del lote (subprocesos y
 * operaciones) para volver a hacerlas, con un motivo; los reprocesos hechos se pueden anular. Solo procesos con
 * settings.reprocesses y con el permiso productivity.reprocess.
 *
 * @param {Object} detail - Registro de trabajo (con production_order y model)
 * @param {Function} onClose
 * @param {Function} onChanged - Se llama al registrar o anular, para que el listado se vuelva a pedir
 */
const ReprocessSheet = ({ detail, onClose, onChanged }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const confirm = useConfirm()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const [data, setData] = useState(null)
  const [form, setForm] = useState({ units: '', steps: [], note: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!detail?.id) return
    let active = true
    ProductivityService.reprocesses(detail.id)
      .then((response) => active && setData(response.data))
      .catch((error) => {
        if (!active) return
        toast.error(messageOf(error, 'No se pudo consultar el reproceso'))
        onClose()
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail?.id])

  const steps = data?.steps ?? []
  const nameOf = (key) => steps.find((step) => step.key === key)?.name ?? 'Paso'
  const reprocesses = data?.productivity_detail?.reprocesses ?? []
  const reference = [detail?.production_order?.technical_sheet?.product?.code, detail?.production_order?.cut].filter(Boolean).join('-')

  const toggleStep = (key) =>
    setForm((current) => ({ ...current, steps: current.steps.includes(key) ? current.steps.filter((item) => item !== key) : [...current.steps, key] }))

  const submit = async () => {
    setBusy(true)
    try {
      const response = await ProductivityService.reprocess(detail.id, {
        units: form.units === '' ? null : Number(form.units),
        steps: form.steps,
        note: form.note || null,
      })
      setData(response.data)
      setErrors({})
      setForm({ units: '', steps: [], note: '' })
      toast.success('Reproceso registrado')
      onChanged?.()
    } catch (error) {
      setErrors(error?.errors ?? {})
      toast.error(messageOf(error, 'No se pudo registrar el reproceso'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (index) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Anular reproceso',
      message: 'Las unidades vuelven a contar como hechas en sus pasos.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, anular',
      cancelText: 'No, cancelar',
      danger: true,
    })
    if (!ok) return
    try {
      const response = await ProductivityService.removeReprocess(detail.id, index)
      setData(response.data)
      toast.success('Reproceso anulado')
      onChanged?.()
    } catch (error) {
      toast.error(messageOf(error, 'No se pudo anular el reproceso'))
    }
  }

  return (
    <Modal visible={!!detail} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <FormScreen sheet>
        <Pressable style={styles.backdrop} onPress={busy ? undefined : onClose}>
          <Pressable style={[styles.sheet, { paddingBottom: keyboard.open ? 16 : navInsetOf(insets) + 16 }]} onPress={() => {}}>
            <View style={styles.handle} />
            <Text style={styles.title}>Reproceso · {reference || 'Referencia'}</Text>
            <Text style={styles.sub}>en {detail?.model?.name ?? 'el puesto'}</Text>
            {!data ? (
              <View style={styles.center}>
                <Spinner />
                <Text style={styles.centerText}>Consultando los pasos del lote...</Text>
              </View>
            ) : (
              <FormScroll contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {reprocesses.length ? (
                  <>
                    <Text style={styles.section}>REPROCESOS HECHOS</Text>
                    {reprocesses.map((item, index) => (
                      <View key={`${item.at}-${index}`} style={styles.row}>
                        <View style={styles.rowBody}>
                          <Text style={styles.rowTitle}>
                            {formatNumber(item.units)} {Number(item.units) === 1 ? 'unidad' : 'unidades'} en {(item.steps ?? []).map(nameOf).join(' · ')}
                          </Text>
                          <Text style={styles.rowText}>
                            {item.note || 'Sin motivo'} · {item.at}
                          </Text>
                        </View>
                        <Pressable onPress={() => remove(index)} accessibilityRole="button" accessibilityLabel="Anular reproceso" hitSlop={8}>
                          <Feather name="trash-2" size={20} color={theme.danger} />
                        </Pressable>
                      </View>
                    ))}
                  </>
                ) : null}

                <Text style={styles.section}>NUEVO REPROCESO</Text>
                <InputField
                  icon="hash"
                  label="Unidades que vuelven"
                  value={form.units}
                  onChangeText={(text) => setForm((current) => ({ ...current, units: text.replace(/[^0-9]/g, '') }))}
                  keyboardType="number-pad"
                  errors={errors?.units}
                />
                {errors?.units ? <Text style={styles.error}>{[].concat(errors.units)[0]}</Text> : null}
                <InputField
                  icon="message-square"
                  label="Motivo"
                  value={form.note}
                  onChangeText={(text) => setForm((current) => ({ ...current, note: text }))}
                  maxLength={255}
                  errors={errors?.note}
                />
                <Text style={styles.section}>¿EN QUÉ PASOS SE VUELVEN A HACER?</Text>
                {errors?.steps ? <Text style={styles.error}>{[].concat(errors.steps)[0]}</Text> : null}
                {steps.map((step) => {
                  const on = form.steps.includes(step.key)
                  const index = form.steps.indexOf(step.key)
                  const stepError = index === -1 ? null : errors?.[`steps.${index}`]?.[0]
                  return (
                    <Pressable key={step.key} style={[styles.step, on && styles.stepOn]} onPress={() => toggleStep(step.key)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                      <Feather name={on ? 'check-square' : 'square'} size={20} color={on ? theme.blue : theme.gray500} />
                      <View style={styles.stepBody}>
                        <Text style={styles.stepName}>{step.name}</Text>
                        <Text style={styles.stepText}>
                          {step.stage ? `${step.stage} · ` : ''}Hechas: {formatNumber(step.produced)}
                        </Text>
                        {stepError ? <Text style={styles.error}>{stepError}</Text> : null}
                      </View>
                    </Pressable>
                  )
                })}
              </FormScroll>
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Cerrar" variant="danger" onPress={onClose} style={{ flex: 1 }} />
              <Button title="Registrar" icon="rotate-ccw" variant="save" loading={busy} disabled={!data} onPress={submit} style={{ flex: 1.4 }} />
            </View>
          </Pressable>
        </Pressable>
      </FormScreen>
    </Modal>
  )
}

export default ReprocessSheet

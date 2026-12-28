import { useEffect, useRef, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import Button from '../../components/Button'
import FormScreen, { FormScroll } from '../../components/FormScreen'
import PressableScale from '../../components/PressableScale'
import { FieldLabel, InputField } from '../../components/forms'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import useKeyboard from '../../hooks/useKeyboard'
import { open } from '../../navigation/params'
import VisitsService from '../../services/visits.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { navInsetOf, radius } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import { getPosition } from '../../utils/location'
import { isSeller, plural } from '../orders/order'
import { VISITED_LABELS, formatDateTime, isOpen, startNote, visitedName } from './visit'

/**
 * Hoja para iniciar una visita, finalizarla o agregarle una observación; es también el paso de confirmación. Iniciar y
 * finalizar toman la ubicación del celular al tocar el botón. Cualquier motivo por el que no se pueda (permiso negado,
 * GPS apagado, rechazo del backend) queda escrito en la hoja y se puede intentar de nuevo. Si ya hay otra visita en curso,
 * dice cuál es y deja abrirla. El resultado de la visita de un vendedor sale de sus pedidos; la mercaderista lo elige.
 *
 * @param {'start'|'finish'|'observation'} kind
 * @param {Object} visit
 * @param {Function} onDone - (visita actualizada) => void
 * @param {Function} onRejected - () => void: el backend la rechazó y pudo haber cambiado de estado
 * @param {Function} onClose
 */
const KINDS = {
  start: {
    title: 'Iniciar visita',
    text: 'Se registrarán la hora y tu ubicación actual.',
    button: 'Iniciar visita',
    icon: 'play',
    done: 'Visita iniciada',
  },
  finish: {
    title: 'Finalizar visita',
    text: 'Se registrarán la hora, tu ubicación actual y el resultado. Después no se puede cambiar.',
    button: 'Finalizar visita',
    icon: 'flag',
    done: 'Visita finalizada',
  },
  observation: {
    title: 'Agregar observación',
    text: 'Queda guardada con tu nombre y la hora.',
    button: 'Agregar',
    icon: 'message-square',
    done: 'Observación agregada',
  },
}

const RESULTS = [
  { value: 'Efectiva', label: 'Efectiva', icon: 'check-circle', tone: 'success' },
  { value: 'Inefectiva', label: 'No efectiva', icon: 'x-circle', tone: 'danger' },
]
const APPROXIMATE = 'Solo diste permiso para la ubicación aproximada: el punto puede quedar lejos de donde estás. Activa la ubicación precisa en los ajustes, o toca de nuevo el botón para registrar así.'

const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 10, paddingHorizontal: 20, maxHeight: '90%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  name: { fontFamily: font.interSemi, fontSize: 15, color: t.textEmphasis, marginTop: 6 },
  text: { fontFamily: font.inter, fontSize: 14, lineHeight: 21, color: t.textMuted, marginTop: 6, marginBottom: 16 },
  results: { flexDirection: 'row', gap: 12, marginBottom: 6 },
  result: { flex: 1, minHeight: 64, borderRadius: radius.button, borderWidth: 1.5, borderColor: t.border, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center', gap: 4 },
  resultText: { fontFamily: font.poppinsSemi, fontSize: 14, color: t.text },
  success: { backgroundColor: t.success, borderColor: t.success },
  danger: { backgroundColor: t.danger, borderColor: t.danger },
  resultNote: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted },
  resultOn: { color: t.onBrand },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger },
  counter: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, textAlign: 'right', marginTop: -10, marginBottom: 14 },
  alert: { flexDirection: 'row', gap: 10, backgroundColor: t.dangerSoft, borderRadius: radius.input, padding: 12, marginBottom: 12 },
  alertText: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.dangerDark },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 4, paddingBottom: 4 },
  cancel: { flex: 1 },
  submit: { flex: 2 },
})

const VisitSheet = ({ kind, visit, onDone, onRejected, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const toast = useToast()
  const router = useRouter()
  const config = KINDS[kind]
  const located = kind !== 'observation'
  const seller = isSeller(useAuth().user)
  const counts = kind === 'finish' && seller
  const [chosen, setStatus] = useState(visit.status === 'Efectiva' ? 'Efectiva' : null)
  const [orders, setOrders] = useState(null) // cuántos pedidos sin cancelar tiene la visita del vendedor
  const [observation, setObservation] = useState('')
  const [step, setStep] = useState(null) // 'locating' mientras responde el GPS, 'saving' mientras responde la API
  const [errors, setErrors] = useState({})
  const [alert, setAlert] = useState(null)
  const [approximate, setApproximate] = useState(false) // ya se le avisó que su ubicación es aproximada
  const [current, setCurrent] = useState(null) // la otra visita en curso, que no deja iniciar esta
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // También tras un rechazo: la otra visita se pudo iniciar desde la web
  useEffect(() => {
    if (kind !== 'start') return
    let active = true
    VisitsService.started()
      .then((visits) => active && setCurrent(visits.find(isOpen) ?? null))
      .catch(() => {}) // al iniciar, el backend igual avisa
    return () => {
      active = false
    }
  }, [kind, alert])

  // Con pedido la visita del vendedor es efectiva y sin pedido no: se cuentan los de este momento, y otra vez tras un rechazo
  useEffect(() => {
    if (!counts) return
    let active = true
    VisitsService.find(visit.id)
      .then((response) => active && setOrders((response.data?.visit?.orders ?? []).filter((order) => order.status_seller !== 'Cancelado').length))
      .catch((error) => active && setAlert({ message: errorReason(error, 'No se pudieron consultar los pedidos de la visita. Cierra e inténtalo de nuevo.') }))
    return () => {
      active = false
    }
  }, [counts, visit.id, errors.status])

  const result = orders === null ? null : orders > 0 ? 'Efectiva' : 'Inefectiva'
  const status = counts ? result : chosen

  const openCurrent = () => {
    onClose()
    open(router, '/visits/show', { id: current.id })
  }

  const close = () => {
    if (step !== 'saving') onClose()
  }

  const locate = async () => {
    setStep('locating')
    const position = await getPosition()
    // Con permiso solo aproximado se avisa una vez antes de registrar un punto que puede estar lejos
    if (position.approximate && !approximate) {
      setApproximate(true)
      throw { message: APPROXIMATE, openSettings: position.openSettings }
    }
    return { latitude: position.latitude, longitude: position.longitude }
  }

  const send = (position) => {
    if (kind === 'start') return VisitsService.start(visit.id, position)
    if (kind === 'finish') return VisitsService.finish(visit.id, { ...position, status, ...(observation.trim() && { observation: observation.trim() }) })
    return VisitsService.observation(visit.id, { observation: observation.trim() })
  }

  const submit = async () => {
    if (step) return
    setErrors({})
    setAlert(null)
    let position
    if (located) {
      try {
        position = await locate()
      } catch (error) {
        if (!alive.current) return
        setAlert(error)
        setStep(null)
        return
      }
      // Si cerró la hoja mientras el GPS respondía, no se registra nada
      if (!alive.current) return
    }
    setStep('saving')
    try {
      const response = await send(position)
      const updated = response.data?.visit ?? visit
      const note = kind === 'start' ? startNote(updated) : null
      if (note?.tone === 'warning') toast.warning(`${config.done}. ${note.text}`)
      else toast.success(note ? `${config.done}. ${note.text}` : config.done)
      onDone(updated)
    } catch (error) {
      setStep(null)
      setErrors(error?.errors ?? {})
      const inField = error?.errors && Object.keys(error.errors).every((key) => ['status', 'observation'].includes(key))
      if (inField) return
      setAlert({ message: errorReason(error) })
      onRejected?.()
    }
  }

  const missing = (kind === 'finish' && !status) || (kind === 'observation' && !observation.trim())

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <FormScreen sheet contentStyle={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Cerrar" />
        <View style={[styles.sheet, { paddingBottom: keyboard.open ? 12 : navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <FormScroll keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>{config.title}</Text>
            <Text style={styles.name}>{visitedName(visit)}</Text>
            <Text style={styles.text}>{config.text}</Text>

            {current ? (
              <>
                <View style={[styles.alert, { backgroundColor: theme.warningSoft }]} accessibilityRole="alert">
                  <Feather name="alert-triangle" size={18} color={theme.warningDark} />
                  <Text style={[styles.alertText, { color: theme.warningDark }]}>
                    {`Ya tienes una visita en curso: ${visitedName(current)} (${VISITED_LABELS[current.visited_type]}), iniciada el ${formatDateTime(current.started_at)}. Finalízala antes de iniciar esta.`}
                  </Text>
                </View>
                <Button variant="save" icon="eye" title="Abrir la visita en curso" onPress={openCurrent} style={{ marginBottom: 12 }} />
              </>
            ) : null}

            {kind === 'finish' ? (
              <View style={{ marginBottom: 14 }}>
                <FieldLabel icon="check-circle" label="Resultado de la visita" required={!counts} />
                <View style={styles.results}>
                  {RESULTS.filter((result) => !counts || result.value === status).map((result) => {
                    const active = status === result.value
                    return (
                      <PressableScale
                        key={result.value}
                        style={[styles.result, active && styles[result.tone]]}
                        onPress={() => {
                          setStatus(result.value)
                          setErrors((current) => ({ ...current, status: undefined }))
                        }}
                        disabled={!!step || counts}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active }}
                      >
                        <Feather name={result.icon} size={20} color={active ? theme.onBrand : theme.gray500} />
                        <Text style={[styles.resultText, active && styles.resultOn]}>{result.label}</Text>
                      </PressableScale>
                    )
                  })}
                </View>
                {counts ? (
                  <Text style={styles.resultNote}>
                    {orders === null ? (alert ? '' : 'Consultando los pedidos de la visita…') : orders ? `La visita tiene ${plural(orders, 'pedido', 'pedidos')}.` : 'La visita no tiene pedidos. Si el cliente pidió, crea el pedido antes de finalizarla.'}
                  </Text>
                ) : null}
                {(errors.status ?? []).map((message) => (
                  <Text key={message} style={styles.error}>
                    {message}
                  </Text>
                ))}
              </View>
            ) : null}

            {kind === 'start' ? null : (
              <>
                <InputField
                  icon="message-square"
                  label={kind === 'finish' ? 'Observación (opcional)' : 'Observación'}
                  required={kind === 'observation'}
                  value={observation}
                  onChangeText={(text) => {
                    setObservation(text)
                    setErrors((current) => ({ ...current, observation: undefined }))
                  }}
                  errors={errors.observation}
                  editable={!step}
                  autoCapitalize="sentences"
                  maxLength={1000}
                  multiline
                  placeholder="Escribe qué pasó en la visita"
                />
                <Text style={styles.counter}>{observation.length}/1000</Text>
              </>
            )}

            {alert && !current ? (
              <View style={styles.alert} accessibilityRole="alert">
                <Feather name="alert-circle" size={18} color={theme.dangerDark} />
                <Text style={styles.alertText}>{alert.message}</Text>
              </View>
            ) : null}
            {alert?.openSettings && !current ? <Button variant="light" icon="settings" title="Abrir ajustes" onPress={alert.openSettings} style={{ marginBottom: 12 }} /> : null}

            <View style={styles.buttons}>
              <Button title="Cerrar" variant="light" style={styles.cancel} onPress={close} disabled={step === 'saving'} />
              {current ? null : <Button title={config.button} icon={config.icon} variant="save" style={styles.submit} loading={!!step} disabled={missing} onPress={submit} />}
            </View>
            {step === 'locating' ? <Text style={[styles.text, { marginTop: 10, marginBottom: 4, textAlign: 'center' }]}>Obteniendo tu ubicación…</Text> : null}
          </FormScroll>
        </View>
      </FormScreen>
    </Modal>
  )
}

export default VisitSheet

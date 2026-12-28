import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import Button from '../../components/Button'
import { FieldLabel, InputField, SelectField } from '../../components/forms'
import { useToast } from '../../context/ToastContext'
import OrdersService from '../../services/orders.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { size } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import AlertBox from './AlertBox'
import Sheet from './Sheet'
import { plural, sizesOf, sum } from './order'

/**
 * Hoja de las acciones del pedido que piden un dato; es también su confirmación: aprobar el vendedor (con las que da por
 * agotadas), lo que decide cartera (con su observación) y despachar el autorizado con sus facturas.
 *
 * @param {'approve'|'managedApprove'|'managedPartial'|'managedAuthorize'|'managedSuspend'|'managedObservation'|'managedReject'|'managedCancel'|'dispatch'} kind
 * @param {Object} order
 * @param {Function} onDone - (pedido actualizado) => void
 * @param {Function} onRejected - () => void: el backend la rechazó y el pedido pudo haber cambiado
 * @param {Function} onClose
 */
const KINDS = {
  approve: {
    title: 'Aprobar pedido',
    text: 'El pedido pasa a cartera. Las referencias que ya no tengan unidades suficientes quedan agotadas.',
    button: 'Aprobar',
    icon: 'check',
    done: 'Pedido aprobado',
    pick: { statuses: ['Pendiente'], label: 'Marcar como agotadas (opcional)', field: 'sold_out' },
    send: (id, { picked }) => OrdersService.sellerApprove(id, picked.length ? { sold_out: picked } : {}),
  },
  managedApprove: {
    title: 'Aprobar pedido',
    text: 'Quedan aprobadas las referencias pendientes y, si el pedido estaba suspendido, rechazado o cancelado, las que quedaron así con él.',
    button: 'Aprobar',
    icon: 'check',
    done: 'Pedido aprobado por cartera',
    send: (id, { observation }) => OrdersService.managedApprove(id, { partial: false, ...observation }),
  },
  managedPartial: {
    title: 'Aprobar parcial',
    text: 'Solo queda aprobado el pedido: después apruebas, una a una, las referencias que sí van.',
    button: 'Aprobar parcial',
    icon: 'check',
    done: 'Pedido aprobado parcialmente',
    send: (id, { observation }) => OrdersService.managedApprove(id, { partial: true, ...observation }),
  },
  managedAuthorize: {
    title: 'Autorizar despacho',
    text: 'Quedan aprobadas las referencias pendientes y las que se cerraron con el pedido. Se despacha directo con sus facturas, sin pasar por el filtro.',
    button: 'Autorizar',
    icon: 'check-circle',
    done: 'Pedido autorizado',
    send: (id, { observation }) => OrdersService.managedAuthorize(id, { ...observation }),
  },
  managedSuspend: {
    title: 'Suspender pedido',
    text: 'Se suspenden las referencias pendientes, aprobadas y comprometidas. Lo comprometido se cancela en su orden de despacho.',
    button: 'Suspender',
    icon: 'pause-circle',
    done: 'Pedido suspendido',
    send: (id, { observation }) => OrdersService.managedSuspend(id, { ...observation }),
  },
  managedObservation: {
    title: 'Observación de cartera',
    text: 'Se cambia solo la observación de cartera del pedido.',
    button: 'Guardar',
    icon: 'save',
    done: 'Observación guardada',
    send: (id, { text }) => OrdersService.update(id, { observation_managed: text || null }),
  },
  managedReject: {
    title: 'Rechazar pedido',
    text: 'Se rechazan todas las referencias que no se han despachado. Lo comprometido se cancela en su orden de despacho.',
    button: 'Rechazar',
    icon: 'x-circle',
    danger: true,
    done: 'Pedido rechazado por cartera',
    send: (id, { observation }) => OrdersService.managedReject(id, { ...observation }),
  },
  managedCancel: {
    title: 'Cancelar pedido',
    text: 'Se cancelan todas las referencias que no se han despachado. Lo comprometido se cancela en su orden de despacho.',
    button: 'Cancelar pedido',
    icon: 'x-circle',
    danger: true,
    done: 'Pedido cancelado por cartera',
    send: (id, { observation }) => OrdersService.managedCancel(id, { ...observation }),
  },
  dispatch: {
    title: 'Despachar pedido',
    text: 'Las referencias marcadas quedan despachadas con estas facturas. No se puede deshacer.',
    button: 'Despachar',
    icon: 'truck',
    done: 'Pedido despachado',
    pick: { statuses: ['Aprobado'], label: 'Referencias que se despachan', field: 'details', all: true },
    send: (id, { picked, whole, invoices }) => OrdersService.dispatch(id, { ...(!whole && { details: picked }), invoices }),
  },
}

const SYSTEMS = [
  { value: 'siesa', label: 'Siesa' },
  { value: 'tns', label: 'Visual TNS' },
]
const NONE = []

const makeStyles = (t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: size.input, borderTopWidth: 1, borderTopColor: t.border, paddingVertical: 8 },
  code: { flex: 1, fontFamily: font.montserratSemi, fontSize: 15, color: t.textEmphasis },
  units: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  picks: { marginBottom: 16 },
  link: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.navyText, paddingVertical: 6 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
  invoice: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  remove: { width: size.touch, height: size.input, marginTop: 26, alignItems: 'center', justifyContent: 'center' },
})

const OrderSheet = ({ kind, order, onDone, onRejected, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const config = KINDS[kind]
  const { pick } = config
  const options = pick ? order.details.filter((detail) => pick.statuses.includes(detail.status)) : NONE
  const [picked, setPicked] = useState(() => (pick?.all ? options.map((detail) => detail.id) : []))
  const [observation, setObservation] = useState(order.observation_managed ?? '')
  const [invoices, setInvoices] = useState([{ system: 'siesa', number: '' }])
  const [errors, setErrors] = useState({})
  const [alert, setAlert] = useState(null)
  const [saving, setSaving] = useState(false)
  const observes = kind.startsWith('managed')
  const whole = picked.length === options.length

  const toggle = (id) => setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))

  const setInvoice = (index, patch) => {
    setInvoices((current) => current.map((invoice, position) => (position === index ? { ...invoice, ...patch } : invoice)))
    setErrors({})
  }

  const close = () => {
    if (!saving) onClose()
  }

  const submit = async () => {
    setSaving(true)
    setErrors({})
    setAlert(null)
    try {
      const response = await config.send(order.id, {
        picked,
        whole,
        text: observation.trim(),
        observation: observation.trim() ? { observation_managed: observation.trim() } : {},
        invoices: invoices.map(({ system, number }) => ({ system, number: number.trim() })),
      })
      toast.success(config.done)
      onDone(response.data?.order)
    } catch (error) {
      setSaving(false)
      const found = error?.errors ?? {}
      setErrors(found)
      const hidden = Object.keys(found).find((key) => key !== 'observation_managed' && key !== pick?.field && !/^invoices\.\d+\.(system|number)$/.test(key))
      if (Object.keys(found).length && !hidden) return
      setAlert(hidden ? found[hidden][0] : error?.error?.timeout ? 'El servidor tardó en responder. Revisa el estado del pedido antes de intentarlo otra vez.' : errorReason(error))
      onRejected()
    }
  }

  const missing = kind === 'dispatch' && (!picked.length || invoices.some((invoice) => !invoice.number.trim()))
  const unchanged = kind === 'managedObservation' && observation.trim() === (order.observation_managed ?? '').trim()

  return (
    <Sheet
      title={config.title}
      text={`${order.consecutive}. ${config.text}`}
      onClose={close}
      buttons={
        <>
          <Button title="Cerrar" variant="light" style={{ flex: 1 }} onPress={close} disabled={saving} />
          <Button title={config.button} icon={config.icon} variant={config.danger ? 'danger' : 'save'} style={{ flex: 2 }} loading={saving} disabled={missing || unchanged} onPress={submit} />
        </>
      }
    >
      {kind === 'dispatch' ? (
        <View style={{ marginBottom: 16 }}>
          {invoices.map((invoice, index) => (
            <View key={index} style={styles.invoice}>
              <View style={{ width: 126 }}>
                <SelectField label="Sistema" options={SYSTEMS} value={invoice.system} onChange={(system) => setInvoice(index, { system })} errors={errors[`invoices.${index}.system`]} />
              </View>
              <View style={{ flex: 1 }}>
                <InputField label="Factura" required upper value={invoice.number} onChangeText={(number) => setInvoice(index, { number })} errors={errors[`invoices.${index}.number`]} placeholder="FBE10" maxLength={20} autoCorrect={false} editable={!saving} />
              </View>
              {invoices.length > 1 ? (
                <Pressable style={styles.remove} onPress={() => setInvoices((current) => current.filter((_, position) => position !== index))} disabled={saving} accessibilityRole="button" accessibilityLabel={`Quitar la factura ${index + 1}`}>
                  <Feather name="trash-2" size={18} color={theme.danger} />
                </Pressable>
              ) : null}
            </View>
          ))}
          <Button variant="light" size="sm" icon="plus" title="Agregar otra factura" onPress={() => setInvoices((current) => [...current, { system: current[current.length - 1].system, number: '' }])} disabled={saving} />
        </View>
      ) : null}

      {options.length ? (
        <View style={styles.picks}>
          <FieldLabel
            icon="tag"
            label={pick.label}
            aside={
              pick.all && options.length > 1 ? (
                <Pressable onPress={() => setPicked(whole ? [] : options.map((detail) => detail.id))} hitSlop={8} accessibilityRole="button">
                  <Text style={styles.link}>{whole ? 'Quitar todas' : 'Marcar todas'}</Text>
                </Pressable>
              ) : null
            }
          />
          {options.map((detail) => {
            const on = picked.includes(detail.id)
            return (
              <Pressable key={detail.id} style={styles.row} onPress={() => toggle(detail.id)} disabled={saving} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Feather name={on ? 'check-square' : 'square'} size={22} color={on ? theme.blue : theme.gray500} />
                <Text style={styles.code}>{detail.product?.code}</Text>
                <Text style={styles.units}>{plural(sum(sizesOf(detail).quantities), 'unidad', 'unidades')}</Text>
              </Pressable>
            )
          })}
          {(errors[pick.field] ?? NONE).map((message) => (
            <Text key={message} style={styles.error}>
              {message}
            </Text>
          ))}
        </View>
      ) : null}

      {observes ? (
        <InputField
          icon="message-square"
          label="Observación de cartera (opcional)"
          value={observation}
          onChangeText={setObservation}
          errors={errors.observation_managed}
          editable={!saving}
          autoCapitalize="sentences"
          maxLength={1000}
          multiline
        />
      ) : null}

      <AlertBox message={alert} />
    </Sheet>
  )
}

export default OrderSheet

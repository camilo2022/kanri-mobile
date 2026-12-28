import { useState } from 'react'
import { Text, View } from 'react-native'
import Button from '../../components/Button'
import FilterChips from '../../components/FilterChips'
import { FieldLabel, InputField, SelectField } from '../../components/forms'
import { useToast } from '../../context/ToastContext'
import useOptions from '../../hooks/useOptions'
import DispatchOrdersService from '../../services/dispatchOrders.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'
import Sheet from './Sheet'
import { SYSTEMS, invoiceNumber, invoicesOf } from './dispatch'

/**
 * Facturas (sistema y número), transportadora y guía de una orden Facturando. Reemplazan lo registrado antes; el backend
 * verifica cada factura en su sistema.
 *
 * @param {Object} order
 * @param {Function} onDone - (orden actualizada) => void
 * @param {Function} onClose
 */
const INVOICE_SYSTEMS = SYSTEMS.filter((system) => system.value !== 'kanri')
const CARRIERS = { url: '/carriers/all', params: { with_trashed: false, column: 'name', dir: 'asc' }, listKey: 'carriers' }
const EMPTY = { system: 'siesa', number: '' }

const makeStyles = (t) => ({
  invoice: { borderWidth: 1, borderColor: t.border, borderRadius: radius.card, padding: 12, marginBottom: 12, gap: 10 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger },
})

const InvoicesSheet = ({ order, onDone, onClose }) => {
  const styles = useStyles(makeStyles)
  const toast = useToast()
  const { options: carriers } = useOptions(CARRIERS)
  const [invoices, setInvoices] = useState(() => {
    const saved = invoicesOf(order).map((invoice) => ({ system: invoice.system, number: invoiceNumber(invoice) }))
    return saved.length ? saved : [EMPTY]
  })
  const [carrierId, setCarrierId] = useState(order.carrier_id)
  const [guide, setGuide] = useState(order.guide ?? '')
  const [errors, setErrors] = useState({})
  const [alert, setAlert] = useState(null)
  const [saving, setSaving] = useState(false)

  const edit = (next) => {
    setInvoices(next)
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith('invoices'))))
  }
  const change = (index, patch) => edit(invoices.map((invoice, position) => (position === index ? { ...invoice, ...patch } : invoice)))

  const save = async () => {
    setSaving(true)
    setErrors({})
    setAlert(null)
    try {
      const response = await DispatchOrdersService.update(order.id, { invoices: invoices.map((invoice) => ({ ...invoice, number: invoice.number.trim() })), carrier_id: carrierId, guide: guide.trim() })
      toast.success('Facturas registradas')
      onDone(response.data?.dispatch_order)
    } catch (error) {
      setSaving(false)
      setErrors(error?.errors ?? {})
      const shown = (key) => key === 'carrier_id' || key === 'guide' || /^invoices\.\d+\.(number|system)$/.test(key)
      const hidden = Object.entries(error?.errors ?? {}).find(([key]) => !shown(key))
      if (hidden || !error?.errors) setAlert(hidden ? [].concat(hidden[1])[0] : errorReason(error, 'No se pudieron registrar las facturas'))
    }
  }

  const missing = invoices.some((invoice) => !invoice.number.trim()) || !carrierId || !guide.trim()

  return (
    <Sheet
      title="Registrar facturas"
      text={`${order.consecutive}. Con facturas registradas la orden y sus referencias ya no se pueden cambiar ni cancelar.`}
      alert={alert}
      busy={saving}
      onClose={onClose}
      action={{ title: 'Guardar', icon: 'save', onPress: save, disabled: missing }}
    >
      {invoices.map((invoice, index) => (
        <View key={index} style={styles.invoice}>
          <FieldLabel icon="database" label={`Sistema de la factura ${index + 1}`} required />
          <FilterChips options={INVOICE_SYSTEMS} value={invoice.system} onChange={(system) => change(index, { system })} />
          {(errors[`invoices.${index}.system`] ?? []).map((message) => (
            <Text key={message} style={styles.error}>
              {message}
            </Text>
          ))}
          <InputField icon="file-text" label="Número" required upper value={invoice.number} onChangeText={(number) => change(index, { number })} errors={errors[`invoices.${index}.number`]} placeholder="Ej: FBE10" autoCorrect={false} maxLength={20} />
          {invoices.length > 1 ? <Button variant="outline-danger" size="sm" icon="trash-2" title="Quitar factura" onPress={() => edit(invoices.filter((_, position) => position !== index))} /> : null}
        </View>
      ))}
      <Button variant="light" size="sm" icon="plus" title="Agregar otra factura" onPress={() => edit([...invoices, { ...EMPTY, system: invoices[invoices.length - 1].system }])} style={{ marginBottom: 16 }} />
      <SelectField
        icon="truck"
        label="Transportadora"
        required
        options={carriers}
        value={carrierId}
        onChange={(id) => {
          setCarrierId(id)
          setErrors((current) => ({ ...current, carrier_id: undefined }))
        }}
        errors={errors.carrier_id}
        placeholder="Seleccione una transportadora"
      />
      <InputField
        icon="hash"
        label="Guía"
        required
        upper
        value={guide}
        onChangeText={(text) => {
          setGuide(text)
          setErrors((current) => ({ ...current, guide: undefined }))
        }}
        errors={errors.guide}
        placeholder="Número de guía"
        autoCorrect={false}
        maxLength={50}
      />
    </Sheet>
  )
}

export default InvoicesSheet

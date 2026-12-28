import { PhoneFields } from '../people/LocationFields'
import { FieldHint } from '../../components/crud/RecordForm'

/** "+57 3001234567" de una razón social o sucursal ('' si no tiene teléfono). */
export const phoneLabel = ({ phone, phone_country }) => (phone ? [phone_country?.phone_code && `+${phone_country.phone_code}`, phone].filter(Boolean).join(' ') : '')

/** Teléfono opcional: sin número, el teléfono y su indicativo viajan en null. */
export const optionalPhone = ({ phone, phone_country_id }) => (phone ? { phone, phone_country_id } : { phone: null, phone_country_id: null })

/** Al cambiar el indicativo el backend pide también el número. */
export const withPhone = (payload, body) => ('phone_country_id' in payload ? { ...payload, phone: body.phone } : payload)

/**
 * Teléfono con indicativo. Sin permiso para listar países solo queda el indicativo que ya tiene el registro.
 *
 * @param {Array} countries - Opciones de países ([] si no se pueden listar)
 * @param {Object} [current] - País del teléfono que ya tiene el registro
 * @param {boolean} [required] - El teléfono es obligatorio
 */
export const ContactPhoneFields = ({ form, canList, countries, current, required }) => {
  const saved = current ? [{ value: current.id, label: current.name, item: current }] : []
  return (
    <>
      {!canList ? <FieldHint>Necesitas el permiso de listar países para {current ? 'cambiar' : 'elegir'} el indicativo.</FieldHint> : null}
      <PhoneFields values={form.values} onChange={form.set} errorsOf={form.errorsOf} countries={countries.length ? countries : saved} required={required} />
    </>
  )
}

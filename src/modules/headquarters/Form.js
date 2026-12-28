import { useAuth } from '../../context/AuthContext'
import FormGate from '../../components/FormGate'
import InfoLine from '../../components/InfoLine'
import RecordForm, { FieldHint, FormSection } from '../../components/crud/RecordForm'
import { InputField } from '../../components/forms'
import useOptions from '../../hooks/useOptions'
import useRecordForm from '../../hooks/useRecordForm'
import HeadquartersService from '../../services/headquarters.service'
import { LOCATION_LISTS, canAny } from '../../utils/listPermissions'
import { ContactPhoneFields, optionalPhone, withPhone } from '../customers/contact'
import { COUNTRIES, EMPTY_LOCATION, LocationFields, locationChange, locationFromPerson, locationPayload } from '../people/LocationFields'
import { SYNC_ERRORS, SyncFields, syncBody, syncValues } from '../warehouses/syncs'

/**
 * Crear o editar una sede (headquarters/Form.js de la web). La ubicación viaja como el último nivel elegido
 * (`location_type` y `location_id`, siempre juntos) y debe estar en el país de la empresa.
 *
 * @param {{ id, name, country_id }} enterprise - Empresa desde la que se abrió: la sede es de ella
 * @param {string|number} [id] - Sede a editar; sin él, crea
 */
const FIELDS = ['code', 'name', 'location_type', 'location_id', 'address', 'neighborhood', 'phone_country_id', 'phone', 'settings', ...SYNC_ERRORS]

const placeName = ({ location, location_type }) =>
  (location_type === 'city' ? [location?.name, location?.department?.name, location?.department?.country?.name] : [location?.name, location?.country?.name]).filter(Boolean).join(', ')

// Un nivel que cambia siempre viaja con su tipo
const complete = (payload, body) => ({
  ...withPhone(payload, body),
  ...(('location_id' in payload || 'location_type' in payload) && { location_type: body.location_type, location_id: body.location_id }),
})

const HeadquarterFormContent = ({ enterprise, id }) => {
  const editing = id !== undefined
  const { can } = useAuth()
  const canCountries = canAny(can, LOCATION_LISTS)
  const { options: countries } = useOptions(canCountries ? COUNTRIES : null)
  // La sede va en el país de su empresa: se propone al crear
  const country = canCountries && enterprise.country_id ? Number(enterprise.country_id) : null
  const form = useRecordForm({
    action: editing ? 'Editar Sede' : 'Crear Sede',
    message: 'Se guardará la información de la sede en el sistema.',
    initial: { enterprise_id: Number(enterprise.id), code: '', name: '', address: '', ...EMPTY_LOCATION, country_id: country, phone_country_id: country, ...syncValues() },
    find: editing ? () => HeadquartersService.find(id) : undefined,
    itemKey: 'headquarter',
    toValues: (headquarter) => ({
      enterprise_id: headquarter.enterprise?.id ?? null,
      code: headquarter.code ?? '',
      name: headquarter.name ?? '',
      address: headquarter.address ?? '',
      ...locationFromPerson(headquarter),
      ...syncValues(headquarter.settings),
    }),
    toBody: (values, headquarter) => {
      const { country_id, department_id, city_id } = values
      return {
        enterprise_id: values.enterprise_id,
        code: values.code.trim(),
        name: values.name.trim(),
        ...locationPayload({ country_id, department_id, city_id }),
        address: values.address.trim(),
        neighborhood: values.neighborhood.trim(),
        ...optionalPhone(values),
        settings: { ...(headquarter?.settings ?? {}), syncs: syncBody(values) },
      }
    },
    complete,
    submit: (body) => (editing ? HeadquartersService.update(id, body) : HeadquartersService.store(body)),
    fields: FIELDS.filter((field) => canCountries || !['location_type', 'location_id'].includes(field)),
  })
  const { values, record } = form

  const changeLocation = (key, value) => {
    const { patch, clear } = locationChange(key, value)
    // El indicativo solo sigue al país mientras no haya un teléfono escrito
    if (key === 'country_id' && values.phone) delete patch.phone_country_id
    form.patch(patch, clear)
  }

  return (
    <RecordForm form={form} parentLabel={`Empresa: ${enterprise.name ?? `#${enterprise.id}`}`}>
      <FormSection title="Identificación">
        <InputField icon="hash" label="Código" required upper value={values.code} onChangeText={(text) => form.set('code', text)} errors={form.errorsOf('code')} maxLength={5} autoCorrect={false} placeholder="Máximo 5 caracteres" />
        <InputField icon="type" label="Nombre" required upper value={values.name} onChangeText={(text) => form.set('name', text)} errors={form.errorsOf('name')} maxLength={100} placeholder="Nombre" />
      </FormSection>

      <FormSection title="Ubicación y contacto">
        {canCountries ? (
          <LocationFields values={values} onChange={changeLocation} errorsOf={form.errorsOf} countries={countries} neighborhoodRequired />
        ) : (
          <>
            <InfoLine first icon="globe" label="Ubicación" value={record ? placeName(record) : null} />
            <FieldHint>Necesitas el permiso de listar países para {editing ? 'cambiarla' : 'elegirla'}.</FieldHint>
            <InputField icon="map-pin" label="Barrio" required upper value={values.neighborhood} onChangeText={(text) => form.set('neighborhood', text)} errors={form.errorsOf('neighborhood')} maxLength={100} placeholder="Barrio" />
          </>
        )}
        <InputField icon="map-pin" label="Dirección" required upper value={values.address} onChangeText={(text) => form.set('address', text)} errors={form.errorsOf('address')} maxLength={255} placeholder="Dirección" />
        <ContactPhoneFields form={form} canList={canCountries} countries={countries} current={record?.phone_country} required={false} />
      </FormSection>

      <FormSection title="Otros sistemas">
        <SyncFields form={form} />
      </FormSection>
    </RecordForm>
  )
}

const HeadquarterForm = (props) => (
  <FormGate>
    <HeadquarterFormContent {...props} />
  </FormGate>
)

export default HeadquarterForm

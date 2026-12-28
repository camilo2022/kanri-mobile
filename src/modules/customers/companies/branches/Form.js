import { Platform } from 'react-native'
import { useAuth } from '../../../../context/AuthContext'
import FormGate from '../../../../components/FormGate'
import InfoLine from '../../../../components/InfoLine'
import SearchSelectField from '../../../../components/SearchSelectField'
import RecordForm, { FieldHint, FormSection } from '../../../../components/crud/RecordForm'
import { InputField, SwitchField } from '../../../../components/forms'
import MapPointPicker from '../../../../components/map/MapPointPicker'
import useOptions from '../../../../hooks/useOptions'
import useRecordForm from '../../../../hooks/useRecordForm'
import BranchesService from '../../../../services/branches.service'
import CompaniesService from '../../../../services/companies.service'
import { LOCATION_LISTS, canAny } from '../../../../utils/listPermissions'
import { COUNTRIES, EMPTY_LOCATION, LocationFields, locationChange, locationFromPerson, locationPayload } from '../../../people/LocationFields'
import { ContactPhoneFields, withPhone } from '../../contact'

/**
 * Crear o editar una sucursal (branches/Form.js de la web). La ubicación (location_type y location_id) y las coordenadas
 * (latitude y longitude) viajan siempre en pareja. La ubicación y el teléfono son los mismos campos de la persona.
 *
 * @param {{ id, name }} [company] - Razón social; sin ella se elige
 * @param {string|number} [id] - Sucursal a editar; sin él, crea
 */
const FIELDS = [
  'company_id',
  'code',
  'name',
  'location_type',
  'location_id',
  'address',
  'neighborhood',
  'latitude',
  'longitude',
  'has_impulse',
  'has_display',
  'phone_country_id',
  'phone',
  'email',
]
// El teclado numérico de iPhone no trae el signo menos
const COORDINATE_KEYBOARD = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'

const text = (value) => (value === undefined || value === null ? '' : String(value))
const digits = (value) => value.replace(/\D/g, '')
const LOCATION = ['location_type', 'location_id']
const coordinate = (value) => value.replace(',', '.').replace(/[^0-9.-]/g, '')
// Las dos coordenadas juntas, como las copia Google Maps: «7.8939, -72.5078»; cada una va a su campo
const PAIR = /^\s*(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)\s*$/
const coordinates = (value, key) => {
  const pair = value.match(PAIR)
  return pair ? { latitude: pair[1], longitude: pair[2] } : { [key]: coordinate(value) }
}
const padCode = (code) => (code ? code.padStart(3, '0') : code)
const toNumber = (value) => (value === '' ? null : Number.isFinite(Number(value)) ? Number(value) : value)

const toOption = (company) => ({ value: company.id, label: [company.name, company.document && `(${company.document})`].filter(Boolean).join(' ') })

const searchCompanies = (search) =>
  CompaniesService.all({ search, per_page: 20, page: 1, with_trashed: false, column: 'name', dir: 'asc' }).then((response) => (response.data?.companies ?? []).map(toOption))

const toValues = (branch) => ({
  company_id: branch.company?.id ?? null,
  code: text(branch.code),
  name: branch.name ?? '',
  address: branch.address ?? '',
  latitude: text(branch.latitude),
  longitude: text(branch.longitude),
  has_impulse: !!branch.has_impulse,
  has_display: !!branch.has_display,
  email: branch.email ?? '',
  ...locationFromPerson(branch),
  phone_country_id: branch.phone_country?.id ?? null,
})

const toBody = (values) => ({
  // Quita país, departamento y ciudad y deja location_type y location_id; el resto pasa igual
  ...locationPayload(values),
  code: padCode(values.code),
  name: values.name.trim(),
  address: values.address.trim(),
  neighborhood: values.neighborhood.trim() || null,
  latitude: toNumber(values.latitude),
  longitude: toNumber(values.longitude),
  email: values.email.trim() || null,
})

// Lo que viaja en pareja: ubicación, coordenadas e indicativo con su teléfono
const complete = (payload, body) => {
  const next = withPhone(payload, body)
  if ('location_type' in next || 'location_id' in next) Object.assign(next, { location_type: body.location_type, location_id: body.location_id })
  if ('latitude' in next || 'longitude' in next) Object.assign(next, { latitude: body.latitude, longitude: body.longitude })
  return next
}

const locationNames = (branch) => {
  const { location } = branch ?? {}
  return [location?.name, location?.department?.name, location?.country?.name ?? location?.department?.country?.name].filter(Boolean).join(', ')
}

const BranchFormContent = ({ company, id }) => {
  const editing = id !== undefined
  const { can } = useAuth()
  const canCompanies = can('companies.all')
  const canLocations = canAny(can, LOCATION_LISTS)
  const { options: countries } = useOptions(canLocations ? COUNTRIES : null)
  const form = useRecordForm({
    action: editing ? 'Editar Sucursal' : 'Crear Sucursal',
    message: 'Se guardará la información de la sucursal en el sistema.',
    initial: { ...toValues({}), ...EMPTY_LOCATION, company_id: company ? Number(company.id) : null },
    find: editing ? () => BranchesService.find(id) : undefined,
    itemKey: 'branch',
    toValues,
    toBody,
    complete,
    submit: (body) => (editing ? BranchesService.update(id, body) : BranchesService.store(body)),
    // Lo que no tiene campo en pantalla se dice en el aviso
    fields: FIELDS.filter((field) => !(company && field === 'company_id') && !(!canLocations && LOCATION.includes(field))),
  })
  const { values, record } = form

  // Un nivel de la ubicación limpia los de abajo; el país pone el indicativo solo si aún no hay teléfono (como la web)
  const changeLocation = (key, value) => {
    const { patch, clear } = locationChange(key, value)
    if (key === 'country_id' && values.phone) delete patch.phone_country_id
    form.patch(patch, clear)
  }
  // Sin ubicación el backend marca el tipo y el id: basta un mensaje
  const locationErrors = (key) => (key === 'location_type' && form.errorsOf('location_id').length ? [] : form.errorsOf(key))

  return (
    <RecordForm form={form} parentLabel={company ? `Razón social: ${company.name ?? `#${company.id}`}` : undefined}>
      <FormSection title="Sucursal">
        {company ? null : (
          <>
            <SearchSelectField
              icon="briefcase"
              label="Razón social"
              required
              value={values.company_id}
              current={record?.company ? toOption(record.company) : null}
              search={searchCompanies}
              onChange={(next) => form.patch({ company_id: next }, ['code'])}
              errors={form.errorsOf('company_id')}
              placeholder="Seleccione una razón social"
              disabled={!canCompanies}
            />
            {canCompanies ? null : <FieldHint>Necesitas el permiso de listar razones sociales para elegirla.</FieldHint>}
          </>
        )}
        <InputField
          icon="hash"
          label="Número de la sucursal"
          required
          value={values.code}
          onChangeText={(value) => form.set('code', digits(value))}
          onBlur={() => {
            if (values.code && values.code !== padCode(values.code)) form.set('code', padCode(values.code))
          }}
          errors={form.errorsOf('code')}
          keyboardType="number-pad"
          maxLength={3}
          placeholder="001"
        />
        <FieldHint>De 001 a 100.</FieldHint>
        <InputField icon="type" label="Nombre" required upper value={values.name} onChangeText={(value) => form.set('name', value)} errors={form.errorsOf('name')} maxLength={150} placeholder="Nombre" />
        <SwitchField icon="volume-2" label="¿Tiene impulso?" value={values.has_impulse} onValueChange={(next) => form.set('has_impulse', next)} errors={form.errorsOf('has_impulse')} />
        <SwitchField icon="layout" label="¿Tiene exhibición?" value={values.has_display} onValueChange={(next) => form.set('has_display', next)} errors={form.errorsOf('has_display')} />
      </FormSection>

      <FormSection title="Ubicación">
        {canLocations ? (
          <LocationFields values={values} onChange={changeLocation} errorsOf={locationErrors} countries={countries} />
        ) : (
          <>
            <InfoLine first icon="map" label="Ubicación" value={locationNames(record)} />
            <FieldHint>{`\nNecesitas el permiso de listar países para ${editing ? 'cambiar' : 'elegir'} la ubicación.`}</FieldHint>
            <InputField icon="map-pin" label="Barrio" upper value={values.neighborhood} onChangeText={(value) => form.set('neighborhood', value)} errors={form.errorsOf('neighborhood')} maxLength={100} placeholder="Barrio (opcional)" />
          </>
        )}
        <InputField icon="map-pin" label="Dirección" required upper value={values.address} onChangeText={(value) => form.set('address', value)} errors={form.errorsOf('address')} maxLength={255} placeholder="Dirección" />
        <MapPointPicker latitude={values.latitude} longitude={values.longitude} onChange={(point) => form.patch(point)} />
        <InputField
          icon="navigation"
          label="Latitud"
          value={values.latitude}
          onChangeText={(value) => form.patch(coordinates(value, 'latitude'), ['longitude'])}
          errors={form.errorsOf('latitude')}
          keyboardType={COORDINATE_KEYBOARD}
          maxLength={50}
          placeholder="7.8939"
        />
        <FieldHint>Opcional. Se escribe junto con la longitud.</FieldHint>
        <InputField
          icon="navigation"
          label="Longitud"
          value={values.longitude}
          onChangeText={(value) => form.patch(coordinates(value, 'longitude'), ['latitude'])}
          errors={form.errorsOf('longitude')}
          keyboardType={COORDINATE_KEYBOARD}
          maxLength={50}
          placeholder="-72.5078"
        />
        <FieldHint>Opcional. En Colombia es negativa.</FieldHint>
      </FormSection>

      <FormSection title="Contacto">
        <ContactPhoneFields form={form} canList={canLocations} countries={countries} current={record?.phone_country} />
        <InputField icon="mail" label="Correo" value={values.email} onChangeText={(value) => form.set('email', value)} errors={form.errorsOf('email')} maxLength={255} keyboardType="email-address" autoCorrect={false} placeholder="Correo (opcional)" />
      </FormSection>
    </RecordForm>
  )
}

const BranchForm = (props) => (
  <FormGate>
    <BranchFormContent {...props} />
  </FormGate>
)

export default BranchForm

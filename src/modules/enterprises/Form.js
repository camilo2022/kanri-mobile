import { useMemo } from 'react'
import { useAuth } from '../../context/AuthContext'
import FormGate from '../../components/FormGate'
import ImagePickerField from '../../components/ImagePickerField'
import SearchSelectField from '../../components/SearchSelectField'
import RecordForm, { FieldHint, FormSection } from '../../components/crud/RecordForm'
import { InputField, SelectField } from '../../components/forms'
import useOptions from '../../hooks/useOptions'
import useRecordForm from '../../hooks/useRecordForm'
import EnterprisesService from '../../services/enterprises.service'
import PeopleService from '../../services/people.service'
import { LOCATION_LISTS, PERSON_TYPE_LISTS, canAny } from '../../utils/listPermissions'
import { personName } from '../../utils/personName'
import { ContactPhoneFields, optionalPhone, withPhone } from '../customers/contact'
import { COUNTRIES } from '../people/LocationFields'
import { fileUrl } from '../trademarks/fileUrl'

/**
 * Crear o editar una empresa (enterprises/Form.js de la web). Los tipos de documento salen agrupados por tipo de persona
 * y solo los que tienen reglas de validación (el backend rechaza los demás).
 *
 * @param {string|number} [id] - Empresa a editar; sin él, crea
 */
const FIELDS = ['logo', 'document_type_id', 'document', 'name', 'trade_name', 'legal_representative_id', 'country_id', 'address', 'neighborhood', 'phone_country_id', 'phone', 'email']
const PERSON_TYPES = { url: '/typification/person_types/all', listKey: 'person_types', label: 'name' }
// Personas (PeopleAllRequest)
const PEOPLE_LISTS = ['people.all', 'employees.store', 'employees.update']
// Un logo nuevo se guarda como "Archivos multimedia" / "Imagen", igual que la web: no hay un subtipo propio para logos
const LOGO_TYPE = 2
const LOGO_SUBTYPE = 12

const activeRules = (documentType) => (documentType?.settings?.validations ?? []).filter((rule) => !rule.deleted_at && rule.regex)

const personOption = (person) => ({ value: person.id, label: `${personName(person)} (${person.document})` })

const searchPeople = (search) =>
  PeopleService.all({ search, per_page: 20, page: 1, with_trashed: false, column: 'names', dir: 'asc' }).then((response) => (response.data?.people ?? []).map(personOption))

const EnterpriseFormContent = ({ id }) => {
  const editing = id !== undefined
  const { can } = useAuth()
  const canTypes = canAny(can, PERSON_TYPE_LISTS)
  const canCountries = canAny(can, LOCATION_LISTS)
  const canPeople = canAny(can, PEOPLE_LISTS)
  const { options: personTypes } = useOptions(canTypes ? PERSON_TYPES : null)
  const { options: countries } = useOptions(canCountries ? COUNTRIES : null)
  const form = useRecordForm({
    action: editing ? 'Editar Empresa' : 'Crear Empresa',
    message: 'Se guardará la información de la empresa en el sistema.',
    initial: {
      logo: null,
      document_type_id: null,
      document: '',
      name: '',
      trade_name: '',
      legal_representative_id: null,
      country_id: null,
      address: '',
      neighborhood: '',
      phone_country_id: null,
      phone: '',
      email: '',
    },
    find: editing ? () => EnterprisesService.find(id) : undefined,
    itemKey: 'enterprise',
    toValues: (enterprise) => ({
      logo: null,
      document_type_id: enterprise.document_type?.id ?? null,
      document: String(enterprise.document ?? ''),
      name: enterprise.name ?? '',
      trade_name: enterprise.trade_name ?? '',
      legal_representative_id: enterprise.legal_representative?.id ?? null,
      country_id: enterprise.country?.id ?? null,
      address: enterprise.address ?? '',
      neighborhood: enterprise.neighborhood ?? '',
      phone_country_id: enterprise.phone_country?.id ?? null,
      phone: String(enterprise.phone ?? ''),
      email: enterprise.email ?? '',
    }),
    toBody: ({ logo, ...values }, enterprise) => ({
      ...Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])),
      email: values.email.trim() || null,
      ...optionalPhone(values),
      ...(logo && {
        logo,
        logo_type_id: enterprise?.logo?.file_type_id ?? LOGO_TYPE,
        logo_subtype_id: enterprise?.logo?.file_subtype_id ?? LOGO_SUBTYPE,
      }),
    }),
    complete: withPhone,
    submit: (body) => (editing ? EnterprisesService.update(id, body) : EnterprisesService.store(body)),
    fields: FIELDS,
  })
  const { values, record } = form

  // El tipo de documento que ya tiene la empresa no se pierde aunque esté inactivo o no se pueda listar
  const current = record?.document_type
  const documentTypes = useMemo(() => {
    const seen = new Set()
    const options = personTypes.flatMap((personType) =>
      (personType.item.document_types ?? [])
        .filter((type) => activeRules(type).length && !seen.has(type.id) && seen.add(type.id))
        .map((type) => ({ value: type.id, label: type.name, summary: `${type.name} (${personType.label})`, groups: [personType.label], item: type })),
    )
    return current && !seen.has(current.id) ? [...options, { value: current.id, label: current.name, groups: ['Actual'], item: current }] : options
  }, [personTypes, current])
  const rules = activeRules(documentTypes.find((option) => String(option.value) === String(values.document_type_id))?.item)
    .map((rule) => rule.message)
    .filter(Boolean)
  const savedCountry = record?.country ? [{ value: record.country.id, label: record.country.name }] : []

  // Mientras no haya teléfono escrito, el indicativo sigue al país
  const changeCountry = (next) => form.patch({ country_id: next, ...(!values.phone && { phone_country_id: next }) })

  return (
    <RecordForm form={form}>
      <FormSection title="Identificación">
        <ImagePickerField shape="circle" label="Logo" uri={values.logo?.uri ?? fileUrl(record?.logo?.path)} errors={form.errorsOf('logo')} onChange={({ file }) => form.set('logo', file)} />
        <InputField icon="briefcase" label="Nombre de la empresa" required upper value={values.name} onChangeText={(text) => form.set('name', text)} errors={form.errorsOf('name')} maxLength={150} placeholder="Nombre" />
        <InputField icon="tag" label="Nombre comercial" upper value={values.trade_name} onChangeText={(text) => form.set('trade_name', text)} errors={form.errorsOf('trade_name')} maxLength={150} placeholder="Nombre comercial (opcional)" />
        <SelectField
          icon="credit-card"
          label="Tipo de documento"
          required
          options={documentTypes}
          value={values.document_type_id}
          onChange={(next) => form.patch({ document_type_id: next }, ['document'])}
          errors={form.errorsOf('document_type_id')}
          placeholder="Seleccione un tipo de documento"
          disabled={!canTypes}
        />
        {canTypes ? null : <FieldHint>Necesitas el permiso de listar tipos de persona para elegirlo.</FieldHint>}
        <InputField icon="hash" label="Número de documento" required upper value={values.document} onChangeText={(text) => form.set('document', text)} errors={form.errorsOf('document')} maxLength={30} autoCorrect={false} placeholder="Número de documento" />
        {rules.length ? <FieldHint>{`Debe cumplir alguna regla: ${rules.join(' · ')}`}</FieldHint> : null}
        <SearchSelectField
          icon="user"
          label="Representante legal"
          required
          value={values.legal_representative_id}
          current={record?.legal_representative ? personOption(record.legal_representative) : null}
          search={searchPeople}
          onChange={(next) => form.set('legal_representative_id', next)}
          errors={form.errorsOf('legal_representative_id')}
          placeholder="Busca por nombre o documento"
          disabled={!canPeople}
        />
        {canPeople ? null : <FieldHint>Necesitas el permiso de listar personas para elegirlo.</FieldHint>}
      </FormSection>

      <FormSection title="Ubicación y contacto">
        <SelectField
          icon="globe"
          label="País"
          required
          options={countries.length ? countries : savedCountry}
          value={values.country_id}
          onChange={changeCountry}
          errors={form.errorsOf('country_id')}
          placeholder="Seleccione un país"
          disabled={!canCountries}
        />
        {canCountries ? null : <FieldHint>Necesitas el permiso de listar países para elegirlo.</FieldHint>}
        <InputField icon="map-pin" label="Dirección" required upper value={values.address} onChangeText={(text) => form.set('address', text)} errors={form.errorsOf('address')} maxLength={255} placeholder="Dirección" />
        <InputField icon="map" label="Barrio" required upper value={values.neighborhood} onChangeText={(text) => form.set('neighborhood', text)} errors={form.errorsOf('neighborhood')} maxLength={100} placeholder="Barrio" />
        <ContactPhoneFields form={form} canList={canCountries} countries={countries} current={record?.phone_country} required={false} />
        <InputField icon="mail" label="Correo" value={values.email} onChangeText={(text) => form.set('email', text)} errors={form.errorsOf('email')} maxLength={255} keyboardType="email-address" autoCorrect={false} placeholder="Correo (opcional)" />
      </FormSection>
    </RecordForm>
  )
}

const EnterpriseForm = (props) => (
  <FormGate>
    <EnterpriseFormContent {...props} />
  </FormGate>
)

export default EnterpriseForm

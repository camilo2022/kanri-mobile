import { useMemo } from 'react'
import { useAuth } from '../../../context/AuthContext'
import FormGate from '../../../components/FormGate'
import RecordForm, { FieldHint, FormSection } from '../../../components/crud/RecordForm'
import { InputField, SelectField } from '../../../components/forms'
import useOptions from '../../../hooks/useOptions'
import useRecordForm from '../../../hooks/useRecordForm'
import CompaniesService from '../../../services/companies.service'
import { LOCATION_LISTS, PERSON_TYPE_LISTS, canAny } from '../../../utils/listPermissions'
import { COUNTRIES } from '../../people/LocationFields'
import { ContactPhoneFields, withPhone } from '../contact'

/**
 * Crear o editar una razón social (companies/Form.js de la web). Los tipos de documento salen agrupados por tipo de
 * persona y solo los que tienen reglas de validación (el backend rechaza los demás). La razón social es del cliente
 * desde el que se abre.
 *
 * @param {{ id, name }} customer
 * @param {string|number} [id] - Razón social a editar; sin él, crea
 */
const FIELDS = ['document_type_id', 'document', 'name', 'email', 'phone_country_id', 'phone']
const PERSON_TYPES = { url: '/typification/person_types/all', listKey: 'person_types', label: 'name' }

const activeRules = (documentType) => (documentType?.settings?.validations ?? []).filter((rule) => !rule.deleted_at && rule.regex)

const CompanyFormContent = ({ customer, id }) => {
  const editing = id !== undefined
  const { can } = useAuth()
  const canTypes = canAny(can, PERSON_TYPE_LISTS)
  const canCountries = canAny(can, LOCATION_LISTS)
  const { options: personTypes } = useOptions(canTypes ? PERSON_TYPES : null)
  const { options: countries } = useOptions(canCountries ? COUNTRIES : null)
  const form = useRecordForm({
    action: editing ? 'Editar Razón Social' : 'Crear Razón Social',
    message: 'Se guardará la información de la razón social en el sistema.',
    initial: { customer_id: Number(customer.id), document_type_id: null, document: '', name: '', email: '', phone_country_id: null, phone: '' },
    find: editing ? () => CompaniesService.find(id) : undefined,
    itemKey: 'company',
    toValues: (company) => ({
      customer_id: company.customer?.id ?? null,
      document_type_id: company.document_type?.id ?? null,
      document: String(company.document ?? ''),
      name: company.name ?? '',
      email: company.email ?? '',
      phone_country_id: company.phone_country?.id ?? null,
      phone: String(company.phone ?? ''),
    }),
    toBody: (values) => ({ ...values, document: values.document.trim(), name: values.name.trim(), email: values.email.trim() || null }),
    complete: withPhone,
    submit: (body) => (editing ? CompaniesService.update(id, body) : CompaniesService.store(body)),
    fields: FIELDS,
  })
  const { values, record } = form

  // Un tipo de documento sale una vez, bajo su primer tipo de persona; el que ya tiene el registro no se pierde aunque
  // esté inactivo o no se pueda listar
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

  return (
    <RecordForm form={form} parentLabel={`Cliente: ${customer.name ?? `#${customer.id}`}`}>
      <FormSection title="Identificación">
        <InputField icon="type" label="Razón social" required upper value={values.name} onChangeText={(text) => form.set('name', text)} errors={form.errorsOf('name')} maxLength={150} placeholder="Razón social" />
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
        <InputField icon="hash" label="Número de documento" required value={values.document} onChangeText={(text) => form.set('document', text)} errors={form.errorsOf('document')} maxLength={30} autoCorrect={false} placeholder="Número de documento" />
        {rules.length ? <FieldHint>{`Debe cumplir alguna regla: ${rules.join(' · ')}`}</FieldHint> : null}
      </FormSection>

      <FormSection title="Contacto">
        <InputField icon="mail" label="Correo" value={values.email} onChangeText={(text) => form.set('email', text)} errors={form.errorsOf('email')} maxLength={255} keyboardType="email-address" autoCorrect={false} placeholder="Correo (opcional)" />
        <ContactPhoneFields form={form} canList={canCountries} countries={countries} current={record?.phone_country} />
      </FormSection>
    </RecordForm>
  )
}

const CompanyForm = (props) => (
  <FormGate>
    <CompanyFormContent {...props} />
  </FormGate>
)

export default CompanyForm

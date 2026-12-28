import FormGate from '../../components/FormGate'
import RecordForm, { FormSection } from '../../components/crud/RecordForm'
import { InputField } from '../../components/forms'
import useRecordForm from '../../hooks/useRecordForm'
import CustomersService from '../../services/customers.service'

/**
 * Crear o editar un cliente (customers/Form.js de la web): solo lleva el nombre.
 *
 * @param {string|number} [id] - Cliente a editar; sin él, crea
 */
const FIELDS = ['name']

const CustomerFormContent = ({ id }) => {
  const editing = id !== undefined
  const form = useRecordForm({
    action: editing ? 'Editar Cliente' : 'Crear Cliente',
    message: 'Se guardará la información del cliente en el sistema.',
    initial: { name: '' },
    find: editing ? () => CustomersService.find(id) : undefined,
    itemKey: 'customer',
    toValues: (customer) => ({ name: customer.name ?? '' }),
    toBody: ({ name }) => ({ name: name.trim() }),
    submit: (body) => (editing ? CustomersService.update(id, body) : CustomersService.store(body)),
    fields: FIELDS,
  })

  return (
    <RecordForm form={form}>
      <FormSection>
        <InputField icon="type" label="Nombre" required upper value={form.values.name} onChangeText={(text) => form.set('name', text)} errors={form.errorsOf('name')} maxLength={255} placeholder="Nombre" />
      </FormSection>
    </RecordForm>
  )
}

const CustomerForm = (props) => (
  <FormGate>
    <CustomerFormContent {...props} />
  </FormGate>
)

export default CustomerForm

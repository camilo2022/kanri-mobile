import FormGate from '../../components/FormGate'
import RecordForm, { FormSection } from '../../components/crud/RecordForm'
import { InputField } from '../../components/forms'
import useRecordForm from '../../hooks/useRecordForm'
import PackageTypesService from '../../services/packageTypes.service'

/**
 * Crear o editar un tipo de empaque.
 *
 * @param {string|number} [id] - Tipo a editar; sin él, crea
 */
const FIELDS = ['name', 'description']

const PackageTypeFormContent = ({ id }) => {
  const editing = id !== undefined
  const form = useRecordForm({
    action: editing ? 'Editar Tipo de Empaque' : 'Crear Tipo de Empaque',
    message: 'Se guardará la información del tipo de empaque en el sistema.',
    initial: { name: '', description: '' },
    find: editing ? () => PackageTypesService.find(id) : undefined,
    itemKey: 'package_type',
    toValues: (type) => ({ name: type.name ?? '', description: type.description ?? '' }),
    toBody: (values) => ({ name: values.name.trim(), description: values.description.trim() }),
    submit: (body) => (editing ? PackageTypesService.update(id, body) : PackageTypesService.store(body)),
    fields: FIELDS,
  })
  const { values } = form

  return (
    <RecordForm form={form}>
      <FormSection>
        <InputField icon="type" label="Nombre" required upper value={values.name} onChangeText={(text) => form.set('name', text)} errors={form.errorsOf('name')} maxLength={50} placeholder="Nombre" />
        <InputField icon="align-left" label="Descripción" required upper value={values.description} onChangeText={(text) => form.set('description', text)} errors={form.errorsOf('description')} maxLength={255} placeholder="Descripción" multiline />
      </FormSection>
    </RecordForm>
  )
}

const PackageTypeForm = (props) => (
  <FormGate>
    <PackageTypeFormContent {...props} />
  </FormGate>
)

export default PackageTypeForm

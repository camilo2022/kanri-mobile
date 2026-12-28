import FormGate from '../../components/FormGate'
import ImagePickerField from '../../components/ImagePickerField'
import RecordForm, { FormSection } from '../../components/crud/RecordForm'
import { InputField } from '../../components/forms'
import useRecordForm from '../../hooks/useRecordForm'
import CarriersService from '../../services/carriers.service'
import { fileUrl } from '../trademarks/fileUrl'

/**
 * Crear o editar una transportadora. El logo es opcional. La consulta de la guía en su sistema (`settings.tracking`) se
 * configura en la web; aquí no se envía, así que se conserva.
 *
 * @param {string|number} [id] - Transportadora a editar; sin él, crea
 */
const FIELDS = ['name', 'description', 'logo']

const CarrierFormContent = ({ id }) => {
  const editing = id !== undefined
  const form = useRecordForm({
    action: editing ? 'Editar Transportadora' : 'Crear Transportadora',
    message: 'Se guardará la información de la transportadora en el sistema.',
    initial: { name: '', description: '', logo: null },
    find: editing ? () => CarriersService.find(id) : undefined,
    itemKey: 'carrier',
    toValues: (carrier) => ({ name: carrier.name ?? '', description: carrier.description ?? '', logo: null }),
    toBody: (values) => ({ name: values.name.trim(), description: values.description.trim(), logo: values.logo }),
    submit: (body) => (editing ? CarriersService.update(id, body) : CarriersService.store(body)),
    fields: FIELDS,
  })
  const { values } = form

  return (
    <RecordForm form={form}>
      <FormSection>
        <ImagePickerField shape="circle" label="Logo" uri={values.logo?.uri ?? fileUrl(form.record?.logo?.path)} errors={form.errorsOf('logo')} onChange={({ file }) => form.set('logo', file)} />
        <InputField icon="type" label="Nombre" required upper value={values.name} onChangeText={(text) => form.set('name', text)} errors={form.errorsOf('name')} maxLength={100} placeholder="Nombre" />
        <InputField icon="align-left" label="Descripción" required upper value={values.description} onChangeText={(text) => form.set('description', text)} errors={form.errorsOf('description')} maxLength={255} placeholder="Descripción" multiline />
      </FormSection>
    </RecordForm>
  )
}

const CarrierForm = (props) => (
  <FormGate>
    <CarrierFormContent {...props} />
  </FormGate>
)

export default CarrierForm

import FormGate from '../../components/FormGate'
import RecordForm, { FormSection } from '../../components/crud/RecordForm'
import { InputField, SwitchField } from '../../components/forms'
import useRecordForm from '../../hooks/useRecordForm'
import { alphanumeric } from '../../utils/numberText'
import WarehousesService from '../../services/warehouses.service'
import { SYNC_ERRORS, SyncFields, syncBody, syncValues } from './syncs'

/**
 * Crear o editar una bodega (warehouses/Form.js de la web).
 *
 * @param {string|number} [id] - Bodega a editar; sin él, crea
 */
const FIELDS = ['name', 'description', 'settings', 'settings.code', 'settings.bulk_upload', ...SYNC_ERRORS]

const WarehouseFormContent = ({ id }) => {
  const editing = id !== undefined
  const form = useRecordForm({
    action: editing ? 'Editar Bodega' : 'Crear Bodega',
    message: 'Se guardará la información de la bodega en el sistema.',
    initial: { name: '', description: '', code: '', bulk_upload: false, ...syncValues() },
    find: editing ? () => WarehousesService.find(id) : undefined,
    itemKey: 'warehouse',
    toValues: (warehouse) => ({
      name: warehouse.name ?? '',
      description: warehouse.description ?? '',
      code: warehouse.settings?.code ?? '',
      bulk_upload: !!warehouse.settings?.bulk_upload,
      ...syncValues(warehouse.settings),
    }),
    toBody: (values, warehouse) => ({
      name: values.name.trim(),
      description: values.description.trim(),
      settings: { ...(warehouse?.settings ?? {}), code: values.code.trim(), bulk_upload: values.bulk_upload, syncs: syncBody(values) },
    }),
    submit: (body) => (editing ? WarehousesService.update(id, body) : WarehousesService.store(body)),
    fields: FIELDS,
  })
  const { values } = form

  return (
    <RecordForm form={form}>
      <FormSection>
        <InputField icon="type" label="Nombre" required upper value={values.name} onChangeText={(text) => form.set('name', text)} errors={form.errorsOf('name')} maxLength={50} placeholder="Nombre" />
        <InputField
          icon="align-left"
          label="Descripción"
          required
          upper
          value={values.description}
          onChangeText={(text) => form.set('description', text)}
          errors={form.errorsOf('description')}
          maxLength={255}
          placeholder="Descripción"
          multiline
        />
        <InputField
          icon="hash"
          label="Código"
          required
          upper
          value={values.code}
          onChangeText={(text) => form.patch({ code: alphanumeric(text) }, ['settings.code', 'settings'])}
          errors={form.errorsOf('settings.code', 'settings')}
          maxLength={10}
          autoCorrect={false}
          placeholder="Código de la bodega"
        />
        <SwitchField
          icon="upload"
          label="¿Permite carga masiva?"
          value={values.bulk_upload}
          onValueChange={(next) => form.patch({ bulk_upload: next }, ['settings.bulk_upload'])}
          errors={form.errorsOf('settings.bulk_upload')}
        />
      </FormSection>
      <FormSection title="Otros sistemas">
        <SyncFields form={form} />
      </FormSection>
    </RecordForm>
  )
}

const WarehouseForm = (props) => (
  <FormGate>
    <WarehouseFormContent {...props} />
  </FormGate>
)

export default WarehouseForm

import FormGate from '../../../components/FormGate'
import RecordForm, { FormSection } from '../../../components/crud/RecordForm'
import { InputField } from '../../../components/forms'
import useRecordForm from '../../../hooks/useRecordForm'
import SubzonesService from '../../../services/subzones.service'
import LeaderField from '../LeaderField'

/**
 * Crear o editar una subzona (subzones/Form.js de la web). Al crear se envía la zona (zone_id); el líder solo se elige al
 * editar.
 *
 * @param {string|number} zoneId - Zona a la que pertenece
 * @param {string|number} [id] - Subzona a editar; sin él, crea
 */
const FIELDS = ['name', 'description', 'user_id']

const SubzoneFormContent = ({ zoneId, zoneName, id }) => {
  const editing = id !== undefined
  const form = useRecordForm({
    action: editing ? 'Editar Subzona' : 'Crear Subzona',
    message: 'Se guardará la información de la subzona en el sistema.',
    initial: { name: '', description: '' },
    find: editing ? () => SubzonesService.find(id) : undefined,
    itemKey: 'subzone',
    toValues: (subzone) => ({ name: subzone.name ?? '', description: subzone.description ?? '', user_id: subzone.user?.id ?? null }),
    toBody: ({ name, description, user_id }) => ({
      name: name.trim(),
      description: description.trim(),
      ...(editing ? { user_id } : { zone_id: Number(zoneId) }),
    }),
    submit: (body) => (editing ? SubzonesService.update(id, body) : SubzonesService.store(body)),
    fields: FIELDS,
  })
  const { values } = form

  return (
    <RecordForm form={form} parentLabel={`Zona: ${zoneName ?? `#${zoneId}`}`}>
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
        {editing ? <LeaderField form={form} record={form.record} place="subzona" /> : null}
      </FormSection>
    </RecordForm>
  )
}

const SubzoneForm = (props) => (
  <FormGate>
    <SubzoneFormContent {...props} />
  </FormGate>
)

export default SubzoneForm

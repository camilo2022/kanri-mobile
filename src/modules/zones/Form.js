import FormGate from '../../components/FormGate'
import InfoLine from '../../components/InfoLine'
import RecordForm, { FieldHint, FormSection } from '../../components/crud/RecordForm'
import { InputField, SwitchField } from '../../components/forms'
import useRecordForm from '../../hooks/useRecordForm'
import ZonesService from '../../services/zones.service'
import LeaderField from './LeaderField'

/**
 * Crear o editar una zona (zones/Form.js de la web). El líder solo se elige al editar y "¿Maneja subzonas?" no se puede
 * cambiar mientras la zona tenga subzonas activas.
 *
 * @param {string|number} [id] - Zona a editar; sin él, crea
 */
const FIELDS = ['name', 'description', 'settings', 'settings.subzones', 'user_id']

const ZoneFormContent = ({ id }) => {
  const editing = id !== undefined
  const form = useRecordForm({
    action: editing ? 'Editar Zona' : 'Crear Zona',
    message: 'Se guardará la información de la zona en el sistema.',
    initial: { name: '', description: '', subzones: false },
    find: editing ? () => ZonesService.find(id) : undefined,
    itemKey: 'zone',
    toValues: (zone) => ({ name: zone.name ?? '', description: zone.description ?? '', subzones: !!zone.settings?.subzones, user_id: zone.user?.id ?? null }),
    toBody: ({ name, description, subzones, user_id }, zone) => ({
      name: name.trim(),
      description: description.trim(),
      settings: { ...(zone?.settings ?? {}), subzones },
      ...(editing && { user_id }),
    }),
    submit: (body) => (editing ? ZonesService.update(id, body) : ZonesService.store(body)),
    fields: FIELDS,
  })
  const { values, record } = form
  const locked = !!record?.subzones?.length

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
        {locked ? (
          <InfoLine first icon="layers" label="¿Maneja subzonas?" value="Sí. No se puede cambiar mientras tenga subzonas activas." />
        ) : (
          <>
            <SwitchField
              icon="layers"
              label="¿Maneja subzonas?"
              value={values.subzones}
              onValueChange={(next) => form.patch({ subzones: next }, ['settings', 'settings.subzones'])}
              errors={form.errorsOf('settings.subzones', 'settings')}
            />
            <FieldHint>Si maneja subzonas, al marcar una ciudad se escoge su subzona.</FieldHint>
          </>
        )}
        {editing ? <LeaderField form={form} record={record} place="zona" /> : null}
      </FormSection>
    </RecordForm>
  )
}

const ZoneForm = (props) => (
  <FormGate>
    <ZoneFormContent {...props} />
  </FormGate>
)

export default ZoneForm

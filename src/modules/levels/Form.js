import FormGate from '../../components/FormGate'
import RecordForm, { FieldHint, FormSection } from '../../components/crud/RecordForm'
import { InputField } from '../../components/forms'
import useRecordForm from '../../hooks/useRecordForm'
import LevelsService from '../../services/levels.service'
import { alphanumeric, digits, toNumber } from '../../utils/numberText'

/**
 * Crear o editar un nivel (levels/Form.js de la web).
 *
 * @param {string|number} [id] - Nivel a editar; sin él, crea
 */
const FIELDS = ['name', 'description', 'settings', 'settings.code', 'settings.units']

const LevelFormContent = ({ id }) => {
  const editing = id !== undefined
  const form = useRecordForm({
    action: editing ? 'Editar Nivel' : 'Crear Nivel',
    message: 'Se guardará la información del nivel en el sistema.',
    initial: { name: '', description: '', code: '', units: '' },
    find: editing ? () => LevelsService.find(id) : undefined,
    itemKey: 'level',
    toValues: (level) => ({
      name: level.name ?? '',
      description: level.description ?? '',
      code: level.settings?.code ?? '',
      units: String(level.settings?.units ?? ''),
    }),
    toBody: ({ name, description, code, units }, level) => ({
      name: name.trim(),
      description: description.trim(),
      settings: { ...(level?.settings ?? {}), code: code.trim(), units: toNumber(units) },
    }),
    submit: (body) => (editing ? LevelsService.update(id, body) : LevelsService.store(body)),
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
          placeholder="Letras y números"
        />
        <InputField
          icon="package"
          label="Unidades mínimas"
          required
          value={values.units}
          onChangeText={(text) => form.patch({ units: digits(text) }, ['settings.units'])}
          errors={form.errorsOf('settings.units')}
          keyboardType="number-pad"
          maxLength={9}
          placeholder="Ej: 500"
        />
        <FieldHint>Unidades desde las que una razón social entra en este nivel. Dos niveles no pueden tener las mismas.</FieldHint>
      </FormSection>
    </RecordForm>
  )
}

const LevelForm = (props) => (
  <FormGate>
    <LevelFormContent {...props} />
  </FormGate>
)

export default LevelForm

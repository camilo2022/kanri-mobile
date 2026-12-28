import FormGate from '../../components/FormGate'
import RecordForm, { FieldHint, FormSection } from '../../components/crud/RecordForm'
import { InputField } from '../../components/forms'
import useRecordForm from '../../hooks/useRecordForm'
import RangesService from '../../services/ranges.service'
import { alphanumeric, decimal, toNumber } from '../../utils/numberText'

/**
 * Crear o editar un rango (ranges/Form.js de la web).
 *
 * @param {string|number} [id] - Rango a editar; sin él, crea
 */
const FIELDS = ['name', 'description', 'settings', 'settings.code', 'settings.max_percent']

const RangeFormContent = ({ id }) => {
  const editing = id !== undefined
  const form = useRecordForm({
    action: editing ? 'Editar Rango' : 'Crear Rango',
    message: 'Se guardará la información del rango en el sistema.',
    initial: { name: '', description: '', code: '', max_percent: '' },
    find: editing ? () => RangesService.find(id) : undefined,
    itemKey: 'range',
    toValues: (range) => ({
      name: range.name ?? '',
      description: range.description ?? '',
      code: range.settings?.code ?? '',
      max_percent: String(range.settings?.max_percent ?? ''),
    }),
    toBody: ({ name, description, code, max_percent }, range) => ({
      name: name.trim(),
      description: description.trim(),
      settings: { ...(range?.settings ?? {}), code: code.trim(), max_percent: toNumber(max_percent) },
    }),
    submit: (body) => (editing ? RangesService.update(id, body) : RangesService.store(body)),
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
          icon="percent"
          label="Porcentaje acumulado máximo"
          required
          value={values.max_percent}
          onChangeText={(text) => form.patch({ max_percent: decimal(text) }, ['settings.max_percent'])}
          errors={form.errorsOf('settings.max_percent')}
          keyboardType="decimal-pad"
          maxLength={6}
          placeholder="Ej: 80"
        />
        <FieldHint>Mayor que 0 y hasta 100. Dos rangos activos no pueden tener el mismo.</FieldHint>
      </FormSection>
    </RecordForm>
  )
}

const RangeForm = (props) => (
  <FormGate>
    <RangeFormContent {...props} />
  </FormGate>
)

export default RangeForm

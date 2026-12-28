import FormGate from '../../../components/FormGate'
import RecordForm, { FieldHint, FormSection } from '../../../components/crud/RecordForm'
import { InputField, SelectField } from '../../../components/forms'
import useRecordForm from '../../../hooks/useRecordForm'
import CompaniesService from '../../../services/companies.service'

/**
 * Configuración comercial de una razón social (companies/Settings.js de la web): facturación, despacho, curva y visita.
 * Se envían solo las secciones que cambian, cada una completa; una sección vacía viaja en null y el backend la quita.
 *
 * @param {string|number} id - Razón social
 */
const FIELDS = [
  'settings.billing.document_percentage',
  'settings.dispatch.limit_amount',
  'settings.dispatch.limit_days',
  'settings.dispatch.date_rule',
  'settings.curve.allow_changes',
  'settings.visit.radius',
]
const DATE_RULES = ['Estricta', 'Flexible'].map((rule) => ({ value: rule, label: rule }))
const CURVE_OPTIONS = [
  { value: true, label: 'Sí permite' },
  { value: false, label: 'No permite' },
]
const NOT_APPLIED = 'Por ahora solo queda guardado: el sistema todavía no lo aplica a los pedidos.'

const text = (value) => (value === undefined || value === null ? '' : String(value))
const digits = (value) => value.replace(/\D/g, '')
const decimal = (value) => value.replace(',', '.').replace(/[^0-9.]/g, '')
// Un número mal escrito ("1.2.3") viaja como texto para que el backend lo marque en su campo
const toNumber = (value) => (Number.isFinite(Number(value)) ? Number(value) : value)
const pesos = (value) => `$ ${String(Number(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`

const toValues = ({ settings }) => ({
  document_percentage: text(settings?.billing?.document_percentage),
  limit_amount: text(settings?.dispatch?.limit_amount),
  limit_days: text(settings?.dispatch?.limit_days),
  date_rule: settings?.dispatch?.date_rule ?? null,
  allow_changes: settings?.curve?.allow_changes ?? null,
  radius: text(settings?.visit?.radius),
})

const toBody = (values) => {
  const dispatch = {
    ...(values.limit_amount !== '' && { limit_amount: Number(values.limit_amount) }),
    ...(values.limit_days !== '' && { limit_days: Number(values.limit_days) }),
    ...(values.date_rule && { date_rule: values.date_rule }),
  }
  return {
    billing: values.document_percentage === '' ? null : { document_percentage: toNumber(values.document_percentage) },
    dispatch: Object.keys(dispatch).length ? dispatch : null,
    curve: values.allow_changes === null ? null : { allow_changes: values.allow_changes },
    visit: values.radius === '' ? null : { radius: Number(values.radius) },
  }
}

// Por sección completa: quitar un solo dato (la regla de la fecha) también es un cambio
const diff = (body, saved) => Object.fromEntries(Object.entries(body).filter(([section, value]) => JSON.stringify(value) !== JSON.stringify(saved[section])))

const CompanySettingsContent = ({ id }) => {
  const form = useRecordForm({
    action: 'Configurar Razón Social',
    message: 'Se guardará la configuración de la razón social. Lo que dejes vacío se quita.',
    initial: toValues({}),
    find: () => CompaniesService.find(id),
    itemKey: 'company',
    toValues,
    toBody,
    diff,
    submit: (sections) => CompaniesService.setting(id, sections),
    fields: FIELDS,
  })
  const { values, record } = form
  const setField = (section, key, value) => form.patch({ [key]: value }, [`settings.${section}.${key}`, `settings.${section}`])
  const errorsOf = (section, key) => form.errorsOf(`settings.${section}.${key}`)

  return (
    <RecordForm form={form} parentLabel={`Razón social: ${record?.name ?? `#${id}`}`}>
      <FormSection title="Facturación">
        <InputField
          icon="percent"
          label="Porcentaje por documento"
          value={values.document_percentage}
          onChangeText={(value) => setField('billing', 'document_percentage', decimal(value))}
          errors={errorsOf('billing', 'document_percentage')}
          keyboardType="decimal-pad"
          maxLength={6}
          placeholder="Sin definir"
        />
        <FieldHint>{`De 0 a 100. Máximo porcentaje que se le puede facturar por documento; el resto es oficial. ${NOT_APPLIED}`}</FieldHint>
      </FormSection>

      <FormSection title="Despacho">
        <InputField
          icon="dollar-sign"
          label="Valor límite"
          value={values.limit_amount}
          onChangeText={(value) => setField('dispatch', 'limit_amount', digits(value))}
          errors={errorsOf('dispatch', 'limit_amount')}
          keyboardType="number-pad"
          maxLength={12}
          placeholder="Sin definir"
        />
        <FieldHint>{values.limit_amount ? pesos(values.limit_amount) : 'En pesos. Va junto con los días.'}</FieldHint>
        <InputField
          icon="calendar"
          label="Cada cuántos días"
          value={values.limit_days}
          onChangeText={(value) => setField('dispatch', 'limit_days', digits(value))}
          errors={errorsOf('dispatch', 'limit_days')}
          keyboardType="number-pad"
          maxLength={3}
          placeholder="Sin definir"
        />
        <FieldHint>De 1 a 365. Va junto con el valor límite.</FieldHint>
        <SelectField icon="clock" label="Regla de la fecha" options={DATE_RULES} value={values.date_rule} onChange={(next) => setField('dispatch', 'date_rule', next)} errors={errorsOf('dispatch', 'date_rule')} placeholder="Sin definir" clearable />
        <FieldHint>{`Valor máximo que se le puede despachar cada cierto número de días y qué tan estricta es la fecha de despacho del pedido. ${NOT_APPLIED}`}</FieldHint>
      </FormSection>

      <FormSection title="Curva">
        <SelectField icon="sliders" label="¿Permite cambiar la curva?" options={CURVE_OPTIONS} value={values.allow_changes} onChange={(next) => setField('curve', 'allow_changes', next)} errors={errorsOf('curve', 'allow_changes')} placeholder="Sin definir" clearable />
        <FieldHint>{`Indica si el cliente acepta que se le cambie la curva de tallas. ${NOT_APPLIED}`}</FieldHint>
      </FormSection>

      <FormSection title="Visita">
        <InputField
          icon="map-pin"
          label="Radio en metros"
          value={values.radius}
          onChangeText={(value) => setField('visit', 'radius', digits(value))}
          errors={errorsOf('visit', 'radius')}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="Radio general del sistema"
        />
        <FieldHint>De 10 a 5000. Al iniciar una visita se detecta la sucursal más cercana solo si el vendedor está dentro de este radio; si está más lejos, la visita inicia sin sucursal detectada.</FieldHint>
      </FormSection>
    </RecordForm>
  )
}

const CompanySettings = (props) => (
  <FormGate>
    <CompanySettingsContent {...props} />
  </FormGate>
)

export default CompanySettings

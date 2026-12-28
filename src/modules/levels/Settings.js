import FormGate from '../../components/FormGate'
import MultiSelectField from '../../components/MultiSelectField'
import RecordForm, { FieldHint, FormSection } from '../../components/crud/RecordForm'
import { InputField } from '../../components/forms'
import useRecordForm from '../../hooks/useRecordForm'
import LevelsService from '../../services/levels.service'
import { isEmpty } from '../../utils/changedFields'
import { digits, toNumber } from '../../utils/numberText'

/**
 * Configuración del cálculo de los niveles (levels/Settings.js de la web): meses hacia atrás y estados del pedido que
 * cuentan. Es una sola para todos los niveles y se guarda en su ítem, que solo llega dentro de un nivel.
 */
const STATES = ['PENDIENTE', 'APROBADO', 'SUSPENDIDO', 'CANCELADO', 'RECHAZADO', 'AGOTADO', 'COMPROMETIDO', 'DESPACHADO']
const OPTIONS = STATES.map((state) => ({ value: state, label: state }))
const STATE_KEYS = ['settings.states', ...STATES.map((_, index) => `settings.states.${index}`)]
const FIELDS = ['settings', 'settings.period_months', ...STATE_KEYS]

const findItem = async () => {
  const response = await LevelsService.all({ per_page: 1, page: 1, with_trashed: true })
  const item = response.data?.levels?.[0]?.item
  if (!item) throw { message: 'Primero crea un nivel: la configuración se consulta a través de ellos.' }
  return { data: { item } }
}

const LevelSettingsContent = () => {
  const form = useRecordForm({
    action: 'Cálculo de Niveles',
    message: 'Se guardará el periodo y los estados con los que se calculan los niveles.',
    initial: { period_months: '', states: [] },
    find: findItem,
    itemKey: 'item',
    toValues: (item) => ({
      period_months: String(item.settings?.period_months ?? ''),
      states: STATES.filter((state) => item.settings?.states?.includes(state)),
    }),
    toBody: ({ period_months, states }, item) => ({
      id: item?.id,
      settings: { ...(item?.settings ?? {}), period_months: toNumber(period_months), states: STATES.filter((state) => states.includes(state)) },
    }),
    complete: (payload, body) => (isEmpty(payload) ? payload : body),
    submit: ({ id, settings }) => LevelsService.setting(id, { settings }),
    fields: FIELDS,
  })
  const { values } = form

  return (
    <RecordForm form={form}>
      <FormSection>
        <InputField
          icon="calendar"
          label="Meses del periodo"
          required
          value={values.period_months}
          onChangeText={(text) => form.patch({ period_months: digits(text) }, ['settings.period_months', 'settings'])}
          errors={form.errorsOf('settings.period_months', 'settings')}
          keyboardType="number-pad"
          maxLength={2}
          placeholder="De 1 a 60"
        />
        <FieldHint>Cuántos meses hacia atrás se suman las unidades pedidas (de 1 a 60).</FieldHint>
        <MultiSelectField icon="check-square" label="Estados que cuentan" required options={OPTIONS} value={values.states} onChange={(next) => form.patch({ states: next }, STATE_KEYS)} errors={form.errorsOf(...STATE_KEYS)} />
      </FormSection>
    </RecordForm>
  )
}

const LevelSettings = () => (
  <FormGate>
    <LevelSettingsContent />
  </FormGate>
)

export default LevelSettings

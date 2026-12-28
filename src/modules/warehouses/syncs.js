import { FieldHint } from '../../components/crud/RecordForm'
import { InputField } from '../../components/forms'
import { alphanumeric } from '../../utils/numberText'

/**
 * Código de una bodega o una sede en los otros sistemas (`settings.syncs`: [{ system, code }], uno por sistema). En
 * pantalla hay un campo por sistema: vacío quiere decir que no está en ese sistema.
 */
const SYSTEMS = [
  { key: 'siesa', label: 'Siesa' },
  { key: 'tns', label: 'TNS' },
]

export const SYNC_ERRORS = ['settings.syncs', ...SYSTEMS.flatMap((_, index) => [`settings.syncs.${index}`, `settings.syncs.${index}.system`, `settings.syncs.${index}.code`])]

export const syncValues = (settings) => Object.fromEntries(SYSTEMS.map(({ key }) => [key, settings?.syncs?.find((sync) => sync.system === key)?.code ?? '']))

export const syncBody = (values) => SYSTEMS.filter(({ key }) => values[key].trim()).map(({ key }) => ({ system: key, code: values[key].trim() }))

export const SyncFields = ({ form }) => {
  const sent = syncBody(form.values)
  return (
    <>
      {SYSTEMS.map(({ key, label }) => {
        const index = sent.findIndex((sync) => sync.system === key)
        return (
          <InputField
            key={key}
            icon="link"
            label={`Código en ${label}`}
            upper
            value={form.values[key]}
            onChangeText={(text) => form.patch({ [key]: alphanumeric(text) }, SYNC_ERRORS)}
            errors={index === -1 ? [] : form.errorsOf(`settings.syncs.${index}.code`, `settings.syncs.${index}.system`)}
            maxLength={10}
            autoCorrect={false}
            placeholder="Opcional"
          />
        )
      })}
      <FieldHint>Solo letras y números. Déjalo vacío si no existe en ese sistema.</FieldHint>
    </>
  )
}

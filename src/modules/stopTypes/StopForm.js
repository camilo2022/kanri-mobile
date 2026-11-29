import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { createCrudService } from '../../services/crud.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import { InputField } from '../../components/forms'
import Spinner from '../../components/Spinner'
import { CATALOGS } from '../catalogs'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'

/**
 * Crear o editar una parada de un tipo (stopTypes/stops/Create.js y Edit.js de la web). El rango de tiempo solo se
 * pide si el tipo de parada lo define (`settings.has_defined_time_range`). Cuando no lo define, la parada se guarda
 * con `settings: {}`, igual que la web: la pantalla de edición de la web lee `settings.range_time` sin revisar si
 * existe, así que no conviene guardar `settings` vacío.
 *
 * @param {string|number} stopTypeId - Tipo de parada (padre)
 * @param {string|number} [stopId] - Si viene, es edición
 */
const config = CATALOGS.stop_types.children
const stopTypes = createCrudService(CATALOGS.stop_types.base)
const stops = createCrudService(config.base)

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
})

const StopForm = ({ stopTypeId, stopId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const editing = stopId !== undefined && stopId !== null

  const [hasRange, setHasRange] = useState(false)
  const [values, setValues] = useState({ name: '', description: '', range_time: '' })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)

  usePageAction(`${editing ? 'Editar' : 'Crear'} ${config.singular}`)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const parentResponse = await stopTypes.find(stopTypeId)
        const parent = parentResponse.data?.stop_type ?? {}
        const defined = !!parent.settings?.has_defined_time_range
        const stopResponse = editing ? await stops.find(stopId) : null
        if (!active) return
        setHasRange(defined)
        if (stopResponse) {
          const record = stopResponse.data?.[config.itemKey] ?? {}
          setValues({
            name: record.name ?? '',
            description: record.description ?? '',
            range_time: String(record.settings?.range_time ?? ''),
          })
        }
      } catch (error) {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar los datos')
        router.back()
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopTypeId, stopId])

  const set = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: `${editing ? 'Editar' : 'Crear'} ${config.singular}`,
      message: `Se guardará ${editing ? 'la nueva información' : 'la información'} de ${config.singular.toLowerCase()} en el sistema.`,
      question: '¿Deseas continuar?',
      confirmText: editing ? 'Sí, actualizar' : 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    // Como la web, también al editar se envía el tipo: StopUpdateRequest lo usa para exigir range_time si el tipo lo define
    const payload = {
      stop_type_id: Number(stopTypeId),
      name: values.name,
      description: values.description,
      settings: hasRange ? { range_time: values.range_time } : {},
    }
    try {
      const response = await (editing ? stops.update(stopId, payload) : stops.store(payload))
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
      setSaving(false)
    }
  }

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <View style={styles.card}>
            <InputField
              icon="type"
              label="Nombre"
              required
              upper
              value={values.name}
              onChangeText={(text) => set('name', text)}
              errors={errors.name}
              placeholder="Nombre"
            />
            <InputField
              icon="align-left"
              label="Descripción"
              required
              upper
              multiline
              value={values.description}
              onChangeText={(text) => set('description', text)}
              errors={errors.description}
              placeholder="Descripción"
            />
            {hasRange ? (
              <>
                <InputField
                  icon="clock"
                  label="Rango de tiempo (minutos)"
                  required
                  value={values.range_time}
                  onChangeText={(text) => set('range_time', text)}
                  errors={errors['settings.range_time']}
                  keyboardType="number-pad"
                  placeholder="Minutos"
                />
                <Text style={styles.hint}>Este tipo de parada tiene rango de tiempo definido.</Text>
              </>
            ) : null}
          </View>
        )}
      </FormScroll>
      {loading ? null : (
        <FormFooter style={styles.footer}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}

export default StopForm

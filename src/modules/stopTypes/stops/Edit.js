import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { usePageAction } from '../../../context/ChromeContext'
import { createCrudService } from '../../../services/crud.service'
import { useStyles } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../../theme/layout'
import Button from '../../../components/Button'
import { InputField } from '../../../components/forms'
import Spinner from '../../../components/Spinner'
import { CATALOGS } from '../../catalogs'
import FormScreen, { FormFooter, FormScroll } from '../../../components/FormScreen'
import { useDirty } from '../../../hooks/useDiscardGuard'
import useChangedFields from '../../../hooks/useChangedFields'
import { isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../../utils/changedFields'

/**
 * Editar una parada de un tipo (stopTypes/stops/Edit.js de la web). El rango de tiempo solo se pide si el tipo de
 * parada lo define (`settings.has_defined_time_range`). Cuando no lo define, la parada se guarda con
 * `settings: {}`, igual que la web: la pantalla de edición de la web lee `settings.range_time` sin revisar si
 * existe, así que no conviene guardar `settings` vacío.
 *
 * @param {string|number} stopTypeId - Tipo de parada (padre)
 * @param {string|number} stopId - Parada a editar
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

const StopEdit = ({ stopTypeId, stopId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)

  const [hasRange, setHasRange] = useState(false)
  const [values, setValues] = useState({ name: '', description: '', range_time: '' })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)
  // Copia de lo cargado: al guardar solo se manda lo que cambió
  const changes = useChangedFields(values, !loading)

  usePageAction(`Editar ${config.singular}`)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const parentResponse = await stopTypes.find(stopTypeId)
        const parent = parentResponse.data?.stop_type ?? {}
        const defined = !!parent.settings?.has_defined_time_range
        const stopResponse = await stops.find(stopId)
        if (!active) return
        setHasRange(defined)
        const record = stopResponse.data?.[config.itemKey] ?? {}
        setValues({
          name: record.name ?? '',
          description: record.description ?? '',
          range_time: String(record.settings?.range_time ?? ''),
        })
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
    // Solo lo que cambió (como la web); el tipo ya no se manda al editar: la parada conserva su tipo
    const payload = changes(values, (form) => ({
      name: form.name,
      description: form.description,
      settings: hasRange ? { range_time: form.range_time } : {},
    }))
    if (isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: `Editar ${config.singular}`,
      message: `Se guardará la nueva información de ${config.singular.toLowerCase()} en el sistema.`,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, actualizar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const response = await stops.update(stopId, payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        setSaving(false)
        toast.info(noChangesMessage(error))
        return
      }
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
                  // Minutos enteros de 1 a 480 (límite del backend)
                  onChangeText={(text) => set('range_time', text.replace(/\D/g, ''))}
                  maxLength={3}
                  errors={errors['settings.range_time']}
                  keyboardType="number-pad"
                  placeholder="Minutos"
                />
                <Text style={styles.hint}>Este tipo de parada tiene rango de tiempo definido: minutos enteros, de 1 a 480.</Text>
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

export default StopEdit

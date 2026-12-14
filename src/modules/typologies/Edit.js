import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { createCrudService } from '../../services/crud.service'
import { processesService } from '../../services/processes.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import { InputField } from '../../components/forms'
import MultiSelectField from '../../components/MultiSelectField'
import Spinner from '../../components/Spinner'
import { CATALOGS } from '../catalogs'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'
import useChangedFields from '../../hooks/useChangedFields'
import { isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'

/**
 * Editar una tipología (Edit.js de la web). Es el mismo formulario que CrudForm, con una diferencia: pide los
 * procesos asociados (react-select isMulti en la web), que el formulario genérico no maneja. Lo que se escribe pasa
 * a MAYÚSCULAS, como en la web.
 *
 * @param {string|number} typologyId - Tipología a editar
 */
const config = CATALOGS.typologies
const service = createCrudService(config.base)

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
})

// Errores que el backend manda para los procesos: 'processes' o 'processes.0'
const processErrors = (errors) =>
  Object.keys(errors)
    .filter((key) => key === 'processes' || key.startsWith('processes.'))
    .flatMap((key) => [].concat(errors[key] ?? []))

const TypologyEdit = ({ typologyId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)

  const [values, setValues] = useState({ name: '', description: '', code: '', processes: [] })
  const [options, setOptions] = useState([])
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
        const [processesResponse, typologyResponse] = await Promise.all([
          processesService.all({ with_trashed: false }),
          service.find(typologyId),
        ])
        if (!active) return
        setOptions((processesResponse.data?.processes ?? []).map((item) => ({ label: item.name, value: item.id })))
        const record = typologyResponse.data?.[config.itemKey] ?? {}
        setValues({
          name: record.name ?? '',
          description: record.description ?? '',
          code: String(record.settings?.code ?? ''),
          // El backend devuelve los procesos completos; el formulario guarda solo sus ids
          processes: (record.processes ?? []).map((item) => item.id),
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
  }, [typologyId])

  // errorKey: la clave con la que el backend marca el error (settings.code para el código)
  const set = (key, value, errorKey = key) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [errorKey]: undefined }))
  }

  const save = async () => {
    const payload = changes(values, (form) => ({
      name: form.name,
      description: form.description,
      settings: { code: form.code },
      processes: form.processes,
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
      const response = await service.update(typologyId, payload)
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
            <InputField
              icon="hash"
              label="Código"
              required
              value={values.code}
              onChangeText={(text) => set('code', text, 'settings.code')}
              errors={errors['settings.code']}
              keyboardType="number-pad"
              placeholder="Código"
            />
            <MultiSelectField
              icon="list"
              label="Procesos asociados"
              required
              value={values.processes}
              onChange={(next) => set('processes', next)}
              options={options}
              errors={processErrors(errors)}
            />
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

export default TypologyEdit

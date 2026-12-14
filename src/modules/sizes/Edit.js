import { useEffect, useRef, useState } from 'react'
import FormGate, { useGateTask } from '../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import SizesService from '../../services/sizes.service'
import { useDirty } from '../../hooks/useDiscardGuard'
import useChangedFields from '../../hooks/useChangedFields'
import { isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'
import { getPath, setPath } from '../../modules/catalogs'
import { requiredErrors } from '../../utils/required'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { InputField, SwitchField } from '../../components/forms'
import { cardShadow, radius } from '../../theme/layout'
import Spinner from '../../components/Spinner'

/**
 * Editar un talla (Edit.js de la web). Lo que se escribe pasa a MAYÚSCULAS, como en la web.
 * Primero revisa los obligatorios (sin preguntar si faltan), luego pide confirmación y, si el backend responde 422, muestra
 * cada error debajo de su campo. Salir con datos escritos pide confirmación (FormScreen `dirty`).
 *
 * @param {string|number} props.id - Talla a editar
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, gap: 12 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
})

// Límites del backend
const BASE_NAME_MAX = 50
const DESCRIPTION_MAX = 255
const TEXT_MAX = 255
const ITEM_KEY = 'size'
const REQUIRED_KEYS = ['name', 'description', 'settings.code']

const EMPTY_VALUES = { name: '', description: '', settings: { code: '', finished_product: false } }

const SizesEditContent = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const [values, setValues] = useState(EMPTY_VALUES)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)
  const dirty = useDirty(values, !loading)
  const changes = useChangedFields(values, !loading)
  const descriptionRef = useRef(null)

  usePageAction('Editar Talla')

  useEffect(() => {
    let active = true
    SizesService
      .find(id)
      .then((response) => {
        if (!active) return
        const record = response.data?.[ITEM_KEY] ?? {}
        const next = { name: record.name ?? '' }
        next.description = record.description ?? ''
        setPath(next, 'settings.code', String(getPath(record, 'settings.code') ?? '').slice(0, 255))
        setPath(next, 'settings.finished_product', !!getPath(record, 'settings.finished_product'))
        setValues(next)
      })
      .catch((error) => {
        toast.error(error?.error?.message ?? 'No se pudo cargar el registro')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const set = (key, value) => {
    setValues((current) => setPath(structuredClone(current), key, value))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const save = async () => {
    if (saving) return
    const missing = requiredErrors(values, REQUIRED_KEYS, getPath)
    if (Object.keys(missing).length) {
      setErrors((current) => ({ ...current, ...missing }))
      toast.error('Completa los campos obligatorios.')
      return
    }
    // Solo se manda lo que cambió; si no cambió nada, se avisa y no se llama
    const payload = changes(values)
    if (isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: 'Editar Talla',
      message: 'Se guardará la nueva información de talla en el sistema.',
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
      const response = await SizesService.update(id, payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      // Se libera el botón antes de mostrar los errores (el estado "ocupado" no queda pegado tras un 422)
      setSaving(false)
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        toast.info(noChangesMessage(error))
        return
      }
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
    }
  }

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={styles.scroll}>
        {loading ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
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
                maxLength={BASE_NAME_MAX}
                returnKeyType="next"
                // "Siguiente" pasa a Descripción SIN cerrar el teclado (blurOnSubmit por compatibilidad en Android)
                submitBehavior="submit"
                blurOnSubmit={false}
                onSubmitEditing={() => descriptionRef.current?.focus()}
              />
              <Text style={styles.hint}>T04, T06… (T + número par), XXS a XXL o U. Descripción: Talla 04; código: 04</Text>
              <InputField
                ref={descriptionRef}
                icon="align-left"
                label="Descripción"
                required
                upper
                value={values.description}
                onChangeText={(text) => set('description', text)}
                errors={errors.description}
                placeholder="Descripción"
                maxLength={DESCRIPTION_MAX}
                multiline
              />
              <InputField
                icon="hash"
                label="Código"
                errors={errors['settings.code']}
                required
                upper
                value={getPath(values, 'settings.code')}
                onChangeText={(text) => set('settings.code', text)}
                maxLength={TEXT_MAX}
                placeholder="04, XXS, U"
              />
              <SwitchField
                icon="check-square"
                label="Producto terminado"
                errors={errors['settings.finished_product']}
                value={getPath(values, 'settings.finished_product')}
                onValueChange={(next) => set('settings.finished_product', next)}
              />
            </View>
          </>
        )}
      </FormScroll>
      {loading ? null : (
        <FormFooter>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}

const SizesEdit = (props) => (
  <FormGate>
    <SizesEditContent {...props} />
  </FormGate>
)

export default SizesEdit

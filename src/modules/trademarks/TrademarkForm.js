import { useEffect, useState } from 'react'
import FormGate, { useGateTask } from '../../components/FormGate'
import { Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import useOptions from '../../hooks/useOptions'
import TrademarksService from '../../services/trademarks.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import { InputField, SelectField } from '../../components/forms'
import ImagePickerField from '../../components/ImagePickerField'
import PageCard from '../../components/PageCard'
import { fileUrl } from './fileUrl'
import { NAV_SPACE } from '../../theme/layout'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'

/**
 * Crear o editar una marca (Trademarks > Create.js y Edit.js de la web). Se envía como multipart:
 * `logo[file]` es obligatorio al crear y opcional al editar; `cover[file]` siempre es opcional (JPG, PNG o WEBP,
 * 2 MB). `settings.code` es obligatorio al crear y al editar (máximo 5 caracteres, único entre marcas:
 * TrademarkStoreRequest). Al editar el backend reemplaza todo `settings`, así que se reenvían las validaciones que ya
 * tenía la marca para no perderlas (la web hace lo mismo).
 *
 * @param {string|number} [id] - Si viene, es edición
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE },
  // Botón fijo abajo, por encima del menú de navegación
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
})

// Foto de logo (subtipo 11) y portada del catálogo (subtipo 12), dentro del tipo 2 "Archivos multimedia"
const PHOTO_TYPE = 2
const LOGO_SUBTYPE = 11
const COVER_SUBTYPE = 12

const GROUPS = { url: '/classification/groups/all', params: { with_user: false }, listKey: 'groups' }

const TrademarkFormContent = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const editing = id !== undefined && id !== null
  const { options: groups } = useOptions(GROUPS)
  const [values, setValues] = useState({ group_id: null, name: '', description: '', code: '' })
  const [settings, setSettings] = useState(null)
  const [images, setImages] = useState({ logo: null, cover: null }) // { file, uri } elegidos ahora
  const [saved, setSaved] = useState({ logo: null, cover: null }) // imágenes que ya tiene la marca
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(editing)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)

  usePageAction(editing ? 'Editar Marca' : 'Crear Marca')

  useEffect(() => {
    if (!editing) return
    let active = true
    TrademarksService.find(id)
      .then((response) => {
        if (!active) return
        const record = response.data?.trademark ?? {}
        setValues({
          group_id: record.group?.[0]?.id ?? null,
          name: record.name ?? '',
          description: record.description ?? '',
          code: record.settings?.code ?? '',
        })
        setSettings(record.settings ?? {})
        setSaved({ logo: fileUrl(record.logo?.path), cover: fileUrl(record.cover?.path) })
      })
      .catch((error) => {
        toast.error(error?.error?.message ?? 'No se pudo cargar la marca')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const set = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined, [key === 'code' ? 'settings.code' : key]: undefined }))
  }

  const pickImage = (key, picked) => {
    setImages((current) => ({ ...current, [key]: picked }))
    setErrors((current) => ({ ...current, [`${key}.file`]: undefined, [key]: undefined }))
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: editing ? 'Editar Marca' : 'Crear Marca',
      message: `Se guardará ${editing ? 'la nueva información' : 'la información'} de la marca en el sistema.`,
      question: '¿Deseas continuar?',
      confirmText: editing ? 'Sí, actualizar' : 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const payload = {
        group_id: values.group_id,
        name: values.name,
        description: values.description,
        // `logo` debe ser una lista aunque no haya archivo nuevo (la validación lo exige al editar)
        logo: { file: images.logo?.file, photo_type_id: PHOTO_TYPE, photo_subtype_id: LOGO_SUBTYPE },
        // El código (prefijo de las referencias) es obligatorio al crear y al editar
        settings: editing ? { ...settings, code: values.code } : { code: values.code },
      }
      if (images.cover) payload.cover = { file: images.cover.file, photo_type_id: PHOTO_TYPE, photo_subtype_id: COVER_SUBTYPE }
      const response = await (editing ? TrademarksService.update(id, payload) : TrademarksService.store(payload))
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
          <>
            <PageCard title="Imágenes">
              <ImagePickerField
                shape="circle"
                label="Logo de la Marca"
                required={!editing}
                uri={images.logo?.uri ?? saved.logo}
                errors={errors['logo.file'] ?? errors.logo}
                onChange={(picked) => pickImage('logo', picked)}
              />
              <ImagePickerField
                label="Portada del Catálogo"
                uri={images.cover?.uri ?? saved.cover}
                errors={errors['cover.file'] ?? errors.cover}
                onChange={(picked) => pickImage('cover', picked)}
                height={220}
              />
            </PageCard>

            <PageCard title="Datos de la Marca">
              <InputField icon="type" label="Nombre" required upper value={values.name} onChangeText={(text) => set('name', text)} errors={errors.name} placeholder="Nombre" maxLength={50} />
              <InputField
                icon="align-left"
                label="Descripción"
                required
                upper
                value={values.description}
                onChangeText={(text) => set('description', text)}
                errors={errors.description}
                placeholder="Descripción"
                multiline
                maxLength={255}
              />
              <SelectField
                icon="layers"
                label="Grupo"
                required
                options={groups}
                value={values.group_id}
                onChange={(next) => set('group_id', next)}
                errors={errors.group_id}
                placeholder="Seleccione un grupo"
              />
              <InputField
                icon="hash"
                label="Código"
                required
                upper
                value={values.code}
                onChangeText={(text) => set('code', text)}
                errors={errors['settings.code'] ?? errors.code}
                placeholder="Ej: LM"
                autoCorrect={false}
                maxLength={5}
              />
            </PageCard>
          </>
        )}
      </FormScroll>

      {loading ? null : (
        <FormFooter style={styles.footer}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} disabled={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}

const TrademarkForm = (props) => (
  <FormGate>
    <TrademarkFormContent {...props} />
  </FormGate>
)

export default TrademarkForm

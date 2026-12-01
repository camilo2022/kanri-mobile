import { useState } from 'react'
import FormGate from '../../components/FormGate'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import useOptions from '../../hooks/useOptions'
import TrademarksService from '../../services/trademarks.service'
import { useStyles } from '../../theme/ThemeContext'
import Button from '../../components/Button'
import { InputField, SelectField } from '../../components/forms'
import ImagePickerField from '../../components/ImagePickerField'
import PageCard from '../../components/PageCard'
import { NAV_SPACE } from '../../theme/layout'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'

/**
 * Crear una marca (Trademarks > Create.js de la web). Se envía como multipart: `logo[file]` es obligatorio y
 * `cover[file]` es opcional (JPG, PNG o WEBP, 2 MB). `settings.code` es obligatorio (máximo 5 caracteres, único entre
 * marcas: TrademarkStoreRequest).
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE },
  // Botón fijo abajo, por encima del menú de navegación
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
})

// Foto de logo (subtipo 11) y portada del catálogo (subtipo 12), dentro del tipo 2 "Archivos multimedia"
const PHOTO_TYPE = 2
const LOGO_SUBTYPE = 11
const COVER_SUBTYPE = 12

const GROUPS = { url: '/classification/groups/all', params: { with_user: false }, listKey: 'groups' }

const TrademarkCreateContent = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { options: groups } = useOptions(GROUPS)
  const [values, setValues] = useState({ group_id: null, name: '', description: '', code: '' })
  const [images, setImages] = useState({ logo: null, cover: null }) // { file, uri } elegidos ahora
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, true)

  usePageAction('Crear Marca')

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
      title: 'Crear Marca',
      message: 'Se guardará la información de la marca en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, crear',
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
        logo: { file: images.logo?.file, photo_type_id: PHOTO_TYPE, photo_subtype_id: LOGO_SUBTYPE },
        // El código (prefijo de las referencias) es obligatorio
        settings: { code: values.code },
      }
      if (images.cover) payload.cover = { file: images.cover.file, photo_type_id: PHOTO_TYPE, photo_subtype_id: COVER_SUBTYPE }
      const response = await TrademarksService.store(payload)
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
        <PageCard title="Imágenes">
          <ImagePickerField
            shape="circle"
            label="Logo de la Marca"
            required
            uri={images.logo?.uri}
            errors={errors['logo.file'] ?? errors.logo}
            onChange={(picked) => pickImage('logo', picked)}
          />
          <ImagePickerField
            label="Portada del Catálogo"
            uri={images.cover?.uri}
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
      </FormScroll>

      <FormFooter style={styles.footer}>
        <Button variant="save" icon="save" title="Guardar" loading={saving} disabled={saving} onPress={save} />
      </FormFooter>
    </FormScreen>
  )
}

const TrademarkCreate = () => (
  <FormGate>
    <TrademarkCreateContent />
  </FormGate>
)

export default TrademarkCreate

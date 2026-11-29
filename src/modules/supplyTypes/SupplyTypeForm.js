import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { supplyTypesService } from '../../services/supplyTypes.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import { InputField, SelectField, SwitchField } from '../../components/forms'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'

/**
 * Crear o editar un tipo de insumo (supplyTypes/Create.js y Edit.js de la web) con el patrón móvil: secciones en
 * tarjetas y un único botón "Guardar" fijo abajo.
 * Al crear, el formulario del insumo arranca con el campo PROVEEDOR, igual que la web; el resto se arma en
 * "Configuraciones". Al editar se conservan los demás datos de `settings` (el formulario).
 *
 * @param {string|number} [props.id] - Si viene, es edición
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  sectionTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  toggle: { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 12 },
  toggleFirst: { borderTopWidth: 0, paddingTop: 0 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 12 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
})

const PARAGRAPHS = [
  { value: 'fabric', label: 'TELA' },
  { value: 'roll', label: 'ROLLO' },
]

const TOGGLES = [
  { key: 'has_supplies', label: '¿Tiene insumos?', hint: 'Permite registrar insumos de este tipo', icon: 'package' },
  { key: 'in_technical_sheet', label: '¿Pertenece a la ficha técnica?', hint: 'Se pedirá en la ficha técnica del producto', icon: 'file-text' },
  { key: 'in_production_order', label: '¿Pertenece a la orden de producción?', hint: 'Se usará en el flujo de la orden de producción', icon: 'clipboard' },
]

// Campo con el que nace el formulario de todo tipo de insumo nuevo (supplyTypes/Create.js de la web)
const DEFAULT_FORM = [
  {
    id: 1,
    path: 'settings.code',
    type: 'selectdinamic',
    field: 'supplier_id',
    label: 'PROVEEDOR',
    model: 'App\\Models\\Supplier',
    rules: ['required', 'exists:subitems,id,item_id,App\\Models\\Supplier::ITEM_ID'],
    option: 'name',
    cardinality: 'single',
  },
]

const SupplyTypeForm = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const editing = id !== undefined && id !== null

  const [values, setValues] = useState({
    name: '',
    description: '',
    has_supplies: true,
    in_technical_sheet: true,
    in_production_order: false,
    paragraph: '',
  })
  // Settings guardados: se reenvían porque el backend reemplaza todo `settings` al actualizar
  const [saved, setSaved] = useState({})
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(editing)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)

  usePageAction(`${editing ? 'Editar' : 'Crear'} Tipo de Insumo`)

  useEffect(() => {
    if (!editing) return
    let active = true
    supplyTypesService
      .find(id)
      .then((response) => {
        if (!active) return
        const record = response.data?.supply_type ?? {}
        const settings = record.settings ?? {}
        setSaved(settings)
        setValues({
          name: record.name ?? '',
          description: record.description ?? '',
          has_supplies: !!settings.has_supplies,
          in_technical_sheet: !!settings.in_technical_sheet,
          in_production_order: !!settings.in_production_order,
          paragraph: settings.paragraph ?? '',
        })
      })
      .catch((error) => {
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el registro')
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
    setErrors((current) => ({ ...current, [key]: undefined, [`settings.${key}`]: undefined }))
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: `${editing ? 'Editar' : 'Crear'} Tipo de Insumo`,
      message: `Se guardará ${editing ? 'la nueva información' : 'la información'} del tipo de insumo en el sistema.`,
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
      const settings = {
        ...(editing ? saved : { form: DEFAULT_FORM }),
        has_supplies: values.has_supplies,
        in_technical_sheet: values.in_technical_sheet,
        in_production_order: values.in_production_order,
      }
      // El apartado solo aplica si pertenece a la orden de producción
      if (values.in_production_order) settings.paragraph = values.paragraph
      else delete settings.paragraph
      const payload = { name: values.name, description: values.description, settings }
      const response = await (editing ? supplyTypesService.update(id, payload) : supplyTypesService.store(payload))
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo guardar')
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
            <View style={styles.card}>
              <View style={styles.sectionHead}>
                <Feather name="info" size={18} color={theme.red} />
                <Text style={styles.sectionTitle}>Información</Text>
              </View>
              <InputField icon="type" label="Nombre" required upper value={values.name} onChangeText={(text) => set('name', text)} errors={errors.name} placeholder="Nombre" />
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
              />
            </View>

            <View style={styles.card}>
              <View style={styles.sectionHead}>
                <Feather name="toggle-right" size={18} color={theme.red} />
                <Text style={styles.sectionTitle}>Opciones</Text>
              </View>
              {TOGGLES.map((toggle, index) => (
                <View key={toggle.key} style={[styles.toggle, index === 0 && styles.toggleFirst]}>
                  <SwitchField icon={toggle.icon} label={toggle.label} value={values[toggle.key]} onValueChange={(next) => set(toggle.key, next)} errors={errors[`settings.${toggle.key}`]} />
                  <Text style={styles.hint}>{toggle.hint}</Text>
                </View>
              ))}
            </View>

            {values.in_production_order ? (
              <View style={styles.card}>
                <View style={styles.sectionHead}>
                  <Feather name="clipboard" size={18} color={theme.red} />
                  <Text style={styles.sectionTitle}>Orden de producción</Text>
                </View>
                <SelectField
                  icon="map-pin"
                  label="¿A qué apartado pertenece?"
                  required
                  value={values.paragraph || null}
                  onChange={(next) => set('paragraph', next)}
                  options={PARAGRAPHS}
                  errors={errors['settings.paragraph'] ?? errors.paragraph}
                  placeholder="Seleccione una opción"
                />
                <Text style={styles.hint}>Solo puede existir un tipo de insumo por apartado</Text>
              </View>
            ) : null}
          </>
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

export default SupplyTypeForm

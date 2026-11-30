import { useEffect, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { supplyTypesService } from '../../services/supplyTypes.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import NotAvailable from '../../components/NotAvailable'
import StatusPill from '../../components/StatusPill'
import SchemaFieldEditor, { nextId, typeLabel } from '../../components/SchemaFieldEditor'

/**
 * Configuraciones de un tipo de insumo (supplyTypes/Settings.js de la web): edita `settings.form`, la lista de
 * campos con la que se arma el formulario de sus insumos (nombre visible, nombre valor, tipo y reglas).
 *
 * Patrón móvil: en lectura cada campo es una tarjeta (tocarla abre la edición en ese campo); en edición los campos
 * son tarjetas plegables, hay un botón punteado "Agregar campo" y al final "Guardar estructura" / "Cancelar".
 * La web guarda campo por campo; aquí se editan todos y se guardan juntos.
 * Requiere el permiso `typification.supply_types.settings`.
 *
 * @param {string|number} props.id - Id del tipo de insumo
 */
const PARAGRAPHS = { fabric: 'Tela', roll: 'Rollo' }

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  name: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600, marginTop: 2 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  sectionHint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -6, marginBottom: 12 },
  iconButton: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  field: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.input, padding: 12, backgroundColor: t.tertiaryBg, marginBottom: 8 },
  number: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface },
  numberText: { fontFamily: font.montserratBold, fontSize: 13, color: t.navyText },
  fieldBody: { flex: 1, gap: 4 },
  fieldName: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  fieldMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  fieldKey: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  empty: { alignItems: 'center', paddingVertical: 20, gap: 6 },
  emptyTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.gray600 },
  emptyText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, textAlign: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: radius.button, borderWidth: 1, borderStyle: 'dashed', borderColor: t.navy, marginTop: 4 },
  addText: { fontFamily: font.poppinsSemi, fontSize: 14, color: t.navyText },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 14 },
  button: { flex: 1 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 6 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
})

const emptyField = (form) => ({ id: nextId(form), label: '', field: '', type: '', rules: [] })

const SupplyTypeSettings = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()

  const [record, setRecord] = useState(null)
  const [models, setModels] = useState({})
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [edit, setEdit] = useState(false)
  const [form, setForm] = useState([])
  const [expandedId, setExpandedId] = useState(null)
  const [saving, setSaving] = useState(false)

  usePageAction('Configurar Tipo de Insumo')

  useEffect(() => {
    let active = true
    supplyTypesService
      .find(id)
      .then((response) => {
        if (!active) return
        setRecord(response.data?.supply_type ?? null)
        setModels(response.data?.model_types ?? {})
      })
      .catch((error) => {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el registro')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  if (!can('typification.supply_types.settings')) return <NotAvailable />

  const saved = record?.settings?.form ?? []
  const flags = record?.settings ?? {}

  // Abre la edición con una copia de lo guardado; `focusId` deja desplegado ese campo (o el nuevo)
  const startEdit = ({ focusId = null, withNew = false } = {}) => {
    const copy = saved.map((field) => ({ ...field }))
    let focus = focusId
    if (withNew) {
      const field = emptyField(copy)
      copy.push(field)
      focus = field.id
    }
    setForm(copy)
    setExpandedId(focus)
    setErrors({})
    setEdit(true)
  }

  const addField = () =>
    setForm((current) => {
      const field = emptyField(current)
      setExpandedId(field.id)
      return [...current, field]
    })

  const updateField = (index, next) => setForm((current) => current.map((item, i) => (i === index ? next : item)))

  const removeField = async (index) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Eliminar campo',
      message: 'Se quitará el campo del formulario (se aplica al guardar).',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    setForm((current) => current.filter((_, i) => i !== index))
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: 'Actualizar estructura',
      message: 'Se guardará la información de la estructura en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      // El backend reemplaza todo `settings`: se envía el existente con el formulario nuevo
      const settings = { ...(record.settings ?? {}), form }
      const response = await supplyTypesService.setting(record.id, { settings })
      setRecord((previous) => ({ ...previous, ...(response.data?.supply_type ?? {}), settings }))
      setErrors({})
      setEdit(false)
      toast.success(response.message ?? 'Guardado')
    } catch (error) {
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo guardar')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {loading || !record ? (
        <View style={styles.loading}>
          <Spinner screen>
            <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
          </Spinner>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <View style={styles.head}>
              <View style={styles.badge}>
                <Feather name="box" size={20} color={theme.navyText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{record.name}</Text>
                {record.description ? <Text style={styles.description}>{record.description}</Text> : null}
              </View>
            </View>
            <View style={styles.pills}>
              <StatusPill label={flags.has_supplies ? 'Con insumos' : 'Sin insumos'} tone="gray" />
              {flags.in_technical_sheet ? <StatusPill label="Ficha técnica" tone="success" /> : null}
              {flags.in_production_order ? <StatusPill label={`Orden de producción${PARAGRAPHS[flags.paragraph] ? ` · ${PARAGRAPHS[flags.paragraph]}` : ''}`} tone="info" /> : null}
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHead}>
              <Feather name="list" size={18} color={theme.red} />
              <Text style={styles.sectionTitle}>Formulario del insumo</Text>
              {!edit && saved.length ? (
                <Pressable style={styles.iconButton} onPress={() => startEdit()} accessibilityLabel="Editar estructura">
                  <Feather name="edit-3" size={18} color={theme.gray700} />
                </Pressable>
              ) : null}
            </View>
            <Text style={styles.sectionHint}>Campos que se pedirán al crear o editar un insumo de este tipo</Text>

            {edit ? (
              <>
                {form.map((field, index) => (
                  <SchemaFieldEditor
                    key={field.id}
                    index={index}
                    field={field}
                    models={models}
                    siblings={form}
                    errors={errors}
                    basePath={`settings.form.${index}`}
                    variant="supply"
                    expanded={expandedId === field.id}
                    onToggle={() => setExpandedId((current) => (current === field.id ? null : field.id))}
                    onChange={(next) => updateField(index, next)}
                    onRemove={() => removeField(index)}
                  />
                ))}
                {errors['settings.form'] ? <Text style={styles.error}>{[].concat(errors['settings.form']).join(' ')}</Text> : null}
                <Pressable style={styles.add} onPress={addField}>
                  <Feather name="plus" size={18} color={theme.navyText} />
                  <Text style={styles.addText}>Agregar campo</Text>
                </Pressable>
                <View style={styles.buttons}>
                  <Button variant="light" title="Cancelar" style={styles.button} disabled={saving} onPress={() => setEdit(false)} />
                  <Button variant="save" icon="save" title="Guardar" style={styles.button} loading={saving} onPress={save} />
                </View>
              </>
            ) : (
              <>
                {saved.length === 0 ? (
                  <View style={styles.empty}>
                    <Feather name="info" size={32} color={theme.gray400} />
                    <Text style={styles.emptyTitle}>Aún no hay campos definidos</Text>
                    <Text style={styles.emptyText}>Agrega el primer campo para empezar a construir el formulario.</Text>
                  </View>
                ) : (
                  saved.map((field, index) => (
                    <Pressable key={field.id} style={styles.field} onPress={() => startEdit({ focusId: field.id })} accessibilityLabel={`Editar campo ${field.label}`}>
                      <View style={styles.number}>
                        <Text style={styles.numberText}>{index + 1}</Text>
                      </View>
                      <View style={styles.fieldBody}>
                        <Text style={styles.fieldName} numberOfLines={1}>
                          {field.label || field.field}
                        </Text>
                        <View style={styles.fieldMeta}>
                          <StatusPill label={typeLabel(field.type)} tone="info" />
                          {field.rules?.includes('required') ? <StatusPill label="Obligatorio" tone="warning" /> : null}
                          {field.type === 'photo' || (field.type === 'associated' && !field.model) ? <StatusPill label={field.cardinality === 'multiple' ? 'Varias fotos' : 'Una foto'} tone="gray" /> : null}
                          {field.type === 'selectdinamic' ? <StatusPill label={field.cardinality === 'multiple' ? 'Varios valores' : 'Un valor'} tone="gray" /> : null}
                          <Text style={styles.fieldKey}>{field.field}</Text>
                        </View>
                      </View>
                      <Feather name="chevron-right" size={18} color={theme.gray400} />
                    </Pressable>
                  ))
                )}
                <Pressable style={styles.add} onPress={() => startEdit({ withNew: true })}>
                  <Feather name="plus" size={18} color={theme.navyText} />
                  <Text style={styles.addText}>Agregar campo</Text>
                </Pressable>
              </>
            )}
          </View>
        </>
      )}
    </ScrollView>
  )
}

export default SupplyTypeSettings

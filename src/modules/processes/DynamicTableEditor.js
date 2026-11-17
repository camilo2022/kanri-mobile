import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import Button from '../../components/Button'
import StatusPill from '../../components/StatusPill'
import { InputField } from '../../components/forms'
import SchemaFieldEditor, { nextId, typeLabel } from '../../components/SchemaFieldEditor'

/**
 * Tabla dinámica de la configuración (TableDinamicComponent de la web): un nombre de tabla y una lista de columnas,
 * cada una con nombre visible, nombre valor, tipo de dato y reglas.
 *
 * Patrón móvil: en lectura cada columna es una tarjeta (tocarla abre la edición en esa columna); en edición las
 * columnas son tarjetas plegables (`SchemaFieldEditor`), hay un botón punteado "Agregar columna" y al final
 * "Guardar estructura" / "Cancelar".
 *
 * @param {Object} [props.data] - Estructura guardada { header, body: [campos] }
 * @param {Object} props.models - `model_types` del find
 * @param {Object} props.errors - Errores 422 con rutas con punto
 * @param {Function} props.onSave - (estructura) => Promise<boolean>; true si el backend la aceptó
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 12, ...cardShadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  title: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  iconButton: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  tableName: { fontFamily: font.poppinsSemi, fontSize: 13, letterSpacing: 0.4, color: t.red, marginBottom: 10 },
  column: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.input, padding: 12, backgroundColor: t.tertiaryBg, marginBottom: 8 },
  number: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface },
  numberText: { fontFamily: font.montserratBold, fontSize: 13, color: t.navyText },
  columnBody: { flex: 1, gap: 4 },
  columnName: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  columnMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  columnField: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  empty: { alignItems: 'center', paddingVertical: 20, gap: 6 },
  emptyTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.gray600 },
  emptyText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, textAlign: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: radius.button, borderWidth: 1, borderStyle: 'dashed', borderColor: t.navy, marginTop: 4 },
  addText: { fontFamily: font.poppinsSemi, fontSize: 14, color: t.navyText },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 14 },
  button: { flex: 1 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 6 },
})

const emptyColumn = (body) => ({ id: nextId(body), field: '', label: '', type: '', rules: [] })

const DynamicTableEditor = ({ data, models, errors, onSave }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const confirm = useConfirm()
  const toast = useToast()
  const [edit, setEdit] = useState(false)
  const [structure, setStructure] = useState({ header: '', body: [] })
  const [expandedId, setExpandedId] = useState(null)
  const [saving, setSaving] = useState(false)

  const saved = data?.body ?? []
  const body = structure.body

  // Abre la edición con una copia de lo guardado; `focusId` deja desplegada esa columna (o la nueva)
  const startEdit = ({ focusId = null, withNew = false } = {}) => {
    const copy = { header: data?.header ?? '', body: saved.map((field) => ({ ...field })) }
    let focus = focusId
    if (withNew) {
      const column = emptyColumn(copy.body)
      copy.body.push(column)
      focus = column.id
    }
    setStructure(copy)
    setExpandedId(focus)
    setEdit(true)
  }

  const addColumn = () =>
    setStructure((current) => {
      const column = emptyColumn(current.body)
      setExpandedId(column.id)
      return { ...current, body: [...current.body, column] }
    })

  const updateField = (index, next) => setStructure((current) => ({ ...current, body: current.body.map((item, i) => (i === index ? next : item)) }))

  const removeField = async (index) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Eliminar columna',
      message: 'Se quitará la columna de la estructura (se aplica al guardar).',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    setStructure((current) => ({ ...current, body: current.body.filter((_, i) => i !== index) }))
  }

  const save = async () => {
    setSaving(true)
    const ok = await onSave(structure)
    setSaving(false)
    if (ok) setEdit(false)
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Feather name="table" size={18} color={theme.red} />
        <Text style={styles.title}>Tabla dinámica</Text>
        {edit ? (
          <Pressable style={styles.iconButton} onPress={() => setEdit(false)} disabled={saving} accessibilityLabel="Cancelar edición">
            <Feather name="x" size={18} color={theme.gray700} />
          </Pressable>
        ) : saved.length ? (
          <Pressable style={styles.iconButton} onPress={() => startEdit()} accessibilityLabel="Editar estructura">
            <Feather name="edit-3" size={18} color={theme.gray700} />
          </Pressable>
        ) : null}
      </View>

      {edit ? (
        <>
          <InputField
            icon="database"
            label="Nombre de la tabla"
            required
            upper
            value={structure.header}
            onChangeText={(text) => setStructure((current) => ({ ...current, header: text }))}
            errors={errors['settings.schema.dinamic.header']}
            placeholder="Nombre de la tabla"
          />
          {body.map((field, index) => (
            <SchemaFieldEditor
              key={field.id}
              index={index}
              field={field}
              models={models}
              siblings={body}
              errors={errors}
              basePath={`settings.schema.dinamic.body.${index}`}
              variant="process"
              expanded={expandedId === field.id}
              onToggle={() => setExpandedId((current) => (current === field.id ? null : field.id))}
              onChange={(next) => updateField(index, next)}
              onRemove={() => removeField(index)}
            />
          ))}
          {errors['settings.schema.dinamic.body'] ? <Text style={styles.error}>{[].concat(errors['settings.schema.dinamic.body']).join(' ')}</Text> : null}
          <Pressable style={styles.add} onPress={addColumn}>
            <Feather name="plus" size={18} color={theme.navyText} />
            <Text style={styles.addText}>Agregar columna</Text>
          </Pressable>
          <View style={styles.buttons}>
            <Button variant="save" icon="save" title="Guardar" style={styles.button} loading={saving} onPress={save} />
          </View>
        </>
      ) : (
        <>
          {data?.header ? <Text style={styles.tableName}>{data.header}</Text> : null}
          {saved.length === 0 ? (
            <View style={styles.empty}>
              <Feather name="info" size={32} color={theme.gray400} />
              <Text style={styles.emptyTitle}>Aún no hay columnas definidas</Text>
              <Text style={styles.emptyText}>Agrega la primera columna para empezar a construir la tabla.</Text>
            </View>
          ) : (
            saved.map((field, index) => (
              <Pressable key={field.id} style={styles.column} onPress={() => startEdit({ focusId: field.id })} accessibilityLabel={`Editar columna ${field.label}`}>
                <View style={styles.number}>
                  <Text style={styles.numberText}>{index + 1}</Text>
                </View>
                <View style={styles.columnBody}>
                  <Text style={styles.columnName} numberOfLines={1}>
                    {field.label || field.field}
                  </Text>
                  <View style={styles.columnMeta}>
                    <StatusPill label={typeLabel(field.type)} tone="info" />
                    {field.rules?.includes('required') ? <StatusPill label="Obligatorio" tone="warning" /> : null}
                    <Text style={styles.columnField}>{field.field}</Text>
                  </View>
                </View>
                <Feather name="chevron-right" size={18} color={theme.gray400} />
              </Pressable>
            ))
          )}
          <Pressable style={styles.add} onPress={() => startEdit({ withNew: true })}>
            <Feather name="plus" size={18} color={theme.navyText} />
            <Text style={styles.addText}>Agregar columna</Text>
          </Pressable>
        </>
      )}
    </View>
  )
}

export default DynamicTableEditor

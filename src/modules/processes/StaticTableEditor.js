import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import Button from '../../components/Button'
import { InputField } from '../../components/forms'
import SchemaFieldEditor, { nextId, typeLabel } from '../../components/SchemaFieldEditor'

/**
 * Tabla estática de la configuración (TableStaticComponent de la web, simplificada para el celular).
 * La estructura es { header: { label, colspan, rowspan }, body: [fila: [celda]] }. Una celda es un encabezado
 * (`cell: 'th'`, con `label`) o un campo de datos (`cell: 'td'`, con `field`, `type` y `rules`), y ocupa
 * `colspan` columnas y `rowspan` filas.
 *
 * Adaptación: la web acomoda cada celda nueva en el primer hueco; aquí cada celda se agrega a la fila que se elija
 * (o a una fila nueva) y todo se guarda junto. En lectura se dibuja una vista previa de la tabla por columnas.
 * Al guardar se validan los tamaños como en la web (ancho mínimo = fila más ancha, celdas dentro del ancho).
 *
 * @param {Object} [props.data] - Estructura guardada
 * @param {Object} props.models - `model_types` del find
 * @param {Object} props.errors - Errores 422 con rutas con punto
 * @param {Function} props.onSave - (estructura) => Promise<boolean>
 */
const makeStyles = (t) => ({
  card: {
    backgroundColor: t.surface,
    borderRadius: radius.card,
    padding: 12,
    ...cardShadow,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  title: {
    flex: 1,
    fontFamily: font.montserratBold,
    fontSize: 15,
    color: t.textEmphasis,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.tertiaryBg,
  },
  remove: { backgroundColor: t.dangerSoft },
  tableName: {
    fontFamily: font.poppinsSemi,
    fontSize: 13,
    letterSpacing: 0.4,
    color: t.red,
  },
  meta: {
    fontFamily: font.inter,
    fontSize: 12,
    color: t.textMuted,
    marginBottom: 10,
  },
  row: {
    borderRadius: radius.input,
    padding: 12,
    marginBottom: 10,
    backgroundColor: t.tertiaryBg,
  },
  rowHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  rowTitle: {
    fontFamily: font.poppinsSemi,
    fontSize: 12,
    letterSpacing: 0.6,
    color: t.textMuted,
    textTransform: 'uppercase',
  },
  grid: {
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: radius.input,
    overflow: 'hidden',
  },
  gridRow: { flexDirection: 'row' },
  gridCell: {
    minWidth: 0,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 6,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
    borderWidth: 0.5,
    borderColor: t.border,
    backgroundColor: t.surface,
  },
  gridCellTh: { backgroundColor: t.tertiaryBg },
  gridText: {
    fontFamily: font.inter,
    fontSize: 12,
    lineHeight: 16,
    color: t.gray700,
    textAlign: 'center',
  },
  gridTextTh: {
    fontFamily: font.poppinsSemi,
    fontSize: 12,
    lineHeight: 16,
    color: t.textEmphasis,
  },
  gridType: {
    fontFamily: font.inter,
    fontSize: 10,
    lineHeight: 13,
    color: t.textMuted,
  },
  cellEdit: {
    borderRadius: radius.card,
    padding: 14,
    marginBottom: 10,
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
  },
  cellHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  cellNumber: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  cellNumberText: { fontFamily: font.montserratBold, fontSize: 14, color: t.navyText },
  cellBody: { flex: 1, gap: 2 },
  cellKind: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  cellTitle: {
    fontFamily: font.montserratBold,
    fontSize: 14,
    color: t.textEmphasis,
  },
  sizeBlock: {
    borderTopWidth: 1,
    borderTopColor: t.border,
    paddingTop: 14,
    marginTop: 2,
  },
  sizeTitle: {
    fontFamily: font.poppinsSemi,
    fontSize: 12,
    letterSpacing: 0.6,
    color: t.textMuted,
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  spans: { flexDirection: 'row', gap: 12 },
  span: { flex: 1 },
  empty: { alignItems: 'center', paddingVertical: 20, gap: 6 },
  emptyTitle: {
    fontFamily: font.montserratBold,
    fontSize: 14,
    color: t.gray600,
  },
  emptyText: {
    fontFamily: font.inter,
    fontSize: 12,
    color: t.textMuted,
    textAlign: 'center',
  },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  add: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: radius.button,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: t.navy,
  },
  addText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 14 },
  button: { flex: 1 },
})

const EMPTY = { header: { label: '', colspan: 1, rowspan: 1 }, body: [] }

// Botón punteado para agregar una celda (fuera del componente para no recrearlo en cada render)
const AddButton = ({ styles, color, label, icon, onPress }) => (
  <Pressable style={styles.add} onPress={onPress}>
    <Feather name={icon} size={16} color={color} />
    <Text style={styles.addText}>{label}</Text>
  </Pressable>
)

// Siguiente id libre entre todas las celdas de la tabla
const nextCellId = (body) => nextId(body.flat())

const StaticTableEditor = ({ data, models, errors, onSave }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const confirm = useConfirm()
  const toast = useToast()
  const [edit, setEdit] = useState(false)
  const [structure, setStructure] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  // Validaciones de tamaño hechas en el celular antes de enviar (la web también las aplica al escribir)
  const [localErrors, setLocalErrors] = useState({})

  const saved = data?.body ?? []
  const hasData = saved.length > 0 || !!data?.header?.label

  const startEdit = () => {
    setLocalErrors({})
    setStructure({
      header: { ...EMPTY.header, ...(data?.header ?? {}) },
      body: saved.map((row) => row.map((cell) => ({ ...cell }))),
    })
    setEdit(true)
  }

  const setHeader = (patch) =>
    setStructure((current) => ({
      ...current,
      header: { ...current.header, ...patch },
    }))

  const setCell = (r, c, next) =>
    setStructure((current) => ({
      ...current,
      body: current.body.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? next : cell)) : row)),
    }))

  const addCell = (r, kind) =>
    setStructure((current) => {
      const cell =
        kind === 'th'
          ? {
              cell: 'th',
              id: nextCellId(current.body),
              label: '',
              colspan: 1,
              rowspan: 1,
            }
          : {
              cell: 'td',
              id: nextCellId(current.body),
              type: '',
              field: '',
              rules: [],
              colspan: 1,
              rowspan: 1,
            }
      // r === null → fila nueva
      const body = r === null ? [...current.body, [cell]] : current.body.map((row, i) => (i === r ? [...row, cell] : row))
      return { ...current, body }
    })

  const removeCell = async (r, c) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Eliminar celda',
      message: 'Se quitará la celda de la estructura (se aplica al guardar).',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    // Una fila que se queda sin celdas desaparece
    setStructure((current) => ({
      ...current,
      body: current.body.map((row, i) => (i === r ? row.filter((_, j) => j !== c) : row)).filter((row) => row.length > 0),
    }))
  }

  // Columnas mínimas de la tabla: la fila más ancha (la web no deja bajar el ancho del encabezado de ese valor)
  const minColspan = Math.max(1, ...structure.body.map((row) => row.reduce((sum, cell) => sum + (Number(cell.colspan) || 1), 0)))

  const save = async () => {
    // Los tamaños vacíos se guardan como 1
    const clean = {
      header: {
        ...structure.header,
        colspan: Number(structure.header.colspan) || 1,
        rowspan: Number(structure.header.rowspan) || 1,
      },
      body: structure.body.map((row) =>
        row.map((cell) => ({
          ...cell,
          colspan: Number(cell.colspan) || 1,
          rowspan: Number(cell.rowspan) || 1,
        })),
      ),
    }
    // Mismas reglas de tamaño que la web: el nombre es obligatorio, el ancho no baja de la fila más ancha y
    // ninguna celda puede ocupar más columnas que la tabla
    const problems = {}
    if (!String(clean.header.label ?? '').trim()) problems.header = ['Es obligatorio.']
    if (clean.header.colspan < minColspan) problems.colspan = [`Mínimo ${minColspan} (la fila más ancha ocupa ${minColspan} columnas).`]
    if (clean.body.some((row) => row.some((cell) => cell.colspan > clean.header.colspan))) problems.cell = true
    if (Object.keys(problems).length) {
      setLocalErrors(problems)
      toast.error(problems.cell ? 'Una celda ocupa más columnas que la tabla' : 'Revisa el nombre y las columnas de la tabla')
      return
    }
    setLocalErrors({})
    setSaving(true)
    const ok = await onSave(clean)
    setSaving(false)
    if (ok) setEdit(false)
  }

  const numberInput = (value, onChange) => ({
    value: String(value ?? ''),
    onChangeText: (text) => onChange(text.replace(/[^0-9]/g, '')),
    keyboardType: 'number-pad',
  })

  // Vista previa: el ancho de cada columna alcanza para el texto más largo de una celda (sin partirlo en dos líneas)
  const cellText = (cell) => (cell.cell === 'th' ? cell.label : `${cell.field}${cell.rules?.includes('required') ? ' *' : ''}`) ?? ''
  const colWidth = Math.min(220, Math.max(96, ...saved.flat().map((cell) => Math.ceil((String(cellText(cell)).length * 7.5 + 20) / (Number(cell.colspan) || 1)))))
  const previewCols = Math.max(Number(data?.header?.colspan) || 1, ...saved.map((row) => row.reduce((sum, cell) => sum + (Number(cell.colspan) || 1), 0)))

  const tds = structure.body.flat().filter((cell) => cell.cell === 'td')

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Feather name="grid" size={18} color={theme.red} />
        <Text style={styles.title}>Tabla estática</Text>
        {!edit ? (
          <Pressable style={styles.iconButton} onPress={startEdit} accessibilityLabel="Editar estructura">
            <Feather name="edit-3" size={18} color={theme.gray700} />
          </Pressable>
        ) : (
          <Pressable style={styles.iconButton} onPress={() => setEdit(false)} disabled={saving} accessibilityLabel="Cancelar edición">
            <Feather name="x" size={18} color={theme.gray700} />
          </Pressable>
        )}
      </View>

      {edit ? (
        <>
          <InputField
            icon="database"
            label="Nombre de la tabla"
            required
            upper
            value={structure.header.label}
            onChangeText={(text) => setHeader({ label: text })}
            errors={errors['settings.schema.static.header.label'] ?? errors['settings.schema.static.header'] ?? localErrors.header}
            placeholder="Nombre de la tabla"
          />
          <View style={styles.spans}>
            <View style={styles.span}>
              <InputField
                icon="columns"
                label="Columnas"
                required
                {...numberInput(structure.header.colspan, (value) => setHeader({ colspan: value }))}
                errors={errors['settings.schema.static.header.colspan'] ?? localErrors.colspan}
              />
            </View>
            <View style={styles.span}>
              <InputField
                icon="menu"
                label="Filas"
                required
                {...numberInput(structure.header.rowspan, (value) => setHeader({ rowspan: value }))}
                errors={errors['settings.schema.static.header.rowspan']}
              />
            </View>
          </View>

          {structure.body.map((row, r) => (
            <View key={r} style={styles.row}>
              <View style={styles.rowHead}>
                <Text style={styles.rowTitle}>Fila {r + 1}</Text>
              </View>
              {row.map((cell, c) => {
                const basePath = `settings.schema.static.body.${r}.${c}`
                return (
                  <View key={cell.id} style={styles.cellEdit}>
                    <View style={styles.cellHead}>
                      <View style={styles.cellNumber}>
                        <Text style={styles.cellNumberText}>{c + 1}</Text>
                      </View>
                      <View style={styles.cellBody}>
                        <Text style={styles.cellTitle} numberOfLines={1}>
                          {(cell.cell === 'th' ? cell.label : cell.field) || (cell.cell === 'th' ? 'Nuevo encabezado' : 'Nuevo campo')}
                        </Text>
                        <Text style={styles.cellKind}>{cell.cell === 'th' ? 'Encabezado' : 'Campo'}</Text>
                      </View>
                      <Pressable style={[styles.iconButton, styles.remove]} onPress={() => removeCell(r, c)} accessibilityLabel="Eliminar celda">
                        <Feather name="trash-2" size={18} color={theme.danger} />
                      </Pressable>
                    </View>
                    {cell.cell === 'th' ? (
                      <InputField
                        icon="type"
                        label="Nombre visible"
                        required
                        upper
                        value={cell.label}
                        onChangeText={(text) => setCell(r, c, { ...cell, label: text })}
                        errors={errors[`${basePath}.label`]}
                      />
                    ) : (
                      <SchemaFieldEditor
                        index={c}
                        field={cell}
                        models={models}
                        siblings={tds}
                        errors={errors}
                        basePath={basePath}
                        variant="process"
                        noLabel
                        flat
                        preserve={['cell', 'colspan', 'rowspan']}
                        onChange={(next) => setCell(r, c, next)}
                      />
                    )}
                    {errors[`${basePath}.cell`] ? <InputField label="Tipo de celda" value={cell.cell} editable={false} errors={errors[`${basePath}.cell`]} /> : null}
                    <View style={styles.sizeBlock}>
                      <Text style={styles.sizeTitle}>Tamaño en la tabla</Text>
                      <View style={styles.spans}>
                        <View style={styles.span}>
                          <InputField
                            icon="columns"
                            label="Columnas que ocupa"
                            {...numberInput(cell.colspan, (value) => setCell(r, c, { ...cell, colspan: value }))}
                            errors={errors[`${basePath}.colspan`]}
                          />
                        </View>
                        <View style={styles.span}>
                          <InputField
                            icon="menu"
                            label="Filas que ocupa"
                            {...numberInput(cell.rowspan, (value) => setCell(r, c, { ...cell, rowspan: value }))}
                            errors={errors[`${basePath}.rowspan`]}
                          />
                        </View>
                      </View>
                    </View>
                  </View>
                )
              })}
              <View style={styles.addRow}>
                <AddButton styles={styles} color={theme.navyText} icon="plus" label="Encabezado" onPress={() => addCell(r, 'th')} />
                <AddButton styles={styles} color={theme.navyText} icon="plus" label="Campo" onPress={() => addCell(r, 'td')} />
              </View>
            </View>
          ))}

          <Text style={styles.meta}>Nueva fila que empieza con…</Text>
          <View style={styles.addRow}>
            <AddButton styles={styles} color={theme.navyText} icon="plus-circle" label="Un encabezado" onPress={() => addCell(null, 'th')} />
            <AddButton styles={styles} color={theme.navyText} icon="plus-circle" label="Un campo" onPress={() => addCell(null, 'td')} />
          </View>
          <View style={styles.buttons}>
            <Button variant="save" icon="save" title="Guardar" style={styles.button} loading={saving} onPress={save} />
          </View>
        </>
      ) : !hasData ? (
        <View style={styles.empty}>
          <Feather name="info" size={32} color={theme.gray400} />
          <Text style={styles.emptyTitle}>Aún no hay estructura definida</Text>
          <Text style={styles.emptyText}>Toca el lápiz para construir la tabla estática.</Text>
        </View>
      ) : (
        <>
          <Text style={styles.tableName}>{data?.header?.label}</Text>
          <Text style={styles.meta}>
            {data?.header?.colspan ?? 1} columna(s) · {data?.header?.rowspan ?? 1} fila(s)
          </Text>
          {/* Vista previa como la de la web: cada celda ocupa el ancho de sus columnas (el alto por filas no se dibuja) */}
          <Text style={styles.rowTitle}>Vista previa</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator nestedScrollEnabled contentContainerStyle={{ minWidth: '100%' }}>
            <View style={[styles.grid, { minWidth: previewCols * colWidth }]}>
              {saved.map((row, r) => (
                <View key={r} style={styles.gridRow}>
                  {row.map((cell) => {
                    const span = Number(cell.colspan) || 1
                    // Todas las columnas miden lo mismo: cada celda ocupa el ancho de sus columnas
                    return (
                      <View
                        key={cell.id}
                        style={[
                          styles.gridCell,
                          cell.cell === 'th' && styles.gridCellTh,
                          {
                            flexGrow: span,
                            flexShrink: 0,
                            flexBasis: span * colWidth,
                            minWidth: span * colWidth,
                          },
                        ]}
                      >
                        <Text style={[styles.gridText, cell.cell === 'th' && styles.gridTextTh]} numberOfLines={1}>
                          {cellText(cell)}
                        </Text>
                        {cell.cell === 'th' ? null : <Text style={styles.gridType}>{typeLabel(cell.type)}</Text>}
                      </View>
                    )
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        </>
      )}
    </View>
  )
}

export default StaticTableEditor

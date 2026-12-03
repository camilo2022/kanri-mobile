import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { DateField, InputField, SelectField, SwitchField } from '../../components/forms'
import ErrorNote from './ErrorNote'
import { cellErrors, rowErrors, selectOptions } from './sheetModel'

/**
 * Campos de la ficha: un control por tipo de campo de la estructura (text, number, date, textarea, boolean, select,
 * selectdinamic y derived), más las tablas dinámica (filas como tarjetas) y estática (celdas apiladas). Así no hay
 * tablas anchas ni scroll horizontal en el celular.
 */
const makeStyles = (t) => ({
  card: { borderWidth: 1, borderColor: t.border, borderRadius: 16, padding: 14, marginBottom: 12, backgroundColor: t.surface },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  rowTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  plus: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  trash: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.dangerSoft },
  add: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 14, height: 40, borderRadius: 999, borderWidth: 1, borderColor: t.navyText, marginBottom: 12 },
  addText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  disabledAdd: { opacity: 0.4 },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginBottom: 12 },
  groupLabel: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 4 },
  headerText: { fontFamily: font.montserratBold, fontSize: 15, color: t.red, marginBottom: 10, textTransform: 'uppercase' },
  table: { borderWidth: 1, borderColor: t.borderStrong ?? t.border, borderRadius: 12, overflow: 'hidden', backgroundColor: t.surface },
  tableRow: { flexDirection: 'row' },
  tableCell: { padding: 8, borderRightWidth: 1, borderBottomWidth: 1, borderColor: t.border, justifyContent: 'center' },
  tableTh: { backgroundColor: t.tertiaryBg },
  tableTd: { backgroundColor: t.surface },
  tableHeader: { alignItems: 'center' },
  thText: { fontFamily: font.montserratBold, fontSize: 12, color: t.textEmphasis },
  headerLabel: { textAlign: 'center', textTransform: 'uppercase', color: t.red },
  derivedText: { fontFamily: font.montserrat, fontSize: 13, color: t.textEmphasis, textAlign: 'center', minHeight: 24, textAlignVertical: 'center' },
  cellIcon: { position: 'absolute', right: 5, top: 0, bottom: 0, justifyContent: 'center' },
  cellError: { backgroundColor: t.dangerSoft, paddingRight: 24 },
  cellMessage: { fontFamily: font.inter, fontSize: 11, lineHeight: 14, color: t.danger, textAlign: 'center', paddingHorizontal: 2, paddingBottom: 4 },
  star: { color: t.danger },
  message: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
})

const rulesRequired = (field) => (field.rules ?? []).includes('required')

/**
 * Un campo de la ficha. `derivedList` (solo derived) es la lista del catálogo si el valor derivado es una lista; si
 * no, el valor se muestra solo lectura.
 */
export const SheetField = ({ field, value, options = [], derivedList = null, disabled = false, errors = [], onChange, label, bare = false }) => {
  const styles = useStyles(makeStyles)
  const required = rulesRequired(field)
  const title = label ?? field.label
  if (field.type === 'textarea') {
    return (
      <InputField
        deferred
        label={title}
        required={required}
        errors={errors}
        value={value ?? ''}
        onChangeText={onChange}
        multiline
        textAlignVertical="top"
        editable={!disabled}
        style={bare ? undefined : { minHeight: 80 }}
        bare={bare}
        placeholder={bare ? '' : 'Ingrese...'}
      />
    )
  }
  if (field.type === 'boolean') {
    return (
      <SwitchField
        label={title}
        value={value === true || value === 'true' || value === '1' || value === 1}
        onValueChange={(next) => !disabled && onChange(next)}
        errors={errors}
      />
    )
  }
  if (field.type === 'date') {
    return (
      <DateField label={title} required={required} errors={errors} value={value} onChange={(next) => !disabled && onChange(next)} disabled={disabled} bare={bare} />
    )
  }
  if (field.type === 'derived') {
    if (derivedList) {
      const list = derivedList.map((item) => ({
        value: item.id,
        label: !item.settings?.code ? item.name : `${item.settings.code} - ${item.name}`,
      }))
      return (
        <SelectField label={title} required={required} errors={errors} value={value} options={list} onChange={(next) => !disabled && onChange(next)} placeholder="Seleccione una opción" bare={bare} disabled={disabled} />
      )
    }
    if (bare) {
      // En una celda el derivado es solo texto: no se puede tocar ni escribir en él
      const text = value?.name ?? value
      return <Text style={styles.derivedText}>{text === null || text === undefined ? '' : String(text)}</Text>
    }
    return <InputField label={title} errors={errors} value={value?.name ?? value ?? ''} onChangeText={() => {}} editable={false} />
  }
  if (field.type === 'select' || field.type === 'selectdinamic') {
    return (
      <SelectField
        label={title}
        required={required}
        errors={errors}
        value={value ?? null}
        options={options}
        clearable
        bare={bare}
        disabled={disabled}
        onChange={(next) => !disabled && onChange(next ?? null)}
        placeholder="Seleccione una opción"
      />
    )
  }
  // text, number y el resto: texto plano; los números se mandan como texto (lo recibe el backend igual)
  return (
    <InputField
      deferred
      label={title}
      required={required}
      errors={errors}
      value={value === null || value === undefined ? '' : String(value)}
      onChangeText={(next) => !disabled && onChange(next)}
      keyboardType={field.type === 'number' ? 'decimal-pad' : 'default'}
      editable={!disabled}
      bare={bare}
      placeholder={bare ? '' : 'Ingrese...'}
    />
  )
}

/** Lista de un derivado (si el catálogo de su columna trae una lista); null si es un valor simple */
const derivedListFor = (field, row, models, catalogsData) => {
  const dependModel = Object.values(models ?? {}).find((model) => model.field === field.depend)
  const parent = Object.values(models ?? {}).find((model) => model.model === dependModel?.param)
  const key = dependModel?.param ? `${dependModel.model}_${row[parent?.field]}` : dependModel?.model
  const column = String(field.column ?? '').replace(/_id$/, '')
  const value = catalogsData[key]?.[row[field.depend]]?.[column]
  return Array.isArray(value) ? value : null
}

const DYN_WIDTH = 160
const BOOL_WIDTH = 100 // una columna de solo un check no necesita tanto ancho
const TRASH_WIDTH = 48
// Ancho fijo de cada columna, igual en todas las filas (con ancho flexible cada fila repartía distinto según su contenido y
// las columnas quedaban chuecas). Las de check son angostas; las demás se reparten el ancho disponible, con 160 como mínimo.
const columnWidths = (body, boxWidth) => {
  const checks = body.filter((field) => field.type === 'boolean').length
  const others = body.length - checks
  const free = boxWidth - 2 - TRASH_WIDTH - checks * BOOL_WIDTH
  const wide = others > 0 ? Math.max(DYN_WIDTH, Math.floor(free / others)) : DYN_WIDTH
  return Object.fromEntries(body.map((field) => [field.field, field.type === 'boolean' ? BOOL_WIDTH : wide]))
}

/**
 * Tabla dinámica: una tabla con una columna por campo y una fila por registro. Al cambiar un campo, la fila se recalcula en el padre
 * (derivados e hijos). Los selectdinamic con `param` piden su catálogo dependiente al abrir la fila.
 */
export const SheetDynamicRows = ({ table, index, rows, models, catalogsData, disabled, errors, onChangeCell, onAddRow, onDeleteRow, ensureDependent }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const body = useMemo(() => table?.body ?? [], [table])
  const list = useMemo(() => Object.values(rows ?? {}), [rows])
  const [boxWidth, setBoxWidth] = useState(0)
  const widths = useMemo(() => columnWidths(body, boxWidth), [body, boxWidth])
  const columnStyle = (field) => ({ width: widths[field.field], flexGrow: 0, flexShrink: 0 })
  const tableWidth = body.reduce((sum, field) => sum + widths[field.field], TRASH_WIDTH)
  // Si la tabla tiene una sola columna con el mismo nombre del encabezado, no se repite el título
  const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase()
  const showHeader = !!table?.header && !(body.length === 1 && same(table.header, body[0].label))

  useEffect(() => {
    list.forEach((row) => body.forEach((field) => field.param && ensureDependent(field, row)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, body])

  return (
    <View onLayout={(event) => setBoxWidth(Math.floor(event.nativeEvent.layout.width))}>
      {body.length === 0 ? <Text style={styles.empty}>Tabla no definida</Text> : null}
      {body.length > 0 ? (
        <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator>
          <View style={[styles.table, { width: tableWidth }]}>
            {showHeader ? (
              <View style={styles.tableRow}>
                <View style={[styles.tableCell, styles.tableTh, styles.tableHeader, { flexGrow: 1 }]}>
                  <Text style={[styles.thText, styles.headerLabel]}>{table.header}</Text>
                </View>
              </View>
            ) : null}
            <View style={styles.tableRow}>
              {body.map((field) => (
                <View key={field.field} style={[styles.tableCell, styles.tableTh, styles.tableHeader, columnStyle(field)]}>
                  <Text style={[styles.thText, { textAlign: 'center' }]}>
                    {field.label}
                    {rulesRequired(field) ? <Text style={styles.star}> *</Text> : null}
                  </Text>
                </View>
              ))}
              <View style={[styles.tableCell, styles.tableTh, styles.tableHeader, { width: TRASH_WIDTH }]}>
                <Pressable onPress={onAddRow} disabled={disabled} style={[styles.plus, disabled && styles.disabledAdd]} accessibilityLabel="Agregar fila">
                  <Feather name="plus" size={18} color={theme.navyText} />
                </Pressable>
              </View>
            </View>
            {list.length === 0 ? (
              <View style={styles.tableRow}>
                <View style={[styles.tableCell, { flexGrow: 1 }]}>
                  <Text style={styles.empty}>Sin registros</Text>
                </View>
              </View>
            ) : null}
            {list.map((row) => (
              <View key={row.id} style={styles.tableRow}>
                {body.map((field) => {
                  const parentModel = Object.values(models ?? {}).find((model) => model.model === field.param)?.field
                  const isParamReady = (!field.param || !!row[parentModel]) && (field.type !== 'derived' || !!row[field.depend])
                  // El backend marca el error con el id del detalle y el id de la fila (TechnicalSheetUpdateRequest)
                  const cellErrs = rowErrors(errors, index, row.id, field.field)
                  return (
                    <View key={`${row.id}-${field.field}`} style={[styles.tableCell, styles.tableTd, columnStyle(field), field.type === 'boolean' && { alignItems: 'center' }, (cellErrs ?? []).length > 0 && styles.cellError]}>
                      {/* Los campos editables traen un hueco para su aviso de error que en la celda sobra; el texto de solo lectura no lo trae y se cortaría */}
                      <View style={field.type === 'derived' && !derivedListFor(field, row, models, catalogsData) ? undefined : { marginBottom: -16 }}>
                        <SheetField
                          bare
                          field={field}
                          label=""
                          value={row[field.field]}
                          options={field.type === 'select' || field.type === 'selectdinamic' ? selectOptions(field, catalogsData, models, row) : []}
                          derivedList={field.type === 'derived' ? derivedListFor(field, row, models, catalogsData) : null}
                          disabled={disabled || !isParamReady}
                          errors={[]}
                          onChange={(value) => onChangeCell(row.id, field.field, value)}
                        />
                      </View>
                      {(cellErrs ?? []).length > 0 ? <Text style={styles.cellMessage}>{[].concat(cellErrs).join(' ')}</Text> : null}
                      <ErrorNote variant="popover" messages={cellErrs} size={15} style={styles.cellIcon} />
                    </View>
                  )
                })}
                <View style={[styles.tableCell, styles.tableTd, { width: TRASH_WIDTH, alignItems: 'center' }]}>
                  <Pressable onPress={() => onDeleteRow(row.id)} disabled={disabled} style={styles.trash} accessibilityLabel="Eliminar fila">
                    <Feather name="trash-2" size={16} color={theme.danger} />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}
    </View>
  )
}

/**
 * Tabla estática: una tabla de verdad, con el encabezado y las celdas ocupando el ancho de sus columnas (`colspan`);
 * las celdas `th` son títulos y las `td` llevan el campo para llenar. Si no cabe en la pantalla, se desliza de lado.
 * Como en la web, aquí no hay derivados ni dependencias (selectdinamic sin param).
 */
const COL_WIDTH = 120

export const SheetStaticFields = ({ table, index, values, models, catalogsData, disabled, errors, onChangeCell }) => {
  const styles = useStyles(makeStyles)
  const body = table?.body ?? []
  const row = values ?? {}
  const spanOf = (cell) => Number(cell.colspan) || 1
  const cols = Math.max(Number(table?.header?.colspan) || 1, ...body.map((cells) => cells.reduce((sum, cell) => sum + spanOf(cell), 0)))
  const width = (span) => ({ flexGrow: span, flexShrink: 0, flexBasis: span * COL_WIDTH, minWidth: span * COL_WIDTH })
  return (
    <View>
      {body.length === 0 ? <Text style={styles.empty}>Aún no hay una estructura definida</Text> : null}
      {body.length > 0 ? (
        <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator contentContainerStyle={{ minWidth: '100%' }}>
          <View style={[styles.table, { minWidth: cols * COL_WIDTH }]}>
            {table?.header?.label ? (
              <View style={styles.tableRow}>
                <View style={[styles.tableCell, styles.tableTh, styles.tableHeader, width(cols)]}>
                  <Text style={[styles.thText, styles.headerLabel]}>{table.header.label}</Text>
                </View>
              </View>
            ) : null}
            {body.map((cells, rowIndex) => (
              <View key={rowIndex} style={styles.tableRow}>
                {cells.map((cell, cellIndex) => {
                  const span = spanOf(cell)
                  if (cell.cell === 'th') {
                    // El asterisco va en el título cuando el campo que le sigue es obligatorio
                    const next = cells.slice(cellIndex + 1).find((item) => item.cell !== 'th')
                    return (
                      <View key={cellIndex} style={[styles.tableCell, styles.tableTh, styles.tableHeader, width(span)]}>
                        <Text style={[styles.thText, { textAlign: 'center' }]}>
                          {cell.label}
                          {next && rulesRequired(next) ? <Text style={styles.star}> *</Text> : null}
                        </Text>
                      </View>
                    )
                  }
                  const type = cell.type === 'derived' ? 'text' : cell.type
                  const cellErrs = cellErrors(errors, index, cell.field) ?? []
                  return (
                    <View key={cellIndex} style={[styles.tableCell, styles.tableTd, width(span), type === 'boolean' && { alignItems: 'center' }, cellErrs.length > 0 && styles.cellError]}>
                      <View style={{ marginBottom: -16 }}>
                        <SheetField
                          bare
                          field={{ ...cell, type, rules: cell.rules ?? [] }}
                          label=""
                          value={row[cell.field]}
                          options={type === 'select' || type === 'selectdinamic' ? selectOptions({ ...cell, type }, catalogsData, models, row) : []}
                          disabled={disabled}
                          errors={[]}
                          onChange={(value) => onChangeCell(cell.field, value)}
                        />
                      </View>
                      {cellErrs.length > 0 ? <Text style={styles.cellMessage}>{[].concat(cellErrs).join(' ')}</Text> : null}
                      <ErrorNote variant="popover" messages={cellErrs} size={15} style={styles.cellIcon} />
                    </View>
                  )
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}
    </View>
  )
}

import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import useOptions from '../hooks/useOptions'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { cardShadow, radius } from '../theme/layout'
import StatusPill from './StatusPill'
import { DateField, FieldLabel, InputField, SelectField, SwitchField } from './forms'
import Appear from './Appear'

/**
 * Editor de UN campo de un esquema (la columna de TableDinamicComponent, la celda de datos de TableStaticComponent
 * y el campo de supplyTypes/Settings.js de la web, con sus FieldRules). Lo usan las configuraciones de procesos
 * (tablas) y de tipos de insumo (formulario del insumo).
 *
 * En el celular cada campo es una tarjeta: encabezado con número, nombre, tipo y botón de eliminar; tocarlo
 * pliega o despliega el detalle (así una estructura larga no obliga a desplazarse por todos los campos).
 *
 * Un campo es { id, label, field, type, rules: [], options?, model?, path?, param?, cardinality?, depend?, column? }.
 * Las reglas se guardan como textos de Laravel ('required', 'min:3', 'in:a,b', 'exists:...').
 *
 * Props:
 *  field      campo actual · onChange(campoNuevo) · onRemove()
 *  errors     errores 422 con rutas con punto ('settings.form.0.label') · basePath: ruta del campo en el payload
 *  models     `model_types` que devuelve el find del backend
 *  siblings   los otros campos (para el tipo "derivado")
 *  variant    'process' | 'supply' ('supply' agrega cantidad de valores y el padre asociado)
 *  preserve   claves que sobreviven al cambio de tipo (colspan, rowspan, cell en la tabla estática)
 *  noLabel    las celdas de datos de la tabla estática no tienen nombre visible
 *  expanded   si viene, el padre controla el plegado (con onToggle); si no, siempre desplegado
 *  flat       sin tarjeta ni encabezado propios: solo los campos (la celda de la tabla estática ya trae su contenedor y su título)
 */
export const FIELD_TYPES = [
  { value: 'text', label: 'Texto corto (text)', short: 'Texto' },
  { value: 'textarea', label: 'Área de texto (textarea)', short: 'Texto largo' },
  { value: 'number', label: 'Número (number)', short: 'Número' },
  { value: 'date', label: 'Fecha (date)', short: 'Fecha' },
  { value: 'datetime', label: 'Fecha y hora (datetime)', short: 'Fecha y hora' },
  { value: 'boolean', label: 'Sí / No (boolean)', short: 'Sí / No' },
  { value: 'select', label: 'Select estático (opciones definidas)', short: 'Lista fija' },
  { value: 'selectdinamic', label: 'Select dinámico (dependiente de modelo)', short: 'Lista del sistema' },
  { value: 'derived', label: 'Campo derivado (calculado desde otra columna)', short: 'Derivado', onlyProcess: true },
  { value: 'photo', label: 'Foto (imagen)', short: 'Foto', onlySupply: true },
  { value: 'associated', label: 'Asociado a (depende de otro campo)', short: 'Asociado', onlySupply: true },
]

/** Nombre corto de un tipo para las etiquetas de las tarjetas. */
export const typeLabel = (type) => FIELD_TYPES.find((item) => item.value === type)?.short ?? type ?? 'Sin tipo'

// Reglas que la web agrega al elegir el tipo de una celda de la tabla estática
const STATIC_DEFAULT_RULES = { text: ['string'], textarea: ['string'], number: ['numeric'], date: ['date'], datetime: ['date'] }

// Reglas con valor: con 'min:3' → getRule(rules, 'min') = '3'
export const getRule = (rules, key) => {
  const rule = (rules ?? []).find((item) => item.startsWith(`${key}:`))
  return rule ? rule.slice(key.length + 1) : ''
}

// Pone, cambia o quita (valor vacío) una regla con valor
export const setRule = (rules, key, value) => {
  const rest = (rules ?? []).filter((item) => !item.startsWith(`${key}:`))
  return value === '' || value === null || value === undefined ? rest : [...rest, `${key}:${value}`]
}

// Siguiente id libre dentro de una lista de campos
export const nextId = (items) => {
  const used = new Set(items.map((item) => item.id))
  let id = 1
  while (used.has(id)) id++
  return id
}

const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: t.border, ...cardShadow },
  flat: { marginBottom: 0, padding: 0, borderWidth: 0, shadowOpacity: 0, elevation: 0, backgroundColor: 'transparent' },
  flatBody: { marginTop: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  number: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  numberText: { fontFamily: font.montserratBold, fontSize: 14, color: t.navyText },
  headBody: { flex: 1, gap: 4 },
  headTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  headMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  headField: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  iconButton: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  remove: { backgroundColor: t.dangerSoft },
  body: { marginTop: 16 },
  section: { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 14, marginTop: 2 },
  sectionTitle: { fontFamily: font.poppinsSemi, fontSize: 12, letterSpacing: 0.6, color: t.textMuted, textTransform: 'uppercase', marginBottom: 12 },
  optionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  optionInput: { flex: 1 },
  optionRemove: { marginTop: 30 },
  addOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: radius.button,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: t.navy,
    marginBottom: 12,
  },
  addOptionText: { fontFamily: font.poppinsSemi, fontSize: 14, color: t.navyText },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  errorText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
})

const ErrorList = ({ errors }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return [].concat(errors ?? []).map((message, index) => (
    <View key={index} style={styles.errorRow}>
      <Feather name="alert-circle" size={13} color={theme.danger} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  ))
}

// Select de los registros del padre asociado (categoría de una subcategoría, tipo de proveedor…)
const ParentSelect = ({ entry, entryKey, value, onChange, label }) => {
  const { options } = useOptions({
    url: entry.url.replace(/\{[^}]+\}/g, '0'),
    params: { with_trashed: false },
    listKey: entryKey,
    label: 'name',
  })
  return <SelectField icon="link" label={label} value={value ? Number(value) : null} onChange={onChange} options={options} />
}

const OptionsEditor = ({ field, onChange, errors }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  // Se conservan las filas vacías mientras se escribe; al campo solo pasan las que tienen texto
  const [items, setItems] = useState(() => {
    const saved = Object.values(field.options ?? {})
    return saved.length ? saved : ['']
  })

  const commit = (next) => {
    setItems(next)
    const clean = next.map((item) => item.trim()).filter(Boolean)
    const options = Object.fromEntries(clean.map((item) => [item, item]))
    const rules = (field.rules ?? []).filter((rule) => !rule.startsWith('in:'))
    onChange({ ...field, options, rules: clean.length ? [...rules, `in:${clean.join(',')}`] : rules })
  }

  return (
    <View>
      <FieldLabel icon="list" label="Opciones de la lista" />
      {items.map((item, index) => (
        <View key={index} style={styles.optionRow}>
          <View style={styles.optionInput}>
            <InputField label={`Opción ${index + 1}`} value={item} onChangeText={(text) => commit(items.map((current, i) => (i === index ? text : current)))} placeholder={`Opción ${index + 1}`} />
          </View>
          {items.length > 1 ? (
            <Pressable style={[styles.iconButton, styles.remove, styles.optionRemove]} onPress={() => commit(items.filter((_, i) => i !== index))} accessibilityLabel="Quitar opción">
              <Feather name="trash-2" size={16} color={theme.danger} />
            </Pressable>
          ) : null}
        </View>
      ))}
      <Pressable style={styles.addOption} onPress={() => commit([...items, ''])}>
        <Feather name="plus" size={16} color={theme.navyText} />
        <Text style={styles.addOptionText}>Agregar opción</Text>
      </Pressable>
      <ErrorList errors={errors} />
    </View>
  )
}

const SchemaFieldEditor = ({
  field,
  onChange,
  onRemove,
  errors = {},
  basePath,
  models = {},
  siblings = [],
  variant = 'process',
  index = 0,
  preserve = [],
  noLabel = false,
  expanded,
  onToggle,
  flat = false,
}) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const rules = field.rules ?? []
  const at = (suffix) => errors[`${basePath}.${suffix}`]
  const type = field.type
  const collapsible = expanded !== undefined
  const open = !collapsible || expanded
  // Si el backend marcó un error dentro de este campo, se muestra aunque esté plegado
  const hasErrors = Object.keys(errors).some((key) => key.startsWith(`${basePath}.`) && errors[key])

  // Las claves en undefined se quitan del campo (así no viajan al backend)
  const set = (patch) => onChange(Object.fromEntries(Object.entries({ ...field, ...patch }).filter(([, value]) => value !== undefined)))
  const setRules = (next) => set({ rules: next })

  // Fotos: el campo Foto y el «asociado a» sin catálogo (solo en los formularios de insumos)
  const isPhoto = type === 'photo' || (type === 'associated' && !field.model)
  // Orígenes posibles de un «asociado a»: otros campos de varios valores del mismo formulario
  const originOptions = siblings
    .filter((other) => other.id !== field.id && other.field && other.type !== 'photo' && other.type !== 'associated' && other.cardinality === 'multiple')
    .map((other) => ({ value: other.field, label: other.label || other.field }))
  const sizesModel = models.sizes?.model
  const requiredRules = rules.filter((rule) => rule === 'required' || rule === 'nullable')

  const changeType = (next) => {
    // Cambiar el tipo reinicia las reglas y los datos propios del tipo anterior, como en la web
    const base = { id: field.id, label: field.label, field: field.field, type: next }
    preserve.forEach((key) => {
      base[key] = field[key]
    })
    if (noLabel) delete base.label
    // Celdas de la tabla estática (noLabel): la web les pone reglas base por tipo (TableStaticComponent: defaultRules)
    const initial = noLabel ? (STATIC_DEFAULT_RULES[next] ?? []) : next === 'derived' ? ['required'] : next === 'number' && variant === 'supply' ? ['numeric'] : []
    // Foto y «asociado a» empiezan con una sola foto
    if (next === 'photo' || next === 'associated') base.cardinality = 'single'
    onChange({ ...base, rules: initial })
  }

  // «Qué se asocia»: un catálogo del sistema o una foto
  const changeAssociated = (key) => {
    if (key === 'photo') {
      set({ model: undefined, path: undefined, finished_product: undefined, rules: requiredRules })
      return
    }
    const entry = models[key]
    if (!entry) return
    set({ model: entry.model, path: entry.option, finished_product: undefined, rules: [...requiredRules, `exists:subitems,id,item_id,${entry.model}::ITEM_ID`] })
  }

  const changeModel = (key) => {
    const entry = models[key]
    if (!entry) return
    const cleaned = rules.filter((rule) => !rule.startsWith('exists') && !rule.startsWith('unique'))
    const next = entry.field === 'employee_id' ? [...cleaned, 'exists:employees,id,deleted_at,NULL', 'unique:users,employee_id'] : [...cleaned, `exists:subitems,id,item_id,${entry.model}::ITEM_ID`]
    const patch = { model: entry.model, rules: next }
    if (entry.field) patch.field = entry.field
    if (entry.param) patch.param = entry.param
    if (variant === 'supply') {
      patch.path = entry.option
      patch.cardinality = field.cardinality || 'single'
      // El filtro de tallas solo aplica al catálogo de tallas
      if (entry.model !== sizesModel) patch.finished_product = undefined
    }
    set(patch)
  }

  const modelKey = Object.keys(models).find((key) => models[key]?.model === field.model) ?? null
  const parentKey = field.param ? Object.keys(models).find((key) => models[key]?.model === field.param) : null
  const parentEntry = parentKey ? models[parentKey] : null

  const toggleRequired = (checked) => {
    const rest = rules.filter((rule) => rule !== 'required' && rule !== 'nullable')
    setRules([...rest, checked ? 'required' : 'nullable'])
  }

  // «Asociado a» solo se ofrece si hay un campo de varios valores del que depender
  const typeOptions = FIELD_TYPES.filter(
    (item) => (!item.onlyProcess || variant === 'process') && (!item.onlySupply || variant === 'supply') && (item.value !== 'associated' || originOptions.length > 0 || type === 'associated'),
  )
  const associatedOptions = [
    ...Object.entries(models)
      .filter(([key, entry]) => !entry.param && key !== 'employees')
      .map(([key, entry]) => ({ value: key, label: entry.label })),
    { value: 'photo', label: 'FOTO' },
  ]
  const associatedKey = field.model ? Object.keys(models).find((key) => models[key]?.model === field.model) : 'photo'
  const sizesFilter = !!sizesModel && field.model === sizesModel && (type === 'selectdinamic' || type === 'associated')
  const dependColumns = Object.values(models).find((entry) => entry.field === field.depend)?.columns ?? {}
  const title = (noLabel ? field.field : field.label || field.field) || 'Nuevo campo'

  return (
    <View style={[styles.card, flat && styles.flat]}>
      {flat ? null : (
        <Pressable style={styles.head} onPress={collapsible ? onToggle : undefined} disabled={!collapsible} accessibilityLabel={open ? 'Plegar campo' : 'Desplegar campo'}>
          <View style={styles.number}>
            <Text style={styles.numberText}>{index + 1}</Text>
          </View>
          <View style={styles.headBody}>
            <Text style={styles.headTitle} numberOfLines={1}>
              {title}
            </Text>
            <View style={styles.headMeta}>
              <StatusPill label={typeLabel(type)} tone={type ? 'info' : 'gray'} />
              {rules.includes('required') ? <StatusPill label="Obligatorio" tone="warning" /> : null}
              {hasErrors ? <StatusPill label="Revisar" tone="danger" /> : null}
              {!noLabel && field.field ? <Text style={styles.headField}>{field.field}</Text> : null}
            </View>
          </View>
          {collapsible ? <Feather name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.gray500} /> : null}
          {onRemove ? (
            <Pressable style={[styles.iconButton, styles.remove]} onPress={onRemove} accessibilityLabel="Eliminar campo" hitSlop={4}>
              <Feather name="trash-2" size={18} color={theme.danger} />
            </Pressable>
          ) : null}
        </Pressable>
      )}

      <Appear visible={open} style={[styles.body, flat && styles.flatBody]}>
        {noLabel ? null : (
          <InputField
            icon="type"
            label="Nombre visible"
            required
            upper
            value={field.label}
            onChangeText={(text) => set({ label: text })}
            errors={at('label')}
            placeholder="Como se verá en el formulario"
          />
        )}
        <InputField
          icon="code"
          label="Nombre valor"
          required
          value={field.field}
          onChangeText={(text) => set({ field: text.toLowerCase() })}
          errors={at('field')}
          placeholder="nombre_valor (minúsculas y guion bajo)"
          autoCorrect={false}
        />
        <SelectField icon="layers" label="Tipo de dato" required value={type || null} onChange={changeType} options={typeOptions} errors={at('type')} placeholder="Seleccione un tipo de dato" />
        {type && type !== 'derived' ? <SwitchField icon="check-circle" label="¿Es obligatorio?" value={rules.includes('required')} onValueChange={toggleRequired} /> : null}

        {type === 'text' || type === 'textarea' || type === 'number' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{type === 'number' ? 'Rango permitido' : 'Largo del texto'}</Text>
            <InputField
              icon="chevrons-down"
              label={type === 'number' ? 'Inicio de rango' : 'Mínimo de caracteres'}
              value={getRule(rules, 'min')}
              onChangeText={(text) => setRules(setRule(rules, 'min', text.replace(/[^0-9]/g, '')))}
              keyboardType="number-pad"
              errors={at('rules.min')}
              placeholder="Sin mínimo"
            />
            <InputField
              icon="chevrons-up"
              label={type === 'number' ? 'Fin de rango' : 'Máximo de caracteres'}
              value={getRule(rules, 'max')}
              onChangeText={(text) => setRules(setRule(rules, 'max', text.replace(/[^0-9]/g, '')))}
              keyboardType="number-pad"
              errors={at('rules.max')}
              placeholder="Sin máximo"
            />
            {type !== 'number' ? (
              <InputField
                icon="terminal"
                label="Expresión regular (regex)"
                value={getRule(rules, 'regex')}
                onChangeText={(text) => setRules(setRule(rules, 'regex', text))}
                errors={at('rules.regex')}
                placeholder="Opcional"
                autoCorrect={false}
              />
            ) : null}
          </View>
        ) : null}

        {type === 'date' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Fechas permitidas</Text>
            <DateField label="Desde" value={getRule(rules, 'after')} onChange={(value) => setRules(setRule(rules, 'after', value))} errors={at('rules.after')} />
            <DateField label="Hasta" value={getRule(rules, 'before')} onChange={(value) => setRules(setRule(rules, 'before', value))} errors={at('rules.before')} />
          </View>
        ) : null}
        {type === 'datetime' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Fechas permitidas</Text>
            <InputField
              icon="calendar"
              label="Desde"
              value={getRule(rules, 'after')}
              onChangeText={(text) => setRules(setRule(rules, 'after', text))}
              errors={at('rules.after')}
              placeholder="AAAA-MM-DD HH:mm"
            />
            <InputField
              icon="calendar"
              label="Hasta"
              value={getRule(rules, 'before')}
              onChangeText={(text) => setRules(setRule(rules, 'before', text))}
              errors={at('rules.before')}
              placeholder="AAAA-MM-DD HH:mm"
            />
          </View>
        ) : null}

        {type === 'select' ? (
          <View style={styles.section}>
            <OptionsEditor field={field} onChange={onChange} errors={at('rules.options')} />
          </View>
        ) : null}

        {type === 'selectdinamic' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Origen de los datos</Text>
            <SelectField
              icon="database"
              label="Modelo"
              required
              value={modelKey}
              onChange={changeModel}
              options={Object.entries(models).map(([key, entry]) => ({ value: key, label: entry.label }))}
              errors={at('rules.model')}
              placeholder="Seleccione un modelo"
            />
            {variant === 'supply' && parentEntry?.field ? (
              <ParentSelect
                entry={parentEntry}
                entryKey={parentKey}
                label={`${parentEntry.label} asociado`}
                value={field[parentEntry.field]}
                onChange={(value) => set({ [parentEntry.field]: value })}
              />
            ) : null}
            {variant === 'supply' ? (
              <SelectField
                icon="hash"
                label="Cantidad de valores"
                value={field.cardinality || null}
                onChange={(value) => set({ cardinality: value })}
                options={[
                  { value: 'single', label: 'Un solo valor' },
                  { value: 'multiple', label: 'Varios valores' },
                ]}
                placeholder="Seleccione una opción"
              />
            ) : null}
            {variant === 'supply' && sizesFilter ? (
              <SwitchField
                icon="filter"
                label="Solo tallas que no son de producto terminado"
                value={field.finished_product === false}
                onValueChange={(checked) => set({ finished_product: checked ? false : undefined })}
                errors={at('finished_product')}
              />
            ) : null}
          </View>
        ) : null}

        {variant === 'supply' && type === 'associated' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Asociado a</Text>
            <SelectField
              icon="link"
              label="Asociado a"
              required
              value={field.associated_to || null}
              onChange={(value) => set({ associated_to: value })}
              options={originOptions}
              errors={at('associated_to')}
              placeholder="Seleccione un campo"
            />
            <SelectField
              icon="layers"
              label="Qué se asocia"
              required
              value={associatedKey ?? null}
              onChange={changeAssociated}
              options={associatedOptions}
              errors={at('model')}
              placeholder="Seleccione una opción"
            />
            {sizesFilter ? (
              <SwitchField
                icon="filter"
                label="Solo tallas que no son de producto terminado"
                value={field.finished_product === false}
                onValueChange={(checked) => set({ finished_product: checked ? false : undefined })}
                errors={at('finished_product')}
              />
            ) : null}
          </View>
        ) : null}

        {variant === 'supply' && isPhoto ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Fotos</Text>
            <SelectField
              icon="camera"
              label="Cantidad de fotos"
              required
              value={field.cardinality || null}
              onChange={(value) => set({ cardinality: value })}
              options={[
                { value: 'single', label: 'Una sola foto' },
                { value: 'multiple', label: 'Varias fotos' },
              ]}
              errors={at('cardinality')}
              placeholder="Seleccione una opción"
            />
          </View>
        ) : null}

        {type === 'derived' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cálculo</Text>
            <SelectField
              icon="columns"
              label="Columna de la que depende"
              value={field.depend || null}
              onChange={(value) => set({ depend: value })}
              options={siblings.filter((item) => item.field && item.field !== field.field).map((item) => ({ value: item.field, label: item.label || item.field }))}
              placeholder="Seleccione una columna"
            />
            <SelectField
              icon="list"
              label="Propiedad"
              value={field.column || null}
              onChange={(value) => set({ column: value, field: value })}
              options={Object.entries(dependColumns).map(([key, label]) => ({ value: key, label }))}
              placeholder="Seleccione una propiedad"
            />
          </View>
        ) : null}
      </Appear>
    </View>
  )
}

export default SchemaFieldEditor

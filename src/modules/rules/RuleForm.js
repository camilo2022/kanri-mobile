import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { processesService } from '../../services/processes.service'
import RulesService from '../../services/rules.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import { InputField, SelectField } from '../../components/forms'
import PageCard from '../../components/PageCard'
import IconBadge from '../../components/IconBadge'
import PressableScale from '../../components/PressableScale'
import useRuleCatalog from './useRuleCatalog'
import {
  applyProductChange,
  buildSuggestedName,
  capacitiesFromSettings,
  emptyCapacity,
  idOfRule,
  locksOf,
  measurementOfScope,
  parseList,
  productFieldsOf,
  relationsOf,
  scopeFieldsOf,
  specificityOf,
  toOptions,
} from './ruleModel'
import { NAV_SPACE } from '../../theme/layout'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'

/**
 * Crear o editar una regla (Rules > Create.js y Edit.js de la web). La regla se arma con tres bloques: dónde aplica
 * (escopo: proceso, subproceso, operación), para qué productos (campos con peso, en cascada) y cuánto se necesita
 * (settings.capacities: personas, tiempo y unidad). Por unidades hay una sola capacidad de 1 persona; por lotes puede
 * haber varias, con personas sin repetir y menos tiempo a más personas (RuleStoreRequest / RuleUpdateRequest). El
 * nombre se sugiere solo al crear; el usuario puede escribir el suyo.
 *
 * @param {string|number} [id] - Si viene, es edición
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -8, marginBottom: 14 },
  points: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  pointsText: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
  pointsPct: { fontFamily: font.interBold, fontSize: 12, color: t.blue },
  track: { height: 6, borderRadius: 3, backgroundColor: t.gray200, overflow: 'hidden', marginBottom: 16 },
  fill: { height: 6, borderRadius: 3, backgroundColor: t.blue },
  weight: { fontFamily: font.interSemi, fontSize: 12, color: t.success },
  unitLabel: { fontFamily: font.inter, fontSize: 14, color: t.gray800, marginBottom: 6 },
  unitRow: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: t.tertiaryBg, borderRadius: 10, padding: 3, gap: 3, marginBottom: 16 },
  unit: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  unitActive: { backgroundColor: t.navy },
  unitText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.textMuted },
  unitTextActive: { color: t.onBrand },
  resetName: { fontFamily: font.interSemi, fontSize: 12, color: t.blue, marginTop: -8, marginBottom: 12 },
  errorText: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: -8, marginBottom: 12 },
  dimmed: { opacity: 0.5 },
  capacityRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  capacityCell: { flex: 1 },
  unitCell: { alignSelf: 'flex-start' },
  unitRowFlat: { flexDirection: 'row', backgroundColor: t.tertiaryBg, borderRadius: 12, padding: 3, gap: 3, minHeight: 52, alignItems: 'stretch' },
  unitFlat: { paddingHorizontal: 12, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  capacity: { backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border, borderRadius: 16, padding: 14, marginBottom: 12 },
  capacityHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  capacityBody: { flex: 1, gap: 1 },
  capacityTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  capacitySummary: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  capacityRemove: { borderRadius: 18 },
  capacityAdd: { marginBottom: 16 },
})

const RuleForm = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const editing = id !== undefined && id !== null

  const catalog = useRuleCatalog()
  const { item, models, loading: loadingCatalog } = catalog
  const [processes, setProcesses] = useState(null)
  const [rule, setRule] = useState(null)
  const [loadingRule, setLoadingRule] = useState(editing)
  const [initialized, setInitialized] = useState(!editing)
  const [values, setValues] = useState({ name: '' })
  const [capacities, setCapacities] = useState([emptyCapacity])
  const [nameTouched, setNameTouched] = useState(false)
  const [scope, setScope] = useState({})
  const [product, setProduct] = useState({})
  const [catalogs, setCatalogs] = useState({})
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty({ values, capacities, scope, product }, initialized && !loadingRule)

  usePageAction(editing ? 'Editar Regla' : 'Crear Regla')

  const scopeFields = useMemo(() => scopeFieldsOf(item, models ?? {}), [item, models])
  const productFields = useMemo(() => productFieldsOf(item, models ?? {}), [item, models])
  const relations = useMemo(() => relationsOf(catalogs, productFields, models ?? {}), [catalogs, productFields, models])

  // Carga el catálogo de un campo; si la url tiene {id} (campo hijo), usa el valor del padre
  const loadCatalog = useCallback(
    async (key, parentValue = null) => {
      const field = models?.[key]
      if (!field?.url) return
      const url = parentValue ? field.url.replace(/\{[^}]+\}/, parentValue) : field.url
      try {
        const body = await RulesService.catalog(url)
        setCatalogs((prev) => ({ ...prev, [key]: toOptions(key, parseList(body), models) }))
      } catch {
        toast.error(`No se pudo cargar ${field.label}`)
        setCatalogs((prev) => ({ ...prev, [key]: [] }))
      }
    },
    [models, toast],
  )

  const loadChildren = (key, value) => {
    if (!value) return
    productFields.filter((f) => f.param === key).forEach((f) => loadCatalog(f.key, value))
  }

  useEffect(() => {
    let active = true
    processesService
      .all({ in_production_order: true })
      .then((response) => {
        if (active) setProcesses(response.data?.processes ?? [])
      })
      .catch((error) => {
        if (!active) return
        setProcesses([])
        toast.error(error?.error?.message ?? 'No se pudieron cargar los procesos')
      })
    return () => {
      active = false
    }
  }, [toast])

  useEffect(() => {
    if (!editing) return
    let active = true
    RulesService.find(id)
      .then((response) => {
        if (active) setRule(response.data?.rule ?? null)
      })
      .catch((error) => {
        if (!active) return
        toast.error(error?.error?.message ?? 'No se pudo cargar la regla')
        router.back()
      })
      .finally(() => {
        if (active) setLoadingRule(false)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Catálogos raíz (los que no dependen de otro campo)
  useEffect(() => {
    productFields.filter((f) => !f.param).forEach((f) => loadCatalog(f.key))
  }, [productFields, loadCatalog])

  // Al editar, la regla guardada rellena el formulario una sola vez (cuando ya llegaron la regla y el ítem).
  // Se hace al pintar, no en un efecto, para que el primer render ya tenga los valores.
  if (editing && !initialized && rule && item) {
    setValues({ name: rule.name ?? '' })
    setCapacities(capacitiesFromSettings(rule.settings))
    setScope(Object.fromEntries(scopeFields.map((f) => [f.key, idOfRule(rule, f.key)])))
    setProduct(Object.fromEntries(productFields.map((f) => [f.key, idOfRule(rule, f.key)])))
    setInitialized(true)
  }

  // Al editar, cargar los catálogos hijos de los valores guardados (usan el id del padre)
  useEffect(() => {
    if (!editing || !initialized || !rule) return
    productFields
      .filter((f) => f.param && idOfRule(rule, f.param))
      .forEach((f) => loadCatalog(f.key, idOfRule(rule, f.param)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialized])

  // Campos atados por la fila elegida: se calculan a partir de los datos, no se guardan aparte
  const lockedBy = useMemo(() => locksOf(relations, catalogs, product), [relations, catalogs, product])

  // Procesos y subniveles: al crear solo se ofrecen los que están en producción (la web hace lo mismo)
  const scopeOptions = useMemo(() => {
    const result = {}
    let parentRow = null
    scopeFields.forEach((field, index) => {
      const list = index === 0 ? (processes ?? []) : (parentRow?.[field.nested] ?? [])
      result[field.key] = editing ? list : list.filter((row) => row.settings?.in_production_order === true)
      parentRow = list.find((o) => String(o.id) === String(scope[field.key])) ?? null
    })
    return result
  }, [scopeFields, processes, scope, editing])

  // Por lotes se configuran varias capacidades; si no, una sola de 1 persona (igual que la web)
  const byLots = measurementOfScope(scopeFields, processes, scope) === 'lots'

  const changeScope = (key, value) => {
    const index = scopeFields.findIndex((f) => f.key === key)
    const nextKeys = scopeFields.slice(index + 1).map((f) => f.key)
    const next = { ...scope, [key]: value }
    nextKeys.forEach((k) => {
      next[k] = ''
    })
    setScope(next)
    if (measurementOfScope(scopeFields, processes, next) !== 'lots') {
      setCapacities((prev) => [{ ...(prev[0] ?? emptyCapacity), people: 1 }])
    }
  }

  const changeCapacity = (index, field, text) => {
    if (field === 'people' && !/^\d*$/.test(text)) return
    if (field === 'time' && !/^\d*\.?\d*$/.test(text)) return
    setCapacities((prev) => prev.map((capacity, i) => (i === index ? { ...capacity, [field]: text } : capacity)))
    setErrors((prev) => ({ ...prev, [`settings.capacities.${index}.${field}`]: undefined, 'settings.capacities': undefined }))
  }

  const changeProduct = (key, value) => {
    const result = applyProductChange({ key, value, product, lockedBy, catalogs, relations, productFields })
    setProduct(result.product)
    setCatalogs(result.catalogs)
    loadChildren(key, value)
    Object.entries(result.autos).forEach(([k, v]) => loadChildren(k, v))
  }

  const suggestedName = useMemo(
    () => buildSuggestedName({ scopeFields, scopeOptions, scope, productFields, catalogs, product }),
    [scopeFields, scopeOptions, scope, productFields, catalogs, product],
  )

  // El nombre se sugiere al crear hasta que el usuario lo escribe; al editar es el que tiene la regla
  const name = !editing && !nameTouched ? suggestedName : values.name

  const setValue = (key) => (text) => {
    if (key === 'name') setNameTouched(true)
    setValues((prev) => ({ ...prev, [key]: text }))
    setErrors((prev) => ({ ...prev, [key]: undefined }))
  }

  const points = specificityOf(productFields, product)
  // El formulario no se muestra hasta tener todo lo que necesita: ítem, procesos, la regla (al editar) y los catálogos de
  // los campos (marcas, grupos…, y al editar también los hijos de lo guardado). Una vez listo no vuelve a taparse.
  const pendingCatalogs = productFields.some((f) => models?.[f.key]?.url && catalogs[f.key] === undefined && (!f.param || (editing && rule && idOfRule(rule, f.param))))
  const loaded = !loadingCatalog && !loadingRule && processes !== null && (!editing || initialized) && !pendingCatalogs
  const [ready, setReady] = useState(false)
  if (loaded && !ready) setReady(true)

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: editing ? 'Editar Regla' : 'Crear Regla',
      message: `Se guardará ${editing ? 'la nueva información' : 'la información'} de la regla en el sistema.`,
      question: '¿Deseas continuar?',
      confirmText: editing ? 'Sí, actualizar' : 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }

    // Solo viajan los campos con valor: el backend crea la firma con ellos para evitar reglas repetidas
    const relationsPayload = Object.fromEntries(
      Object.entries({ ...Object.fromEntries(scopeFields.map((f) => [f.key, scope[f.key]])), ...product }).filter(
        ([, value]) => value !== '' && value != null,
      ),
    )
    const payload = {
      name,
      relations: relationsPayload,
      settings: {
        capacities: capacities.map((capacity) => ({
          people: byLots ? Number(capacity.people) : 1,
          time: Number(capacity.time),
          time_unit: capacity.time_unit,
        })),
      },
    }

    setSaving(true)
    try {
      const response = editing ? await RulesService.update(id, payload) : await RulesService.store(payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      const fieldErrors = error?.errors ?? {}
      const keys = Object.keys(fieldErrors)
      setErrors(fieldErrors)
      if (keys.length === 1 && keys[0] === 'signature') {
        toast.error(fieldErrors.signature[0])
      } else if (keys.length) {
        toast.error(error.message ?? 'Revisa los campos marcados')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
      setSaving(false)
    }
  }

  if (!ready) {
    return (
      <View style={styles.loading}>
        <Spinner screen>
          <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <PageCard title="¿Dónde aplica?">
          {scopeFields.length === 0 ? <Text style={styles.hint}>No hay campos de alcance configurados.</Text> : null}
          {scopeFields.map((field, index) => {
            const parent = scopeFields[index - 1]
            const waiting = !!parent && !scope[parent.key]
            const options = scopeOptions[field.key] ?? []
            const noOptions = !!parent && options.length === 0
            const placeholder = waiting
              ? `Primero elige ${parent.label.toLowerCase()}`
              : noOptions
                ? `Sin ${field.label.toLowerCase()}`
                : field.required
                  ? 'Seleccione una opción'
                  : 'Opcional'
            return (
              <SelectField
                  key={field.key}
                  icon="list"
                  label={field.label}
                  required={!!field.required}
                  disabled={waiting || noOptions}
                  errors={errors[`relations.${field.key}`]}
                  value={scope[field.key] ?? ''}
                  onChange={(next) => changeScope(field.key, next ?? '')}
                  options={options.map((row) => ({ label: String(row.name), value: String(row.id) }))}
                  placeholder={placeholder}
                />
            )
          })}
        </PageCard>

        <PageCard title="¿Para qué productos?">
          <View style={styles.points}>
            <Text style={styles.pointsText}>
              {points.current} / {points.total} pts
            </Text>
            <Text style={styles.pointsPct}>{points.percentage}%</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${points.percentage}%` }, points.percentage === 100 && { backgroundColor: theme.success }]} />
          </View>

          {productFields.length === 0 ? <Text style={styles.hint}>No hay campos configurados. Configúralos desde Reglas.</Text> : null}
          {productFields.map((f) => {
            const waiting = !!f.param && !product[f.param]
            const locked = !!lockedBy[f.key]
            return (
              <SelectField
                key={f.key}
                icon="tool"
                label={f.label}
                aside={
                  <Text style={styles.weight}>
                    +{f.weight || 1} {f.weight === 1 ? 'punto' : 'puntos'}
                  </Text>
                }
                disabled={waiting || locked}
                errors={errors[`relations.${f.key}`]}
                value={product[f.key] ?? ''}
                onChange={(next) => changeProduct(f.key, next ?? '')}
                options={(catalogs[f.key] ?? []).map((o) => ({ label: o.label, value: o.value }))}
                placeholder={waiting ? `Primero elige ${models[f.param]?.label}` : 'Seleccione una opción'}
              />
            )
          })}
        </PageCard>

        <PageCard title="¿Cuánto se necesita?">
          <Text style={styles.hint}>
            {byLots
              ? 'Capacidades por número de personas: a más personas, menos tiempo. No repitas el número de personas.'
              : 'Medido por unidades: una sola capacidad, el tiempo por unidad de 1 persona.'}
          </Text>
          {capacities.map((capacity, index) => (
            <View key={index} style={styles.capacity}>
              <View style={styles.capacityHead}>
                <IconBadge icon="users" index={index} size={40} />
                <View style={styles.capacityBody}>
                  <Text style={styles.capacityTitle}>Capacidad {index + 1}</Text>
                  {/* Resumen en vivo, como la ficha de la lista: "2 personas · 90 seg" */}
                  <Text style={styles.capacitySummary}>
                    {(() => {
                      const people = byLots ? Number(capacity.people) || 0 : 1
                      return `${people} ${people === 1 ? 'persona' : 'personas'} · ${Number(capacity.time) || 0} ${capacity.time_unit}`
                    })()}
                  </Text>
                </View>
                {byLots && capacities.length > 1 ? (
                  <PressableScale
                    scaleTo={0.9}
                    style={styles.capacityRemove}
                    onPress={() => setCapacities((prev) => prev.filter((_, i) => i !== index))}
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar la capacidad ${index + 1}`}
                  >
                    <IconBadge icon="trash-2" tone="danger" size={36} round />
                  </PressableScale>
                ) : null}
              </View>
              {/* Personas, tiempo y unidad en una sola fila: los números no necesitan mucho espacio */}
              <View style={styles.capacityRow}>
                <View style={[styles.capacityCell, !byLots && styles.dimmed]} pointerEvents={byLots ? 'auto' : 'none'}>
                  <InputField
                    label="Personas"
                    required
                    keyboardType="numeric"
                    editable={byLots}
                    value={String(byLots ? (capacity.people ?? '') : 1)}
                    onChangeText={(text) => changeCapacity(index, 'people', text)}
                    errors={errors[`settings.capacities.${index}.people`]}
                    placeholder="1"
                  />
                </View>
                <View style={styles.capacityCell}>
                  <InputField
                    label="Tiempo"
                    required
                    keyboardType="decimal-pad"
                    value={String(capacity.time ?? '')}
                    onChangeText={(text) => changeCapacity(index, 'time', text)}
                    errors={errors[`settings.capacities.${index}.time`]}
                    placeholder="0"
                  />
                </View>
                <View style={styles.unitCell}>
                  <Text style={styles.unitLabel}>Unidad</Text>
                  <View style={styles.unitRowFlat}>
                    {[
                      { value: 'seg', label: 'Seg' },
                      { value: 'min', label: 'Min' },
                    ].map((unit) => {
                      const active = capacity.time_unit === unit.value
                      return (
                        <Pressable key={unit.value} style={[styles.unitFlat, active && styles.unitActive]} onPress={() => changeCapacity(index, 'time_unit', unit.value)}>
                          <Text style={[styles.unitText, active && styles.unitTextActive]}>{unit.label}</Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
              </View>
              {errors[`settings.capacities.${index}.time_unit`] ? (
                <Text style={[styles.errorText, { marginTop: 8 }]}>{[].concat(errors[`settings.capacities.${index}.time_unit`]).join(' ')}</Text>
              ) : null}
            </View>
          ))}
          {errors['settings.capacities'] ? <Text style={styles.errorText}>{[].concat(errors['settings.capacities']).join(' ')}</Text> : null}
          {byLots ? (
            <Button
              variant="add"
              size="sm"
              icon="plus"
              title="Agregar capacidad"
              onPress={() => setCapacities((prev) => [...prev, emptyCapacity])}
              style={styles.capacityAdd}
            />
          ) : null}

          <InputField
            icon="type"
            label="Nombre"
            required
            upper
            value={name}
            onChangeText={setValue('name')}
            errors={errors.name}
            placeholder="Se genera con los campos elegidos"
          />
          {!editing && nameTouched ? (
            <Pressable onPress={() => setNameTouched(false)}>
              <Text style={styles.resetName}>Restablecer al nombre sugerido</Text>
            </Pressable>
          ) : null}
        </PageCard>
      </FormScroll>

      <FormFooter style={styles.footer}>
        <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
      </FormFooter>
    </FormScreen>
  )
}

export default RuleForm

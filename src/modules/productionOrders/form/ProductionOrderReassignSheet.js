import { useMemo, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { radius, navInsetOf } from '../../../theme/layout'
import Button from '../../../components/Button'
import FilterChips from '../../../components/FilterChips'
import MultiSelectField from '../../../components/MultiSelectField'
import { SelectField } from '../../../components/forms'
import { DESTINATION_LABELS } from './productionOrderFormModel'
import {
  allRows,
  cascadeBalances,
  curveOfOrigin,
  destinationFromSaved,
  emptyDestination,
  limitsOf,
  originOptionsOf,
  originsToSave,
  rowsFromSaved,
  setDestinationQuantity,
  totalDestinationOf,
  unitsOf,
} from './productionOrderReassignModel'

/**
 * Reasignación de curva de la orden ("Reasignar Lote" / "Editar Reasignación" de TableCurveSpecifications y su modal
 * ModalAddReassignmentCurve.js de la web). Se eligen una o varias órdenes de origen; por cada una: qué destinos suyos
 * cuentan como stock (USAR), cómo queda ese stock tras repartir y a qué referencia y talla se pasan las unidades en la
 * orden actual. Las tablas anchas de la web pasan a tarjetas por destino con una casilla por talla.
 *
 * Al guardar no se llama al backend: devuelve los orígenes y la curva resultante al formulario, que los manda con la orden
 * (reasigned_curve y reassigned_origins), igual que la web.
 */
const makeStyles = (t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12 },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  scroll: { paddingHorizontal: 12, paddingBottom: 24, gap: 12 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, padding: 14, gap: 10 },
  cardTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  sub: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.chip, paddingHorizontal: 12, paddingVertical: 6 },
  badgeText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 0.4 },
  destination: { backgroundColor: t.tertiaryBg, borderRadius: 14, borderWidth: 1, borderColor: t.border, padding: 12, gap: 8 },
  destinationOff: { opacity: 0.55 },
  destinationHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  destinationName: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  destinationRef: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31%', flexGrow: 1, minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, paddingHorizontal: 10, paddingVertical: 6 },
  cellOff: { opacity: 0.45 },
  cellName: { fontFamily: font.interSemi, fontSize: 11, color: t.textMuted },
  cellValue: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis, paddingVertical: 2 },
  cellInput: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, padding: 0, paddingVertical: 2 },
  struck: { textDecorationLine: 'line-through', color: t.textMuted, fontSize: 12 },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.6, color: t.gray500 },
  totalValue: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, minWidth: 74, alignItems: 'center' },
  chipName: { fontFamily: font.interSemi, fontSize: 11, color: t.gray600 },
  chipValue: { fontFamily: font.montserratBold, fontSize: 13 },
  note: { fontFamily: font.inter, fontSize: 13, color: t.gray600, lineHeight: 19 },
  footer: { gap: 8, padding: 20, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.surface },
  center: { alignItems: 'center', paddingVertical: 24, gap: 8 },
})

const onlyDigits = (text) => text.replace(/\D/g, '')

// Casilla de verificación "USAR" de un destino de origen
const Check = ({ checked, disabled, onToggle, label }) => {
  const { theme } = useTheme()
  return (
    <Pressable
      onPress={onToggle}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Feather name={checked ? 'check-square' : 'square'} size={22} color={checked ? theme.blueAccent : theme.gray400} />
    </Pressable>
  )
}

// Casilla de una talla del reparto: vacía con 0 de pista, como el campo de la web al enfocarlo
const QuantityCell = ({ name, value, disabled, onChangeText }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={[styles.cell, disabled && styles.cellOff]}>
      <Text style={styles.cellName}>{name}</Text>
      <TextInput
        value={value ? String(value) : ''}
        editable={!disabled}
        keyboardType="number-pad"
        placeholder="0"
        placeholderTextColor={theme.gray400}
        onChangeText={(text) => onChangeText(onlyDigits(text))}
        style={styles.cellInput}
        selectTextOnFocus
      />
    </View>
  )
}

/**
 * @param {Array} products - productos con sus órdenes (GET /products/all): las posibles órdenes de origen
 * @param {boolean} loadingProducts - los productos aún se están pidiendo
 * @param {Object} product - producto de la ficha (subcategoría y grupo filtran los orígenes)
 * @param {Array} sizes - tallas del producto de la ficha
 * @param {Array} mainOptions - [{ label, value }] referencia de NACIONAL y MEDELLÍN
 * @param {Array} staraOptions - [{ label, value }] referencia de STARA (vacío si la ficha no tiene producto Stara)
 * @param {number|string|null} excludeId - orden que se edita (no se ofrece como origen)
 * @param {number|string|null} [originId] - transformación: orden de la que sale (su producto se ofrece siempre)
 * @param {Array|null} saved - orígenes ya guardados en el formulario (para "Editar Reasignación")
 * @param {boolean} suspended - oculta la hoja sin perder lo escrito (mientras se crea el producto Stara)
 * @param {Function} onAddProduct - abre "Crear Producto" para STARA
 * @param {Function} onSave - ({ origins, totals }) => void
 * @param {Function} onClose
 */
const ProductionOrderReassignSheet = ({
  products,
  loadingProducts,
  product,
  sizes,
  mainOptions,
  staraOptions,
  excludeId,
  originId = null,
  saved,
  suspended,
  onAddProduct,
  onSave,
  onClose,
}) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const confirm = useConfirm()
  const insets = useSafeAreaInsets()
  const [selected, setSelected] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [curveById, setCurveById] = useState({})
  const [destinationById, setDestinationById] = useState({})
  const [rowsById, setRowsById] = useState({})
  const [asking, setAsking] = useState(false)
  const [restored, setRestored] = useState(false)

  const options = useMemo(() => originOptionsOf(products, product, excludeId, originId), [products, product, excludeId, originId])

  // Reabrir "Editar Reasignación": se restauran los orígenes, su reparto y los destinos marcados (una sola vez, cuando
  // llegan los productos). Se ajusta durante el render, que es lo que React recomienda en vez de un efecto.
  if (!restored && saved?.length && options.length) {
    setRestored(true)
    const references = saved.map((item) => options.find((option) => option.value === item.production_order_id)).filter(Boolean)
    if (references.length) {
      const savedOf = (reference) => saved.find((item) => item.production_order_id === reference.value)
      setSelected(references)
      setActiveId(references[0].value)
      setCurveById(Object.fromEntries(references.map((reference) => [reference.value, curveOfOrigin(reference)])))
      setDestinationById(Object.fromEntries(references.map((reference) => [reference.value, destinationFromSaved(reference, savedOf(reference))])))
      setRowsById(Object.fromEntries(references.map((reference) => [reference.value, rowsFromSaved(savedOf(reference))])))
    }
  }

  const chooseReferences = (values) => {
    const chosen = values.map((value) => options.find((option) => option.value === value)).filter(Boolean)
    setSelected(chosen)
    setCurveById((current) => Object.fromEntries(chosen.map((reference) => [reference.value, current[reference.value] ?? curveOfOrigin(reference)])))
    setDestinationById((current) =>
      Object.fromEntries(chosen.map((reference) => [reference.value, current[reference.value] ?? emptyDestination(reference)])),
    )
    setRowsById((current) => Object.fromEntries(chosen.map((reference) => [reference.value, current[reference.value] ?? allRows()])))
    if (!chosen.some((reference) => reference.value === activeId)) setActiveId(chosen[0]?.value ?? null)
  }

  const active = selected.find((reference) => reference.value === activeId) ?? null
  const activeCurve = useMemo(() => (active ? (curveById[active.value] ?? []) : []), [active, curveById])
  const activeDestination = useMemo(() => (active ? (destinationById[active.value] ?? []) : []), [active, destinationById])
  const activeRows = useMemo(() => (active ? (rowsById[active.value] ?? allRows()) : allRows()), [active, rowsById])
  const limits = useMemo(
    () => (active ? limitsOf(active, activeCurve, activeDestination, activeRows) : {}),
    [active, activeCurve, activeDestination, activeRows],
  )
  const totals = useMemo(() => totalDestinationOf(selected, destinationById, sizes), [selected, destinationById, sizes])
  const hasAssigned = unitsOf(activeDestination) > 0
  const hasSize = (sizeId) => !!active?.sizes?.some((size) => size.id === sizeId)

  const toggleRow = (location) => {
    if (!active) return
    setRowsById((current) => ({ ...current, [active.value]: { ...(current[active.value] ?? allRows()), [location]: !(current[active.value]?.[location] ?? true) } }))
  }

  const setQuantity = (locationIndex, sizeId, text) => {
    if (!active) return
    setDestinationById((current) => ({
      ...current,
      [active.value]: setDestinationQuantity(current[active.value] ?? [], limits, locationIndex, sizeId, text),
    }))
  }

  // La referencia de un destino se aplica a todos los orígenes elegidos, como la web
  const setProduct = (location, productId) =>
    setDestinationById((current) =>
      Object.fromEntries(
        Object.entries(current).map(([id, rows]) => [id, rows.map((row) => (row.location === location ? { ...row, product_id: productId } : row))]),
      ),
    )

  const optionsFor = (location) => (location === 'STARA' ? staraOptions : mainOptions)
  const productLabel = (location, productId) => optionsFor(location).find((option) => option.value === productId)?.label ?? '-'

  const save = async () => {
    if (!selected.length) {
      toast.warning('Selecciona al menos una referencia a reasignar')
      return
    }
    setAsking(true)
    const ok = await confirm({
      icon: 'question',
      title: 'Reasignar Curva',
      message: `Se guardará la reasignación de curva desde: ${selected.map((reference) => reference.label).join(', ')}.`,
      note: 'La curva actual de este lote se reemplazará.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'Cancelar',
    })
    setAsking(false)
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    onSave({ origins: originsToSave({ selected, curveById, destinationById, rowsById, sizes }), totals })
  }

  return (
    <Modal visible={!suspended && !asking} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
        <View style={styles.head}>
          <Text style={styles.title}>Reasignación de Curva</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Cerrar reasignación">
            <Feather name="x" size={22} color={theme.gray600} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Referencias a reasignar</Text>
            <Text style={styles.sub}>Seleccione una o varias referencias para consultar sus curvas.</Text>
            {loadingProducts ? (
              <View style={styles.center}>
                <ActivityIndicator color={theme.blueAccent} />
              </View>
            ) : (
              <MultiSelectField
                icon="layers"
                label="Referencias"
                options={options}
                value={selected.map((reference) => reference.value)}
                onChange={chooseReferences}
                placeholder="Seleccione las referencias..."
              />
            )}
          </View>

          {selected.length > 1 ? <FilterChips options={selected.map((reference) => ({ value: reference.value, label: reference.label }))} value={activeId} onChange={setActiveId} /> : null}

          {active ? (
            <>
              <View style={[styles.badge, { backgroundColor: theme.infoSoft }]}>
                <Feather name="layers" size={13} color={theme.navyText} />
                <Text style={[styles.badgeText, { color: theme.navyText }]}>
                  {`TABLA DE ORIGEN (STOCK DISPONIBLE) · ${active.label}`}
                </Text>
              </View>

              {activeCurve.map((row) => {
                const checked = !!activeRows[row.location]
                return (
                  <View key={row.location} style={[styles.destination, !checked && styles.destinationOff]}>
                    <View style={styles.destinationHead}>
                      <Check checked={checked} disabled={hasAssigned} onToggle={() => toggleRow(row.location)} label={`Usar ${DESTINATION_LABELS[row.location]}`} />
                      <Text style={styles.destinationName}>{DESTINATION_LABELS[row.location]}</Text>
                      <Text style={styles.destinationRef}>{row.reference || '-'}</Text>
                    </View>
                    <View style={styles.grid}>
                      {active.sizes.map((size) => {
                        const original = Number(row.sizes[size.id]?.quantity || 0)
                        const remaining = cascadeBalances(size.id, activeCurve, activeDestination)[row.location] ?? original
                        const modified = remaining !== original
                        return (
                          <View key={size.id} style={styles.cell}>
                            <Text style={styles.cellName}>{size.name}</Text>
                            <Text style={[styles.cellValue, remaining === 0 && { color: theme.danger }, modified && remaining !== 0 && { color: theme.success }]}>
                              {modified ? <Text style={styles.struck}>{`${original} ➔ `}</Text> : null}
                              {remaining}
                            </Text>
                          </View>
                        )
                      })}
                    </View>
                    <View style={styles.totalRow}>
                      <Text style={styles.totalLabel}>TOTAL</Text>
                      <Text style={styles.totalValue}>
                        {Object.values(row.sizes).reduce((sum, size) => sum + Number(size.quantity || 0), 0)}
                      </Text>
                    </View>
                  </View>
                )
              })}

              <View style={styles.card}>
                <Text style={styles.totalLabel}>TOTALES DEL ORIGEN</Text>
                <View style={styles.chips}>
                  {active.sizes.map((size) => (
                    <View key={size.id} style={[styles.chip, { backgroundColor: theme.tertiaryBg }]}>
                      <Text style={styles.chipName}>{size.name}</Text>
                      <Text style={[styles.chipValue, { color: theme.textEmphasis }]}>
                        {activeCurve.reduce((sum, row) => sum + Number(row.sizes[size.id]?.quantity || 0), 0)}
                      </Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.totalLabel}>DISPONIBLE PARA REASIGNAR</Text>
                <View style={styles.chips}>
                  {active.sizes.map((size) => {
                    const remaining = limits[size.id]?.remaining ?? 0
                    return (
                      <View key={size.id} style={[styles.chip, { backgroundColor: remaining < 0 ? theme.dangerSoft : theme.successSoft }]}>
                        <Text style={styles.chipName}>{size.name}</Text>
                        <Text style={[styles.chipValue, { color: remaining < 0 ? theme.danger : theme.success }]}>{remaining}</Text>
                      </View>
                    )
                  })}
                </View>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>TOTAL DISPONIBLE</Text>
                  <Text style={styles.totalValue}>
                    {active.sizes.reduce((sum, size) => sum + (limits[size.id]?.remaining ?? 0), 0)}
                  </Text>
                </View>
              </View>

              <View style={[styles.badge, { backgroundColor: theme.successSoft }]}>
                <Feather name="arrow-down-right" size={13} color={theme.successDark} />
                <Text style={[styles.badgeText, { color: theme.successDark }]}>REPARTO A ESTA ORDEN</Text>
              </View>

              {activeDestination.map((row, index) => {
                const choices = optionsFor(row.location)
                const needsProduct = row.location === 'STARA' && !choices.length
                return (
                  <View key={row.location} style={styles.destination}>
                    <Text style={styles.destinationName}>{DESTINATION_LABELS[row.location]}</Text>
                    {needsProduct ? (
                      <Button variant="add" size="sm" icon="plus" title="Agregar producto" onPress={onAddProduct} />
                    ) : (
                      <SelectField
                        icon="box"
                        label="Referencia"
                        options={choices}
                        value={row.product_id}
                        onChange={(value) => setProduct(row.location, value)}
                        placeholder="Seleccione..."
                      />
                    )}
                    <View style={styles.grid}>
                      {sizes.map((size) => (
                        <QuantityCell
                          key={size.id}
                          name={size.name}
                          disabled={!row.product_id || !hasSize(size.id)}
                          value={row.sizes?.[size.id]?.quantity}
                          onChangeText={(text) => setQuantity(index, size.id, text)}
                        />
                      ))}
                    </View>
                    <View style={styles.totalRow}>
                      <Text style={styles.totalLabel}>TOTAL</Text>
                      <Text style={styles.totalValue}>
                        {Object.values(row.sizes ?? {}).reduce((sum, size) => sum + Number(size.quantity || 0), 0)}
                      </Text>
                    </View>
                  </View>
                )
              })}
            </>
          ) : selected.length === 0 && !loadingProducts ? (
            <Text style={styles.note}>
              {options.length
                ? 'Elige una o varias referencias para ver su curva y repartir las unidades.'
                : 'No hay órdenes de otras referencias con la misma subcategoría y grupo para reasignar.'}
            </Text>
          ) : null}

          {selected.length ? (
            <View style={styles.card}>
              <View style={[styles.badge, { backgroundColor: theme.successSoft }]}>
                <Feather name="arrow-down-right" size={13} color={theme.successDark} />
                <Text style={[styles.badgeText, { color: theme.successDark }]}>TABLA DE DESTINO (REASIGNACIÓN)</Text>
              </View>
              {totals.map((row) => (
                <View key={row.location} style={styles.destination}>
                  <View style={styles.destinationHead}>
                    <Text style={styles.destinationName}>{DESTINATION_LABELS[row.location]}</Text>
                    <Text style={styles.destinationRef}>{productLabel(row.location, row.product_id)}</Text>
                  </View>
                  <View style={styles.grid}>
                    {sizes.map((size) => (
                      <View key={size.id} style={styles.cell}>
                        <Text style={styles.cellName}>{size.name}</Text>
                        <Text style={styles.cellValue}>{row.sizes[size.id]?.quantity ?? 0}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>TOTAL</Text>
                    <Text style={styles.totalValue}>{Object.values(row.sizes).reduce((sum, size) => sum + Number(size.quantity || 0), 0)}</Text>
                  </View>
                </View>
              ))}
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>TOTAL REASIGNADO</Text>
                <Text style={styles.totalValue}>{unitsOf(totals)}</Text>
              </View>
            </View>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: navInsetOf(insets) + 12 }]}>
          <Button variant="save" icon="save" title="Guardar" disabled={asking} onPress={save} />
          <Button variant="light" title="Cancelar" onPress={onClose} />
        </View>
      </View>
    </Modal>
  )
}

export default ProductionOrderReassignSheet

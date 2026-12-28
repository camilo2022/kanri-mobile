import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { cardShadow, radius } from '../../../theme/layout'
import Button from '../../../components/Button'
import FilterChips from '../../../components/FilterChips'
import Pagination from '../../../components/Pagination'
import SearchInput from '../../../components/SearchInput'
import { useToast } from '../../../context/ToastContext'
import { suppliesService } from '../../../services/supplyTypes.service'
import { rollTotals, rollViewOf } from './productionOrderFormModel'

/**
 * Rollos de tela a utilizar (la tabla TableRolls de la web) y su listado (el modal "Listado de Rollos Disponibles").
 * Como la web: el listado trae los rollos del tipo ROLLO, filtra los de la tela elegida en la página que llegó y no
 * deja utilizar más de lo disponible.
 */
const makeStyles = (t) => ({
  addButton: { marginBottom: 12 },
  note: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 12 },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center', paddingVertical: 14 },
  card: { backgroundColor: t.tertiaryBg, borderRadius: 14, borderWidth: 1, borderColor: t.border, padding: 12, marginBottom: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  cardSub: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 10 },
  stat: { flex: 1, borderRadius: 12, backgroundColor: t.surface, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center' },
  statLabel: { fontFamily: font.interBold, fontSize: 9, letterSpacing: 0.6, color: t.gray500 },
  statValue: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis, marginTop: 2 },
  utilize: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.border,
    backgroundColor: t.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  utilizeLabel: { fontFamily: font.interBold, fontSize: 10, letterSpacing: 0.6, color: t.gray500 },
  utilizeInput: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, padding: 0, paddingVertical: 2 },
  rollNote: { fontFamily: font.inter, fontSize: 12, color: t.gray700, marginTop: 8 },
  inlineAction: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 8 },
  errorText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
  totals: { flexDirection: 'row', gap: 8, marginTop: 4 },
  total: { flex: 1, borderRadius: 12, backgroundColor: t.tertiaryBg, paddingVertical: 10, alignItems: 'center' },
  totalLabel: { fontFamily: font.interBold, fontSize: 9, letterSpacing: 0.6, color: t.gray500 },
  totalValue: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis, marginTop: 2 },
  // Listado de rollos (pantalla completa)
  screen: { flex: 1, backgroundColor: t.bg, paddingTop: 48 },
  pickerHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 12 },
  pickerTitle: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  pickerList: { paddingHorizontal: 20, paddingBottom: 20, gap: 10 },
  pickCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: t.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: t.border,
    padding: 14,
    ...cardShadow,
  },
  pickCardOn: { borderColor: t.blueAccent },
  pickName: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  pickSub: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  pickFields: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 },
  pickField: { fontFamily: font.inter, fontSize: 12, color: t.gray700 },
  pickLabel: { fontFamily: font.interBold, fontSize: 11, color: t.gray500 },
  pickStat: { fontFamily: font.interSemi, fontSize: 12, color: t.gray600, marginTop: 6 },
  pickerFooter: { gap: 8, padding: 20, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.surface },
  center: { alignItems: 'center', paddingVertical: 20 },
})

// Solo números con punto decimal opcional (el campo "Utilizar" de la web es numérico)
const decimalText = (text) => (/^\d*\.?\d*$/.test(text) ? text : null)

const ErrorList = ({ messages }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (!messages?.length) return null
  return messages.map((message, index) => (
    <View key={index} style={styles.errorBox}>
      <Feather name="alert-circle" size={13} color={theme.danger} style={{ marginTop: 2 }} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  ))
}

const Stat = ({ label, value, tone }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, tone === 'danger' && { color: theme.danger }]}>{value}</Text>
    </View>
  )
}

// Cantidad que se muestra en el campo: vacía si nunca se escribió o es cero (como el "|| ''" de la web)
const shownUtilized = (value) => (value === undefined || value === '' || Number(value) === 0 ? '' : String(value))

// Una fila de rollo: nombre, tela, ancho, metros, disponibles y lo que se utiliza
const RollRow = ({ item, fabricLabel, error, onUtilized, onRemove }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const change = (text) => {
    // La web pone 0 si se borra y no acepta más de lo disponible
    if (text === '') return onUtilized(item.id, '')
    const valid = decimalText(text)
    if (valid === null) return
    if (Number(valid) <= item.available) onUtilized(item.id, valid)
  }
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {item.name || `Rollo ${item.id}`}
          </Text>
          <Text style={styles.cardSub} numberOfLines={2}>
            {fabricLabel || 'Sin tela'}
          </Text>
        </View>
        <Button
          variant="light"
          icon="trash-2"
          title=""
          style={styles.inlineAction}
          onPress={() => onRemove(item.id)}
        />
      </View>
      <View style={styles.stats}>
        <Stat label="ANCHO" value={item.width ?? '-'} />
        <Stat label="METROS" value={`${item.meters ?? 0} m`} />
        <Stat
          label="DISPONIBLES"
          value={item.available > 0 ? `${item.available} m` : 'Agotado'}
          tone={item.available > 0 ? undefined : 'danger'}
        />
      </View>
      <View style={styles.utilize}>
        <Text style={styles.utilizeLabel}>UTILIZAR (M)</Text>
        <TextInput
          value={shownUtilized(item.utilized)}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={theme.gray400}
          onChangeText={change}
          style={styles.utilizeInput}
          selectTextOnFocus
        />
      </View>
      {item.real !== null && item.real !== undefined ? <Text style={styles.rollNote}>Utilizado real: {item.real} m</Text> : null}
      {(item.from ?? []).map((origin, position) => (
        <Text key={position} style={styles.rollNote}>
          {origin.quantity} m vienen de la referencia {origin.reference}
        </Text>
      ))}
      <ErrorList messages={error} />
    </View>
  )
}

const PICKER_SORTS = [
  { value: 'id', label: 'Número' },
  { value: 'name', label: 'Nombre' },
]

// Tarjeta de un rollo del listado: se marca para agregarlo (la web usa una casilla por fila)
const PickerCard = ({ item, checked, onToggle }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <Pressable
      style={[styles.pickCard, checked && styles.pickCardOn]}
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
    >
      <Feather name={checked ? 'check-square' : 'square'} size={20} color={checked ? theme.blueAccent : theme.gray400} />
      <View style={{ flex: 1 }}>
        <Text style={styles.pickName}>{`#${item.id} · ${item.name || '-'}`}</Text>
        {item.description ? <Text style={styles.pickSub}>{item.description}</Text> : null}
        <View style={styles.pickFields}>
          {item.fields.map((field, index) => (
            <Text key={`${field.label}-${index}`} style={styles.pickField}>
              <Text style={styles.pickLabel}>{`${String(field.label).toUpperCase()}: `}</Text>
              {field.value}
            </Text>
          ))}
        </View>
        <Text style={styles.pickStat}>
          {`Utilizados: ${item.used} m · ${item.available > 0 ? `Disponibles: ${item.available} m` : 'Agotado'}`}
        </Text>
      </View>
    </Pressable>
  )
}

/**
 * Listado de rollos disponibles: busca, ordena y pagina los rollos del tipo ROLLO (igual que la web). Se marcan los que
 * se quieren agregar y se confirman con "Agregar Rollo(s)".
 */
const RollPicker = ({ visible, onClose, rolloType, fabricId, excludedIds, onAdd }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const [params, setParams] = useState({ search: '', per_page: 10, page: 1, column: 'id', dir: 'asc', with_trashed: true })
  // `key` identifica la petición de la que vienen los datos: mientras no coincida con la actual, se muestra la carga
  const [result, setResult] = useState({ supplies: [], last: 1, key: '' })
  const [selected, setSelected] = useState({})
  // El servidor filtra los rollos de la tela elegida (supply_id); sin tela no hay nada que pedir
  const requestKey = visible && rolloType && fabricId ? `${rolloType.id}|${fabricId}|${JSON.stringify(params)}` : ''
  const loading = !!requestKey && result.key !== requestKey

  // Otra tela, otra lista: vuelve a la primera página (como la web)
  const [listedFabric, setListedFabric] = useState(fabricId)
  if (listedFabric !== fabricId) {
    setListedFabric(fabricId)
    setParams((current) => ({ ...current, page: 1 }))
  }

  useEffect(() => {
    if (!requestKey) return undefined
    let active = true
    suppliesService
      .all({ ...params, supply_id: fabricId }, rolloType.id)
      .then((body) => {
        if (!active) return
        setResult({
          supplies: body.data?.supplies ?? [],
          last: body.data?.meta?.pagination?.total_pages ?? 1,
          key: requestKey,
        })
      })
      .catch((error) => {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar los rollos')
        setResult({ supplies: [], last: 1, key: requestKey })
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey])

  const rows = result.supplies
    .filter((supply) => !excludedIds.includes(supply.id))
    .map((supply) => rollViewOf(supply, rolloType?.settings?.form ?? []))

  const toggle = (item) =>
    setSelected((current) => {
      const next = { ...current }
      if (next[item.id]) delete next[item.id]
      else next[item.id] = item
      return next
    })

  const count = Object.keys(selected).length

  // La web deja ordenar por # y nombre y por cada columna dinámica del tipo ROLLO (dynamicColumns)
  const sortOptions = useMemo(
    () => [
      ...PICKER_SORTS,
      ...(rolloType?.settings?.form ?? [])
        .filter((item) => item.type !== 'selectdinamic' || item.cardinality === 'single' || item.field !== 'supplier_id')
        .map((item) => ({ value: item.field, label: item.label ?? item.field })),
    ],
    [rolloType],
  )

  const close = () => {
    setSelected({})
    onClose()
  }

  // Cambiar de orden: el mismo campo ordena por esa columna; tocarla otra vez invierte el sentido
  const sortBy = (column) =>
    setParams((current) => ({
      ...current,
      column,
      dir: current.column === column && current.dir === 'asc' ? 'desc' : 'asc',
      page: 1,
    }))

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <View style={styles.screen}>
        <View style={styles.pickerHead}>
          <Text style={styles.pickerTitle}>Listado de Rollos Disponibles</Text>
          <Pressable onPress={close} hitSlop={10} accessibilityLabel="Cerrar listado de rollos">
            <Feather name="x" size={22} color={theme.gray600} />
          </Pressable>
        </View>
        <FlatList
          data={rows}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.pickerList}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={{ gap: 12, marginBottom: 12 }}>
              <SearchInput
                placeholder="Buscar rollo..."
                onSearch={(text) => setParams((current) => ({ ...current, search: text, page: 1 }))}
              />
              <FilterChips options={sortOptions} value={params.column} onChange={sortBy} />
            </View>
          }
          renderItem={({ item }) => (
            <PickerCard item={item} checked={!!selected[item.id]} onToggle={() => toggle(item)} />
          )}
          ListEmptyComponent={
            loading ? (
              <View style={styles.center}>
                <ActivityIndicator color={theme.blueAccent} />
              </View>
            ) : (
              <Text style={styles.empty}>No hay datos para mostrar</Text>
            )
          }
          ListFooterComponent={
            <View style={{ marginTop: 8 }}>
              <Pagination
                current={params.page}
                last={result.last}
                perPage={params.per_page}
                onPage={(page) => setParams((current) => ({ ...current, page }))}
                onPerPage={(value) => setParams((current) => ({ ...current, per_page: value, page: 1 }))}
              />
            </View>
          }
        />
        <View style={styles.pickerFooter}>
          <Button
            variant="save"
            title={`Agregar Rollo(s) (${count})`}
            disabled={!count}
            onPress={() => {
              onAdd(Object.values(selected))
              setSelected({})
            }}
          />
          <Button variant="light" title="Cancelar" onPress={close} />
        </View>
      </View>
    </Modal>
  )
}

/**
 * Sección de rollos del formulario: tarjetas de rollos y el botón que abre el listado.
 * @param {Array} rolls - rollos { id, name, width, meters, available, utilized }
 * @param {Object} rolloType - tipo de insumo ROLLO (con settings.form para las columnas)
 * @param {Function} errorsOf - (índice) → mensajes del backend de esa fila
 */
const ProductionOrderRollsSection = ({ rolls, rolloType, fabricId, fabricLabel, errorsOf, onUtilized, onRemove, onAdd }) => {
  const styles = useStyles(makeStyles)
  const [picking, setPicking] = useState(false)
  const totals = rollTotals(rolls)

  return (
    <>
      <Button
        variant="add"
        icon="plus"
        title="Agregar rollo"
        disabled={!fabricId}
        onPress={() => setPicking(true)}
        style={styles.addButton}
      />
      {!fabricId ? <Text style={styles.note}>Primero elige la tela para agregar rollos.</Text> : null}

      {rolls.length === 0 ? <Text style={styles.empty}>Sin registros</Text> : null}
      {rolls.map((item, index) => (
        <RollRow
          key={item.id}
          item={item}
          fabricLabel={fabricLabel}
          error={errorsOf(index)}
          onUtilized={onUtilized}
          onRemove={onRemove}
        />
      ))}

      {rolls.length ? (
        <View style={styles.totals}>
          <View style={styles.total}>
            <Text style={styles.totalLabel}>METROS</Text>
            <Text style={styles.totalValue}>{`${totals.meters} m`}</Text>
          </View>
          <View style={styles.total}>
            <Text style={styles.totalLabel}>DISPONIBLES</Text>
            <Text style={styles.totalValue}>{`${totals.available} m`}</Text>
          </View>
          <View style={styles.total}>
            <Text style={styles.totalLabel}>UTILIZADOS</Text>
            <Text style={styles.totalValue}>{`${totals.utilized} m`}</Text>
          </View>
        </View>
      ) : null}

      <RollPicker
        visible={picking}
        onClose={() => setPicking(false)}
        rolloType={rolloType}
        fabricId={fabricId}
        excludedIds={rolls.map((item) => item.id)}
        onAdd={(list) => {
          onAdd(list)
          setPicking(false)
        }}
      />
    </>
  )
}

export default ProductionOrderRollsSection

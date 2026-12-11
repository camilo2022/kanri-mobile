import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, navInsetOf } from '../../theme/layout'
import PressableScale from '../PressableScale'
import tableLayout from '../../utils/tableLayout'

/**
 * Tarjeta de tabla de una respuesta (AssistantTable de la web). La tarjeta solo muestra el título y el total; las filas
 * (hasta 5.000) se piden con GET /messages/{id}/tables/{index} al abrirla, en una hoja a pantalla completa con
 * buscador, orden por columna y la lista virtualizada (cada fila es una ficha con "columna: valor").
 * Si la tabla trae grupos de columnas (por ejemplo «Curva»: T06, T08…), esas columnas van juntas en la ficha bajo el
 * título del grupo, como píldoras «T06 12» (utils/tableLayout.js, igual que el encabezado en dos filas de la web).
 */
const label = (column) => {
  const text = String(column).replace(/_/g, ' ').trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const when = (value) => new Date(value).toLocaleString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const count = (value) => Number(value).toLocaleString('es-CO')
const show = (value) => (value === null || value === undefined ? '' : String(value))

const compare = (a, b) => {
  if (a === null || a === '') return 1
  if (b === null || b === '') return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' })
}

const makeStyles = (t) => ({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 12, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, backgroundColor: t.surfaceAlt },
  cardText: { flex: 1 },
  cardTitle: { fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  cardMeta: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  screen: { flex: 1, backgroundColor: t.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 10 },
  topTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, paddingHorizontal: 12, height: 46, borderRadius: radius.input, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  searchInput: { flex: 1, fontFamily: font.inter, fontSize: 14, color: t.text, paddingVertical: 0 },
  sorts: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  sortChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 34, borderRadius: radius.chip, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface },
  sortChipOn: { borderColor: t.blue, backgroundColor: t.tints.blue.bg },
  sortText: { fontFamily: font.interSemi, fontSize: 12, color: t.textMuted },
  sortTextOn: { color: t.blue },
  note: { marginHorizontal: 16, marginBottom: 8, fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.warningDark },
  total: { marginHorizontal: 16, marginBottom: 6, fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { marginHorizontal: 16, marginBottom: 8, padding: 12, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, gap: 4 },
  cell: { flexDirection: 'row', gap: 8 },
  cellLabel: { width: '38%', fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  cellValue: { flex: 1, fontFamily: font.interSemi, fontSize: 13, color: t.text },
  pills: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  pill: { flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.chip, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border },
  pillLabel: { fontFamily: font.inter, fontSize: 11.5, color: t.textMuted },
  pillValue: { fontFamily: font.interSemi, fontSize: 12, color: t.text },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  error: { fontFamily: font.inter, fontSize: 13, color: t.danger, textAlign: 'center' },
  empty: { textAlign: 'center', fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginTop: 30 },
})

const TableSheet = ({ messageId, table, visible, onClose, loadTable }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const [state, setState] = useState({ loading: true, data: null, error: null })
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState({ column: null, direction: 'asc' })

  useEffect(() => {
    if (!visible || state.data) return undefined
    let active = true
    loadTable(messageId, table.index).then((result) => {
      if (active) setState({ loading: false, data: result.table ?? null, error: result.error ?? null })
    })
    return () => {
      active = false
    }
  }, [visible, messageId, table.index, loadTable, state.data])

  const data = state.data
  const layout = useMemo(() => (data ? tableLayout(data.columns, data.groups ?? []) : { order: [], cells: [], grouped: false }), [data])
  const searchable = useMemo(() => (data ? data.rows.map((row) => row.join(' ').toLowerCase()) : []), [data])
  const rows = useMemo(() => {
    if (!data) return []
    const text = search.trim().toLowerCase()
    let result = text ? data.rows.filter((row, index) => searchable[index].includes(text)) : data.rows
    if (sort.column !== null) {
      const factor = sort.direction === 'asc' ? 1 : -1
      result = [...result].sort((a, b) => factor * compare(a[sort.column], b[sort.column]))
    }
    return result
  }, [data, searchable, search, sort])

  const onSort = (column) => setSort((current) => ({ column, direction: current.column === column && current.direction === 'asc' ? 'desc' : 'asc' }))

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
        <View style={styles.top}>
          <Text style={styles.topTitle} numberOfLines={2}>
            {table.title}
          </Text>
          <Pressable style={styles.iconBtn} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar">
            <Feather name="x" size={20} color={theme.text} />
          </Pressable>
        </View>

        {state.loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={theme.blue} />
            <Text style={styles.empty}>Cargando la tabla…</Text>
          </View>
        ) : state.error ? (
          <View style={styles.center}>
            <Text style={styles.error}>{state.error}</Text>
          </View>
        ) : (
          <>
            <View style={styles.search}>
              <Feather name="search" size={16} color={theme.gray400} />
              <TextInput value={search} onChangeText={setSearch} placeholder="Buscar en la tabla" placeholderTextColor={theme.gray400} style={styles.searchInput} />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={10}>
                  <Feather name="x" size={16} color={theme.gray400} />
                </Pressable>
              ) : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.sorts}>
              {layout.order.map((index) => {
                const column = data.columns[index]
                const on = sort.column === index
                return (
                  <PressableScale key={`${column}-${index}`} scaleTo={0.96} style={[styles.sortChip, on && styles.sortChipOn]} onPress={() => onSort(index)} accessibilityRole="button">
                    <Text style={[styles.sortText, on && styles.sortTextOn]}>{label(column)}</Text>
                    {on ? <Feather name={sort.direction === 'asc' ? 'arrow-up' : 'arrow-down'} size={12} color={theme.blue} /> : null}
                  </PressableScale>
                )
              })}
            </ScrollView>
            {data.refreshed ? (
              <Text style={styles.note}>
                Datos actualizados. Cuando Blessi respondió ({when(data.answeredAt)}) eran {count(data.originalTotal ?? data.total)}.
              </Text>
            ) : null}
            {data.truncated ? <Text style={styles.note}>Solo se muestran las primeras {count(data.rows.length)} filas.</Text> : null}
            <Text style={styles.total}>{search ? `${count(rows.length)} de ${count(data.total)} filas` : `${count(data.total)} filas`}</Text>
            <FlatList
              data={rows}
              keyExtractor={(row, index) => String(index)}
              initialNumToRender={12}
              windowSize={7}
              contentContainerStyle={{ paddingBottom: navInsetOf(insets) + 24 }}
              ListEmptyComponent={<Text style={styles.empty}>Sin coincidencias.</Text>}
              renderItem={({ item }) => (
                <View style={styles.row}>
                  {layout.cells.map((cell) =>
                    cell.title ? (
                      <View key={`g-${cell.start}`} style={styles.cell}>
                        <Text style={styles.cellLabel} numberOfLines={2}>
                          {cell.title}
                        </Text>
                        <View style={styles.pills}>
                          {cell.indices.map((index) => (
                            <View key={index} style={styles.pill}>
                              <Text style={styles.pillLabel}>{label(data.columns[index])}</Text>
                              <Text style={styles.pillValue}>{show(item[index])}</Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    ) : (
                      <View key={`c-${cell.start}`} style={styles.cell}>
                        <Text style={styles.cellLabel} numberOfLines={2}>
                          {label(data.columns[cell.indices[0]])}
                        </Text>
                        <Text style={styles.cellValue}>{show(item[cell.indices[0]])}</Text>
                      </View>
                    ),
                  )}
                </View>
              )}
            />
          </>
        )}
      </View>
    </Modal>
  )
}

const ChatTable = ({ messageId, table, loadTable }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <>
      <PressableScale scaleTo={0.98} style={styles.card} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Ver tabla ${table.title}`}>
        <Feather name="grid" size={20} color={theme.blue} />
        <View style={styles.cardText}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {table.title}
          </Text>
          <Text style={styles.cardMeta}>{count(table.total)} filas · toca para ver</Text>
        </View>
        <Feather name="maximize-2" size={16} color={theme.gray400} />
      </PressableScale>
      <TableSheet messageId={messageId} table={table} visible={open} onClose={() => setOpen(false)} loadTable={loadTable} />
    </>
  )
}

export default ChatTable

import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Modal, PanResponder, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, navInsetOf } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import Button from '../../components/Button'
import SearchInput from '../../components/SearchInput'

/**
 * Configurar columnas (el modal de la web, ReportColumnsModal.js) en pantalla completa.
 * Igual que en la web, el orden se cambia arrastrando: se mantiene presionada el asa de la izquierda de la columna y se
 * suelta en su nueva posición (la lista se desplaza sola al llegar al borde). La opción de visualización (fecha,
 * formato…) se elige en una hoja desde abajo.
 *
 * @param {Object} availableFields - Grupos de campos: { [groupKey]: { label, fields: { [id]: field } } }
 * @param {Array} selectedFields - Columnas actuales
 * @param {Function} onSave - (columnas) => void
 */
const ROW_H = 56
// Al arrastrar, la lista se desplaza sola cuando el dedo queda a menos de EDGE px del borde (SPEED px por cuadro)
const EDGE = 70
const SPEED = 14

const makeStyles = (t) => ({
  root: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, backgroundColor: t.surface, borderBottomWidth: 1, borderBottomColor: t.border },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 20, gap: 14, paddingBottom: 30 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  sectionText: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.8, color: t.gray500 },
  pill: { backgroundColor: t.infoSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pillText: { fontFamily: font.interBold, fontSize: 11, color: t.navyText },
  group: { backgroundColor: t.surface, borderRadius: radius.card, overflow: 'hidden', ...cardShadow },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  groupName: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 14, color: t.text },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: t.gray300, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: t.navy, borderColor: t.navy },
  checkPartial: { backgroundColor: t.gray300, borderColor: t.gray300 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: t.border },
  fieldText: { flex: 1, fontFamily: font.inter, fontSize: 14, color: t.text },
  selectedList: { backgroundColor: t.surface, borderRadius: radius.card, overflow: 'hidden', ...cardShadow },
  // Alto fijo: el arrastre calcula la posición de cada fila a partir de él
  selectedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, height: ROW_H, paddingRight: 4, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border },
  selectedFirst: { borderTopWidth: 0 },
  selectedDragging: { zIndex: 10, elevation: 8, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  handle: { width: 40, height: ROW_H, alignItems: 'center', justifyContent: 'center' },
  order: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  orderText: { fontFamily: font.interBold, fontSize: 10, color: t.gray700 },
  selectedBody: { flex: 1, gap: 1 },
  selectedLabel: { fontFamily: font.interBold, fontSize: 13, color: t.textEmphasis },
  selectedMeta: { fontFamily: font.inter, fontSize: 11, color: t.gray500 },
  display: { color: t.navyText, fontFamily: font.interBold },
  iconBtn: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
  clearAll: { fontFamily: font.interBold, fontSize: 12, color: t.danger },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, paddingVertical: 8 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.surface },
  footerButton: { flex: 1 },
})

// Nombre de un grupo sin etiqueta: "tipo_de_prenda" → "TIPO DE PRENDA", igual que la web
const groupTitle = (key, group) => group.label ?? String(key).replace(/_/g, ' ').toUpperCase()

const ReportColumnsSheet = ({ availableFields = {}, selectedFields = [], onSave, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const [search, setSearch] = useState('')
  const [fields, setFields] = useState(selectedFields)
  const [openGroups, setOpenGroups] = useState([])
  const [displayFor, setDisplayFor] = useState(null)

  const text = search.trim().toLowerCase()

  // Con texto de búsqueda se filtran los campos y se abren los grupos que tienen coincidencias
  const groups = useMemo(() => {
    return Object.entries(availableFields)
      .map(([key, group]) => {
        const items = Object.values(group.fields ?? {}).filter(
          (field) => !text || String(field.label ?? '').toLowerCase().includes(text) || String(field.data_key ?? '').toLowerCase().includes(text),
        )
        return { key, group, items }
      })
      .filter((entry) => entry.items.length > 0 || !text)
  }, [availableFields, text])

  const isSelected = (field) => fields.some((item) => item.data_key === field.data_key)

  // Renumera el orden después de cada cambio (el backend ordena las columnas por ese número)
  const renumber = (list) => list.map((field, index) => ({ ...field, order: index + 1 }))

  const toggleField = (field, groupKey, groupLabel) => {
    if (isSelected(field)) {
      setFields((prev) => renumber(prev.filter((item) => item.data_key !== field.data_key)))
      return
    }
    setFields((prev) => [
      ...prev,
      {
        ...field,
        groupKey,
        groupLabel,
        order: prev.length + 1,
        displayValue: field.display?.default ?? field.display?.styles ?? null,
        relations: field.relations ?? false,
      },
    ])
  }

  // Casilla del grupo: si todos están, los quita; si no, agrega los que faltan
  const toggleGroup = (entry) => {
    const all = Object.values(entry.group.fields ?? {})
    const allSelected = all.length > 0 && all.every(isSelected)
    if (allSelected) {
      const keys = new Set(all.map((field) => field.data_key))
      setFields((prev) => renumber(prev.filter((item) => !keys.has(item.data_key))))
      return
    }
    setFields((prev) => {
      const existing = new Set(prev.map((item) => item.data_key))
      const missing = all
        .filter((field) => !existing.has(field.data_key))
        .map((field, index) => ({
          ...field,
          groupKey: entry.key,
          groupLabel: entry.group.label,
          order: prev.length + index + 1,
          displayValue: field.display?.default ?? null,
          relations: field.relations ?? false,
        }))
      return [...prev, ...missing]
    })
  }

  // Arrastre: durante el gesto la lista no se reordena; la fila arrastrada sigue al dedo, las demás se corren una fila
  // y el cambio de orden se guarda al soltar
  const scrollRef = useRef(null)
  const viewportRef = useRef(null)
  const scrollY = useRef(0)
  const contentH = useRef(0)
  const viewportH = useRef(0)
  const viewportTop = useRef(0)
  const [dragY] = useState(() => new Animated.Value(0))
  const drag = useRef({ from: -1, target: -1, startScroll: 0, moveDy: 0, moveY: 0, timer: null })
  const fieldsRef = useRef(fields)
  const [dragging, setDragging] = useState(null)
  const [scrollEnabled, setScrollEnabled] = useState(true)

  useEffect(() => {
    fieldsRef.current = fields
  }, [fields])
  useEffect(() => () => clearInterval(drag.current.timer), [])

  // Reposiciona la fila arrastrada (dedo + lo que se desplazó la lista) y calcula a qué lugar caería
  const refreshDrag = () => {
    const d = drag.current
    const last = fieldsRef.current.length - 1
    const dy = Math.max(-d.from * ROW_H, Math.min((last - d.from) * ROW_H, d.moveDy + scrollY.current - d.startScroll))
    dragY.setValue(dy)
    const target = Math.max(0, Math.min(last, Math.round(d.from + dy / ROW_H)))
    if (target !== d.target) {
      d.target = target
      setDragging({ from: d.from, target })
    }
  }

  const stopDrag = (commit) => {
    const d = drag.current
    clearInterval(d.timer)
    d.timer = null
    const { from, target } = d
    d.from = -1
    setDragging(null)
    setScrollEnabled(true)
    dragY.setValue(0)
    if (commit && from !== target) {
      setFields((prev) => {
        const next = [...prev]
        next.splice(target, 0, next.splice(from, 1)[0])
        return renumber(next)
      })
    }
  }

  // Un gesto por fila (se rehace solo cuando cambia la cantidad de columnas). Los refs solo se leen dentro de los
  // manejadores del gesto, nunca al pintar
  /* eslint-disable react-hooks/refs */
  const rowResponders = useMemo(
    () =>
      fields.map((_, index) =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onPanResponderTerminationRequest: () => false,
          onPanResponderGrant: (_event, gesture) => {
            const d = drag.current
            Object.assign(d, { from: index, target: index, startScroll: scrollY.current, moveDy: 0, moveY: gesture.y0 })
            viewportRef.current?.measureInWindow((_x, y) => {
              viewportTop.current = y
            })
            setScrollEnabled(false)
            setDragging({ from: index, target: index })
            d.timer = setInterval(() => {
              const h = viewportH.current
              const top = viewportTop.current
              const step = d.moveY < top + EDGE ? -SPEED : d.moveY > top + h - EDGE ? SPEED : 0
              if (!step) return
              const next = Math.max(0, Math.min(contentH.current - h, scrollY.current + step))
              if (next === scrollY.current) return
              scrollY.current = next
              scrollRef.current?.scrollTo({ y: next, animated: false })
              refreshDrag()
            }, 16)
          },
          onPanResponderMove: (_event, gesture) => {
            drag.current.moveDy = gesture.dy
            drag.current.moveY = gesture.moveY
            refreshDrag()
          },
          onPanResponderRelease: () => stopDrag(true),
          onPanResponderTerminate: () => stopDrag(false),
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fields.length],
  )
  /* eslint-enable react-hooks/refs */

  // Cuánto se corre cada fila mientras otra se arrastra
  const shiftOf = (index) => {
    if (!dragging || index === dragging.from) return 0
    const { from, target } = dragging
    if (from < target && index > from && index <= target) return -ROW_H
    if (from > target && index < from && index >= target) return ROW_H
    return 0
  }

  const setDisplay = (dataKey, value) => {
    setFields((prev) => prev.map((field) => (field.data_key === dataKey ? { ...field, displayValue: value } : field)))
  }

  const displayField = fields.find((field) => field.data_key === displayFor)
  const displayOptions = displayField?.display?.options ?? []

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Configurar columnas</Text>
          <Pressable style={styles.close} onPress={onClose} accessibilityLabel="Cerrar">
            <Feather name="x" size={22} color={theme.gray700} />
          </Pressable>
        </View>

        <View ref={viewportRef} collapsable={false} style={{ flex: 1 }} onLayout={(event) => { viewportH.current = event.nativeEvent.layout.height }}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={scrollEnabled}
          scrollEventThrottle={16}
          onScroll={(event) => { scrollY.current = event.nativeEvent.contentOffset.y }}
          onContentSizeChange={(_width, height) => { contentH.current = height }}
        >
          <View style={styles.section}>
            <Text style={styles.sectionText}>CAMPOS DISPONIBLES</Text>
          </View>
          <SearchInput placeholder="Buscar campo..." onSearch={setSearch} />

          {groups.length === 0 ? <Text style={styles.empty}>No hay campos disponibles.</Text> : null}

          {groups.map((entry) => {
            const isOpen = !!text || openGroups.includes(entry.key)
            const all = Object.values(entry.group.fields ?? {})
            const count = all.filter(isSelected).length
            const full = all.length > 0 && count === all.length
            const partial = count > 0 && !full
            return (
              <View key={entry.key} style={styles.group}>
                <Pressable
                  style={styles.groupHead}
                  onPress={() => setOpenGroups((prev) => (prev.includes(entry.key) ? prev.filter((k) => k !== entry.key) : [...prev, entry.key]))}
                >
                  <Feather name={isOpen ? 'chevron-down' : 'chevron-right'} size={18} color={theme.gray500} />
                  <Text style={styles.groupName}>{groupTitle(entry.key, entry.group)}</Text>
                  <View style={styles.pill}>
                    <Text style={styles.pillText}>{`${count}/${all.length}`}</Text>
                  </View>
                  <Pressable
                    onPress={() => toggleGroup(entry)}
                    hitSlop={10}
                    accessibilityLabel="Seleccionar todo el grupo"
                    style={[styles.check, (full || partial) && (full ? styles.checkOn : styles.checkPartial)]}
                  >
                    {full ? <Feather name="check" size={14} color={theme.onBrand} /> : null}
                  </Pressable>
                </Pressable>
                {isOpen
                  ? entry.items.map((field) => {
                      const selected = isSelected(field)
                      return (
                        <Pressable
                          key={field.data_key}
                          style={styles.fieldRow}
                          onPress={() => toggleField(field, entry.key, entry.group.label)}
                        >
                          <Text style={styles.fieldText}>{field.label}</Text>
                          <View style={[styles.check, selected && styles.checkOn]}>
                            {selected ? <Feather name="check" size={14} color={theme.onBrand} /> : null}
                          </View>
                        </Pressable>
                      )
                    })
                  : null}
              </View>
            )
          })}

          <View style={styles.section}>
            <Text style={styles.sectionText}>COLUMNAS DEL REPORTE</Text>
            <View style={styles.pill}>
              <Text style={styles.pillText}>{fields.length}</Text>
            </View>
            {fields.length > 0 ? (
              <Pressable style={{ marginLeft: 'auto' }} onPress={() => setFields([])} hitSlop={8}>
                <Text style={styles.clearAll}>Quitar todas</Text>
              </Pressable>
            ) : null}
          </View>

          {fields.length === 0 ? <Text style={styles.empty}>Aún no has elegido columnas.</Text> : null}

          {fields.length > 0 ? (
            <View style={styles.selectedList}>
              {fields.map((field, index) => {
                const options = field.display?.options ?? []
                const current = options.find((option) => option.value === (field.displayValue ?? field.display?.default))
                return (
                  <Animated.View
                    key={field.data_key}
                    style={[
                      styles.selectedRow,
                      index === 0 && styles.selectedFirst,
                      dragging?.from === index && styles.selectedDragging,
                      { transform: [{ translateY: dragging?.from === index ? dragY : shiftOf(index) }] },
                    ]}
                  >
                    <View style={styles.handle} {...rowResponders[index]?.panHandlers} accessibilityLabel="Mantener y arrastrar para cambiar el orden">
                      <Feather name="menu" size={18} color={theme.gray500} />
                    </View>
                    <View style={styles.order}>
                      <Text style={styles.orderText}>{index + 1}</Text>
                    </View>
                    <View style={styles.selectedBody}>
                      <Text style={styles.selectedLabel} numberOfLines={1}>
                        {field.label}
                      </Text>
                      <Text style={styles.selectedMeta} numberOfLines={1}>
                        {field.groupLabel}
                        {options.length > 0 ? (
                          <Text style={styles.display} onPress={() => setDisplayFor(field.data_key)}>
                            {`  ·  ${current ? current.label : 'Elegir formato'} ▾`}
                          </Text>
                        ) : null}
                      </Text>
                    </View>
                    <Pressable style={styles.iconBtn} onPress={() => setFields((prev) => renumber(prev.filter((item) => item.data_key !== field.data_key)))} accessibilityLabel="Quitar columna">
                      <Feather name="x" size={16} color={theme.danger} />
                    </Pressable>
                  </Animated.View>
                )
              })}
            </View>
          ) : null}
        </ScrollView>
        </View>

        <View style={[styles.footer, { paddingBottom: navInsetOf(insets) + 12 }]}>
          <View style={styles.footerButton}>
            <Button title="Restablecer" variant="light" style={{ paddingHorizontal: 8 }} onPress={() => setFields(selectedFields)} />
          </View>
          <View style={styles.footerButton}>
            <Button title="Cancelar" variant="light" style={{ paddingHorizontal: 8 }} onPress={onClose} />
          </View>
          <View style={styles.footerButton}>
            <Button title="Aplicar" icon="check-square" variant="save" style={{ paddingHorizontal: 8 }} onPress={() => onSave(fields)} />
          </View>
        </View>
      </View>

      <ActionSheet
        visible={!!displayField}
        onClose={() => setDisplayFor(null)}
        title={displayField?.label ?? ''}
        subtitle="Formato de la columna"
        actions={displayOptions.map((option) => ({
          icon: option.value === (displayField?.displayValue ?? displayField?.display?.default) ? 'check-circle' : 'circle',
          label: option.label,
          onPress: () => {
            setDisplay(displayField.data_key, option.value)
            setDisplayFor(null)
          },
        }))}
      />
    </Modal>
  )
}

export default ReportColumnsSheet

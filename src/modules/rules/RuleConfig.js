import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import RulesService from '../../services/rules.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, floatShadow, radius, motion, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import PageCard from '../../components/PageCard'
import SearchInput from '../../components/SearchInput'
import useRuleCatalog from './useRuleCatalog'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'

/**
 * Configuración del ítem de reglas (RuleMastersConfigModal de la web). Se eligen los campos que cuentan para la
 * especificidad y su orden: el primero vale 1 punto, el siguiente 2, el siguiente 3, y así (peso = posición, igual
 * que getWeight de la web). Se reordena como en la web, arrastrando: se mantiene presionado un campo y se mueve; los demás se acomodan con animación. Guarda `settings.weights` del ítem.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 10 },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center', paddingVertical: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface, borderRadius: radius.card, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: t.border, ...cardShadow },
  order: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  orderText: { fontFamily: font.montserratBold, fontSize: 12, color: '#fff' },
  label: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  points: { fontFamily: font.interBold, fontSize: 12, color: t.success },
  iconButton: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  search: { paddingBottom: 14, marginBottom: 14, borderBottomWidth: 1, borderBottomColor: t.border },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 12 },
  // Filas de la lista que se arrastra: altura fija y posición absoluta, para calcular a dónde va cada una
  rowFixed: { position: 'absolute', left: 0, right: 0, top: 0, height: ROW_HEIGHT, marginBottom: 0, ...(Platform.OS === 'web' ? { userSelect: 'none', cursor: 'grab' } : null) },
  rowLifted: { zIndex: 10, ...floatShadow },
  addButton: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  totalText: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
  totalPoints: { fontFamily: font.interBold, fontSize: 13, color: t.success },
})

const weightOf = (index) => index + 1

const NATIVE = Platform.OS !== 'web'
const ROW_HEIGHT = 56
const ROW_STEP = ROW_HEIGHT + 8 // alto de una fila más su separación
const HOLD_MS = 280 // lo que hay que mantener presionado para empezar a arrastrar

/**
 * Fila de la lista de prioridad. Se mantiene presionada y se arrastra; mientras tanto las otras filas se deslizan a su
 * nuevo lugar. Al soltar, la fila cae suave en su posición. Si el dedo se mueve antes de que se cumpla el tiempo de
 * presión, el gesto se le cede a la pantalla para que haga scroll.
 */
const PriorityRow = ({ index, count, label, weight, onRemove, onMove, onDragChange }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [top] = useState(() => new Animated.Value(index * ROW_STEP))
  const [lift] = useState(() => new Animated.Value(0))
  const [dragging, setDragging] = useState(false)
  const live = useRef({ index, count, dragging: false, timer: null, startY: 0, startTop: 0 })

  useEffect(() => {
    live.current.index = index
    live.current.count = count
  })

  // Cada vez que cambia su lugar (porque otra fila pasó, se agregó o se quitó una) se desliza hasta él
  useEffect(() => {
    if (dragging) return
    const animation = Animated.timing(top, { toValue: index * ROW_STEP, duration: motion.base + 40, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE })
    animation.start()
    return () => animation.stop()
  }, [index, dragging, top])

  useEffect(() => () => clearTimeout(live.current.timer), [])

  const begin = (event) => {
    const state = live.current
    state.startY = event.nativeEvent.pageY
    state.timer = setTimeout(() => {
      state.dragging = true
      state.startTop = state.index * ROW_STEP
      setDragging(true)
      onDragChange(true)
      Animated.spring(lift, { toValue: 1, friction: 7, useNativeDriver: NATIVE }).start()
    }, HOLD_MS)
  }

  const move = (event) => {
    const state = live.current
    const delta = event.nativeEvent.pageY - state.startY
    if (!state.dragging) {
      if (Math.abs(delta) > 8) clearTimeout(state.timer)
      return
    }
    const next = Math.min(Math.max(state.startTop + delta, 0), (state.count - 1) * ROW_STEP)
    top.setValue(next)
    const target = Math.round(next / ROW_STEP)
    if (target !== state.index) onMove(target)
  }

  const end = () => {
    const state = live.current
    clearTimeout(state.timer)
    if (!state.dragging) return
    state.dragging = false
    setDragging(false)
    onDragChange(false)
    Animated.spring(lift, { toValue: 0, friction: 7, useNativeDriver: NATIVE }).start()
  }

  return (
    <Animated.View
      style={[styles.row, styles.rowFixed, dragging && styles.rowLifted, { transform: [{ translateY: top }, { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) }] }]}
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => !live.current.dragging}
      onResponderGrant={begin}
      onResponderMove={move}
      onResponderRelease={end}
      onResponderTerminate={end}
    >
      <View style={styles.order}>
        <Text style={styles.orderText}>{index + 1}</Text>
      </View>
      <Text style={styles.label} numberOfLines={2}>
        {label}
      </Text>
      <Text style={styles.points}>+{weight} pts</Text>
      <Pressable style={styles.iconButton} onPress={onRemove} accessibilityLabel={`Retirar ${label}`}>
        <Feather name="x" size={18} color={theme.gray700} />
      </Pressable>
    </Animated.View>
  )
}

const RuleConfig = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const { item, models, loading } = useRuleCatalog()
  // Orden inicial: los campos ya guardados, en su prioridad (los que ya no existen se descartan)
  const saved = useMemo(() => {
    if (loading || !models) return null
    return Object.entries(item?.settings?.weights ?? {})
      .sort(([, a], [, b]) => (a || Infinity) - (b || Infinity))
      .map(([key]) => key)
      .filter((key) => models[key])
  }, [loading, models, item])
  // Hasta que el usuario cambia algo, la lista es la guardada
  const [edited, setEdited] = useState(null)
  const configKeys = edited ?? saved
  // Sin reordenar se conservan los pesos guardados; al agregar, quitar o mover un campo el peso pasa a ser su posición
  const weightFor = (key, index) => (edited ? weightOf(index) : (item?.settings?.weights?.[key] ?? weightOf(index)))
  const setConfigKeys = (update) => setEdited((prev) => update(prev ?? saved ?? []))
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [dragging, setDragging] = useState(false) // mientras se arrastra una fila, la pantalla no hace scroll

  usePageAction('Configuración del Ítem')

  const available = useMemo(() => {
    const selected = new Set(configKeys ?? [])
    const term = search.trim().toLowerCase()
    return Object.entries(models ?? {})
      .filter(([key, model]) => model.show && !selected.has(key))
      .filter(([key, model]) => !term || String(model.label).toLowerCase().includes(term) || key.toLowerCase().includes(term))
  }, [models, configKeys, search])

  // Pasa un campo a otra posición (al arrastrarlo)
  const moveTo = (key, target) =>
    setConfigKeys((prev) => {
      const from = prev.indexOf(key)
      if (from < 0 || from === target) return prev
      const next = [...prev]
      next.splice(from, 1)
      next.splice(target, 0, key)
      return next
    })

  const remove = (key) => setConfigKeys((prev) => prev.filter((k) => k !== key))
  const add = (key) => setConfigKeys((prev) => [...prev, key])

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: 'Guardar Configuración',
      message: 'Se guardará la configuración del ítem.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const weights = Object.fromEntries(configKeys.map((key, index) => [key, weightFor(key, index)]))
      const response = await RulesService.setting(item.id, { settings: { weights } })
      toast.success(response.message ?? 'Configuración guardada')
      router.back()
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo guardar la configuración')
      setSaving(false)
    }
  }

  if (configKeys === null) {
    return (
      <View style={styles.loading}>
        <Spinner screen>
          <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  const total = configKeys.reduce((acc, key, index) => acc + weightFor(key, index), 0)

  return (
    <FormScreen>
      <FormScroll contentContainerStyle={styles.scroll} scrollEnabled={!dragging} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <PageCard title="Orden de prioridad">
          <View style={styles.total}>
            <Text style={styles.totalText}>{configKeys.length} elementos</Text>
            <Text style={styles.totalPoints}>{total} pts</Text>
          </View>
          {configKeys.length === 0 ? <Text style={styles.empty}>No hay campos seleccionados</Text> : null}
          {configKeys.length > 0 ? <Text style={styles.hint}>Mantén presionado un campo y arrástralo para cambiar su prioridad.</Text> : null}
          <View style={{ height: configKeys.length * ROW_STEP }}>
            {configKeys.map((key, index) => (
              <PriorityRow
                key={key}
                index={index}
                count={configKeys.length}
                weight={weightFor(key, index)}
                label={models[key]?.label ?? key}
                onRemove={() => remove(key)}
                onMove={(target) => moveTo(key, target)}
                onDragChange={setDragging}
              />
            ))}
          </View>
        </PageCard>

        <PageCard title="Campos disponibles">
          <View style={styles.search}>
            <SearchInput placeholder="Buscar campo..." onSearch={setSearch} compact />
          </View>
          {available.length === 0 ? <Text style={styles.empty}>Todos los campos están seleccionados</Text> : null}
          {available.map(([key, model]) => (
            <Pressable key={key} style={styles.row} onPress={() => add(key)}>
              <Text style={styles.label} numberOfLines={2}>
                {model.label || key}
              </Text>
              <View style={styles.addButton}>
                <Feather name="plus" size={18} color={theme.navyText} />
              </View>
            </Pressable>
          ))}
        </PageCard>
      </FormScroll>

      <FormFooter style={styles.footer}>
        <Button variant="save" icon="save" title="Guardar" loading={saving} disabled={!can('rules.setting')} onPress={save} />
      </FormFooter>
    </FormScreen>
  )
}

export default RuleConfig

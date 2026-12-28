import { useEffect, useMemo, useState } from 'react'
import { ScrollView, Switch, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../context/ConfirmContext'
import { useToast } from '../context/ToastContext'
import { usePageAction } from '../context/ChromeContext'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { NAV_SPACE, navInsetOf } from '../theme/layout'
import { errorReason } from '../utils/errorReason'
import Dots from './Dots'
import PageCard from './PageCard'
import ParentLabel from './ParentLabel'
import PickerSheet from './PickerSheet'
import SearchInput from './SearchInput'
import Spinner from './Spinner'
import { normalizeSearch } from './forms'

/**
 * Pantalla para asignar y quitar registros de otro (rangos de un nivel, bodegas y zonas de una sede, lo que se le asigna a
 * un empleado), como las tallas de una marca: un interruptor por registro que guarda al tocarlo, de a uno. La respuesta de
 * la API trae el registro al día.
 *
 * @param {string} action - Título del encabezado
 * @param {string} parent - Nombre del registro dueño ('Sede')
 * @param {string} title - Título de la lista ('Bodegas')
 * @param {string} [note] - Aclaración sobre lo que hace asignar
 * @param {string} [hint] - Aviso cuando no se puede pedir la lista completa: solo se ven los ya asignados
 * @param {Function} find - () => Promise con la respuesta de /find
 * @param {string} itemKey - Clave del registro en la respuesta
 * @param {Function} [load] - () => Promise<opciones>; una opción es { key, label, detail, nested, ... }. Sin permiso, null
 * @param {Function} assignedOf - (registro) => opciones ya asignadas
 * @param {Function} assign - (opción) => Promise
 * @param {Function} remove - (opción) => Promise
 * @param {Function} [removeNote] - (opción) => texto extra al confirmar que se quita
 * @param {boolean} [confirmRemove] - Pide confirmación antes de quitar
 * @param {Function} [choose] - (opción) => null, o { title, text, options, empty } si antes de asignarla hay que escoger otro
 *   registro en su lugar (la subzona de una zona): `options` son { value, label, item } y se asigna el `item` escogido
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4 },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.border },
  nested: { paddingLeft: 20 },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: font.montserratSemi, fontSize: 14, color: t.textEmphasis },
  nameNested: { fontFamily: font.montserrat },
  detail: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 10 },
  empty: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
})

const AssignList = ({ action, parent, title, note, hint, find, itemKey, load, assignedOf, assign, remove, removeNote, confirmRemove = true, choose, canAssign, canRemove }) => {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [record, setRecord] = useState(null)
  const [options, setOptions] = useState([])
  const [saving, setSaving] = useState(null)
  const [search, setSearch] = useState('')
  const [choosing, setChoosing] = useState(null) // { item, title, text, options, empty }

  usePageAction(action)

  useEffect(() => {
    let active = true
    Promise.all([find(), load ? load() : []])
      .then(([response, list]) => {
        if (!active) return
        setOptions(list)
        setRecord(response.data?.[itemKey] ?? {})
      })
      .catch((error) => {
        if (!active) return
        toast.error(errorReason(error, 'No se pudieron cargar los datos'))
        router.back()
      })
    return () => {
      active = false
    }
    // La pantalla carga una vez, al abrirse
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const assigned = useMemo(() => (record ? assignedOf(record) : []), [record, assignedOf])
  const on = new Set(assigned.map((item) => item.key))

  // Lo asignado que no viene en la lista (inactivo, o sin permiso de listar) también se muestra
  const rows = useMemo(() => {
    const listed = new Set(options.map((item) => item.key))
    const text = normalizeSearch(search)
    return [...options, ...assigned.filter((item) => !listed.has(item.key))].filter((item) => normalizeSearch(`${item.label} ${item.detail ?? ''}`).includes(text))
  }, [options, assigned, search])

  // `item` es la fila tocada y `target` lo que se guarda (la subzona escogida, si la fila la pide)
  const save = async (item, target, removing) => {
    setSaving(item.key)
    try {
      const response = await (removing ? remove(target) : assign(target))
      if (response.data?.[itemKey]) setRecord(response.data[itemKey])
      toast.success(removing ? 'Se quitó con éxito' : 'Se asignó con éxito')
    } catch (error) {
      toast.error(errorReason(error))
    } finally {
      setSaving(null)
    }
  }

  const toggle = async (item) => {
    if (saving) return
    const removing = on.has(item.key)
    const choice = removing ? null : choose?.(item)
    if (choice) {
      setChoosing({ item, ...choice })
      return
    }
    if (removing && confirmRemove) {
      const ok = await confirm({
        icon: 'warning',
        title: 'Quitar asignación',
        message: `Se quitará de ${record.name}`,
        emphasis: item.label,
        question: `${removeNote?.(item) ? `${removeNote(item)} ` : ''}¿Deseas continuar?`,
        confirmText: 'Sí, quitar',
        cancelText: 'No, cancelar',
        danger: true,
      })
      if (!ok) return
    }
    await save(item, item, removing)
  }

  const pick = (value) => {
    const { item, options: choices } = choosing
    setChoosing(null)
    save(item, choices.find((option) => option.value === value).item, false)
  }

  const cancel = () => {
    setChoosing(null)
    toast.info('Acción cancelada')
  }

  if (!record) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 24 + NAV_SPACE + navInsetOf(insets) }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <ParentLabel label={`${parent}: ${record.name}`} style={{ marginBottom: 14 }} />
      {note || hint ? (
        <PageCard>
          {note ? <Text style={styles.text}>{note}</Text> : null}
          {hint ? <Text style={[styles.text, note && { marginTop: 8 }]}>{hint}</Text> : null}
        </PageCard>
      ) : null}
      <PageCard title={title}>
        <Text style={styles.count}>{`Asignados: ${assigned.length}`}</Text>
        {options.length + assigned.length > 8 ? (
          <View style={{ marginBottom: 10 }}>
            <SearchInput placeholder="Buscar..." onSearch={setSearch} delay={200} />
          </View>
        ) : null}
        {rows.map((item) => {
          const active = on.has(item.key)
          return (
            <View key={item.key} style={[styles.row, item.nested && styles.nested]}>
              <View style={styles.body}>
                <Text style={[styles.name, item.nested && styles.nameNested]}>{item.label}</Text>
                {item.detail ? <Text style={styles.detail}>{item.detail}</Text> : null}
              </View>
              {saving === item.key ? <Dots /> : null}
              <Switch
                value={saving === item.key ? !active : active}
                onValueChange={() => toggle(item)}
                disabled={!!saving || !(active ? canRemove : canAssign)}
                trackColor={{ false: theme.gray300, true: theme.blue }}
                thumbColor={theme.white}
                activeThumbColor={theme.white}
                accessibilityLabel={item.label}
              />
            </View>
          )
        })}
        {rows.length ? null : (
          <View style={styles.empty}>
            <Feather name="inbox" size={32} color={theme.gray400} />
            <Text style={styles.emptyText}>{search ? 'Nada coincide con la búsqueda' : 'No hay datos para mostrar'}</Text>
          </View>
        )}
      </PageCard>
      {choosing ? <PickerSheet title={choosing.title} text={choosing.text} options={choosing.options} empty={choosing.empty} onPick={pick} onClose={cancel} /> : null}
    </ScrollView>
  )
}

export default AssignList

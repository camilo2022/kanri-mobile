import { useCallback, useEffect, useMemo, useState } from 'react'
import { Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import api, { toApiError } from '../../../api/api'
import { useAuth } from '../../../context/AuthContext'
import { useToast } from '../../../context/ToastContext'
import useCrudList from '../../../hooks/useCrudList'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { radius, NAV_SPACE } from '../../../theme/layout'
import AuditChanges, { changedFields, parseDevice } from '../../../components/AuditChanges'
import Button from '../../../components/Button'
import ErrorState from '../../../components/ErrorState'
import EmptyState from '../../../components/EmptyState'
import { DateField, SelectField } from '../../../components/forms'
import IconBadge from '../../../components/IconBadge'
import NotAvailable from '../../../components/NotAvailable'
import PageCard from '../../../components/PageCard'
import PressableScale from '../../../components/PressableScale'
import Reveal from '../../../components/Reveal'
import StatusPill from '../../../components/StatusPill'
import TabHeader from '../../../components/TabHeader'
import Pagination from '../../../components/Pagination'
import Spinner from '../../../components/Spinner'
import Appear from '../../../components/Appear'

/**
 * Auditoría: quién hizo qué y cuándo (GET /audits/all, detalle con GET /audits/find/{id}). Filtros por usuario,
 * sección, evento y rango de fechas, como la web. El detalle muestra Campo · Antes → Después con los nombres que
 * resuelve el backend (`resolved`: { campo_id: { id: nombre } }) en vez de los ids, y el dispositivo (`user_agent`).
 * Se necesita el permiso audits.all (y audits.find para el detalle).
 */
const EVENTS = [
  { value: 'created', label: 'Creado', color: 'success', icon: 'plus-circle' },
  { value: 'updated', label: 'Actualizado', color: 'info', icon: 'edit-3' },
  { value: 'deleted', label: 'Eliminado', color: 'danger', icon: 'trash-2' },
  { value: 'restored', label: 'Restaurado', color: 'warning', icon: 'rotate-ccw' },
  { value: 'attach', label: 'Asociado', color: 'gray', icon: 'link' },
  { value: 'detach', label: 'Desasociado', color: 'gray', icon: 'link-2' },
  { value: 'sync', label: 'Sincronizado', color: 'gray', icon: 'refresh-cw' },
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 32 + NAV_SPACE },
  filterToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, minHeight: 44, paddingHorizontal: 14, borderRadius: radius.button, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border },
  filterText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 14, color: t.text },
  filterCount: { fontFamily: font.poppinsSemi, fontSize: 11, color: t.onBrand, backgroundColor: t.blue, borderRadius: radius.chip, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: t.border, borderRadius: radius.card, padding: 12, backgroundColor: t.surface },
  body: { flex: 1, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  id: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
  section: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  user: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  date: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 36, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '90%', paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 6 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingTop: 8, borderBottomWidth: 1, borderBottomColor: t.border },
  sheetTitle: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  sheetClose: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  sheetBody: { padding: 16, paddingBottom: 32 },
  block: { marginBottom: 14 },
  blockTitle: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 0.5, color: t.blue, marginBottom: 6, textTransform: 'uppercase' },
  kv: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  k: { fontFamily: font.interSemi, fontSize: 13, color: t.gray700, width: 110 },
  v: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  summary: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  dayTitle: { fontFamily: font.montserratBold, fontSize: 13, color: t.gray600, marginTop: 6, marginBottom: 10, textTransform: 'capitalize' },
  cardWrap: { marginBottom: 10, gap: 6 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 36, paddingHorizontal: 8 },
  toggleText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.blue },
  footerText: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, paddingHorizontal: 4 },
})

const first = (value) => (Array.isArray(value) ? value[0] : value)
const when = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(date.getDate())}/${p(date.getMonth() + 1)}/${date.getFullYear()} ${p(date.getHours())}:${p(date.getMinutes())}`
}
const userName = (audit) => {
  const person = audit?.user?.employee?.person
  return [person?.names, person?.last_names].filter(Boolean).join(' ') || audit?.user?.email || 'Sistema'
}

// Nombre legible del registro modificado; si ya no existe se usa el que quedó guardado en la auditoría (como la web)
const elementName = (audit) => {
  const source = audit.auditable || audit.new_values || audit.old_values
  if (!source) return null
  if (source.names) return `${source.names} ${source.last_names || ''}`.trim()
  return source.name || source.reference || source.code || source.description || null
}

const pad = (n) => String(n).padStart(2, '0')
const keyOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
// Título de cada día del historial: "Hoy · lunes 06/11/2026", "Ayer · ..." o solo la fecha
const dayTitle = (value) => {
  const key = String(value ?? '').slice(0, 10)
  const [year, month, day] = key.split('-').map(Number)
  if (!year) return '—'
  const text = new Intl.DateTimeFormat('es-CO', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day)))
  const full = `${text} ${pad(day)}/${pad(month)}/${year}`
  const now = new Date()
  if (key === keyOf(now)) return `Hoy · ${full}`
  if (key === keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return `Ayer · ${full}`
  return full
}

const Audits = () => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const { can } = useAuth()

  const [showFilters, setShowFilters] = useState(false)
  const [filters, setFilters] = useState({ user_id: null, auditable_name: null, event: null, start_date: '', end_date: '' })
  const [modelTypes, setModelTypes] = useState({})
  const [users, setUsers] = useState([])
  const [detail, setDetail] = useState(null)
  // Auditorías cuyos cambios están desplegados dentro de la tarjeta (la web los muestra siempre en el feed)
  const [expanded, setExpanded] = useState({})

  const extra = useMemo(
    () => Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== null && value !== '')),
    [filters],
  )

  const fetcher = useCallback(
    async (params) => {
      const { with_trashed, search, ...rest } = params
      try {
        const response = await api.get('/audits/all', { params: rest })
        setModelTypes(response.data?.data?.model_types ?? {})
        return response.data
      } catch (error) {
        throw toApiError(error)
      }
    },
    [],
  )
  const list = useCrudList(fetcher, 'audits', extra, { column: 'created_at', dir: 'desc' })
  const { rows, pagination, loading, refreshing, params } = list

  // El historial se agrupa por día, como el feed de la web
  const days = useMemo(() => {
    const groups = []
    rows.forEach((audit) => {
      const key = String(audit.created_at ?? '').slice(0, 10)
      const last = groups[groups.length - 1]
      if (last && last.key === key) last.items.push(audit)
      else groups.push({ key, title: dayTitle(audit.created_at), items: [audit] })
    })
    return groups
  }, [rows])

  // Usuarios para el filtro (si el usuario no tiene permiso, simplemente no hay filtro por usuario)
  useEffect(() => {
    api
      .get('/users/all')
      .then((response) => {
        setUsers(
          (response.data?.data?.users ?? []).map((user) => {
            const person = user.employee?.person
            return { value: user.id, label: [person?.names, person?.last_names].filter(Boolean).join(' ') || user.email }
          }),
        )
      })
      .catch(() => {})
  }, [])

  const setFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }))
    list.setPage(1)
  }
  const activeFilters = Object.keys(extra).length

  const openDetail = async (audit) => {
    setDetail(audit)
    try {
      const response = await api.get(`/audits/find/${audit.id}`)
      // find no trae `auditable_name`: se conserva el de la lista
      const full = response.data?.data?.audit
      setDetail((current) => (current?.id === audit.id && full ? { ...audit, ...full } : current))
    } catch (error) {
      toast.error(toApiError(error)?.error?.message ?? 'No se pudo cargar el detalle')
    }
  }

  if (!can('audits.all')) return <NotAvailable />

  // Tono (StatusPill / IconBadge) e ícono de cada evento
  const eventColor = (event) => {
    const info = EVENTS.find((item) => item.value === event)
    return { label: info?.label ?? event, tone: info?.color ?? 'gray', icon: info?.icon ?? 'activity' }
  }

  const modelOptions = Object.entries(modelTypes).map(([className, label]) => ({ value: className, label }))

  return (
    <View style={{ flex: 1 }}>
    <TabHeader title="Auditoría" subtitle="Quién hizo qué y cuándo" />
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={list.refresh} />}
    >
      <PageCard>
        <PressableScale scaleTo={0.98} style={styles.filterToggle} onPress={() => setShowFilters((value) => !value)} accessibilityRole="button" accessibilityState={{ expanded: showFilters }}>
          <Feather name="sliders" size={16} color={theme.blue} />
          <Text style={styles.filterText}>Filtros</Text>
          {activeFilters ? <Text style={styles.filterCount}>{activeFilters}</Text> : null}
          <Feather name={showFilters ? 'chevron-up' : 'chevron-down'} size={16} color={theme.gray500} />
        </PressableScale>

          <Appear visible={showFilters}>
            <SelectField icon="user" label="Usuario" clearable options={users} value={filters.user_id} onChange={(value) => setFilter('user_id', value)} placeholder="Todos" />
            <SelectField icon="layers" label="Sección" clearable options={modelOptions} value={filters.auditable_name} onChange={(value) => setFilter('auditable_name', value)} placeholder="Todas" />
            <SelectField icon="activity" label="Evento" clearable options={EVENTS.map((item) => ({ value: item.value, label: item.label }))} value={filters.event} onChange={(value) => setFilter('event', value)} placeholder="Todos" />
            <DateField label="Desde" value={filters.start_date} maximumDate={new Date()} onChange={(value) => setFilter('start_date', value)} />
            <DateField label="Hasta" value={filters.end_date} maximumDate={new Date()} onChange={(value) => setFilter('end_date', value)} />
            {activeFilters ? (
              <Button
                variant="light"
                icon="x"
                title="Limpiar filtros"
                onPress={() => {
                  setFilters({ user_id: null, auditable_name: null, event: null, start_date: '', end_date: '' })
                  list.setPage(1)
                }}
                style={{ marginBottom: 12 }}
              />
            ) : null}
          </Appear>

        {loading ? (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : list.error && rows.length === 0 ? (
          <ErrorState error={list.error} onRetry={list.reload} compact />
        ) : rows.length === 0 ? (
          <EmptyState compact icon="clock" title="No hay registros" text="Cambia los filtros o el rango de fechas." />
        ) : (
          days.map((day) => (
            <View key={day.key}>
              <Text style={styles.dayTitle}>{day.title}</Text>
              {day.items.map((audit, index) => {
                const badge = eventColor(audit.event)
                const detailable = can('audits.find')
                const element = elementName(audit)
                const changes = changedFields(audit).length > 0
                const open = !!expanded[audit.id]
                const summary = [fieldsText(audit) ?? 'Sin detalle de campos', audit.audit_tag].filter(Boolean).join(' · ')
                const content = (
                  <>
                    <IconBadge icon={badge.icon} tone={badge.tone} size={44} />
                    <View style={styles.body}>
                      <View style={styles.head}>
                        <Text style={styles.section} numberOfLines={1}>
                          {audit.auditable_name ?? audit.auditable_type}
                        </Text>
                        <Text style={styles.id}>#{audit.id}</Text>
                      </View>
                      {element ? (
                        <Text style={styles.user} numberOfLines={1}>
                          {element}
                        </Text>
                      ) : null}
                      <Text style={styles.user} numberOfLines={1}>
                        {userName(audit)}
                      </Text>
                      <Text style={styles.date}>{when(audit.created_at)}</Text>
                      <Text style={styles.summary}>{summary}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <StatusPill label={badge.label} tone={badge.tone} />
                      {detailable ? <Feather name="chevron-right" size={18} color={theme.gray400} /> : null}
                    </View>
                  </>
                )
                return (
                  <Reveal key={audit.id} index={index}>
                    <View style={styles.cardWrap}>
                      {detailable ? (
                        <PressableScale scaleTo={0.98} style={styles.row} onPress={() => openDetail(audit)} accessibilityRole="button" accessibilityLabel={`Ver detalles de la auditoría ${audit.id}`}>
                          {content}
                        </PressableScale>
                      ) : (
                        <View style={styles.row}>{content}</View>
                      )}
                      {changes ? (
                        <PressableScale scaleTo={0.98} style={styles.toggle} onPress={() => setExpanded((current) => ({ ...current, [audit.id]: !current[audit.id] }))} accessibilityRole="button" accessibilityState={{ expanded: open }}>
                          <Feather name={open ? 'chevron-up' : 'chevron-down'} size={14} color={theme.blue} />
                          <Text style={styles.toggleText}>{open ? 'Ocultar cambios' : 'Ver cambios'}</Text>
                        </PressableScale>
                      ) : null}
                      <Appear visible={open}>
                        <AuditChanges audit={audit} />
                      </Appear>
                      <Text style={styles.footerText}>
                        IP: {audit.ip_address || 'No registrada'}
                        {audit.url ? ` · ${String(audit.url).replace(/^https?:\/\/[^/]+/, '')}` : ''}
                      </Text>
                    </View>
                  </Reveal>
                )
              })}
            </View>
          ))
        )}

        <Pagination
          current={pagination.current_page}
          last={pagination.total_pages}
          perPage={params.per_page}
          total={pagination.total}
          onPage={list.setPage}
          onPerPage={list.setPerPage}
        />
      </PageCard>

      <Modal visible={!!detail} transparent animationType="slide" onRequestClose={() => setDetail(null)} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={() => setDetail(null)}>
          <Pressable style={styles.sheet}>
            <View style={styles.grabber} />
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Detalle de auditoría #{detail?.id}</Text>
              <Pressable onPress={() => setDetail(null)} style={styles.sheetClose} accessibilityLabel="Cerrar" accessibilityRole="button">
                <Feather name="x" size={18} color={theme.gray600} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.sheetBody}>
              {detail ? <Detail audit={detail} styles={styles} eventColor={eventColor} /> : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
    </View>
  )
}

const fieldsText = (audit) => {
  const count = changedFields(audit).length
  return count ? `${count} ${count === 1 ? 'campo cambió' : 'campos cambiaron'}` : null
}

const Detail = ({ audit, styles, eventColor }) => {
  const person = audit.user?.employee?.person
  const position = audit.user?.employee?.position
  const area = first(position?.area)
  const rows = [
    ['Evento', eventColor(audit.event).label],
    ['Fecha', when(audit.created_at)],
    ['Sección', audit.auditable_name ?? audit.auditable_type],
    ['Etiqueta', audit.audit_tag],
    ['Elemento', elementName(audit)],
    ['ID del elemento', audit.auditable?.id ?? audit.auditable_id],
    ['IP', audit.ip_address],
    ['Dispositivo', parseDevice(audit.user_agent)],
    ['URL', audit.url],
  ]
  const who = [
    ['Usuario', [person?.names, person?.last_names].filter(Boolean).join(' ') || audit.user?.email],
    ['Área', area?.name],
    ['Cargo', position?.name],
  ]
  return (
    <>
      <View style={styles.block}>
        <Text style={styles.blockTitle}>General</Text>
        {rows.map(([k, v]) => (
          <View key={k} style={styles.kv}>
            <Text style={styles.k}>{k}</Text>
            <Text style={styles.v}>{v || '—'}</Text>
          </View>
        ))}
      </View>
      <View style={styles.block}>
        <Text style={styles.blockTitle}>Usuario</Text>
        {who.map(([k, v]) => (
          <View key={k} style={styles.kv}>
            <Text style={styles.k}>{k}</Text>
            <Text style={styles.v}>{v || '—'}</Text>
          </View>
        ))}
      </View>
      <View style={styles.block}>
        <Text style={styles.blockTitle}>Cambios</Text>
        <AuditChanges audit={audit} />
      </View>
    </>
  )
}

export default Audits

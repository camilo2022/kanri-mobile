import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import useCrudList from '../../hooks/useCrudList'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import DropdownMenu, { MenuItem } from '../../components/DropdownMenu'
import Button from '../../components/Button'
import Fab from '../../components/Fab'
import Pagination from '../../components/Pagination'
import SearchInput from '../../components/SearchInput'
import StatusPill from '../../components/StatusPill'
import { open } from '../../navigation/params'
import { LEVELS, hasQr, parentIdOf, recordParams, scopeOf } from './levels'
import deactivationNotice from './deactivationNotice'
import QrModal from './QrModal'
import ErrorState from '../../components/ErrorState'
import MoreDots from '../../components/MoreDots'

/**
 * Listado de procesos, subprocesos u operaciones (List.js de cada nivel en la web) con el patrón móvil: buscador y
 * orden, una tarjeta por registro (al tocarla se abre la hoja con Editar, Gestionar hijos,
 * Configuraciones, Generar QR y Desactivar/Activar) y botón flotante "+" para agregar.
 *
 * @param {'process'|'subprocess'|'operation'} props.level
 * @param {Object} props.ids - Parámetros de la ruta: { id, childId, grandChildId } (los de los padres del nivel)
 * @param {string} [props.subtitle] - Nombre del padre (se muestra arriba del buscador)
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.infoSoft, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, // arriba: el aviso del buscador no baja los botones
  sortButton: { width: 50, height: 50, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  rowInactive: { opacity: 0.6 },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  body: { flex: 1, gap: 3 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 },
  side: { alignItems: 'flex-end', gap: 6 },
  idText: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
})

const WorkflowList = ({ level, ids, subtitle }) => {
  const config = LEVELS[level]
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [sortMenu, setSortMenu] = useState(false)
  const [selected, setSelected] = useState(null)
  const [qr, setQr] = useState({ visible: false, loading: false, data: null })

  const { service } = config
  const parentId = parentIdOf(level, ids)
  const base = config.base
  const fetcher = useCallback((params) => service.all(params, parentId), [service, parentId])
  const list = useCrudList(fetcher, config.listKey)
  const { params, rows, pagination, loading, refreshing } = list

  usePageAction(`Listar ${config.title}`)

  // Al volver de crear, editar o configurar, se refresca el listado
  const firstFocus = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false
        return
      }
      list.reload()
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  )

  const singularLower = config.singular.toLowerCase()

  const toggleActive = async (row) => {
    const active = !row.deleted_at
    const verb = active ? 'desactivar' : 'activar'
    const ok = await confirm({
      icon: 'warning',
      title: `${active ? 'Desactivar' : 'Activar'} ${config.singular}`,
      message: `Estás a punto de ${verb} ${config.article} ${singularLower}`,
      emphasis: row.name,
      note: active ? deactivationNotice(level, row) : undefined,
      question: '¿Deseas continuar?',
      confirmText: `Sí, ${verb}`,
      cancelText: 'No, cancelar',
      danger: active,
      success: !active,
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    try {
      await (active ? service.remove(row.id) : service.restore(row.id))
      toast.success(`${config.singular} ${active ? 'desactivad' : 'activad'}${config.done} con éxito`)
      list.reload()
    } catch (error) {
      // El 422 de desactivar o activar trae el motivo en errors.id
      toast.error(error?.errors?.id?.[0] ?? error?.error?.message ?? error?.message ?? 'No se pudo completar la acción')
    }
  }

  const openQr = async (row) => {
    setQr({ visible: true, loading: true, data: null })
    try {
      const response = await service.qr(row.id)
      setQr({ visible: true, loading: false, data: response.data })
    } catch (error) {
      setQr({ visible: false, loading: false, data: null })
      toast.error(error?.errors?.id?.[0] ?? error?.error?.message ?? error?.message ?? 'No se pudo generar el código QR')
    }
  }

  const childConfig = config.child ? LEVELS[config.child] : null

  // Los hijos se abren con los ids del registro (y su nombre, para el subtítulo)
  const goChildren = (row) => open(router, childConfig.base, { ...recordParams(level, ids, row), name: row.name })

  // Las mismas acciones y permisos que los botones de la fila en la web
  const actionsFor = (row) => {
    const inactive = !!row.deleted_at
    const actions = [
      { icon: 'clock', label: 'Ver historial de cambios', disabled: !row.has_audits || !can(`${config.perm}audit`), onPress: () => open(router, '/audit_timeline', { path: config.base, permission: `${config.perm}audit`, id: row.id, title: row.name }) },
      {
        icon: 'edit-2',
        label: 'Editar',
        disabled: inactive || !can(`${config.perm}find`) || !can(`${config.perm}update`),
        onPress: () => open(router, `${base}/edit`, recordParams(level, ids, row)),
      },
    ]
    if (childConfig) {
      actions.push({
        icon: 'layers',
        label: config.childLabel,
        disabled: inactive || !row.settings?.[config.flag] || !can(`${childConfig.perm}all`),
        onPress: () => goChildren(row),
      })
    }
    if (level === 'process') {
      // Como la web: solo procesos activos con subprocesos y con permiso para listar subprocesos
      actions.push({
        icon: 'share-2',
        label: 'Ver líneas de proceso',
        disabled: inactive || !row.settings?.[config.flag] || !can(`${childConfig.perm}all`),
        onPress: () => open(router, '/processes/lines', { processId: row.id, name: row.name }),
      })
    }
    if (level === 'process' && row.settings?.holding && !inactive) {
      actions.push({
        icon: 'archive',
        label: 'Ver unidades almacenadas',
        disabled: !can('movements.all'),
        onPress: () => open(router, '/processes/holding', { processId: row.id, name: row.name }),
      })
    }
    actions.push({
      icon: 'settings',
      label: 'Configuraciones',
      disabled: inactive || !can(`${config.perm}settings`),
      onPress: () => open(router, `${base}/settings`, recordParams(level, ids, row)),
    })
    if (hasQr(level, row)) {
      actions.push({ icon: 'grid', label: 'Generar QR', disabled: inactive || !can(`${config.perm}qr`), onPress: () => openQr(row) })
    }
    actions.push(
      inactive
        ? { icon: 'rotate-ccw', label: `Activar ${singularLower}`, success: true, disabled: !can(`${config.perm}restore`), onPress: () => toggleActive(row) }
        : { icon: 'trash-2', label: `Desactivar ${singularLower}`, danger: true, disabled: !can(`${config.perm}delete`), onPress: () => toggleActive(row) },
    )
    return actions
  }

  const activeSort = SORTS.find((item) => item.column === params.column) ?? SORTS[0]

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={list.refresh} />}
      >
        {subtitle ? (
          <View style={styles.parent}>
            <Feather name="corner-down-right" size={16} color={theme.navyText} />
            <Text style={styles.parentText} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
        ) : null}

        <View style={styles.toolbar}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <SearchInput placeholder={`Buscar ${singularLower}...`} onSearch={list.setSearch} />
          </View>
          <Pressable style={styles.sortButton} onPress={() => setSortMenu(true)} accessibilityLabel="Ordenar">
            <Feather name="sliders" size={20} color={theme.gray700} />
          </Pressable>
        </View>

        {level === 'process' ? <Button variant="light" size="sm" icon="share-2" title="Ver líneas de proceso" onPress={() => open(router, '/processes/lines', {})} /> : null}
        {!loading ? (
          <Text style={styles.count}>
            {pagination.total} {pagination.total === 1 ? 'registro' : 'registros'} · orden por {activeSort.label.toLowerCase()} {params.dir === 'asc' ? '↑' : '↓'}
          </Text>
        ) : null}

        {loading ? (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : list.error && rows.length === 0 ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : rows.length === 0 ? (
          <View style={styles.center}>
            <Feather name="inbox" size={40} color={theme.gray400} />
            <Text style={styles.emptyText}>No hay datos para mostrar</Text>
          </View>
        ) : (
          rows.map((row) => {
            const inactive = !!row.deleted_at
            const settings = row.settings ?? {}
            return (
              <Pressable key={row.id} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(row)}>
                <View style={styles.badge}>
                  <Feather name={config.icon} size={20} color={theme.navyText} />
                </View>
                <View style={styles.body}>
                  <Text style={styles.name} numberOfLines={2}>
                    {row.name}
                  </Text>
                  {row.description ? (
                    <Text style={styles.description} numberOfLines={2}>
                      {row.description}
                    </Text>
                  ) : null}
                  <View style={styles.pills}>
                    {settings.in_production_order ? <StatusPill label="Orden de producción" tone="info" /> : null}
                    {settings.in_technical_sheet ? <StatusPill label="Ficha técnica" tone="success" /> : null}
                    {config.flag && settings[config.flag] ? <StatusPill label={config.flagLabel} tone="gray" /> : null}
                  </View>
                </View>
                <View style={styles.side}>
                  <Text style={styles.idText}>#{row.id}</Text>
                  {inactive ? <StatusPill label="Inactivo" tone="danger" /> : <MoreDots />}
                </View>
              </Pressable>
            )
          })
        )}

        <Pagination current={pagination.current_page} last={pagination.total_pages} perPage={params.per_page} total={pagination.total} onPage={list.setPage} onPerPage={list.setPerPage} />
      </ScrollView>

      {can(`${config.perm}store`) ? <Fab label={`Agregar ${config.singular}`} onPress={() => open(router, `${base}/create`, scopeOf(level, ids))} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={`${config.singular} #${selected?.id ?? ''}`}
        actions={selected ? actionsFor(selected) : []}
      />

      <QrModal visible={qr.visible} loading={qr.loading} data={qr.data} onClose={() => setQr({ visible: false, loading: false, data: null })} />

      <DropdownMenu visible={sortMenu} onClose={() => setSortMenu(false)}>
        {SORTS.map((item) => {
          const active = item.column === params.column
          return (
            <MenuItem
              key={item.column}
              label={`${item.label}${active ? (params.dir === 'asc' ? '  ↑' : '  ↓') : ''}`}
              active={active}
              onPress={() => {
                setSortMenu(false)
                list.setSort(item.column, active && params.dir === 'asc' ? 'desc' : 'asc')
              }}
            />
          )
        })}
      </DropdownMenu>
    </View>
  )
}

export default WorkflowList

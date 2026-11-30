import { useCallback, useEffect } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../../../components/Spinner'
import { useRouter } from 'expo-router'
import { open } from '../../../../navigation/params'
import Feather from '@expo/vector-icons/Feather'
import { usePageAction } from '../../../../context/ChromeContext'
import { useStyles, useTheme } from '../../../../theme/ThemeContext'
import { font } from '../../../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../../../theme/layout'
import Pagination from '../../../../components/Pagination'
import SearchInput from '../../../../components/SearchInput'
import StatusPill from '../../../../components/StatusPill'
import useCrudList from '../../../../hooks/useCrudList'
import CollectionManagementService from '../../../../services/collectionManagement.service'
import useCollectionManagement from '../../../../modules/collectionManagement/useCollectionManagement'
import { formatDate } from '../../../../modules/collectionManagement/sheetModel'
import ErrorState from '../../../../components/ErrorState'

/**
 * Gestión de Colecciones, paso 1 (/management/collections): elegir la colección. En la web es un select; aquí es una
 * lista de tarjetas con buscador y paginación (GET /collections/all, ordenadas por fecha de inicio, la más reciente primero). Al tocar una, se abre
 * /management/collections/view con sus fichas técnicas.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 12 },
  intro: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  icon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  body: { flex: 1, gap: 3 },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 },
  metaText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
})

// Una colección está vigente si hoy cae entre sus fechas de inicio y fin
const isCurrent = (settings) => {
  if (!settings?.start_date || !settings?.end_date) return false
  const today = new Date().toISOString().slice(0, 10)
  return settings.start_date <= today && today <= settings.end_date
}

const CollectionPickerScreen = () => {
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { loadCatalogs } = useCollectionManagement()
  // Ordenadas por fecha de inicio, de la más reciente a la más antigua (el backend no ordena por esa fecha)
  const fetcher = useCallback((params) => CollectionManagementService.recentCollections(params), [])
  const list = useCrudList(fetcher, 'collections', undefined, { with_trashed: false })
  const { rows, pagination, params, loading, refreshing } = list

  usePageAction('Gestión de colecciones')

  // Los catálogos (procesos, insumos, tipos…) se piden desde ya para que la colección abra rápido
  useEffect(() => {
    loadCatalogs()
  }, [loadCatalogs])

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={list.refresh} />}
    >
      <SearchInput placeholder="Buscar colección..." onSearch={list.setSearch} />
      {!loading ? (
        <Text style={styles.count}>
          {pagination.total} {pagination.total === 1 ? 'colección' : 'colecciones'}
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
          <Feather name="folder" size={40} color={theme.gray400} />
          <Text style={styles.emptyText}>No hay colecciones para mostrar</Text>
        </View>
      ) : (
        rows.map((collection) => (
          <Pressable
            key={collection.id}
            style={styles.card}
            onPress={() => open(router, '/management/collections/view', { id: collection.id })}
            accessibilityLabel={`Abrir colección ${collection.name}`}
          >
            <View style={styles.icon}>
              <Feather name="folder" size={22} color={theme.onBrand} />
            </View>
            <View style={styles.body}>
              <View style={styles.head}>
                <Text style={styles.name} numberOfLines={2}>
                  {collection.name}
                </Text>
                <StatusPill label={collection.settings?.code ?? 'Sin código'} tone="info" />
              </View>
              {collection.description ? (
                <Text style={styles.description} numberOfLines={2}>
                  {collection.description}
                </Text>
              ) : null}
              <View style={styles.meta}>
                {isCurrent(collection.settings) ? <StatusPill label="Vigente" tone="success" /> : null}
                <Text style={styles.metaText}>
                  {formatDate(collection.settings?.start_date)} — {formatDate(collection.settings?.end_date)}
                </Text>
              </View>
            </View>
            <Feather name="chevron-right" size={20} color={theme.gray400} />
          </Pressable>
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
    </ScrollView>
  )
}

export default CollectionPickerScreen

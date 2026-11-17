import { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import { open } from '../../navigation/params'
import ReportsService from '../../services/reports.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import SearchInput from '../../components/SearchInput'
import { isReportAllowed } from './reportUtils'

/**
 * Lista de reportes (la pantalla Reportes de la web). En la web se elige el reporte con un select con buscador; en el
 * celular es una lista de tarjetas con el mismo buscador. Solo aparecen los reportes con alguno de sus permisos, igual
 * que el select de la web.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 12 },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  iconBox: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
})

const messageOf = (error, fallback) => error?.error?.message ?? error?.message ?? fallback

const ReportList = () => {
  const router = useRouter()
  const toast = useToast()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { permissions } = useAuth()
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState('')

  usePageAction('Reportes')

  // Cada cambio de `reloadKey` vuelve a pedir la lista (al arrastrar para refrescar)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    ReportsService.all()
      .then((body) => active && setReports(body.data?.reports ?? []))
      .catch((error) => active && toast.error(messageOf(error, 'No se pudieron cargar los reportes')))
      .finally(() => {
        if (!active) return
        setLoading(false)
        setRefreshing(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey, toast])

  const visible = useMemo(() => {
    const text = search.trim().toLowerCase()
    return reports.filter(
      (report) =>
        isReportAllowed(report, permissions) &&
        (!text || `${report.name ?? ''} ${report.description ?? ''}`.toLowerCase().includes(text)),
    )
  }, [reports, permissions, search])

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true)
            setReloadKey((key) => key + 1)
          }}
        />
      }
    >
      <SearchInput placeholder="Buscar reporte..." onSearch={setSearch} />

      {!loading ? (
        <Text style={styles.count}>
          {visible.length} {visible.length === 1 ? 'reporte disponible' : 'reportes disponibles'}
        </Text>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <Spinner screen>
            <Text style={styles.centerText}>CARGANDO DATOS...</Text>
          </Spinner>
        </View>
      ) : visible.length === 0 ? (
        <View style={styles.center}>
          <Feather name="file-text" size={40} color={theme.gray400} />
          <Text style={styles.emptyText}>No hay datos para mostrar</Text>
        </View>
      ) : (
        visible.map((report) => (
          <Pressable key={report.id} style={styles.card} onPress={() => open(router, '/reports/view', { id: report.id })}>
            <View style={styles.iconBox}>
              <Feather name="bar-chart-2" size={22} color={theme.onBrand} />
            </View>
            <View style={styles.body}>
              <Text style={styles.name} numberOfLines={2}>
                {report.name}
              </Text>
              {report.description ? (
                <Text style={styles.description} numberOfLines={2}>
                  {report.description}
                </Text>
              ) : null}
            </View>
            <Feather name="chevron-right" size={20} color={theme.gray400} />
          </Pressable>
        ))
      )}
    </ScrollView>
  )
}

export default ReportList

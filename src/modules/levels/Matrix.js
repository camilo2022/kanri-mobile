import { useCallback, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { usePageAction } from '../../context/ChromeContext'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import PageCard from '../../components/PageCard'
import Spinner from '../../components/Spinner'
import LevelsService from '../../services/levels.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, navInsetOf } from '../../theme/layout'
import { errorReason } from '../../utils/errorReason'

/**
 * Matriz de niveles y rangos (levels/Matrix.js de la web): cuántas sucursales hay en cada cruce del nivel (de la razón
 * social) con el rango (de la sucursal). En el celular va una tarjeta por nivel en vez de una tabla ancha.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, flexGrow: 1 },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted, marginBottom: 14, paddingHorizontal: 4 },
  aside: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, borderTopWidth: 1, borderTopColor: t.border },
  name: { flex: 1, fontFamily: font.montserrat, fontSize: 14, color: t.textEmphasis },
  value: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  zero: { color: t.gray400 },
})

const LevelMatrix = () => {
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const [levels, setLevels] = useState(null)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)

  usePageAction('Matriz de Niveles')

  const load = useCallback(
    () =>
      LevelsService.matrix()
        .then((response) => {
          setLevels(response.data?.levels ?? [])
          setError(null)
        })
        .catch((failure) => setError(errorReason(failure, 'No se pudo cargar la matriz')))
        .finally(() => setRefreshing(false)),
    [],
  )

  useEffect(() => {
    load()
  }, [load])

  const refresh = () => {
    setRefreshing(true)
    load()
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, { paddingBottom: 24 + NAV_SPACE + navInsetOf(insets) }]}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      {error ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : !levels ? (
        <View style={styles.center}>
          <Spinner screen>
            <Text style={styles.centerText}>CARGANDO DATOS...</Text>
          </Spinner>
        </View>
      ) : levels.length === 0 ? (
        <EmptyState title="No hay niveles para mostrar" />
      ) : (
        <>
          <Text style={styles.text}>Sucursales que hay en cada cruce: el nivel es el de la razón social y el rango es el de la sucursal.</Text>
          {levels.map((level) => (
            <PageCard key={level.id} title={level.name} aside={<Text style={styles.aside}>{`Razones sociales: ${level.companies}`}</Text>}>
              {level.ranges.map((range) => (
                <View key={range.id} style={styles.row}>
                  <Text style={styles.name}>{range.name}</Text>
                  <Text style={[styles.value, !range.branches && styles.zero]}>{range.branches}</Text>
                </View>
              ))}
            </PageCard>
          ))}
        </>
      )}
    </ScrollView>
  )
}

export default LevelMatrix

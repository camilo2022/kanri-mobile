import { useState } from 'react'
import { Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import EmptyState from '../../components/EmptyState'
import FilterChips from '../../components/FilterChips'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import MapsService from '../../services/maps.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, navInsetOf } from '../../theme/layout'
import CustomersMap from './CustomersMap'
import EmployeesMap from './EmployeesMap'

/**
 * Mapas (Maps.js de la web): un solo mapa en el que se elige qué ver; cada opción trae sus filtros. La pantalla no hace
 * scroll: el mapa y la lista de abajo se reparten el alto libre hasta el menú.
 */
const VIEWS = [
  { value: 'customers', label: 'Clientes', icon: 'briefcase' },
  { value: 'sellers', label: 'Vendedores', icon: 'navigation' },
  { value: 'merchandisers', label: 'Mercaderistas', icon: 'shopping-bag' },
]

const makeStyles = (t) => ({
  question: { fontFamily: font.interSemi, fontSize: 12, color: t.textMuted, paddingHorizontal: 4, marginBottom: 6 },
})

const Maps = () => {
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const insets = useSafeAreaInsets()
  const [view, setView] = useState('customers')

  usePageAction('Mapas')

  if (!can('geolocations.all')) return <EmptyState icon="lock" tint="amber" title="Sin permiso para ver mapas" text="Necesitas el permiso de listar ubicaciones. Pide acceso al administrador." />

  return (
    <View style={{ flex: 1, paddingHorizontal: 12, paddingTop: 4, gap: 10, paddingBottom: navInsetOf(insets) + NAV_SPACE }}>
      <View>
        <Text style={styles.question}>¿Qué quieres ver?</Text>
        <FilterChips options={VIEWS} value={view} onChange={setView} />
      </View>
      {view === 'customers' ? <CustomersMap /> : null}
      {view === 'sellers' ? <EmployeesMap key="sellers" load={MapsService.sellers} person="Vendedor" people="vendedores" /> : null}
      {view === 'merchandisers' ? <EmployeesMap key="merchandisers" load={MapsService.merchandisers} person="Mercaderista" people="mercaderistas" /> : null}
    </View>
  )
}

export default Maps

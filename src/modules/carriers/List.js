import { Image, View } from 'react-native'
import RecordCrudList from '../../components/crud/RecordCrudList'
import CarriersService from '../../services/carriers.service'
import { useStyles } from '../../theme/ThemeContext'
import { radius, size } from '../../theme/layout'
import { fileUrl } from '../trademarks/fileUrl'

/** Listado de transportadoras: se elige una al registrar las facturas de una orden de despacho. */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const makeStyles = (t) => ({
  // Fondo blanco fijo: los logos suelen ser PNG con transparencia pensados para fondo claro
  logo: { width: size.iconBoxLg, height: size.iconBoxLg, borderRadius: radius.button, borderWidth: 1, borderColor: t.border, backgroundColor: t.white, overflow: 'hidden', padding: 4 },
  image: { width: '100%', height: '100%' },
})

const CarriersList = () => {
  const styles = useStyles(makeStyles)
  return (
    <RecordCrudList
      service={CarriersService}
      listKey="carriers"
      api="/carriers"
      basePath="/carriers"
      perm="carriers."
      title="Transportadoras"
      singular="Transportadora"
      feminine
      icon="truck"
      sorts={SORTS}
      detail={(carrier) => carrier.description}
      avatar={(carrier) =>
        carrier.logo?.path ? (
          <View style={styles.logo}>
            <Image source={{ uri: fileUrl(carrier.logo.path) }} style={styles.image} resizeMode="contain" resizeMethod="resize" />
          </View>
        ) : null
      }
    />
  )
}

export default CarriersList

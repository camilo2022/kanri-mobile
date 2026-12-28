import { Image, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import RecordCrudList from '../../components/crud/RecordCrudList'
import { useAuth } from '../../context/AuthContext'
import { open } from '../../navigation/params'
import EnterprisesService from '../../services/enterprises.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { personName } from '../../utils/personName'
import { phoneLabel } from '../customers/contact'
import { fileUrl } from '../trademarks/fileUrl'

/** Listado de empresas (Enterprises.js de la web). Además del CRUD, "Sedes" abre las de esa empresa. */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'document', label: 'Documento' },
  { column: 'trade_name', label: 'Nombre comercial' },
]

// El mismo recuadro del logo de las marcas: fondo blanco fijo, porque los logos suelen venir sin fondo
const makeStyles = (t) => ({
  logo: { width: 60, height: 60, borderRadius: 14, borderWidth: 1, borderColor: t.border, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImage: { width: '100%', height: '100%' },
})

const Logo = ({ path }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const uri = fileUrl(path)
  return (
    <View style={styles.logo}>
      {uri ? <Image source={{ uri }} style={styles.logoImage} resizeMode="contain" resizeMethod="resize" /> : <Feather name="briefcase" size={24} color={theme.navyText} />}
    </View>
  )
}

const EnterprisesList = () => {
  const router = useRouter()
  const { can } = useAuth()

  return (
    <RecordCrudList
      service={EnterprisesService}
      listKey="enterprises"
      api="/enterprises"
      basePath="/enterprises"
      perm="enterprises."
      title="Empresas"
      singular="Empresa"
      feminine
      icon="briefcase"
      sorts={SORTS}
      avatar={(enterprise) => <Logo path={enterprise.logo?.path} />}
      detail={(enterprise) => [enterprise.document_type?.name, enterprise.document].filter(Boolean).join(' ')}
      tags={(enterprise) => [
        { label: 'Comercial', value: enterprise.trade_name },
        { label: 'Correo', value: enterprise.email },
        { label: 'Dirección', value: enterprise.address },
        { label: 'Barrio', value: enterprise.neighborhood },
        { label: 'País', value: enterprise.country?.name },
        { label: 'Tel.', value: phoneLabel(enterprise) },
        { label: 'Representante', value: personName(enterprise.legal_representative) },
      ]}
      actions={(enterprise) => [
        {
          icon: 'map-pin',
          label: 'Sedes',
          disabled: !!enterprise.deleted_at || !can('headquarters.all'),
          onPress: () => open(router, '/enterprises/headquarters', { id: enterprise.id, name: enterprise.name, country_id: enterprise.country?.id }),
        },
      ]}
    />
  )
}

export default EnterprisesList

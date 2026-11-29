import { PhoneValidationsScreen } from '../../../modules/countries/PhoneValidations'
import { useRouteParams } from '../../../navigation/params'

// Validaciones del teléfono de un país (/countries/settings). `id` es el país e `iso2` su código; llegan por memoria
// (ver navigation/params.js). El listado de países es el genérico de catálogos (modules/catalogs.js → countries)
const CountrySettingsScreen = () => {
  const { id, iso2 } = useRouteParams(['id'])
  return <PhoneValidationsScreen countryId={id} iso2={iso2} />
}

export default CountrySettingsScreen

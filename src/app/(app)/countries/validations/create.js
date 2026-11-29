import { PhoneValidationForm } from '../../../../modules/countries/PhoneValidations'
import { useRouteParams } from '../../../../navigation/params'

// Nueva regla del teléfono de un país (/countries/validations/create)
const CountryValidationCreate = () => {
  const { id, iso2 } = useRouteParams(['id'])
  return <PhoneValidationForm countryId={id} iso2={iso2} />
}

export default CountryValidationCreate

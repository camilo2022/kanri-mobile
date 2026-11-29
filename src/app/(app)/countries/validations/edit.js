import { PhoneValidationForm } from '../../../../modules/countries/PhoneValidations'
import { useRouteParams } from '../../../../navigation/params'

// Editar una regla del teléfono (/countries/validations/edit). `id` es el país y `ruleId` la regla; llegan por memoria
const CountryValidationEdit = () => {
  const { id, iso2, ruleId } = useRouteParams(['id', 'ruleId'])
  return <PhoneValidationForm countryId={id} iso2={iso2} ruleId={ruleId} />
}

export default CountryValidationEdit

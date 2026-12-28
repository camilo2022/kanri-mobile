import { useMemo } from 'react'
import { Text, View } from 'react-native'
import useOptions from '../../hooks/useOptions'
import { InputField, SelectField } from '../../components/forms'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { flagEmoji } from '../../utils/countryFlag'

/**
 * Ubicación y teléfono de una persona (bloque de datos personales de people/Create.js, people/Edit.js y del proveedor
 * en la web). Lo usan el formulario de personas y el de proveedores (la persona de contacto).
 *
 *  - País → Departamento → Ciudad, en cascada (GET /locations/countries/all, /locations/departments/all/{país},
 *    /locations/cities/all/{departamento}). Al cambiar un nivel se limpian los de abajo, y al elegir el país el
 *    indicativo del teléfono toma ese país (como la web).
 *  - El backend recibe solo el último nivel elegido: `location_type` ('city' | 'department' | 'country') y
 *    `location_id`, y exige el último nivel disponible (si el país tiene departamentos, hay que elegir uno; si el
 *    departamento tiene ciudades, una ciudad). Su error (`location_id`) se muestra bajo el nivel que falta.
 *  - Teléfono: indicativo (`phone_country_id`, cualquier país) + número. El backend lo valida con las reglas de ese país
 *    (Países › Validaciones del teléfono); aquí se muestran esas reglas como ayuda bajo el campo.
 *
 * Los valores de la interfaz son { country_id, department_id, city_id, neighborhood, phone_country_id, phone };
 * `country_id`, `department_id` y `city_id` no se envían: `locationPayload` los convierte.
 */
export const COUNTRIES = { url: '/locations/countries/all', listKey: 'countries', label: 'name' }

export const EMPTY_LOCATION = { country_id: null, department_id: null, city_id: null, neighborhood: '', phone_country_id: null, phone: '' }

/** Valores de la interfaz a partir de la persona que devuelve /people/find (o el proveedor): mismo cálculo que la web. */
export const locationFromPerson = (person) => {
  const type = person?.location_type
  const location = person?.location
  const country_id =
    type === 'city'
      ? (location?.department?.country?.id ?? location?.department?.country_id ?? null)
      : type === 'department'
        ? (location?.country?.id ?? location?.country_id ?? null)
        : type === 'country'
          ? (location?.id ?? null)
          : null
  const department_id = type === 'city' ? (location?.department?.id ?? location?.department_id ?? null) : type === 'department' ? (location?.id ?? null) : null
  return {
    country_id,
    department_id,
    city_id: type === 'city' ? (location?.id ?? null) : null,
    neighborhood: person?.neighborhood ?? '',
    phone_country_id: person?.phone_country?.id ?? person?.phone_country_id ?? country_id,
    phone: String(person?.phone ?? ''),
  }
}

/** Datos que espera el backend: quita los tres niveles de la interfaz y agrega location_type / location_id. */
export const locationPayload = ({ country_id, department_id, city_id, ...rest }) => {
  const location = city_id
    ? { location_type: 'city', location_id: city_id }
    : department_id
      ? { location_type: 'department', location_id: department_id }
      : country_id
        ? { location_type: 'country', location_id: country_id }
        : {}
  return { ...rest, ...location }
}

/**
 * Cambios al tocar un nivel: el país limpia departamento y ciudad (y pone su indicativo), el departamento limpia la
 * ciudad. Devuelve { patch, clear } para que el formulario actualice sus valores y borre los errores de esos campos.
 */
export const locationChange = (key, value) => {
  if (key === 'country_id') return { patch: { country_id: value, department_id: null, city_id: null, phone_country_id: value }, clear: ['country_id', 'department_id', 'city_id', 'location_id', 'location_type', 'phone_country_id'] }
  if (key === 'department_id') return { patch: { department_id: value, city_id: null }, clear: ['department_id', 'city_id', 'location_id', 'location_type'] }
  if (key === 'city_id') return { patch: { city_id: value }, clear: ['city_id', 'location_id', 'location_type'] }
  return { patch: { [key]: value }, clear: [key] }
}

const makeStyles = (t) => ({
  hint: { fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.textMuted, marginTop: -8, marginBottom: 14 },
  phone: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  phoneCode: { width: 140 },
  phoneNumber: { flex: 1 },
})

const list = (value) => [].concat(value ?? [])

/**
 * País, departamento, ciudad y barrio.
 *
 * @param {Object} values - { country_id, department_id, city_id, neighborhood }
 * @param {Function} onChange - (key, value) => void; el formulario aplica `locationChange(key, value)`
 * @param {Function} errorsOf - (key) => errores del backend de ese campo ('location_id', 'neighborhood'…)
 * @param {Array} countries - opciones de países (useOptions(COUNTRIES).options), compartidas con el teléfono
 * @param {boolean} [neighborhoodRequired] - El barrio es obligatorio (sedes)
 */
export const LocationFields = ({ values, onChange, errorsOf, countries, neighborhoodRequired = false }) => {
  const styles = useStyles(makeStyles)
  const departmentSource = useMemo(
    () => (values.country_id ? { url: `/locations/departments/all/${values.country_id}`, listKey: 'departments', label: 'name' } : null),
    [values.country_id],
  )
  const citySource = useMemo(() => (values.department_id ? { url: `/locations/cities/all/${values.department_id}`, listKey: 'cities', label: 'name' } : null), [values.department_id])
  const departments = useOptions(departmentSource)
  const cities = useOptions(citySource)

  // Ya cargados y sin opciones: ese nivel no existe para el país (o el departamento) y no se pide
  const noDepartments = !!values.country_id && !departments.loading && departments.options.length === 0
  const selectedDepartment = departments.options.find((option) => String(option.value) === String(values.department_id))
  const noCities = !!values.department_id && ((!cities.loading && cities.options.length === 0) || selectedDepartment?.item?.cities_count === 0)

  // Nivel donde va el error de `location_id` (el que falta por elegir), igual que `locationLevel` de la web
  const level = selectedDepartment && !noCities ? 'city' : values.country_id && !noDepartments ? 'department' : 'country'
  const levelErrors = (name) => [...list(errorsOf(`${name}_id`)), ...(level === name ? [...list(errorsOf('location_type')), ...list(errorsOf('location_id'))] : [])]

  return (
    <>
      <SelectField
        icon="globe"
        label="País"
        required
        options={countries}
        value={values.country_id}
        onChange={(next) => onChange('country_id', next)}
        errors={levelErrors('country')}
        placeholder="Seleccione un país"
      />
      {noDepartments ? (
        <Text style={styles.hint}>Este país no tiene departamentos registrados: la ubicación queda en el país.</Text>
      ) : (
        <SelectField
          key={`department-${values.country_id ?? 'none'}`}
          icon="map"
          label="Departamento"
          options={departments.options}
          value={values.department_id}
          onChange={(next) => onChange('department_id', next)}
          errors={levelErrors('department')}
          disabled={!values.country_id}
          placeholder={values.country_id ? 'Seleccione un departamento' : 'Primero elige el país'}
        />
      )}
      {values.department_id && noCities ? (
        <Text style={styles.hint}>Este departamento no tiene ciudades registradas.</Text>
      ) : noDepartments ? null : (
        <SelectField
          key={`city-${values.department_id ?? 'none'}`}
          icon="home"
          label="Ciudad"
          options={cities.options}
          value={values.city_id}
          onChange={(next) => onChange('city_id', next)}
          errors={levelErrors('city')}
          disabled={!values.department_id}
          placeholder={values.department_id ? 'Seleccione una ciudad' : 'Primero elige el departamento'}
        />
      )}
      <InputField
        icon="map-pin"
        label="Barrio"
        required={neighborhoodRequired}
        upper
        value={values.neighborhood}
        onChangeText={(text) => onChange('neighborhood', text)}
        errors={errorsOf('neighborhood')}
        maxLength={100}
        placeholder={neighborhoodRequired ? 'Barrio' : 'Barrio (opcional)'}
      />
    </>
  )
}

/**
 * Teléfono en una sola línea: el indicativo (bandera del país y "+57") y, al lado, el número, solo dígitos.
 *
 * @param {Object} values - { phone_country_id, phone }
 * @param {Function} onChange - (key, value) => void
 * @param {Function} errorsOf - (key) => errores ('phone_country_id', 'phone')
 * @param {Array} countries - opciones de países; cada una trae `item` con iso2, phone_code y settings.validations
 * @param {boolean} [required] - El teléfono es obligatorio
 */
export const PhoneFields = ({ values, onChange, errorsOf, countries, required = true }) => {
  const styles = useStyles(makeStyles)
  // La lista muestra "🇨🇴 +57 COLOMBIA" y el campo solo "🇨🇴 +57"
  const options = useMemo(
    () =>
      countries
        .filter((option) => option.item?.phone_code)
        .map((option) => {
          const code = [flagEmoji(option.item.iso2), `+${option.item.phone_code}`].filter(Boolean).join(' ')
          return { label: `${code} ${option.label}`, summary: code, value: option.value, item: option.item }
        }),
    [countries],
  )
  const selected = options.find((option) => String(option.value) === String(values.phone_country_id))
  // Las reglas activas del país elegido, como ayuda (el backend acepta el número si cumple alguna)
  const rules = (selected?.item?.settings?.validations ?? []).filter((rule) => !rule.deleted_at && rule.regex && rule.message)

  return (
    <>
      <View style={styles.phone}>
        <View style={styles.phoneCode}>
          <SelectField
            icon="flag"
            label="Indicativo"
            required={required}
            options={options}
            value={values.phone_country_id}
            onChange={(next) => onChange('phone_country_id', next)}
            errors={errorsOf('phone_country_id')}
            placeholder="Elegir"
          />
        </View>
        <View style={styles.phoneNumber}>
          <InputField
            icon="phone"
            label="Teléfono"
            required={required}
            value={values.phone}
            onChangeText={(text) => onChange('phone', text.replace(/\D/g, ''))}
            errors={errorsOf('phone')}
            keyboardType="number-pad"
            maxLength={20}
            placeholder={required ? 'Número' : 'Opcional'}
          />
        </View>
      </View>
      {selected ? (
        <Text style={styles.hint}>
          {rules.length
            ? `Debe cumplir alguna regla de ${selected.item.name}: ${rules.map((rule) => rule.message).join(' · ')}`
            : `${selected.item.name} no tiene reglas del teléfono configuradas (Países › Validaciones del teléfono); sin ellas no se puede guardar el número.`}
        </Text>
      ) : null}
    </>
  )
}

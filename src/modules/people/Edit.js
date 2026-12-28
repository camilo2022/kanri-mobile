import { useEffect, useState } from 'react'
import FormGate, { useGateTask } from '../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import api from '../../api/api'
import useOptions from '../../hooks/useOptions'
import PeopleService from '../../services/people.service'
import Button from '../../components/Button'
import { DateField, InputField, SelectField } from '../../components/forms'
import { withCurrentOption } from '../../utils/currentOption'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import { fileUrl } from '../trademarks/fileUrl'
import PhotoPicker from './PhotoPicker'
import Spinner from '../../components/Spinner'
import { birthDateLimits, MAX_AGE, MIN_AGE } from '../../utils/birthDate'
import { COUNTRIES, EMPTY_LOCATION, LocationFields, PhoneFields, locationChange, locationFromPerson, locationPayload } from './LocationFields'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'
import useChangedFields from '../../hooks/useChangedFields'
import { isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'
import { requiredErrors } from '../../utils/required'

const PHOTO_TYPE_ID = 1
const PHOTO_SUBTYPE_ID = 16

/**
 * Editar persona (people/Edit.js de la web). El tipo de persona solo sirve para cargar los tipos de documento (no
 * se envía). Se guarda como multipart porque puede llevar foto; si no se elige una foto nueva, no se envía y se
 * conserva la actual. El backend valida nombres solo con letras, documento numérico (5 a 14 dígitos y las reglas
 * del tipo de documento), correo único, la ubicación en su último nivel (país › departamento › ciudad), el teléfono
 * con las reglas del país de su indicativo y fecha anterior a hoy.
 * La ubicación y el teléfono son los mismos campos del proveedor (./LocationFields.js).
 *
 * @param {string|number} id - Persona a editar
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 130 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  cardTitle: { fontFamily: font.poppinsSemi, fontSize: 13, letterSpacing: 0.5, color: t.textMuted, marginBottom: 12, textTransform: 'uppercase' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -8 },
})

const GENDERS = { url: '/genders/all', listKey: 'genders', label: 'description' }
const BLOOD_TYPES = { url: '/typification/blood_types/all', listKey: 'blood_types', label: 'name' }
const PERSON_TYPES = { url: '/typification/person_types/all', listKey: 'person_types', label: 'name' }

const EMPTY = {
  person_type_id: null,
  document_type_id: null,
  document: '',
  names: '',
  last_names: '',
  email: '',
  address: '',
  ...EMPTY_LOCATION,
  birth_date: '',
  blood_type_id: null,
  gender_id: null,
}

const digits = (text) => text.replace(/\D/g, '')

const PersonEditContent = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { options: genders } = useOptions(GENDERS)
  const { options: bloodTypes } = useOptions(BLOOD_TYPES)
  const { options: personTypes } = useOptions(PERSON_TYPES)
  const { options: countries } = useOptions(COUNTRIES)
  const [values, setValues] = useState(EMPTY)
  const [stored, setStored] = useState(null) // persona guardada: sus catálogos desactivados se siguen viendo
  const [documentTypes, setDocumentTypes] = useState({ forType: null, items: [] })
  const [photo, setPhoto] = useState(null) // archivo nuevo { uri, name, type }
  const [currentPhoto, setCurrentPhoto] = useState(null) // foto que ya tiene (solo para mostrarla)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)
  // Copia de lo cargado: al guardar solo se manda lo que cambió
  const changes = useChangedFields(values, !loading)

  usePageAction('Editar Persona')

  useEffect(() => {
    let active = true
    PeopleService.find(id)
      .then((response) => {
        if (!active) return
        const person = response.data?.person ?? {}
        setStored(person)
        setValues({
          person_type_id: person.document_type?.person_type?.[0]?.id ?? null,
          document_type_id: person.document_type?.id ?? null,
          document: String(person.document ?? ''),
          names: person.names ?? '',
          last_names: person.last_names ?? '',
          email: person.email ?? '',
          address: person.address ?? '',
          ...locationFromPerson(person),
          birth_date: person.birth_date ? String(person.birth_date).slice(0, 10) : '',
          blood_type_id: person.blood_type?.id ?? person.blood_type_id ?? null,
          gender_id: person.gender?.id ?? person.gender_id ?? null,
        })
        setCurrentPhoto(fileUrl(person.photo?.path))
      })
      .catch((error) => {
        toast.error(error?.error?.message ?? 'No se pudo cargar la persona')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Los tipos de documento dependen del tipo de persona elegido. La lista guarda para qué tipo se cargó, así una
  // lista vieja nunca se muestra después de cambiar el tipo de persona (y no hace falta limpiarla dentro del efecto)
  useEffect(() => {
    const personTypeId = values.person_type_id
    if (!personTypeId) return
    let active = true
    api
      .get(`/typification/person_types/document_types/all/${personTypeId}`)
      .then((response) => {
        if (!active) return
        const items = (response.data?.data?.document_types ?? []).map((item) => ({ label: item.name, value: item.id }))
        setDocumentTypes({ forType: personTypeId, items })
      })
      .catch(() => active && setDocumentTypes({ forType: personTypeId, items: [] }))
    return () => {
      active = false
    }
  }, [values.person_type_id])
  const storedPersonType = stored?.document_type?.person_type?.[0]
  const documentOptions = withCurrentOption(
    values.person_type_id && documentTypes.forType === values.person_type_id ? documentTypes.items : [],
    // El tipo de documento guardado solo pertenece a su tipo de persona
    String(values.person_type_id) === String(storedPersonType?.id) ? stored?.document_type : null,
  )

  const set = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  // País, departamento, ciudad, barrio e indicativo: un nivel limpia los de abajo (ver LocationFields.js)
  const changeLocation = (key, value) => {
    const { patch, clear } = locationChange(key, value)
    setValues((current) => ({ ...current, ...patch }))
    setErrors((current) => ({ ...current, ...Object.fromEntries(clear.map((name) => [name, undefined])) }))
  }

  // Al cambiar el tipo de persona se limpia el tipo de documento, porque ya no pertenece a la nueva lista
  const changePersonType = (next) => {
    setValues((current) => ({ ...current, person_type_id: next, document_type_id: null }))
    setErrors((current) => ({ ...current, person_type_id: undefined, document_type_id: undefined }))
  }

  // Cuerpo completo armado con un formulario (person_type_id es solo de la interfaz: el backend no lo usa)
  const bodyOf = (form) => {
    const { person_type_id: _personType, ...rest } = form
    const body = locationPayload(rest)
    body.names = body.names.trim()
    body.email = body.email.trim().toLowerCase()
    body.last_names = body.last_names.trim()
    body.address = body.address.trim()
    return body
  }

  // Solo lo que cambió. La ubicación viaja en pareja (location_type + location_id) y si cambia el indicativo también va
  // el teléfono (el backend lo valida contra el país)
  const partialPayload = () => {
    const body = bodyOf(values)
    const payload = changes(values, bodyOf)
    if ('location_type' in payload || 'location_id' in payload) Object.assign(payload, { location_type: body.location_type, location_id: body.location_id })
    if ('phone_country_id' in payload) payload.phone = body.phone
    // Como la web: el backend guarda la foto con su tipo y subtipo de archivo (1 = archivos personales, 16 = foto);
    // sin ellos llegan en 0 y el archivo no se puede registrar
    if (photo) Object.assign(payload, { photo, photo_type_id: PHOTO_TYPE_ID, photo_subtype_id: PHOTO_SUBTYPE_ID })
    return payload
  }

  const save = async () => {
    if (saving) return
    // Obligatorios ANTES de confirmar: se marcan bajo cada campo y la vista va al primero (el resto lo valida el backend)
    const missing = requiredErrors(values, ['person_type_id', 'document_type_id', 'document', 'names', 'last_names', 'birth_date', 'gender_id', 'blood_type_id', 'address'])
    if (Object.keys(missing).length) {
      setErrors((current) => ({ ...current, ...missing }))
      toast.error('Completa los campos obligatorios.')
      return
    }
    const payload = partialPayload()
    if (isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: 'Editar Persona',
      message: 'Se actualizará la información de la persona en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, actualizar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const response = await PeopleService.update(id, payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      setSaving(false)
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        toast.info(noChangesMessage(error))
        return
      }
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
    }
  }

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <PhotoPicker
                preview={photo?.uri ?? currentPhoto}
                name={values.names}
                isNew={!!photo}
                onPick={(file) => {
                  setPhoto(file)
                  setErrors((current) => ({ ...current, photo: undefined }))
                }}
                errors={errors.photo}
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Identificación</Text>
              <SelectField
                icon="users"
                label="Tipo de Persona"
                required
                options={withCurrentOption(personTypes, storedPersonType)}
                value={values.person_type_id}
                onChange={changePersonType}
                errors={errors.person_type_id}
                placeholder="Seleccione un tipo de persona"
              />
              <SelectField
                icon="credit-card"
                label="T. de Documento"
                required
                options={documentOptions}
                value={values.document_type_id}
                onChange={(next) => set('document_type_id', next)}
                errors={errors.document_type_id}
                placeholder={values.person_type_id ? 'Seleccione un tipo de documento' : 'Primero elige el tipo de persona'}
              />
              <InputField
                icon="hash"
                label="N° de Documento"
                required
                value={values.document}
                onChangeText={(text) => set('document', digits(text))}
                errors={errors.document}
                keyboardType="number-pad"
                maxLength={14}
                placeholder="Solo números"
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Datos personales</Text>
              <InputField
                icon="user"
                label="Nombres"
                required
                value={values.names}
                onChangeText={(text) => set('names', text)}
                errors={errors.names}
                autoCapitalize="words"
                placeholder="Nombres"
              />
              <InputField
                icon="user"
                label="Apellidos"
                required
                value={values.last_names}
                onChangeText={(text) => set('last_names', text)}
                errors={errors.last_names}
                autoCapitalize="words"
                placeholder="Apellidos"
              />
              <DateField icon="calendar" label="F. de Nacimiento" required value={values.birth_date} onChange={(next) => set('birth_date', next)} errors={errors.birth_date} {...birthDateLimits()} />
              <Text style={[styles.hint, { marginBottom: 14 }]}>La persona debe tener entre {MIN_AGE} y {MAX_AGE} años.</Text>
              <SelectField
                icon="users"
                label="Género"
                required
                options={withCurrentOption(genders, stored?.gender, 'description')}
                value={values.gender_id}
                onChange={(next) => set('gender_id', next)}
                errors={errors.gender_id}
                placeholder="Seleccione un género"
              />
              <SelectField
                icon="droplet"
                label="Tipo de Sangre"
                required
                options={withCurrentOption(bloodTypes, stored?.blood_type)}
                value={values.blood_type_id}
                onChange={(next) => set('blood_type_id', next)}
                errors={errors.blood_type_id}
                placeholder="Seleccione un tipo de sangre"
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Contacto y ubicación</Text>
              <InputField
                icon="mail"
                label="Correo"
                value={values.email}
                onChangeText={(text) => set('email', text)}
                errors={errors.email}
                keyboardType="email-address"
                autoComplete="email"
                maxLength={255}
                placeholder="correo@ejemplo.com (opcional)"
              />
              <LocationFields values={values} onChange={changeLocation} errorsOf={(key) => errors[key]} countries={countries} />
              <InputField
                icon="map-pin"
                label="Dirección"
                required
                value={values.address}
                onChangeText={(text) => set('address', text)}
                errors={errors.address}
                autoCapitalize="sentences"
                maxLength={255}
                placeholder="Dirección"
              />
              <PhoneFields values={values} onChange={changeLocation} errorsOf={(key) => errors[key]} countries={countries} />
            </View>
          </>
        )}
      </FormScroll>
      {loading ? null : (
        <FormFooter style={styles.footer}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}

const PersonEdit = (props) => (
  <FormGate>
    <PersonEditContent {...props} />
  </FormGate>
)

export default PersonEdit

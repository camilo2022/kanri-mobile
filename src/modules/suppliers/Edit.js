import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import * as DocumentPicker from 'expo-document-picker'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import useOptions from '../../hooks/useOptions'
import SuppliersService from '../../services/suppliers.service'
import SupplierTypesService from '../../services/supplier_types.service'
import { withCurrentOption } from '../../utils/currentOption'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import { DateField, FieldLabel, InputField, SelectField } from '../../components/forms'
import PageCard from '../../components/PageCard'
import StatusPill from '../../components/StatusPill'
import { fileUrl } from '../trademarks/fileUrl'
import { birthDateLimits } from '../../utils/birthDate'
import { NAV_SPACE } from '../../theme/layout'
import { COUNTRIES, EMPTY_LOCATION, LocationFields, PhoneFields, locationChange, locationFromPerson, locationPayload } from '../people/LocationFields'
import FormScreen, { FormFooter, FormScroll, useErrorReveal } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'
import { changedFields, isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'
import { requiredErrors } from '../../utils/required'

/**
 * Editar un proveedor de un tipo (SupplierTypes > suppliers > Edit.js de la web).
 * El formulario cambia según los `settings` del tipo:
 *  - has_person: pide los datos de la persona (documento, nombres, género, fecha de nacimiento, sangre, contacto). La
 *    ubicación (país › departamento › ciudad, barrio) y el teléfono con indicativo son los de personas (../people/LocationFields.js).
 *  - has_account_bank: pide banco, tipo y número de cuenta, y el certificado bancario (PDF, máximo 10 MB).
 * Se envía como multipart. Los textos pasan a MAYÚSCULAS, como en la web.
 *
 * El certificado se elige con expo-document-picker y viaja en `account_bank[new_bank_certificate]` con
 * `file_subtype_id` (subtipo de archivo "certificado bancario"): el backend lo usa para guardar el PDF. Si no se elige
 * uno nuevo, se conserva el que ya tiene el proveedor.
 *
 * @param {string|number} typeId - Id del tipo de proveedor
 * @param {string|number} id - Id del proveedor
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.infoSoft, borderRadius: 12, padding: 12, marginBottom: 16 },
  typeText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
  intro: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginBottom: 14 },

  // Certificado bancario
  dropzone: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 110,
    padding: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: t.gray400,
    borderRadius: 12,
    backgroundColor: t.isDark ? t.tertiaryBg : t.gray50,
  },
  dropzoneInvalid: { borderColor: t.danger },
  dropIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  dropTitle: { fontFamily: font.montserratSemi, fontSize: 13, color: t.textEmphasis, textAlign: 'center' },
  dropText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, textAlign: 'center' },
  file: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1, borderColor: t.border, borderRadius: 12, backgroundColor: t.surface },
  fileIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.dangerSoft },
  fileBody: { flex: 1, gap: 2 },
  fileName: { fontFamily: font.montserratSemi, fontSize: 13, color: t.textEmphasis },
  fileMeta: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  fileAction: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  feedbackText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
})

// Catálogos de los selects (rutas y claves como las de los servicios de la web)
const GENDERS = { url: '/genders/all', listKey: 'genders', label: 'description' }
const BLOOD_TYPES = { url: '/typification/blood_types/all', listKey: 'blood_types' }
const PERSON_TYPES = { url: '/typification/person_types/all', listKey: 'person_types' }
const BANKS = { url: '/banks/all', listKey: 'banks' }
const ACCOUNT_TYPES = { url: '/typification/account_types/all', listKey: 'account_types' }

// Subtipo de archivo "certificado bancario" (el mismo id fijo que envía la web)
const BANK_CERTIFICATE_SUBTYPE = 17
// La web limita la fecha de nacimiento a personas entre 18 y 90 años
const MIN_AGE = 18
const MAX_AGE = 90

const EMPTY_PERSON = {
  id: null,
  person_type_id: null,
  document_type_id: null,
  document: '',
  names: '',
  last_names: '',
  gender_id: null,
  birth_date: '',
  blood_type_id: null,
  email: '',
  address: '',
  ...EMPTY_LOCATION,
}
const EMPTY_BANK = { id: null, bank_id: null, account_type_id: null, account_number: '' }

const digits = (text) => text.replace(/\D/g, '')

// Edad cumplida a hoy para una fecha 'AAAA-MM-DD'
const ageOf = (iso) => {
  const [year, month, day] = String(iso).slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return null
  const today = new Date()
  let age = today.getFullYear() - year
  const notYet = today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)
  if (notYet) age -= 1
  return age
}

const birthDateError = (iso) => {
  if (!iso) return null
  const age = ageOf(iso)
  if (age === null) return null
  return age < MIN_AGE || age > MAX_AGE ? `La persona debe tener entre ${MIN_AGE} y ${MAX_AGE} años.` : null
}

const formatSize = (bytes) => {
  if (!bytes) return null
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/**
 * Certificado bancario en PDF: zona punteada para elegirlo, tarjeta con el archivo elegido (nombre, peso y quitar)
 * y, al editar, el certificado que ya tiene el proveedor con "Ver PDF".
 */
const CertificateField = ({ required, current, picked, errors, onPick, onClear }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const list = [].concat(errors ?? [])
  // Si falta el certificado, el formulario se desplaza hasta aquí (antes el error quedaba al final, sin verse)
  const boxRef = useRef(null)
  useErrorReveal(boxRef, errors)

  const openCurrent = () => {
    const url = fileUrl(current?.path)
    if (url) Linking.openURL(url).catch(() => {})
  }

  return (
    <View ref={boxRef} collapsable={false} style={{ marginBottom: 16 }}>
      <FieldLabel icon="file-text" label="Certificado Bancario (PDF)" required={required} />
      {picked ? (
        <View style={[styles.file, list.length > 0 && styles.dropzoneInvalid]}>
          <View style={styles.fileIcon}>
            <Feather name="file-text" size={20} color={theme.dangerDark} />
          </View>
          <View style={styles.fileBody}>
            <Text style={styles.fileName} numberOfLines={2}>
              {picked.name}
            </Text>
            <Text style={styles.fileMeta}>{[formatSize(picked.size), current ? 'Reemplazará al certificado actual' : 'Listo para subir'].filter(Boolean).join(' · ')}</Text>
          </View>
          <Pressable style={styles.fileAction} onPress={onPick} accessibilityLabel="Cambiar PDF">
            <Feather name="refresh-cw" size={17} color={theme.navyText} />
          </Pressable>
          <Pressable style={styles.fileAction} onPress={onClear} accessibilityLabel="Quitar certificado">
            <Feather name="x" size={18} color={theme.gray600} />
          </Pressable>
        </View>
      ) : current ? (
        <View style={styles.file}>
          <View style={styles.fileIcon}>
            <Feather name="file-text" size={20} color={theme.dangerDark} />
          </View>
          <View style={styles.fileBody}>
            <Text style={styles.fileName} numberOfLines={2}>
              {current.name ? `${current.name}.pdf` : 'Certificado cargado'}
            </Text>
            <Text style={styles.fileMeta}>Certificado guardado en el sistema</Text>
          </View>
          <Pressable style={styles.fileAction} onPress={openCurrent} accessibilityLabel="Ver PDF">
            <Feather name="external-link" size={18} color={theme.navyText} />
          </Pressable>
          <Pressable style={styles.fileAction} onPress={onPick} accessibilityLabel="Cambiar PDF">
            <Feather name="refresh-cw" size={17} color={theme.navyText} />
          </Pressable>
        </View>
      ) : (
        <Pressable style={[styles.dropzone, list.length > 0 && styles.dropzoneInvalid]} onPress={onPick} accessibilityLabel="Elegir certificado bancario">
          <View style={styles.dropIcon}>
            <Feather name="upload" size={20} color={theme.navyText} />
          </View>
          <Text style={styles.dropTitle}>Toca para elegir el PDF</Text>
          <Text style={styles.dropText}>Solo PDF, máximo 10 MB. El nombre del archivo debe ser el nombre del proveedor.</Text>
        </Pressable>
      )}
      {list.map((message, index) => (
        <View key={index} style={styles.feedback}>
          <Feather name="alert-circle" size={13} color={theme.danger} />
          <Text style={styles.feedbackText}>{message}</Text>
        </View>
      ))}
    </View>
  )
}

const SupplierEdit = ({ typeId, id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [type, setType] = useState(null)
  const [values, setValues] = useState({ name: '', description: '', code: '' })
  const [stored, setStored] = useState({}) // persona y cuenta guardadas: sus catálogos desactivados se siguen viendo
  const [person, setPerson] = useState(EMPTY_PERSON)
  const [bank, setBank] = useState(EMPTY_BANK)
  const [currentCertificate, setCurrentCertificate] = useState(null) // archivo que ya tiene el proveedor { name, path }
  const [certificate, setCertificate] = useState(null) // { uri, name, type, size } del PDF elegido ahora
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const hasPerson = !!type?.settings?.has_person
  const hasBank = !!type?.settings?.has_account_bank
  const gendersList = useOptions(hasPerson ? GENDERS : null)
  const bloodTypesList = useOptions(hasPerson ? BLOOD_TYPES : null)
  const personTypes = useOptions(hasPerson ? PERSON_TYPES : null)
  const countriesList = useOptions(hasPerson ? COUNTRIES : null)
  // Los tipos de documento dependen del tipo de persona
  const documentSource = useMemo(
    () => (hasPerson && person.person_type_id ? { url: `/typification/person_types/document_types/all/${person.person_type_id}`, listKey: 'document_types' } : null),
    [hasPerson, person.person_type_id],
  )
  const documentTypes = useOptions(documentSource)
  const banksList = useOptions(hasBank ? BANKS : null)
  const accountTypesList = useOptions(hasBank ? ACCOUNT_TYPES : null)
  const storedPersonType = stored.person?.document_type?.person_type?.[0]
  const genders = withCurrentOption(gendersList.options, stored.person?.gender, 'description')
  const bloodTypes = withCurrentOption(bloodTypesList.options, stored.person?.blood_type)
  const banks = withCurrentOption(banksList.options, stored.account?.bank)
  const documentOptions = withCurrentOption(documentTypes.options, String(person.person_type_id) === String(storedPersonType?.id) ? stored.person?.document_type : null)
  // Cada banco maneja solo los tipos de cuenta de su configuración (settings.validations); sin banco o sin reglas no hay tipos
  const bankTypeIds = (banks.find((option) => String(option.value) === String(bank.bank_id))?.item?.settings?.validations ?? []).map((rule) => String(rule.account_type_id))
  const accountTypes = withCurrentOption(
    accountTypesList.options.filter((option) => bankTypeIds.includes(String(option.value))),
    String(bank.bank_id) === String(stored.account?.bank_id) ? stored.account?.account_type : null,
  )

  // El formulario no se muestra hasta tener el proveedor y todos sus catálogos; una vez listo no vuelve a taparse
  const catalogsReady = !gendersList.loading && !bloodTypesList.loading && !personTypes.loading && !countriesList.loading && !documentTypes.loading && !banksList.loading && !accountTypesList.loading
  const [ready, setReady] = useState(false)
  if (!loading && type && catalogsReady && !ready) setReady(true)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty({ values, person, bank, certificate: certificate?.uri ?? null }, ready)
  // Copia de lo cargado: al guardar solo se manda lo que cambió (se fija al quedar listo, como useDirty)
  const [saved, setSaved] = useState(null)
  if (ready && saved === null) setSaved(JSON.parse(JSON.stringify({ values, person, bank })))

  usePageAction('Editar Proveedor')

  useEffect(() => {
    let active = true
    Promise.all([SupplierTypesService.find(typeId), SuppliersService.find(id)])
      .then(([typeResponse, supplierResponse]) => {
        if (!active) return
        setType(typeResponse.data?.supplier_type ?? null)
        const supplier = supplierResponse?.data?.supplier
        if (!supplier) return
        setValues({
          name: supplier.name ?? '',
          description: supplier.description ?? '',
          code: String(supplier.settings?.code ?? ''),
        })
        const record = supplier.person?.[0]
        setStored({ person: record, account: supplier.bank_account?.[0] })
        if (record) {
          setPerson({
            id: record.id ?? null,
            person_type_id: record.document_type?.person_type?.[0]?.id ?? null,
            document_type_id: record.document_type_id ?? null,
            document: String(record.document ?? ''),
            names: record.names ?? '',
            last_names: record.last_names ?? '',
            gender_id: record.gender_id ?? null,
            birth_date: String(record.birth_date ?? '').slice(0, 10),
            blood_type_id: record.blood_type_id ?? null,
            email: record.email ?? '',
            address: record.address ?? '',
            ...locationFromPerson(record),
          })
        }
        const account = supplier.bank_account?.[0]
        if (account) {
          setBank({
            id: account.id ?? null,
            bank_id: account.bank_id ?? null,
            account_type_id: account.account_type_id ?? null,
            account_number: String(account.account_number ?? ''),
          })
          setCurrentCertificate(account.bank_certificate ?? null)
        }
      })
      .catch((error) => {
        toast.error(error?.error?.message ?? 'No se pudo cargar la información')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeId, id])

  const clear = (...keys) => setErrors((current) => ({ ...current, ...Object.fromEntries(keys.map((key) => [key, undefined])) }))
  const setValue = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }))
    clear(key === 'code' ? 'settings.code' : key)
  }
  const setPersonField = (key, value) => {
    setPerson((current) => {
      const next = { ...current, [key]: value }
      // Al cambiar el tipo de persona, el tipo de documento elegido ya no aplica
      if (key === 'person_type_id') next.document_type_id = null
      return next
    })
    clear(`person.${key}`, key === 'person_type_id' ? 'person.document_type_id' : `person.${key}`)
  }
  // País, departamento, ciudad, barrio e indicativo: un nivel limpia los de abajo (ver ../people/LocationFields.js)
  const setLocationField = (key, value) => {
    const { patch, clear: keys } = locationChange(key, value)
    setPerson((current) => ({ ...current, ...patch }))
    clear(...keys.map((name) => `person.${name}`))
  }
  const setBankField = (key, value) => {
    setBank((current) => ({ ...current, [key]: value, ...(key === 'bank_id' ? { account_type_id: null } : {}) }))
    clear(`account_bank.${key}`, ...(key === 'bank_id' ? ['account_bank.account_type_id'] : []))
  }

  const certificateErrors = [].concat(
    errors['account_bank.bank_certificate.file'] ?? errors['account_bank.new_bank_certificate.file'] ?? errors['account_bank.bank_certificate'] ?? errors['account_bank.new_bank_certificate'] ?? [],
  )
  const clearCertificateErrors = () => clear('account_bank.bank_certificate', 'account_bank.bank_certificate.file', 'account_bank.new_bank_certificate', 'account_bank.new_bank_certificate.file')

  // Elige el PDF del certificado (la API acepta solo PDF de hasta 10 MB)
  const pickCertificate = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true })
      if (result.canceled || !result.assets?.length) return
      const file = result.assets[0]
      const isPdf = file.mimeType === 'application/pdf' || /\.pdf$/i.test(file.name ?? '')
      if (!isPdf) {
        toast.error('El certificado debe ser un archivo PDF')
        return
      }
      setCertificate({ uri: file.uri, name: file.name ?? 'certificado.pdf', type: 'application/pdf', size: file.size })
      clearCertificateErrors()
    } catch {
      toast.error('No se pudo abrir el selector de archivos')
    }
  }

  // Datos de la persona como los recibe el backend (person_type_id solo filtra los tipos de documento; el id no viaja)
  const personBody = (data) => {
    const { person_type_id: _personType, id: _id, ...rest } = locationPayload({ ...data, email: String(data.email ?? '').trim().toLowerCase() })
    return rest
  }

  // Cuerpo parcial (como la web): nombre, descripción y código si cambiaron; `person` y `account_bank` solo con las
  // llaves que cambiaron (la ubicación en pareja y el teléfono junto con su indicativo). supplier_type_id ya no se usa
  const partialPayload = () => {
    const before = saved ?? { values, person, bank }
    const payload = changedFields(
      { name: values.name, description: values.description, settings: { code: values.code } },
      { name: before.values.name, description: before.values.description, settings: { code: before.values.code } },
    )
    if (hasPerson) {
      const body = personBody(person)
      const changed = changedFields(body, personBody(before.person))
      if ('location_type' in changed || 'location_id' in changed) Object.assign(changed, { location_type: body.location_type, location_id: body.location_id })
      if ('phone_country_id' in changed) changed.phone = body.phone
      if (!isEmpty(changed)) payload.person = changed
    }
    if (hasBank) {
      const account = changedFields(
        { bank_id: bank.bank_id, account_type_id: bank.account_type_id, account_number: bank.account_number },
        before.bank,
      )
      if (certificate) {
        // El backend lee new_bank_certificate con el subtipo de archivo.
        const { size, ...file } = certificate
        account.new_bank_certificate = { file, file_subtype_id: BANK_CERTIFICATE_SUBTYPE }
      }
      if (!isEmpty(account)) payload.account_bank = account
    }
    return payload
  }

  const save = async () => {
    if (saving) return
    // Validación local ANTES de confirmar: todos los obligatorios a la vez (no solo el certificado), cada uno bajo su
    // campo; el formulario se desplaza solo al primer error (FormScreen)
    const local = {
      ...requiredErrors(values, ['name', 'description', 'code']),
    }
    if (local.code) {
      local['settings.code'] = local.code
      delete local.code
    }
    if (hasPerson) {
      Object.entries(requiredErrors(person, ['person_type_id', 'document_type_id', 'document', 'names', 'last_names', 'birth_date', 'gender_id', 'blood_type_id', 'address'])).forEach(([key, message]) => {
        local[`person.${key}`] = message
      })
      // Edad (la web la hace con min/max del input de fecha)
      const ageError = person.birth_date ? birthDateError(person.birth_date) : null
      if (ageError) local['person.birth_date'] = [ageError]
    }
    if (hasBank) {
      Object.entries(requiredErrors(bank, ['bank_id', 'account_type_id', 'account_number'])).forEach(([key, message]) => {
        local[`account_bank.${key}`] = message
      })
      // El certificado es obligatorio si el proveedor aún no tiene uno
      if (!certificate && !currentCertificate) local['account_bank.bank_certificate'] = ['El certificado bancario es obligatorio.']
    }
    if (Object.keys(local).length) {
      setErrors((current) => ({ ...current, ...local }))
      toast.error(local['account_bank.bank_certificate'] && Object.keys(local).length === 1 ? 'Falta el certificado bancario' : 'Completa los campos obligatorios.')
      return
    }

    const payload = partialPayload()
    if (isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: 'Editar Proveedor',
      message: 'Se guardará la nueva información del proveedor en el sistema.',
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
      const response = await SuppliersService.update(id, payload)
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
        {loading || !type || !ready ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            <View style={styles.typeRow}>
              <Feather name="truck" size={16} color={theme.navyText} />
              <Text style={styles.typeText} numberOfLines={1}>
                Tipo de proveedor: {type.name}
              </Text>
              {hasPerson ? <StatusPill label="Persona" tone="info" /> : null}
              {hasBank ? <StatusPill label="Banco" tone="info" /> : null}
            </View>

            <PageCard title="Datos del Proveedor">
              <InputField icon="type" label="Nombre" required upper value={values.name} onChangeText={(text) => setValue('name', text)} errors={errors.name} placeholder="Nombre" maxLength={50} />
              <Text style={styles.hint}>Entre 4 y 50 caracteres. Se guarda en mayúsculas.</Text>
              <InputField
                icon="align-left"
                label="Descripción"
                required
                upper
                value={values.description}
                onChangeText={(text) => setValue('description', text)}
                errors={errors.description}
                placeholder="Descripción"
                multiline
                maxLength={255}
              />
              <InputField
                icon="hash"
                label="Código"
                required
                value={values.code}
                onChangeText={(text) => setValue('code', digits(text))}
                errors={errors['settings.code']}
                keyboardType="number-pad"
                maxLength={5}
                placeholder="Entre 2 y 5 dígitos"
              />
              <Text style={styles.hint}>Número único del proveedor (2 a 5 dígitos).</Text>
            </PageCard>

            {hasPerson ? (
              <PageCard title="Persona de Contacto">
                <Text style={styles.intro}>Este tipo de proveedor exige los datos de la persona responsable.</Text>
                <InputField
                  icon="user"
                  label="Nombres"
                  required
                  upper
                  value={person.names}
                  onChangeText={(text) => setPersonField('names', text)}
                  errors={errors['person.names']}
                  placeholder="Nombres (solo letras)"
                />
                <InputField
                  icon="user"
                  label="Apellidos"
                  required
                  upper
                  value={person.last_names}
                  onChangeText={(text) => setPersonField('last_names', text)}
                  errors={errors['person.last_names']}
                  placeholder="Apellidos (solo letras)"
                />
                <SelectField
                  icon="users"
                  label="Tipo de Persona"
                  required
                  options={withCurrentOption(personTypes.options, storedPersonType)}
                  value={person.person_type_id}
                  onChange={(next) => setPersonField('person_type_id', next)}
                  errors={errors['person.person_type_id']}
                  placeholder="Seleccione un tipo de persona"
                />
                <SelectField
                  key={person.person_type_id ?? 'none'}
                  options={documentOptions}
                  placeholder={!person.person_type_id ? 'Primero elige el tipo de persona' : documentTypes.loading ? 'Cargando...' : 'Seleccione un tipo de documento'}
                  icon="credit-card"
                  label="Tipo de Documento"
                  required
                  value={person.document_type_id}
                  onChange={(next) => setPersonField('document_type_id', next)}
                  errors={errors['person.document_type_id']}
                />
                <InputField
                  icon="hash"
                  label="N° de Documento"
                  required
                  value={person.document}
                  onChangeText={(text) => setPersonField('document', digits(text))}
                  errors={errors['person.document']}
                  keyboardType="number-pad"
                  maxLength={14}
                  placeholder="Entre 5 y 14 dígitos"
                />
                <InputField
                  icon="mail"
                  label="Correo"
                  value={person.email}
                  onChangeText={(text) => setPersonField('email', text)}
                  errors={errors['person.email']}
                  keyboardType="email-address"
                  autoComplete="email"
                  maxLength={255}
                  placeholder="correo@ejemplo.com (opcional)"
                />
                <LocationFields values={person} onChange={setLocationField} errorsOf={(key) => errors[`person.${key}`]} countries={countriesList.options} />
                <InputField
                  icon="map-pin"
                  label="Dirección"
                  required
                  upper
                  value={person.address}
                  onChangeText={(text) => setPersonField('address', text)}
                  errors={errors['person.address']}
                  placeholder="Dirección"
                  maxLength={255}
                />
                <PhoneFields values={person} onChange={setLocationField} errorsOf={(key) => errors[`person.${key}`]} countries={countriesList.options} />
                <DateField
                  icon="calendar"
                  label="Fecha de Nacimiento"
                  required
                  value={person.birth_date}
                  onChange={(next) => {
                    setPersonField('birth_date', next)
                    const ageError = birthDateError(next)
                    if (ageError) setErrors((current) => ({ ...current, 'person.birth_date': [ageError] }))
                  }}
                  errors={errors['person.birth_date']}
                  {...birthDateLimits()}
                />
                <Text style={styles.hint}>
                  La persona debe tener entre {MIN_AGE} y {MAX_AGE} años.
                </Text>
                <SelectField
                  icon="droplet"
                  label="Tipo de Sangre"
                  required
                  options={bloodTypes}
                  value={person.blood_type_id}
                  onChange={(next) => setPersonField('blood_type_id', next)}
                  errors={errors['person.blood_type_id']}
                  placeholder="Seleccione un tipo de sangre"
                />
                <SelectField
                  icon="users"
                  label="Género"
                  required
                  options={genders}
                  value={person.gender_id}
                  onChange={(next) => setPersonField('gender_id', next)}
                  errors={errors['person.gender_id']}
                  placeholder="Seleccione un género"
                />
              </PageCard>
            ) : null}

            {hasBank ? (
              <PageCard title="Cuenta Bancaria">
                <Text style={styles.intro}>Este tipo de proveedor exige la cuenta donde se le paga y su certificado bancario.</Text>
                <SelectField
                  icon="briefcase"
                  label="Banco"
                  required
                  options={banks}
                  value={bank.bank_id}
                  onChange={(next) => setBankField('bank_id', next)}
                  errors={errors['account_bank.bank_id']}
                  placeholder="Seleccione un banco"
                />
                <SelectField
                  icon="credit-card"
                  label="Tipo de Cuenta"
                  required
                  options={accountTypes}
                  value={bank.account_type_id}
                  onChange={(next) => setBankField('account_type_id', next)}
                  errors={errors['account_bank.account_type_id']}
                  placeholder={bank.bank_id ? 'Seleccione un tipo de cuenta' : 'Seleccione primero un banco'}
                />
                <InputField
                  icon="hash"
                  label="N° de Cuenta"
                  required
                  value={bank.account_number}
                  onChangeText={(text) => setBankField('account_number', digits(text))}
                  errors={errors['account_bank.account_number']}
                  keyboardType="number-pad"
                  maxLength={30}
                  placeholder="Número de cuenta"
                />
                <CertificateField
                  required={!currentCertificate}
                  current={currentCertificate}
                  picked={certificate}
                  errors={certificateErrors}
                  onPick={pickCertificate}
                  onClear={() => {
                    setCertificate(null)
                    clearCertificateErrors()
                  }}
                />
              </PageCard>
            ) : null}
          </>
        )}
      </FormScroll>
      {loading || !type || !ready ? null : (
        <FormFooter style={styles.footer}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}

export default SupplierEdit

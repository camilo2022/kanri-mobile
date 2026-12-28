import { useCallback, useEffect, useRef, useState } from 'react'
import WorkstationService from '../../services/workstation.service'
import { referenceLabel } from '../dashboards/shiftDashboard'
import { errorMessage, replacesPayload, stationOf, stopCatalog, workingEmployees } from './workstationModel'

// Respuesta de una acción en español: { ok, message } para que la pantalla muestre el aviso (toast o error)
const outcome = (response, success, fallback) =>
  response.success ? { ok: true, message: success } : { ok: false, message: errorMessage(response.error, fallback) }

// Respuesta cruda del puesto → puesto, proceso y turno (la pantalla espera `station.shift` y `unprogrammed_stops`).
// Sin turno abierto devuelve `closed` (puesto, proceso y próximo turno) para que la pantalla muestre la tarjeta del
// próximo turno, como la web, en vez de un error de texto
// Lotes que se pueden trabajar en el puesto (`references`: primero los programados y sin iniciar, con su hora `start`, y
// luego los demás): { value: uuid de la orden, label: 'REF-CORTE · 7:00 AM' }
const optionsOf = (references) =>
  (references ?? []).map((reference) => ({
    value: reference.uuid,
    label: reference.start ? `${referenceLabel(reference)} · ${reference.start}` : referenceLabel(reference),
    scheduled: !!reference.start,
  }))

const buildStation = (data, catalog) => {
  const found = stationOf(data.workstation, data.productivity_detail ?? data.productivity_details?.[0] ?? null, new Date())
  if (!found.shift) {
    return {
      error: `No hay un turno abierto en este momento para el proceso ${found.process?.name ?? ''}.`,
      closed: { workstation: found.workstation, process: found.process, next: found.next },
    }
  }
  return { station: { ...found, stops: catalog, unprogrammed_stops: catalog.unprogrammed } }
}

/**
 * Estado y acciones del registro de trabajo de un puesto (QR del puesto = token). Replica el flujo de la web
 * (views/pages/productivity/productivityDetails/Create.js): el puesto crudo y el catálogo de paradas vienen de la
 * API y aquí se arma el turno; la referencia escaneada se guarda hasta que se inicia el trabajo; el trabajo en curso
 * (productivity_detail) siempre viene de la respuesta del servidor.
 */
const useWorkstation = (token) => {
  // Puesto, proceso, turno y catálogo de paradas
  const [station, setStation] = useState(null)
  // Trabajo en curso (null si el puesto no tiene uno)
  const [work, setWork] = useState(null)
  // Puestos programados: trabajos en curso del puesto (uno por grupo) y referencias programadas para elegir sin escanear
  const [works, setWorks] = useState([])
  const [referenceOptions, setReferenceOptions] = useState([])
  // Con token empieza cargando; la pantalla se vuelve a montar al cambiar de puesto (key por token)
  const [loading, setLoading] = useState(!!token)
  const [loadError, setLoadError] = useState(null)
  // Puesto sin turno abierto: { workstation, process, next }
  const [closed, setClosed] = useState(null)
  const catalogRef = useRef({ programmed: [], unprogrammed: [] })

  // Ficha escaneada (todavía no iniciada) y su error de lectura
  const [scanned, setScanned] = useState(null)
  const [referenceLoading, setReferenceLoading] = useState(false)
  const [referenceError, setReferenceError] = useState(null)
  // Empleados del puesto retirados y de refuerzo agregados para este inicio
  const [removedEmployees, setRemovedEmployees] = useState([])
  const [addedEmployees, setAddedEmployees] = useState([])
  // Programados ocupados en otro trabajo y quién entra en su lugar: { id del programado: id del reemplazo }
  const [replacements, setReplacements] = useState({})
  // "Cambiar grupo": vuelve a mostrar los grupos programados con el lote aunque ya haya uno elegido
  const [choosingGroup, setChoosingGroup] = useState(false)

  // Resultado del último trabajo finalizado
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)

  // Aplica la respuesta de GET del puesto (puesto crudo + registro en curso)
  const applyStation = useCallback((data) => {
    const built = buildStation(data, catalogRef.current)
    if (built.error) {
      setStation(null)
      setLoadError(built.error)
      setClosed(built.closed ?? null)
    } else {
      setStation(built.station)
      setLoadError(null)
      setClosed(null)
    }
    setWork(data.productivity_detail ?? null)
    setWorks(data.productivity_details ?? [])
    setReferenceOptions(optionsOf(data.references))
    return !built.error
  }, [])

  // Respuestas de GET del puesto y del catálogo de paradas: arma el puesto o deja el error para la pantalla
  const handleStation = useCallback(
    ([response, catalog]) => {
      if (catalog.success) catalogRef.current = stopCatalog(catalog.data?.stops ?? [])
      if (response.success) applyStation(response.data)
      else {
        setClosed(null)
        setLoadError(errorMessage(response.error, 'No se pudo abrir el puesto de trabajo.'))
      }
      setLoading(false)
    },
    [applyStation],
  )

  const fetchStation = () => Promise.all([WorkstationService.workstation(token), WorkstationService.stops()])

  // Reintento desde la pantalla de error (la primera carga la hace el efecto de abajo)
  const load = () => {
    setLoading(true)
    setLoadError(null)
    fetchStation().then(handleStation)
  }

  // Sin setState antes de la respuesta: así el efecto no dispara renders en cascada
  useEffect(() => {
    if (!token) return
    Promise.all([WorkstationService.workstation(token), WorkstationService.stops()]).then(handleStation)
  }, [token, handleStation])

  // Sin turno abierto: cuando llega la hora del próximo turno se vuelve a pedir el puesto solo (como la web)
  const nextStart = closed?.next ? `${closed.next.date}T${closed.next.start_time}` : null
  useEffect(() => {
    if (!nextStart || !token) return
    const start = new Date(nextStart).getTime()
    const timer = setInterval(() => {
      if (Date.now() >= start) {
        clearInterval(timer)
        Promise.all([WorkstationService.workstation(token), WorkstationService.stops()]).then(handleStation)
      }
    }, 15000)
    return () => clearInterval(timer)
  }, [nextStart, token, handleStation])

  // Con +1 se vuelve a pedir el trabajo cada 15 s: otros pueden sumar unidades al mismo lote (como la web)
  const countingId = work?.counters ? work.id : null
  useEffect(() => {
    if (!countingId || !token) return
    const timer = setInterval(async () => {
      const response = await WorkstationService.workstation(token, countingId)
      if (response.success && response.data?.productivity_detail?.id === countingId) setWork(response.data.productivity_detail)
    }, 15000)
    return () => clearInterval(timer)
  }, [countingId, token])

  // Abre uno de los trabajos en curso del puesto (puestos programados con varios grupos)
  const openWork = async (id) => {
    setBusy(true)
    const response = await WorkstationService.workstation(token, id)
    setBusy(false)
    if (!response.success) return { ok: false, message: errorMessage(response.error, 'No se pudo abrir el trabajo.') }
    setWorks(response.data?.productivity_details ?? [])
    setReferenceOptions(optionsOf(response.data?.references))
    if (!response.data?.productivity_detail) return { ok: false, info: true, message: 'Ese trabajo ya no está en curso.' }
    setWork(response.data.productivity_detail)
    setScanned(null)
    setResult(null)
    setReferenceError(null)
    return { ok: true }
  }

  // Lee la ficha escaneada (uuid de la orden) en este puesto; `group` elige uno de los grupos programados con el lote
  const scanReference = async (uuid, group = null) => {
    setReferenceLoading(true)
    setReferenceError(null)
    setResult(null)
    setChoosingGroup(false)
    const response = await WorkstationService.reference(token, uuid, group)
    setReferenceLoading(false)
    if (response.success) {
      setScanned(response.data)
      setRemovedEmployees([])
      setAddedEmployees([])
      setReplacements({})
      return
    }
    setScanned(null)
    setReferenceError(errorMessage(response.error, 'No se pudo leer la ficha técnica.'))
  }

  // Quita o vuelve a poner un empleado del puesto; agrega o quita uno de refuerzo (de otro puesto del proceso)
  const toggleEmployee = (employee, borrowed = false) => {
    if (borrowed) {
      setAddedEmployees((current) =>
        current.includes(employee.id) ? current.filter((id) => id !== employee.id) : [...current, employee.id],
      )
    } else {
      setRemovedEmployees((current) =>
        current.includes(employee.id) ? current.filter((id) => id !== employee.id) : [...current, employee.id],
      )
    }
  }

  // Elige (o con null, quita) el reemplazo de un programado ocupado
  const setReplacement = (employee, incomingId) =>
    setReplacements((current) => ({ ...current, [employee.id]: incomingId ?? undefined }))

  const employees = workingEmployees(scanned, removedEmployees, addedEmployees, replacements)

  // Lote repartido entre varios grupos programados: hay que elegir "¿Qué grupo eres?" antes de iniciar (como la web)
  const pickingGroup = !work && (scanned?.groups ?? []).length > 1 && (!scanned?.group || choosingGroup)
  const pickGroup = (groupId) => scanned?.production_order?.uuid && scanReference(scanned.production_order.uuid, groupId)

  // Ejecuta una acción del trabajo y deja el trabajo que devuelve la API ({ productivity_detail })
  const runWork = async (request, success, fallback) => {
    setBusy(true)
    const response = await request()
    setBusy(false)
    if (response.success) setWork(response.data?.productivity_detail ?? null)
    return outcome(response, success, fallback)
  }

  const startWork = () =>
    runWork(
      () =>
        WorkstationService.start(
          token,
          scanned.production_order.uuid,
          employees.map((employee) => employee.id),
          replacesPayload(scanned, replacements),
        ),
      'Trabajo iniciado',
      'No se pudo iniciar el trabajo.',
    )

  const stopStart = (stopId) =>
    runWork(
      () => WorkstationService.startStop(token, stopId, work?.id),
      'Parada registrada',
      'No se pudo registrar la parada.',
    )

  const stopEnd = () =>
    runWork(() => WorkstationService.endStop(token, work?.id), 'Parada terminada', 'No se pudo terminar la parada.')

  // +1 / −1 en procesos medidos por unidades (sin aviso de éxito: el contador ya cambia en pantalla)
  const plusUnit = () => runWork(() => WorkstationService.plus(token, work?.id), null, 'No se pudo sumar la unidad.')
  const minusUnit = () => runWork(() => WorkstationService.minus(token, work?.id), null, 'No se pudo quitar la unidad.')

  // Antes de abrir Finalizar se pide el trabajo otra vez: trae la hora de fin y el resumen al momento
  const refreshForFinish = async () => {
    setBusy(true)
    const response = await WorkstationService.workstation(token, work?.id)
    setBusy(false)
    if (!response.success) {
      return { ok: false, message: errorMessage(response.error, 'No se pudo cargar el trabajo.') }
    }
    applyStation(response.data)
    if (!response.data.productivity_detail) {
      return { ok: false, info: true, message: 'Este puesto ya no tiene un trabajo en curso.' }
    }
    return { ok: true }
  }

  // Finaliza el trabajo: con unidades por destino y talla (puesto que crea ingresos), con el total hecho (puestos
  // que digitan el total al finalizar) o sin nada (los demás)
  const finishWork = async (quantities = null, units = null, rolls = null) => {
    setBusy(true)
    const response = await WorkstationService.finish(token, quantities, units, work?.id, rolls)
    setBusy(false)
    if (!response.success) {
      return { ok: false, message: errorMessage(response.error, 'No se pudo finalizar el trabajo.') }
    }
    setResult({
      ...response.data,
      reference: [work?.reference?.code, work?.production_order?.lot].filter(Boolean).join('-'),
      creates_ingress: !!work?.creates_ingress,
    })
    setWork(null)
    setWorks((list) => list.filter((row) => row.id !== work?.id))
    setScanned(null)
    // Se vuelve a pedir el puesto para refrescar los trabajos en curso y las referencias programadas
    WorkstationService.workstation(token).then((fresh) => {
      if (!fresh.success) return
      setWorks(fresh.data?.productivity_details ?? [])
      setReferenceOptions(optionsOf(fresh.data?.references))
    })
    // Mismo aviso que la web
    const reference = [work?.reference?.code, work?.production_order?.lot].filter(Boolean).join('-')
    return {
      ok: true,
      message: work?.creates_ingress
        ? `Acción realizada: trabajo en la referencia ${reference} finalizado. El ingreso quedó pendiente de aprobación en Movimientos.`
        : `Acción realizada: trabajo de la referencia ${reference} finalizado en ${
            [station?.workstation?.name, ...(work?.companions ?? []).map((row) => row.name)].filter(Boolean).join(' + ') || 'el puesto'
          }.`,
    }
  }

  return {
    station,
    work,
    works,
    referenceOptions,
    openWork,
    loading,
    loadError,
    closed,
    load,
    scanned,
    referenceLoading,
    referenceError,
    setReferenceError,
    scanReference,
    pickingGroup,
    pickGroup,
    changeGroup: () => setChoosingGroup(true),
    employees,
    removedEmployees,
    addedEmployees,
    toggleEmployee,
    replacements,
    setReplacement,
    result,
    clearResult: () => setResult(null),
    busy,
    startWork,
    stopStart,
    stopEnd,
    plusUnit,
    minusUnit,
    refreshForFinish,
    finishWork,
  }
}

export default useWorkstation

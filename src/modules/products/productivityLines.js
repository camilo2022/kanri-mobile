import { detailMetrics, toDate } from '../productivity/productivityMetrics'
import { referenceLabel } from '../dashboards/shiftDashboard'

/**
 * Línea de producción de una referencia (views/pages/products/Productivity.js de la web). GET
 * /productivity/details/technical_sheet/{id} trae los registros de trabajo en crudo; aquí se agrupan por lote → proceso
 * → puesto y se calculan tiempos, personas y eficiencia. Funciones puras, sin pantalla.
 */

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// Date → "6 nov, 7:05 AM" (la web usa Intl es-CO; en el celular se arma a mano para no depender del motor JS)
export const formatMoment = (date) => {
  if (!date) return '—'
  const hours = date.getHours()
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${date.getDate()} ${MONTHS[date.getMonth()]}, ${hours % 12 || 12}:${minutes} ${hours >= 12 ? 'PM' : 'AM'}`
}

// Resumen de un grupo de registros: inicio del primero, fin del último (null si alguno sigue en curso), minutos
// trabajados sin paradas, personas (el máximo) y eficiencia solo con los terminados (estándar ÷ trabajado)
const summarize = (records) => {
  const finished = records.filter((record) => record.finished)
  const worked = finished.reduce((total, record) => total + (record.metrics.worked_minutes ?? 0), 0)
  const standard = finished.reduce((total, record) => total + (record.metrics.standard_minutes ?? 0), 0)
  return {
    start: new Date(Math.min(...records.map((record) => record.start))),
    end: records.some((record) => !record.finished) ? null : new Date(Math.max(...records.map((record) => record.end))),
    minutes: records.reduce(
      (total, record) => total + (record.metrics.duration_minutes ?? 0) - (record.metrics.stop_minutes ?? 0),
      0,
    ),
    people: Math.max(...records.map((record) => record.metrics.people)),
    efficiency: worked > 0 && standard > 0 ? Math.round((standard / worked) * 1000) / 10 : null,
  }
}

// Agrupa conservando el orden de llegada (los registros vienen ordenados por inicio)
const groupBy = (list, key) =>
  list.reduce((groups, item) => {
    const found = groups.find((group) => group.key === key(item))
    if (found) found.items.push(item)
    else groups.push({ key: key(item), items: [item] })
    return groups
  }, [])

/**
 * [{ key, label, summary, processes: [{ key, name, summary, steps: [{ key, name, records, summary }] }] }]
 * Un lote por orden de producción; dentro, los procesos (el turno trae su proceso en `productivity.model`) y, en cada
 * uno, los puestos (subproceso u operación) en el orden en que se trabajaron.
 */
export const linesOf = (details) =>
  groupBy(
    details.map((detail) => ({
      detail,
      start: toDate(detail.start),
      end: detail.end ? toDate(detail.end) : null,
      finished: !!detail.end,
      metrics: detailMetrics(detail, { process: detail.productivity?.model }),
    })),
    (record) => record.detail.production_order_id,
  ).map((lot) => ({
    key: lot.key,
    label: referenceLabel(lot.items[0].detail.production_order),
    summary: summarize(lot.items),
    processes: groupBy(lot.items, (record) => record.detail.productivity?.model_id).map((process) => ({
      key: process.key,
      name: process.items[0].detail.productivity?.model?.name ?? 'Proceso',
      summary: summarize(process.items),
      steps: groupBy(process.items, (record) => `${record.detail.model_type}:${record.detail.model_id}`).map((step) => ({
        key: step.key,
        name: step.items[0].detail.model?.name ?? 'Puesto',
        records: step.items.length,
        summary: summarize(step.items),
      })),
    })),
  }))

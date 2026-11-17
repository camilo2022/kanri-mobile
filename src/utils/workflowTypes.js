/**
 * Nombre de clase de Laravel de cada nivel del flujo de producción: es lo que el backend recibe en `model_type` al
 * asignar un proceso, subproceso u operación (a un usuario o como puesto de trabajo de un empleado).
 */
export const WORKFLOW_TYPES = {
  process: 'App\\Models\\Process',
  subprocess: 'App\\Models\\Subprocess',
  operation: 'App\\Models\\Operation',
}

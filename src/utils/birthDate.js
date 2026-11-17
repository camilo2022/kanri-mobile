/**
 * Límites de la fecha de nacimiento de una persona (como getBirthDateLimits de la web): debe tener entre 18 y 90 años.
 * Se pasan como `minimumDate` / `maximumDate` del DateField, así el calendario solo deja elegir fechas válidas.
 */
export const MIN_AGE = 18
export const MAX_AGE = 90

export const birthDateLimits = () => {
  const today = new Date()
  return {
    maximumDate: new Date(today.getFullYear() - MIN_AGE, today.getMonth(), today.getDate()),
    minimumDate: new Date(today.getFullYear() - MAX_AGE, today.getMonth(), today.getDate()),
  }
}

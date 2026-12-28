/** Texto de un campo numérico: solo dígitos, o con un punto decimal (la coma del teclado se vuelve punto). */
export const digits = (text) => text.replace(/\D/g, '')
export const decimal = (text) =>
  text
    .replace(',', '.')
    .replace(/[^0-9.]/g, '')
    .replace(/(\..*)\./g, '$1')

/** Código que acepta el backend: solo letras sin tilde y números, en mayúsculas. */
export const alphanumeric = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '')

/** Número para la API: null si está vacío; uno mal escrito ("1.2.3") viaja como texto y el backend lo marca en su campo. */
export const toNumber = (text) => (text === '' ? null : Number.isFinite(Number(text)) ? Number(text) : text)

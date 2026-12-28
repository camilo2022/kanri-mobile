/** "NOMBRES APELLIDOS" de una persona ('' si no hay datos). */
export const personName = (person) => [person?.names, person?.last_names].filter(Boolean).join(' ').trim()

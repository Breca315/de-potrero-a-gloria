export const TIERS = ['Liga Barrial', 'Liga Regional', 'Tercera División', 'Segunda División', 'Primera División', 'Copa Continental', 'Mundial de Clubes'] as const
export const POSITIONS = ['ARQ', 'DEF', 'MED', 'DEL'] as const
export const SHAPES = {
  '4-4-2': [1, 4, 4, 2],
  '4-3-3': [1, 4, 3, 3],
  '3-5-2': [1, 3, 5, 2],
  '5-3-2': [1, 5, 3, 2],
} as const
export const STYLES = ['Equilibrado', 'Posesión', 'Contraataque', 'Presión', 'Defensivo'] as const
export const SHIELDS = ['clásico', 'rombo', 'círculo'] as const
export const OBJECTIVES = ['Top 6', 'Top 4', 'Ascender', 'Top 12', 'Top 8', 'Ser campeón'] as const
export const STAFF = {
  Barrio: { cost: 0, description: 'El equipo que te acompañó desde el primer día.', boost: 0 },
  Formador: { cost: 2600, description: 'Tus juveniles crecen más al terminar cada temporada.', boost: 0 },
  Analista: { cost: 3800, description: 'Suma 2 puntos al rendimiento del equipo en cancha.', boost: 2 },
} as const
export const FACILITIES = {
  estadio: { name: 'Estadio', base: 2500, description: 'Más capacidad y recaudación en cada partido de local.' },
  cantera: { name: 'Cantera', base: 2200, description: 'Mejor potencial para el juvenil que se incorpora cada temporada.' },
  entrenamiento: { name: 'Entrenamiento', base: 2800, description: 'Mejora el rendimiento en cancha y el crecimiento del plantel.' },
} as const
export const LEAGUE_CLUBS = [
  ['Loma Verde', '#46a977'], ['Barrio Sur', '#df6d73'], ['El Ombú', '#e7b95b'],
  ['Atlético Costero', '#539cea'], ['Los Horneros', '#b48cea'], ['Unión del Puente', '#e58e59'],
  ['Defensores del Sol', '#62c3ca'], ['Nueva Aurora', '#c171a8'], ['Río Chico', '#7996f2'],
  ['Villa Horizonte', '#d2ce67'], ['Paseo Norte', '#65aeb0'], ['Estrella del Valle', '#e09b65'],
  ['Monte Claro', '#e28571'], ['Cumbre Azul', '#5c9ee9'],
  ['La Bajada', '#46b894'], ['Deportivo Junco', '#dd7763'], ['Barrancas FC', '#c69c48'],
  ['Club del Faro', '#79a2df'], ['Piedra Blanca', '#ac8edf'], ['Las Vías', '#c6a950'],
  ['Puerto Chico', '#81c3bb'], ['Coronel Paso', '#d28595'], ['Punta Este', '#9abe65'],
  ['Estación Oeste', '#ea9e70'], ['La Herradura', '#819fbb'], ['Colonia Alta', '#c593b2'],
  ['Viejo Molino', '#bd8369'], ['Juventud del Prado', '#62b896'], ['Atlético Laguna', '#849dda'],
  ['Sierra Chica', '#c97c84'], ['Unión de los Tilos', '#c5c982'], ['Los Aromos', '#80baac'],
] as const

export const GIVEN = ['Mateo', 'Thiago', 'Julián', 'Facundo', 'Juan', 'Renzo', 'Bruno', 'Nicolás', 'Tomás', 'Lautaro', 'Valentín', 'Felipe', 'Ramiro', 'Benicio', 'Lucas', 'Agustín', 'Elías', 'Joaquín', 'Santiago', 'Franco']
export const FAMILY = ['Luna', 'Acosta', 'Vega', 'Medina', 'Suárez', 'Ortiz', 'Ríos', 'Peralta', 'Sosa', 'Ibarra', 'Molina', 'Arias', 'Cabrera', 'Ferreyra', 'Romero', 'Giménez', 'Roldán', 'Silva', 'Frías', 'Calderón']

import { emptyArcade } from './arcadeModel'
import { currentOpponent, recentForm } from './competition'
import { transaction } from './game'
import type { Game, Journey } from './model'
import { clamp, fitnessOf, table } from './simulation'

export type DateEvent = Extract<Journey, { state: 'EVENT' }>['event']
export const EVENTS: Record<DateEvent, { title: string; story: string; yes: string; no: string }> = {
  derby: { title: 'Clásico del barrio', story: 'El rival prendió la previa. Tus jugadores sienten la tribuna.', yes: 'Arenga · +4 moral', no: 'Mantener la calma · +2 estado físico' },
  injury: { title: 'Parte médico', story: 'El jugador más cansado sintió una molestia. El cuerpo médico recomienda darle descanso.', yes: 'Dar descanso · baja por una fecha', no: 'Recuperación grupal · +5 físico y baja por dos fechas' },
  debut: { title: 'Debut de un juvenil', story: 'El pibe más joven del plantel se ganó una oportunidad en la práctica.', yes: 'Darle prioridad · +6 moral individual', no: 'Seguir con el once habitual' },
  slump: { title: 'Crisis de resultados', story: 'Las últimas caídas pegaron en la confianza del grupo.', yes: 'Charla de grupo · +5 moral', no: 'Día de recuperación · +4 estado físico' },
  transfer: { title: 'Oferta de un representante', story: 'Hay un jugador disponible por menos de lo habitual. El precio vence al empezar el partido.', yes: 'Negociar · 15% de descuento en el jugador destacado', no: 'Mantener el presupuesto' },
  locker: { title: 'Conflicto en el vestuario', story: 'Los suplentes buscan más minutos. El grupo espera una señal del DT.', yes: 'Escuchar al plantel · +4 moral', no: 'Sostener el plan · +3 directiva' },
  streak: { title: 'Racha de victorias', story: 'El equipo encadenó tres victorias. Los hinchas quieren compartir el momento.', yes: 'Abrir la práctica · +4 hinchas', no: 'Enfocarse en la fecha · +3 moral' },
  record: { title: 'Récord del club', story: 'El equipo superó su mejor puntaje anterior en una liga de 20.', yes: 'Reconocer al plantel · +4 moral', no: 'Guardar la celebración · +2 directiva' },
  fans: { title: 'Presión de los hinchas', story: 'El barrio quiere ver al equipo pelear hasta el final.', yes: 'Encuentro con hinchas · $ 120 y +5 hinchas', no: 'Cerrar la práctica · +2 moral' },
  decisive: { title: 'Una fecha que define todo', story: 'La tabla se aprieta. Los últimos puntos pueden cambiar la próxima temporada.', yes: 'Arenga final · +4 moral', no: 'Recuperación extra · +3 estado físico' },
}

function canRest(game: Game) {
  return game.players.filter(player => !player.injury).length > 11
}

export function eventFor(game: Game): DateEvent | undefined {
  const index = game.round
  const form = recentForm(game, 'club', 3)
  if (index === 2 || index === 12 && (currentOpponent(game)?.reputation ?? 0) >= 28) return 'derby'
  if (index === 4) return 'debut'
  if (index === 6 && canRest(game) && game.players.some(player => fitnessOf(player) <= 82 && !player.injury)) return 'injury'
  if (index === 8) return 'transfer'
  if (index === 10) return form.join('') === 'PPP' ? 'slump' : form.join('') === 'GGG' ? 'streak' : 'locker'
  if (index === 14) return 'fans'
  if (index === 16) {
    const previous = game.history.filter(entry => entry.size === 20).map(entry => entry.points)
    const row = table(game).find(team => team.id === 'club')!
    if (previous.length && row.points > Math.max(...previous)) return 'record'
    return 'fans'
  }
  if (index >= 17) {
    const rows = table(game)
    const club = rows.find(row => row.id === 'club')!
    if (index === 18 || Math.abs(rows[1].points - club.points) <= 6 || Math.abs(rows[18].points - club.points) <= 6) return 'decisive'
  }
  return undefined
}

export const featuredTransfer = (game: Game) => [...game.market].sort((a, b) => b.rating - a.rating)[0]

export function eventChoice(game: Game, event: DateEvent, accept: boolean) {
  const next = structuredClone(game)
  const rest = (amount: number) => {
    next.players = next.players.map(player => ({ ...player, fitness: clamp(fitnessOf(player) + amount) }))
  }
  const morale = (amount: number) => { next.morale = clamp(next.morale + amount) }
  switch (event) {
    case 'derby': if (accept) morale(4); else rest(2); break
    case 'injury': {
      if (!canRest(next)) { rest(2); break }
      const candidate = [...next.players].filter(player => !player.injury)
        .sort((a, b) => fitnessOf(a) - fitnessOf(b))[0]
      candidate.injury = accept ? 1 : 2
      rest(accept ? 1 : 5)
      break
    }
    case 'debut': {
      const youth = [...next.players].filter(player => !player.injury).sort((a, b) => a.age - b.age)[0]
      if (accept && youth) {
        youth.morale = clamp(youth.morale + 6)
        next.preferred = [...new Set([youth.id, ...next.preferred])]
      }
      break
    }
    case 'slump': if (accept) morale(5); else rest(4); break
    case 'transfer': {
      const target = featuredTransfer(next)
      if (accept && target) {
        next.arcade ??= emptyArcade()
        next.arcade.transfer = target.id
      }
      break
    }
    case 'locker': if (accept) morale(4); else next.board = clamp(next.board + 3); break
    case 'streak': if (accept) next.fans = clamp(next.fans + 4); else morale(3); break
    case 'record': if (accept) morale(4); else next.board = clamp(next.board + 2); break
    case 'fans': {
      if (accept) {
        transaction(next, 'Encuentro con hinchas', -120)
        next.fans = clamp(next.fans + 5)
      } else morale(2)
      break
    }
    case 'decisive': if (accept) morale(4); else rest(3); break
  }
  return next
}

import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Flag, Hand, Pause, Play, Sparkles, X } from 'lucide-react'
import { replayTruco } from '../../engine/arcade'
import type { Session } from '../../engine/arcadeModel'
import { cardName, seeded } from '../../engine/truco/cards'
import { actor, legalActions, visiblePlays, type Action } from '../../engine/truco/match'
import { choose, observe } from '../../engine/truco/rival'
import { cue } from '../feedback'
import { SpanishCard } from './SpanishCard'

const captions = {
  truco: '¡Truco!', retruco: '¡Retruco!', valeCuatro: '¡Vale cuatro!', envido: '¡Envido!',
  realEnvido: '¡Real envido!', faltaEnvido: '¡Falta envido!', quiero: 'Quiero', noQuiero: 'No quiero', mazo: 'Al mazo',
}
const catchphrases = {
  Conservador: 'Vamos mano a mano.', Agresivo: '¡A ver quién se anima!', Mentiroso: 'Esta mano pinta bárbaro…',
  Calculador: 'Cada punto cuenta.', Impredecible: 'Hoy se juega distinto.',
}

export function TrucoTable({ session, backgrounded, onAction, onExit, onFinish, onAuto }: {
  session: Session; backgrounded: boolean; onAction: (action: Action) => void; onExit: () => void; onFinish: () => void; onAuto?: () => void
}) {
  const match = useMemo(() => replayTruco(session), [session])
  const turn = actor(match)
  const [paused, setPaused] = useState(false)
  useEffect(() => { if (backgrounded) setPaused(true) }, [backgrounded])
  const stopped = paused || backgrounded
  const available = stopped ? [] : legalActions(match, 0)
  const plays = visiblePlays(match)
  const yourCards = match.hands[0].filter(card => !plays.some(played => played.card === card))
  const rivalCards = match.hands[1].length - plays.filter(play => play.side === 1).length
  const lastTrick = match.tricks.at(-1)
  const table = match.table.length ? match.table : lastTrick?.plays ?? []
  const envido = match.award.find(award => award.reason === 'envido')
  const banner = match.winner === 0 ? '¡Ganaste la partida!' : match.winner === 1 ? 'El rival ganó la partida' :
    match.ended ? 'Terminó la mano' : turn === 0 ? 'Tu turno' : 'Está jugando el rival'

  useEffect(() => {
    if (stopped || turn !== 1) return
    const timeout = window.setTimeout(() => {
      const random = seeded(session.seed + session.actions.length * 701 + 104729)
      onAction(choose(observe(match, 1), session.personality, random))
    }, match.table.length === 0 && match.tricks.length > 0 ? 900 : 540)
    return () => window.clearTimeout(timeout)
  }, [turn, stopped, match, onAction, session.seed, session.actions.length])

  useEffect(() => {
    if (match.winner !== null) cue(match.winner === 0 ? 'reward' : 'miss')
  }, [match.winner])

  function send(action: Action) {
    if (stopped) return
    cue(typeof action === 'object' || action === 'next' ? 'card' : 'tap')
    onAction(action)
  }

  return <section className={'truco-table' + (match.winner === 0 ? ' truco-won' : '')} aria-label="Mesa de truco">
    <header className="game-header">
      <div><div className="eyebrow"><span /> {onAuto ? 'DESAFÍO DEL CLUB' : 'MESA DE ENTRENAMIENTO'}</div><h2>Truco argentino</h2></div>
      <div className="button-group">
        <button className="icon-button" aria-label={paused ? 'Reanudar truco' : 'Pausar truco'} disabled={backgrounded || match.winner !== null} onClick={() => setPaused(!paused)}>
          {paused ? <Play size={18} /> : <Pause size={18} />}</button>
        <button className="icon-button" aria-label="Salir del truco" onClick={onExit}><X size={20} /></button>
      </div>
    </header>
    <div className="truco-score">
      <div><span>Vos {match.mano === 0 ? '· mano' : '· pie'}</span><b key={match.score[0]}>{match.score[0]}</b></div>
      <span>A {match.target} <small>Sin flor · Mano {match.number + 1}</small></span>
      <div><span>Rival {match.mano === 1 ? '· mano' : '· pie'}</span><b key={match.score[1]}>{match.score[1]}</b></div>
    </div>
    <div className="felt">
      <div className="felt-rival">
        <div className={'rival-badge' + (match.speech?.side === 1 ? ' rival-react' : '')}><Sparkles size={17} />{session.personality}</div>
        <div className="rival-cards" aria-label={rivalCards + ' cartas ocultas'}>{Array.from({ length: rivalCards }, (_, index) =>
          <span key={match.number + '-' + index} style={{ animationDelay: index * 75 + 'ms' }} />)}</div>
      </div>
      <p className="speech" role="status">{match.speech ? (match.speech.side === 0 ? 'Vos · ' : 'Rival · ') + captions[match.speech.call] :
        plays.length === 0 ? catchphrases[session.personality] : banner}</p>
      <div className="felt-center">
        {[1, 0].map(side => {
          const card = table.find(played => played.side === side)?.card
          return <div key={side} className={'felt-slot from-' + side}>
            {card === undefined ? <span>{side === 0 ? 'Vos' : 'Rival'}</span> : <div key={card} className="table-card"><SpanishCard card={card} /></div>}
          </div>
        })}
        <div className="tricks" aria-label="Bazas">{[0, 1, 2].map(index => {
          const trick = match.tricks[index]
          return <span key={index} title={trick && (trick.winner === null ? 'Parda' : trick.winner === 0 ? 'Ganaste' : 'Ganó el rival')}>
            {trick ? trick.winner === null ? '=' : trick.winner === 0 ? '✓' : '×' : '·'}
          </span>
        })}</div>
      </div>
      <div className="player-cards">
        {yourCards.map((card, index) => <button key={card} aria-label={'Jugar ' + cardName(card)} onClick={() => send({ card })}
          style={{ animationDelay: index * 72 + 'ms' }} disabled={!available.some(action => typeof action === 'object' && action.card === card)}>
          <SpanishCard card={card} />
        </button>)}
        {!yourCards.length && <span>Sin cartas en mano</span>}
      </div>
    </div>
    <div className="truco-control">
      <div className="truco-turn"><Hand size={17} /> <strong>{stopped ? 'Partida en pausa' : banner}</strong><span>Mano por {match.stake} {match.stake === 1 ? 'punto' : 'puntos'}</span></div>
      <details className="truco-help"><summary>Cómo se juega</summary><p>Ganás la mano con dos bazas. Si hay parda, importa la primera baza ganada.
        El envido se canta al comienzo. Dos cartas del mismo palo suman sus valores más 20 y las figuras valen 0.
        El truco sube la mano a 2, el retruco a 3 y el vale cuatro a 4.</p></details>
      {envido && <p>{envido.side === 0 ? 'Ganaste el envido' : 'El rival ganó el envido'} · {envido.points} pts{envido.envido && ' · ' + envido.envido[envido.side] + ' tantos'}</p>}
      {match.winner !== null ? <button className="button primary" onClick={onFinish}>Guardar resultado <Flag size={17} /></button> :
        match.ended ? <button disabled={stopped} className="button primary" onClick={() => send('next')}>Siguiente mano <ArrowRight size={17} /></button> :
          <div className="truco-bids">{available.filter((action): action is keyof typeof captions => typeof action === 'string' && action !== 'next')
            .map(action => <button key={action} className={'button ' + (action === 'quiero' ? 'primary' : 'secondary')} onClick={() => send(action)}>
              {captions[action]}</button>)}</div>}
      {onAuto && match.winner === null && <button className="button secondary" onClick={onAuto}>Resolver automáticamente</button>}
    </div>
  </section>
}

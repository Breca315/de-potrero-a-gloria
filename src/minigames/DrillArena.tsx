import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Pause, Play, X } from 'lucide-react'
import { GAMES } from '../data/arcade'
import { drillScore, drillTurns, type DrillId } from '../engine/arcade'
import type { Session } from '../engine/arcadeModel'
import { cue } from './feedback'
import { cellName, fieldCells, goalCells, goalName, keeperScore, memoryGuides, memoryScore, precisionMeter, precisionScore, setupDrill } from './drills'

export function DrillArena({ id, session, backgrounded, onAttempt, onExit, onFinish, limit }: {
  id: DrillId; session: Session; backgrounded: boolean; onAttempt: (score: number, reaction: number) => boolean;
  onExit: () => void; onFinish: () => void; limit?: number
}) {
  const [round, setRound] = useState(session.rounds.length)
  const [time, setTime] = useState(0)
  const [paused, setPaused] = useState(false)
  const [input, setInput] = useState<number[]>([])
  const [feedback, setFeedback] = useState('')
  const elapsed = useRef(0)
  const answered = useRef(false)
  const publish = useRef<(score: number, label: string, reaction?: number) => void>(() => {})
  const turns = limit ?? drillTurns(id)
  const complete = round >= turns
  const puzzle = setupDrill(id, session.seed, round, session.difficulty)
  const preview = time < puzzle.show
  const remaining = 1 - Math.max(0, time - puzzle.show) / puzzle.limit
  const interactive = !paused && !backgrounded && !feedback && !complete
  const expected = id === 'sequence' ? puzzle.chain : puzzle.mode === 'moved' ? [puzzle.change] : puzzle.spots

  publish.current = (score, label, reaction = 0) => {
    if (answered.current) return
    answered.current = true
    if (onAttempt(score, reaction)) {
      cue(score >= 65 ? 'goal' : 'miss')
      setFeedback(label)
    } else {
      answered.current = false
      setPaused(true)
    }
  }

  useEffect(() => { if (backgrounded) setPaused(true) }, [backgrounded])
  useEffect(() => {
    if (!interactive) return
    let last = performance.now()
    let shown = 0
    let request = 0
    function tick(now: number) {
      elapsed.current += Math.max(0, now - last)
      last = now
      if (elapsed.current >= puzzle.show + puzzle.limit) {
        publish.current(0, id === 'keeper' ? 'El remate entró.' : 'Se terminó el tiempo.')
        return
      }
      if (now - shown >= (id === 'precision' ? 12 : 33)) {
        setTime(elapsed.current)
        shown = now
      }
      request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [interactive, round, puzzle.show, puzzle.limit, id])

  useEffect(() => {
    if (!feedback || paused || backgrounded) return
    const timer = window.setTimeout(() => {
      elapsed.current = 0
      answered.current = false
      setTime(0)
      setInput([])
      setFeedback('')
      setRound(previous => previous + 1)
    }, id === 'vision' ? 1400 : 700)
    return () => window.clearTimeout(timer)
  }, [feedback, paused, backgrounded, id])

  function memoryInput(cell: number) {
    if (preview || !interactive) return
    const unordered = id === 'memory' && puzzle.mode === 'formation'
    const next = unordered && input.includes(cell) ? input.filter(value => value !== cell) : [...input, cell]
    setInput(next)
    if (next.length === expected.length) {
      const score = memoryScore(next, expected, unordered)
      publish.current(score, score === 100 ? '¡Secuencia perfecta!' : score >= 65 ? '¡Muy cerca!' : 'Se escaparon algunas posiciones.')
    } else cue('tap')
  }

  function react(cell: number) {
    if (!interactive) return
    if (elapsed.current < puzzle.show) {
      publish.current(0, '¡Era un amague! Esperá el remate.')
      return
    }
    const reaction = Math.round(elapsed.current - puzzle.show)
    const score = keeperScore(cell === puzzle.keeperTarget, reaction, puzzle.limit)
    publish.current(score, score ? '¡Atajada! ' + reaction + ' ms' : 'La pelota iba a ' + goalName(puzzle.keeperTarget).toLowerCase() + '.', reaction)
  }

  function vision(cell: number) {
    if (!interactive) return
    const lane = puzzle.teammates.indexOf(cell)
    if (lane < 0) return
    publish.current(lane === puzzle.freeLane ? 100 : 0, lane === puzzle.freeLane ?
      '¡Buen pase! Ese carril quedó libre para avanzar.' : 'Un defensor cerraba ese carril. Buscá al compañero sin marca.')
  }

  const steady = precisionMeter(time, puzzle.velocity, puzzle.reverse)
  const combo = [...session.rounds].reverse().findIndex(attempt => attempt.score < 65)
  const streak = combo < 0 ? session.rounds.length : combo
  const currentFlash = id === 'sequence' ? puzzle.chain[Math.floor(time / 630)] :
    puzzle.spots[Math.floor(time / 650)]
  const showFlash = preview && time % (id === 'sequence' ? 630 : 650) < 490

  return <section className="drill" aria-label={GAMES[id].title}>
    <header className="game-header"><div><div className="eyebrow"><span /> NIVEL {session.difficulty} · {session.offer ? 'CARRERA' : 'PRÁCTICA'}</div><h2>{GAMES[id].title}</h2></div>
      <div className="button-group">
        {!complete && <button className="icon-button" aria-label={paused ? 'Reanudar práctica' : 'Pausar práctica'} disabled={backgrounded}
          onClick={() => setPaused(!paused)}>{paused ? <Play size={18} /> : <Pause size={18} />}</button>}
        <button className="icon-button" aria-label="Salir de la práctica" onClick={onExit}><X size={20} /></button>
      </div>
    </header>
    {complete ? <div className="arcade-invite drill-finish"><div className="drill-points">{drillScore(session.rounds)}<small>/100</small></div>
      <h3>{drillScore(session.rounds) >= 65 ? '¡Práctica superada!' : 'Entrenamiento completo'}</h3>
      {id === 'keeper' && session.rounds.some(step => step.score > 0) && <p>Mejor atajada · {Math.min(...session.rounds.filter(step => step.score > 0).map(step => step.reaction))} ms</p>}
      <button className="button primary" onClick={onFinish}>Guardar resultado <ArrowRight size={18} /></button>
    </div> : <>
      <div className="drill-meta"><b>Jugada {round + 1} / {turns}</b><span>Combo ×{streak}</span></div>
      <div className="drill-timer" aria-hidden="true"><i style={{ width: Math.max(0, remaining) * 100 + '%' }} /></div>
      <div className="drill-stage">
        {(paused || backgrounded) && <div className="pause-mask">PAUSA</div>}
        {id === 'keeper' && <div className="keeper-zones">
          {goalCells.map(cell => <button key={cell} aria-label={goalName(cell)} disabled={!interactive} onClick={() => react(cell)}
            className={preview ? round % 3 === 1 && time > puzzle.show - 475 && cell === puzzle.feint ? 'feint' : '' :
              cell === puzzle.keeperTarget ? 'incoming' : ''}>{!preview && cell === puzzle.keeperTarget ? '⚽' : '·'}</button>)}
        </div>}
        {(id === 'memory' || id === 'sequence') && <div className="drill-pitch">
          {fieldCells.map(cell => {
            const formation = id === 'memory' && (puzzle.mode === 'formation' || puzzle.mode === 'moved')
            const shown = puzzle.mode === 'moved' && time > puzzle.show / 2 ? puzzle.moved : puzzle.spots
            const number = formation ? shown.indexOf(cell) : -1
            const lit = preview && (formation ? number >= 0 : showFlash && currentFlash === cell)
            const chosen = input.indexOf(cell)
            const trail = id === 'memory' && puzzle.mode === 'play' && preview &&
              puzzle.spots.indexOf(cell) >= 0 && puzzle.spots.indexOf(cell) < Math.floor(time / 650)
            return <button key={cell} aria-label={cellName(cell)} className={(lit ? 'lit ' : '') + (chosen >= 0 ? 'picked' : '') + (trail ? ' route-trail' : '')}
              disabled={!interactive || preview || id === 'memory' && puzzle.mode === 'moved'} onClick={() => memoryInput(cell)}>
              {lit ? formation ? number + 1 : '⚽' : chosen >= 0 ? chosen + 1 : '·'}
            </button>
          })}
        </div>}
        {id === 'memory' && puzzle.mode === 'moved' && !preview && <div className="moved-answers">
          {[1, 2, 3].map(number => <button key={number} className="button secondary" disabled={!interactive}
            onClick={() => memoryInput(number - 1)}>Jugador {number}</button>)}
        </div>}
        {id === 'vision' && <div className="drill-pitch vision-pitch">
          {fieldCells.map(cell => {
            const option = puzzle.teammates.includes(cell)
            const rival = puzzle.defenders.includes(cell)
            return <button key={cell} aria-label={option ? 'Pase carril ' + (Math.floor(cell / 4) + 1) : rival ? 'Defensor' : cell === 4 ? 'Tu jugador' : 'Espacio'}
              disabled={!option || !interactive} className={option ? 'teammate' : rival ? 'defender' : ''}
              onClick={() => vision(cell)}>{option ? 'P' + (Math.floor(cell / 4) + 1) : rival ? '✕' : cell === 4 ? '⚽' : '·'}</button>
          })}
        </div>}
        {id === 'precision' && <div className="precision">
          <b>{['Centro al área', 'Remate cruzado', 'Pase largo', 'Centro atrás', 'Pase filtrado'][round]}</b>
          <div className="precision-track"><span style={{ left: (puzzle.goal - puzzle.width) * 100 + '%', width: puzzle.width * 200 + '%' }} />
            <i style={{ left: steady * 100 + '%' }} /></div>
          <button className="button primary" disabled={!interactive} onClick={() => {
            const score = precisionScore(steady, puzzle.goal, puzzle.width)
            publish.current(score, score >= 65 ? '¡Justo en la zona!' : 'La ejecución salió desviada.')
          }}>Soltar</button>
        </div>}
      </div>
      <p className="drill-feedback" role="status">{feedback || (id === 'memory' ? memoryGuides[puzzle.mode] :
        id === 'keeper' ? preview ? 'Esperá al remate real.' : '¡Atajá!' :
          id === 'sequence' ? preview ? 'Mirá el orden de las señales.' : 'Repetí la secuencia.' :
            id === 'vision' ? 'Tu jugador tiene la pelota a la izquierda. Buscá un pase sin defensor en el medio.' :
              'Soltá cuando el indicador pase por la zona verde.')}</p>
    </>}
  </section>
}

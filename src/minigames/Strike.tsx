import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, Crosshair, Goal, Pause, Play, RotateCcw, X } from 'lucide-react'
import { cue } from './feedback'
import type { ArcadeResult } from '../engine/arcadeModel'
import type { Chance } from '../engine/model'
import { duelWinner, evaluateShot, keeperLane, meterValue, rivalKick, showPrecision, zoneLabel, ZONES, type Duel, type ShotKind, type ShotOutcome, type Zone } from './shots'

const emptyDuel = (): Duel => ({ player: [], rival: [] })
const outcomes: Record<ShotOutcome, string> = { goal: '¡Gol!', save: '¡Atajó!', wide: '¡Afuera!', wall: '¡Pegó en la barrera!' }
const outcomeTips: Record<ShotOutcome, string> = {
  goal: 'La pelota terminó en la red.', save: 'Probá apuntar al lado opuesto al arquero.',
  wide: 'Soltá el tiro cuando el indicador esté en verde.',
  wall: 'Probá abrir el ángulo o levantar la pelota.',
}

export function Strike({ kind, chance, onClose, onResolve, backgrounded, onRecord, onShoot }: {
  kind: ShotKind; chance?: Pick<Chance, 'difficulty' | 'minute' | 'shot'>; onClose: () => void; onResolve?: (goal: boolean | 'auto') => void; backgrounded: boolean; onRecord?: (result: ArcadeResult) => void; onShoot?: (result: ShotOutcome) => boolean
}) {
  const [difficulty, setDifficulty] = useState(chance?.difficulty ?? 1)
  const [zone, setZone] = useState<Zone>(ZONES[0])
  const [curve, setCurve] = useState(0)
  const [phase, setPhase] = useState<'aim' | 'charge' | 'result'>(chance?.shot ? 'result' : 'aim')
  const [paused, setPaused] = useState(false)
  const [outcome, setOutcome] = useState<ShotOutcome | null>(chance?.shot ?? null)
  const [duel, setDuel] = useState<Duel>(emptyDuel)
  const [keeper, setKeeper] = useState(1)
  const marker = useRef<HTMLElement>(null)
  const started = useRef(performance.now())
  const elapsed = useRef(0)
  const shotButton = useRef<HTMLButtonElement>(null)
  const notice = useRef<HTMLDivElement>(null)
  const penalty = kind === 'penalty'
  const shootout = penalty && !chance
  const attempt = duel.player.length - Number(phase === 'result' && shootout)
  const lane = keeper
  const winner = duelWinner(duel)
  const title = penalty ? shootout ? 'Tanda de penales' : 'Penal para tu club' : 'Tiro libre'

  useEffect(() => {
    if (backgrounded) setPaused(true)
  }, [backgrounded])
  useEffect(() => {
    if (phase !== 'charge' || paused || backgrounded) return
    let previous = performance.now()
    let handle = 0
    function tick(time: number) {
      elapsed.current += Math.max(0, time - previous)
      previous = time
      if (marker.current) marker.current.style.left = showPrecision(meterValue(elapsed.current)) + '%'
      setKeeper(keeperLane(elapsed.current, difficulty, attempt))
      handle = requestAnimationFrame(tick)
    }
    handle = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(handle)
  }, [phase, paused, backgrounded, difficulty, attempt])
  useEffect(() => { if (phase === 'result') notice.current?.focus() }, [phase])

  function shoot() {
    if (paused || backgrounded || phase === 'result') return
    if (phase === 'aim') {
      elapsed.current = 0
      if (marker.current) marker.current.style.left = '0%'
      setKeeper(keeperLane(0, difficulty, attempt))
      cue('tap')
      setPhase('charge')
      return
    }
    const shot = evaluateShot(kind, zone, meterValue(elapsed.current), keeperLane(elapsed.current, difficulty, attempt), difficulty, curve)
    if (onShoot && !onShoot(shot)) return
    setOutcome(shot)
    cue(shot === 'goal' ? 'goal' : 'miss')
    const nextDuel = { player: [...duel.player, shot === 'goal'], rival: [...duel.rival, rivalKick(attempt, difficulty)] }
    if (shootout) setDuel(nextDuel)
    if (!chance && (!shootout || duelWinner(nextDuel))) {
      const score = shootout ? Math.round(100 * nextDuel.player.filter(Boolean).length / nextDuel.player.length) : shot === 'goal' ? 100 : shot === 'save' ? 55 : 25
      onRecord?.({ score, duration: Math.min(86_400_000, Math.round(performance.now() - started.current)), outcome: shot === 'goal' ? 'success' : 'miss' })
    }
    setPhase('result')
  }

  function reset(all = false) {
    if (all) setDuel(emptyDuel())
    setOutcome(null)
    if (marker.current) marker.current.style.left = '0%'
    if (!shootout || all) started.current = performance.now()
    setPhase('aim')
    requestAnimationFrame(() => shotButton.current?.focus())
  }

  function navigateAim(event: React.KeyboardEvent) {
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const move = arrows[event.key as keyof typeof arrows]
    if (!move || phase === 'result' || paused) return
    if ((event.target as HTMLElement).tagName === 'SELECT') return
    event.preventDefault()
    setZone({ x: Math.min(2, Math.max(0, zone.x + move[0])), y: Math.min(1, Math.max(0, zone.y + move[1])) })
  }

  return <section className="strike" aria-label={title} onKeyDown={navigateAim}>
    <header className="strike-header"><div><div className="eyebrow"><span />{chance ? "MINUTO " + chance.minute + "′" : 'ENTRENAMIENTO'}</div><h2>{title}</h2></div>
      <div className="button-group">
        <button className="icon-button" aria-label={paused ? 'Reanudar' : 'Pausar'} disabled={backgrounded} onClick={() => setPaused(!paused)}>{paused ? <Play size={20} /> : <Pause size={20} />}</button>
        <button className="icon-button" aria-label="Salir del minijuego" onClick={onClose}><X size={21} /></button>
      </div>
    </header>
    {shootout && <div className="duel-board" aria-label="Marcador de la tanda">
      <b>Vos {duel.player.filter(Boolean).length}</b><span>{winner ? 'TANDA TERMINADA' : duel.player.length >= 5 ? 'MUERTE SÚBITA' : 'TIRO ' + Math.min(5, duel.player.length + 1) + ' / 5'}</span><b>{duel.rival.filter(Boolean).length} Rival</b>
    </div>}
    <div className={'shot-scene ' + (outcome ? 'shot-' + outcome : '')}>
      <div className="goal-frame">
        <div className="goal-net" />
        {ZONES.map(target => <button type="button" key={zoneLabel(target)} className="aim-zone" aria-label={zoneLabel(target)}
          disabled={paused || phase === 'result'} aria-pressed={target.x === zone.x && target.y === zone.y}
          onClick={() => setZone(target)}><Crosshair size={20} /></button>)}
        <div className="keeper" style={{ '--keeper-x': outcome === 'save' ? zone.x : lane } as CSSProperties} aria-hidden="true"><i /><b /><span /></div>
      </div>
      {!penalty && <div className="wall" aria-hidden="true"><i /><i /><i /></div>}
      <div className="shot-particles" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <i key={index} style={{ '--spark': index } as CSSProperties} />)}</div>
      <div className="ball" style={{ '--ball-x': zone.x, '--ball-y': zone.y, '--curve': curve } as CSSProperties} aria-hidden="true">⬟</div>
      {paused && <div className="pause-mask">PAUSA</div>}
    </div>
    <div className="shot-controls">
      {phase === 'result' && outcome ? <div className="shot-result" ref={notice} tabIndex={-1} role="status"><strong>{winner ? winner === 'player' ? '¡Ganaste la tanda!' : 'El rival ganó la tanda' : outcomes[outcome]}</strong>
        <p>{winner ? 'Podés volver a intentar desde el primer tiro.' : outcomeTips[outcome]}</p></div> :
        <p>{paused ? 'Reanudá para seguir.' : phase === 'aim' ? 'Elegí una zona. Tocá Cargar y soltá el tiro en la marca verde.' : '¡Soltá en verde! Mirá hacia dónde se mueve el arquero.'}</p>}
      <div className="power-track" aria-hidden="true" style={{ '--optimal': penalty ? '73%' : '83%' } as CSSProperties}>
        <span /><i ref={marker} style={{ left: 0 }} />
      </div>
      {!penalty && <label>Efecto <select disabled={paused || phase === 'result'} value={curve} onChange={e => setCurve(Number(e.target.value))}>
        <option value={-0.7}>Hacia la izquierda</option><option value={0}>Recto</option><option value={0.7}>Hacia la derecha</option></select></label>}
      {!chance && phase === 'aim' && duel.player.length === 0 && <label>Dificultad <select value={difficulty} onChange={e => setDifficulty(Number(e.target.value))}>
        <option value={1}>Barrial</option><option value={3}>Regional</option><option value={5}>Mundial</option></select></label>}
      <div className="button-group shot-buttons">
        {phase !== 'result' ? <button ref={shotButton} className="button primary" disabled={paused} onClick={shoot}><Goal size={19} />{phase === 'aim' ? 'Cargar' : 'Patear'}</button> :
          onResolve ? <button className="button primary" onClick={() => onResolve(outcome === 'goal')}>Confirmar jugada <ArrowRight size={19} /></button> :
            <button className="button primary" onClick={() => reset(!!winner)}><RotateCcw size={18} />{shootout && !winner ? 'Siguiente tiro' : 'Volver a intentar'}</button>}
        {chance && phase !== 'result' && <button className="button secondary" onClick={() => onResolve?.('auto')}>Resolver automáticamente</button>}
      </div>
    </div>
  </section>
}

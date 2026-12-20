import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, Crosshair, Goal, Pause, Play, RotateCcw, X } from 'lucide-react'
import { cue, motionReduced } from './feedback'
import type { ArcadeResult } from '../engine/arcadeModel'
import type { Chance } from '../engine/model'
import { practiceDifficulty, type StrikeDetail } from '../engine/shotDifficulty'
import { duelWinner, evaluateShot, keeperPosition, makeAttempt, meterValue, rivalKick, zoneLabel, ZONES, type Duel, type ShotKind, type ShotOutcome, type Zone } from './shots'

const emptyDuel = (): Duel => ({ player: [], rival: [] })
const outcomes: Record<ShotOutcome, string> = {
  goal: '¡Gol!', save: '¡Atajó!', wide: '¡Afuera!', wall: '¡Pegó en la barrera!', woodwork: '¡Pegó en el palo!',
}
const tips: Record<ShotOutcome, string> = {
  goal: 'La pelota terminó en la red.', save: 'Probá apuntar lejos de donde se para el arquero.',
  wide: 'Soltá el tiro más cerca del centro de la zona verde.',
  wall: 'Probá cambiar el efecto o apuntar por arriba de la barrera.',
  woodwork: 'Buen intento. Apuntá un poco más adentro la próxima vez.',
}
const qualityName = { perfect: 'Remate perfecto', good: 'Buen remate', loose: 'Remate impreciso', miss: 'Remate fallido' }
const freshSeed = () => Math.floor(Math.random() * 0x100000000)

export function Strike({ kind, chance, onClose, onResolve, backgrounded, onRecord, onShoot }: {
  kind: ShotKind; chance?: Pick<Chance, 'difficulty' | 'minute' | 'shot' | 'setup' | 'strike'>; onClose: () => void
  onResolve?: (goal: boolean | 'auto') => void; backgrounded: boolean; onRecord?: (result: ArcadeResult) => void
  onShoot?: (result: StrikeDetail) => boolean
}) {
  const [difficulty, setDifficulty] = useState(chance?.difficulty ?? 2)
  const [zone, setZone] = useState<Zone>(ZONES[0])
  const [curve, setCurve] = useState(0)
  const [phase, setPhase] = useState<'aim' | 'charge' | 'result'>(chance?.shot ? 'result' : 'aim')
  const [paused, setPaused] = useState(false)
  const [outcome, setOutcome] = useState<ShotOutcome | null>(chance?.shot ?? null)
  const initialDetail = useRef(chance?.strike)
  const [detail, setDetail] = useState(chance?.strike)
  const [duel, setDuel] = useState<Duel>(emptyDuel)
  const [attempt, setAttempt] = useState(() => makeAttempt(chance?.setup ?? practiceDifficulty(freshSeed(), difficulty), 0))
  const attemptNumber = useRef(0)
  const started = useRef(performance.now())
  const elapsed = useRef(0)
  const frameAt = useRef<number | null>(null)
  const shotButton = useRef<HTMLButtonElement>(null)
  const notice = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLElement>(null)
  const keeper = useRef<HTMLDivElement>(null)
  const penalty = kind === 'penalty'
  const shootout = penalty && !chance
  const winner = duelWinner(duel)
  const title = penalty ? shootout ? 'Tanda de penales' : 'Penal para tu club' : 'Tiro libre'

  useEffect(() => {
    if (backgrounded) setPaused(true)
  }, [backgrounded])
  useEffect(() => {
    if (phase !== 'charge' || paused || backgrounded) return
    frameAt.current = performance.now()
    let handle = 0
    function tick(time: number) {
      elapsed.current += Math.max(0, time - (frameAt.current ?? time))
      frameAt.current = time
      if (marker.current) marker.current.style.left = meterValue(attempt, elapsed.current) * 100 + '%'
      if (keeper.current) keeper.current.style.left = keeperPosition(attempt, elapsed.current) * 100 + '%'
      handle = requestAnimationFrame(tick)
    }
    handle = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(handle); frameAt.current = null }
  }, [phase, paused, backgrounded, attempt])
  useEffect(() => {
    if (phase !== 'result') return
    notice.current?.focus({ preventScroll: true })
    // Already saved on entry: show the finish without replaying the sound after reload.
    if (!detail || detail === initialDetail.current) return
    const reduced = motionReduced()
    const kick = window.setTimeout(() => cue('kick'), reduced ? 0 : 165)
    const impact = window.setTimeout(() => {
      cue(detail.outcome === 'woodwork' ? 'wood' : 'contact')
      if (detail.outcome === 'goal') cue('goal')
      else if (detail.outcome !== 'woodwork') cue('miss')
    }, reduced ? 0 : detail.outcome === 'woodwork' || detail.outcome === 'wall' ? 560 : 590)
    return () => { window.clearTimeout(kick); window.clearTimeout(impact) }
  }, [phase, detail])

  function shoot() {
    if (paused || backgrounded || phase === 'result') return
    if (phase === 'aim') {
      elapsed.current = 0
      cue('tap')
      setPhase('charge')
      return
    }
    // Sample the same frame the player saw. This also avoids charging for event-dispatch latency.
    const shot = evaluateShot(kind, zone, meterValue(attempt, elapsed.current), keeperPosition(attempt, elapsed.current), attempt, curve)
    if (onShoot && !onShoot(shot)) return
    setOutcome(shot.outcome)
    setDetail(shot)
    const nextDuel = { player: [...duel.player, shot.outcome === 'goal'], rival: [...duel.rival, rivalKick(attempt)] }
    if (shootout) setDuel(nextDuel)
    if (!chance && (!shootout || duelWinner(nextDuel))) {
      const score = shootout ? Math.round(100 * nextDuel.player.filter(Boolean).length / nextDuel.player.length) :
        { perfect: 100, good: 82, loose: 48, miss: 16 }[shot.quality]
      onRecord?.({ score, duration: Math.min(86_400_000, Math.round(performance.now() - started.current)),
        outcome: (shootout ? duelWinner(nextDuel) === 'player' : shot.outcome === 'goal') ? 'success' : 'miss' })
    }
    cue('tap')
    if (attempt.setup.pressure >= .68) cue('crowd')
    setPhase('result')
  }

  function prepareAttempt(setup = attempt.setup) {
    attemptNumber.current++
    const next = makeAttempt(setup, attemptNumber.current, attempt.center)
    elapsed.current = 0
    if (marker.current) marker.current.style.left = next.initial * 100 + '%'
    if (keeper.current) keeper.current.style.left = keeperPosition(next, 0) * 100 + '%'
    setAttempt(next)
  }

  function reset(all = false) {
    if (all) setDuel(emptyDuel())
    setOutcome(null)
    setDetail(undefined)
    prepareAttempt()
    if (!shootout || all) started.current = performance.now()
    setPhase('aim')
    requestAnimationFrame(() => shotButton.current?.focus())
  }

  function navigateAim(event: React.KeyboardEvent) {
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const move = arrows[event.key as keyof typeof arrows]
    if (!move || phase === 'result' || paused || (event.target as HTMLElement).tagName === 'SELECT') return
    event.preventDefault()
    setZone({ x: Math.min(2, Math.max(0, zone.x + move[0])), y: Math.min(1, Math.max(0, zone.y + move[1])) })
  }

  const targetX = detail?.x ?? (outcome === 'wall' ? .5 : [.14, .50, .86][zone.x])
  const targetY = detail?.y ?? (outcome === 'wide' ? -.15 : zone.y === 0 ? .16 : .73)
  const finalX = 11.5 + targetX * 77
  const finalY = outcome === 'wall' ? '65%' : 'calc(14px + ' + targetY * 59 + '%)'
  const style = {
    '--target-x': finalX + '%', '--target-y': finalY, '--flight-x': (50 + (finalX - 50) * .50 - (detail?.bend ?? 0) * 77) + '%',
    '--dive-direction': (detail?.keeperX ?? .5) > .50 ? '1' : '-1',
    '--aim-lane': (zone.x - 1) * 8 + 'px',
    '--rise': 'calc(' + Math.min(0, (targetY - .70) * .58) + ' * clamp(185px, 36vh, 330px))',
    '--rebound-x': (outcome === 'wall' ? 48 : targetX < .5 ? finalX + 8 : finalX - 8) + '%',
  } as CSSProperties
  const outcomeText = detail?.contact === 'bar' ? '¡Pegó en el travesaño!' : outcome ? outcomes[outcome] : ''
  const impact = outcome === 'save' ? (detail?.x ?? targetX) : detail?.keeperX

  return <section className="strike" aria-label={title} onKeyDown={navigateAim}>
    <header className="strike-header"><div><div className="eyebrow"><span />{chance ? 'MINUTO ' + chance.minute + '′' : 'ENTRENAMIENTO'}</div><h2>{title}</h2></div>
      <div className="button-group">
        <button className="icon-button" aria-label={paused ? 'Reanudar' : 'Pausar'} disabled={backgrounded || phase === 'result'} onClick={() => setPaused(!paused)}>{paused ? <Play size={20} /> : <Pause size={20} />}</button>
        <button className="icon-button" aria-label="Salir del minijuego" onClick={onClose}><X size={21} /></button>
      </div>
    </header>
    {shootout && <div className="duel-board" aria-label="Marcador de la tanda">
      <b>Vos {duel.player.filter(Boolean).length}</b><span>{winner ? 'TANDA TERMINADA' : duel.player.length >= 5 ? 'MUERTE SÚBITA' : 'TIRO ' + Math.min(5, duel.player.length + 1) + ' / 5'}</span><b>{duel.rival.filter(Boolean).length} Rival</b>
    </div>}
    <div className={'shot-scene ' + (outcome ? 'shot-' + outcome : '')} style={style} data-outcome={outcome ?? undefined}>
      <div className="goal-frame">
        <div className="goal-net" />
        {ZONES.map(target => <button type="button" key={zoneLabel(target)} className="aim-zone" aria-label={zoneLabel(target)}
          disabled={paused || phase === 'result'} aria-pressed={target.x === zone.x && target.y === zone.y}
          onClick={() => setZone(target)}><Crosshair size={20} /></button>)}
        <div className="keeper" ref={keeper} style={{ left: (impact ?? keeperPosition(attempt, 0)) * 100 + '%' }} aria-hidden="true"><i /><b /><span /></div>
      </div>
      {!penalty && <div className="wall" aria-hidden="true"><i /><i /><i /></div>}
      <div className="shot-particles" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <i key={index} style={{ '--spark': index } as CSSProperties} />)}</div>
      <svg viewBox="0 0 44 76" className="shooter" aria-hidden="true">
        <circle cx="23" cy="12" r="8" fill="#c88c62" /><path d="m13 24 17-2 7 22-24 2z" fill="var(--club-primary, #bef455)" />
        <path d="m15 27-8 13m23-14 10 12" stroke="#c88c62" strokeWidth="5" strokeLinecap="round"/>
        <path d="m18 44-5 14-1 11m15-25 5 11 6 12" stroke="#19392b" strokeWidth="7" strokeLinecap="round"/>
        <path d="m9 69 7 1m20-2 7 2" stroke="#eef5e9" strokeWidth="4" strokeLinecap="round"/>
      </svg>
      <div className="ball" aria-hidden="true" />
      <div className="contact-flash" aria-hidden="true" />
      {paused && <div className="pause-mask">PAUSA</div>}
    </div>
    <div className="shot-controls">
      <div className="shot-pressure"><span className="tag">{attempt.setup.label} · Presión {attempt.setup.pressure >= .75 ? 'máxima' : attempt.setup.pressure >= .48 ? 'alta' : attempt.setup.pressure >= .25 ? 'moderada' : 'baja'}</span>
        {attempt.setup.taker && <span>{attempt.setup.taker}</span>}</div>
      {phase === 'result' && outcome ? <div className="shot-result" ref={notice} tabIndex={-1} role="status">
        <strong>{winner ? winner === 'player' ? '¡Ganaste la tanda!' : 'El rival ganó la tanda' : outcomeText}</strong>
        <p>{detail && <b>{qualityName[detail.quality]}. </b>}{tips[outcome]}</p></div> :
        <p>{paused ? 'Reanudá para seguir.' : phase === 'aim' ? 'Apuntá al arco y tocá Cargar. El centro verde da la mejor precisión.' :
          'Tocá Patear en verde. Un toque en amarillo todavía puede encontrar el arco.'}</p>}
      <div className="power-track varied-meter" aria-hidden="true" data-target={attempt.center}
        style={{ '--green-start': attempt.left * 100 + '%', '--green-size': attempt.setup.green * 100 + '%',
          '--yellow-start': (attempt.left - attempt.setup.yellow) * 100 + '%', '--yellow-size': (attempt.setup.green + 2 * attempt.setup.yellow) * 100 + '%' } as CSSProperties}>
        <span className="shot-yellow" /><span className="shot-green" /><i ref={marker} style={{ left: (detail?.position ?? attempt.initial) * 100 + '%' }} />
      </div>
      {!penalty && <label>Efecto <select disabled={paused || phase === 'result'} value={curve} onChange={e => setCurve(Number(e.target.value))}>
        <option value={-0.7}>Hacia la izquierda</option><option value={0}>Recto</option><option value={0.7}>Hacia la derecha</option></select></label>}
      {!chance && phase === 'aim' && duel.player.length === 0 && <label>Dificultad <select value={difficulty} onChange={e => {
        const level = Number(e.target.value)
        setDifficulty(level)
        prepareAttempt(practiceDifficulty(freshSeed(), level))
      }}><option value={1}>Barrial</option><option value={2}>Regional</option><option value={4}>Continental</option><option value={5}>Mundial</option></select></label>}
      <div className="button-group shot-buttons">
        {phase !== 'result' ? <button ref={shotButton} className="button primary" disabled={paused || backgrounded} onClick={shoot}><Goal size={19} />{phase === 'aim' ? 'Cargar' : 'Patear'}</button> :
          onResolve ? <button className="button primary" onClick={() => onResolve(outcome === 'goal')}>Confirmar jugada <ArrowRight size={19} /></button> :
            <button className="button primary" onClick={() => reset(!!winner)}><RotateCcw size={18} />{shootout && !winner ? 'Siguiente tiro' : 'Volver a intentar'}</button>}
        {chance && phase !== 'result' && <button className="button secondary" onClick={() => onResolve?.('auto')}>Resolver automáticamente</button>}
      </div>
    </div>
  </section>
}

import { gameplayOf } from '../engine/gameplay'
import { careerShot } from '../engine/careerShot'
import { trucoDuration } from './GameplaySettings'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { App as NativeApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { ArrowLeft, ArrowRight, ArrowRightLeft, Check, CircleDollarSign, Gamepad2, House, Shirt, Shield, Trophy, Upload, X } from 'lucide-react'
import { TIERS } from '../data/league'
import { decideEvent, legacyTrucoAction, playRound, resolveChance, saveChanceShot, startLegacyTruco } from '../engine/game'
import { changeSession, dismissOffer, drillScore, finishSession, isDrill, offers, replayTruco, savePracticeRecord, startSession } from '../engine/arcade'
import type { ArcadeId, ArcadeResult, Offer, Session } from '../engine/arcadeModel'
import { cue, applyVisualSettings } from '../minigames/feedback'
import { DrillArena } from '../minigames/DrillArena'
import { TrucoTable } from '../minigames/truco/TrucoTable'
import { ArcadeHub, InviteCard, type PracticeConfig } from './Arcade'
import { answerDateEvent, dateDrillAttempt, dateTrucoAction, finishPreparation, lockMomentShot, openDateDrill, practiceLimit, resolveMoment } from '../engine/journey'
import { DateDesk } from './DateDesk'
import { USER, type Game } from '../engine/model'
import { decodeSave, encodeSave, persist, restore, SAVE_LIMIT } from '../engine/save'
import { Strike } from '../minigames/Strike'
import type { ShotKind } from '../minigames/shots'
import { Club, Welcome } from './Club'
import { Market, Roster } from './Roster'
import { Competition, Home, MatchTeams } from './Season'
import { Brand, Crest, money, Section } from './shared'

const pages = [
  { id: 'home', label: 'Inicio', icon: House }, { id: 'roster', label: 'Plantel', icon: Shirt },
  { id: 'market', label: 'Mercado', icon: ArrowRightLeft }, { id: 'competition', label: 'Competición', icon: Trophy },
  { id: 'club', label: 'Club', icon: Shield }, { id: 'games', label: 'Minijuegos', icon: Gamepad2 },
] as const
type Page = typeof pages[number]['id']
type Overlay = 'legacy-truco' | 'date' | 'date-drill' | 'date-shot' | 'arcade' | 'abandon' | 'match' | 'summary' | ShotKind | null

function initial() {
  try {
    return { game: restore(localStorage), warning: '' }
  } catch {
    return { game: null, warning: 'No pudimos recuperar el guardado local. Podés importar una copia para continuar.' }
  }
}

export function App() {
  const [loaded] = useState(initial)
  const [game, setGame] = useState(loaded.game)
  const latest = useRef(game)
  const [celebration, setCelebration] = useState<Game['history'][number]>()
  const [page, setPage] = useState<Page>('home')
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [practicing, setPracticing] = useState(false)
  const [notice, setNotice] = useState(loaded.warning)
  const [problem, setProblem] = useState(!!loaded.warning)
  const [backgrounded, setBackgrounded] = useState(document.hidden)
  const [importing, setImporting] = useState<Game | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const overlayView = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLElement>(null)

  function message(text: string, error = false) {
    setNotice(text)
    setProblem(error)
  }

  function commit(next: Game) {
    try {
      persist(localStorage, next)
    } catch {
      message('No pudimos guardar. Liberá espacio en este dispositivo e intentá de nuevo.', true)
      return false
    }
    latest.current = next
    setGame(next)
    return true
  }

  function update(mutation: (current: Game) => Game, success?: string) {
    if (!latest.current) return false
    try {
      const previous = latest.current
      const next = mutation(previous)
      if (!commit(next)) return false
      if (next.history.length > previous.history.length) {
        const result = next.history.at(-1)
        if (result?.trophy || result?.promoted || result?.relegated) {
          setCelebration(result)
          cue(result.relegated ? 'miss' : 'reward')
        }
      }
      if (success) message(success)
      return true
    } catch (error) {
      message(error instanceof Error ? error.message : 'No se pudo completar la acción.', true)
      return false
    }
  }

  function navigate(next: Page) {
    setPage(next)
    setOverlay(null)
    content.current?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  }

  const back = useRef(() => {})
  back.current = () => {
    const dialog = document.querySelector('dialog[open]')
    if (dialog) dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
    else if (importing) setImporting(null)
    else if (overlay) setOverlay(null)
    else if (page !== 'home') navigate('home')
    else if (Capacitor.isNativePlatform()) void NativeApp.minimizeApp()
  }

  useEffect(() => {
    applyVisualSettings()
    const visibility = () => setBackgrounded(document.hidden)
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) back.current()
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('keydown', keyboard)
    const nativeBack = Capacitor.isNativePlatform() ? NativeApp.addListener('backButton', () => back.current()) : undefined
    const appState = Capacitor.isNativePlatform() ? NativeApp.addListener('appStateChange', ({ isActive }) => setBackgrounded(!isActive)) : undefined
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('keydown', keyboard)
      void nativeBack?.then(handle => handle.remove())
      void appState?.then(handle => handle.remove())
    }
  }, [])

  useEffect(() => {
    if (!overlay && !importing) return
    const previous = document.activeElement
    overlayView.current?.focus()
    return () => { if (previous instanceof HTMLElement) previous.focus() }
  }, [overlay, importing])

  useEffect(() => {
    if (!notice || problem) return
    const timer = window.setTimeout(() => setNotice(''), 5000)
    return () => window.clearTimeout(timer)
  }, [notice, problem])

  function startRound() {
    setNotice('')
    setPracticing(false)
    if (latest.current?.journey) {
      setOverlay('date')
      return
    }
    if (latest.current?.pending) {
      setOverlay('match')
      return
    }
    if (update(playRound)) setOverlay(latest.current?.pending ? 'match' : 'summary')
  }

  function resolve(goal: boolean | 'auto') {
    if (update(g => resolveChance(g, goal))) setOverlay('summary')
  }

  function begin(id: ArcadeId, config?: PracticeConfig & { key?: string }) {
    cue('tap')
    if (id === 'penalty' || id === 'freeKick') {
      setPracticing(true)
      setOverlay(id)
      return
    }
    if (update(g => startSession(g, id, Math.random() * 0x100000000, Date.now(), config))) setOverlay('arcade')
  }

  const accept = (offer: Offer) => begin(offer.id, { key: offer.key })

  function conclude(session: Session, result: ArcadeResult, automatic = false) {
    if (!latest.current?.arcade?.active) return
    if (update(g => finishSession(g, session, result, automatic ? {} : undefined))) {
      setOverlay(null)
      if (result.outcome !== 'skip') cue(result.outcome === 'success' ? 'reward' : 'miss')
      message(automatic ? 'Desafío resuelto. Revisá las condiciones del club.' : result.outcome === 'skip' ? 'Sesión cerrada.' : result.outcome === 'success' ?
        session.offer ? '¡Desafío superado! Se aplicó la recompensa.' : '¡Práctica completada!' :
        'Partida terminada. Podés volver a practicar.')
    }
  }

  function openLegacyTruco() {
    if (update(g => startLegacyTruco(g, Date.now()))) setOverlay('legacy-truco')
  }

  function concludeDateTruco(mode: 'auto' | 'played') {
    if (update(g => g.journey?.state === 'EVENT' ? answerDateEvent(g, true, mode) :
      g.journey?.state === 'CHALLENGE' ? finishPreparation(g, mode, Date.now()) : resolveMoment(g, mode, Date.now()))) setOverlay('date')
  }

  function concludeLegacyTruco(mode: 'auto' | 'played') {
    const match = Boolean(latest.current?.pending)
    if (update(g => match ? resolveChance(g, mode === 'auto' ? 'auto' : false) : decideEvent(g, true, mode))) {
      setOverlay(match ? 'summary' : null)
    }
  }

  async function exportGame() {
    if (!latest.current) return
    try {
      const snapshot = encodeSave(latest.current)
      if (Capacitor.isNativePlatform()) {
        const { uri } = await Filesystem.writeFile({ path: 'potrero-partida.json', data: snapshot, directory: Directory.Cache, encoding: Encoding.UTF8 })
        await Share.share({ title: 'Partida de De Potrero a Gloria', files: [uri], dialogTitle: 'Guardar o compartir copia' })
      } else {
        const url = URL.createObjectURL(new Blob([snapshot], { type: 'application/json' }))
        const link = document.createElement('a')
        link.href = url
        link.download = 'potrero-partida.json'
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    } catch {
      message('No se pudo exportar la partida.', true)
    }
  }

  async function importFile(selected?: File) {
    if (!selected) return
    if (file.current) file.current.value = ''
    try {
      if (selected.size > SAVE_LIMIT) throw new Error('El archivo de partida es demasiado grande.')
      const imported = decodeSave(await selected.text())
      if (latest.current) setImporting(imported)
      else if (commit(imported)) message('Partida recuperada.')
    } catch (error) {
      message(error instanceof Error ? error.message : 'No se pudo leer la copia.', true)
    }
  }

  const importControl = <button className="button secondary" onClick={() => file.current?.click()}><Upload size={18} /> Importar partida</button>
  const displayedMatch = game && (overlay === 'match' ? game.pending?.game : game.results.at(-1))?.find(f => f.home === USER || f.away === USER)
  const available = game ? offers(game) : []
  const session = game?.arcade?.active
  const journey = game?.journey
  const dateSession = journey?.state === 'CHALLENGE' || journey?.state === 'KEY_MOMENT' || journey?.state === 'EVENT' ? journey.session : undefined
  const dateMoment = journey?.state === 'KEY_MOMENT' ? journey.moment : undefined
  const invite = <InviteCard offers={available} active={session} careerPoints={game ? gameplayOf(game).careerPoints : 6} onAccept={accept}
    onSkip={offer => update(g => dismissOffer(g, offer.key))} onResume={() => setOverlay('arcade')} />
  const [isStrike, isMatch] = [overlay === 'penalty' || overlay === 'freeKick', overlay === 'match' || overlay === 'summary']

  return <>
    {game ? <div className="app-shell" inert={!!overlay || !!importing} style={{ '--club-primary': game.profile.primary, '--club-secondary': game.profile.secondary } as CSSProperties}>
      <aside className="sidebar"><Brand />
        <div className="sidebar-club"><Crest {...game.profile} /><div><strong>{game.profile.name}</strong><small>{TIERS[game.tier]}</small></div></div>
        <nav aria-label="Navegación principal">
          {pages.map(({ id, label, icon: Icon }) => <button key={id} aria-current={id === page ? 'page' : undefined} onClick={() => navigate(id)}>
            <Icon size={21} /><span>{label}</span></button>)}
        </nav>
        <div className="sidebar-save"><span /> Partida local</div>
      </aside>
      <div className="main-area">
        <header className="topbar"><Brand /><div className="top-title">MODO CARRERA <span>/</span> {pages.find(p => p.id === page)?.label}</div>
          <div className="budget" title="Presupuesto"><CircleDollarSign size={19} /><strong>$ {money(game.funds)}</strong></div>
        </header>
        <main key={page} className="content career-page" ref={content}>
          {celebration && <section className={'club-celebration ' + (celebration.trophy ? 'title-celebration' : celebration.relegated ? 'relegation-celebration' : 'promotion-celebration')} role="status">
            <Trophy size={27} /><div><h2>{celebration.trophy ? '¡Campeones!' : celebration.relegated ? 'Te toca volver a subir' : '¡Ascendiste!'}</h2>
              <p>{TIERS[celebration.tier]} · {celebration.points} pts{celebration.trophy && celebration.promoted ? ' · Ascenso conseguido' : ''}</p></div>
            <button className="icon-button" aria-label="Cerrar celebración" onClick={() => setCelebration(undefined)}><X size={19} /></button>
          </section>}
          {page === 'home' && <Home challenges={invite} onTruco={openLegacyTruco} game={game} update={update} onPlay={startRound} onLeague={() => navigate('competition')} onPractice={kind => { setPracticing(true); setOverlay(kind) }} />}
          {page === 'roster' && <Roster game={game} update={update} />}
          {page === 'market' && <Market game={game} update={update} notice={message} offer={available.find(offer => offer.reward === 'transfer')} onOffer={accept} />}
          {page === 'competition' && <Competition game={game} update={update} onTruco={openLegacyTruco} onPlay={startRound} />}
          {page === 'club' && <><Club game={game} update={update} onExport={exportGame} importControl={importControl} />{invite}</>}
          {page === 'games' && <>{invite}<ArcadeHub game={game} update={update} onStart={begin} onAbandon={() => setOverlay('abandon')} /></>}
        </main>
      </div>
    </div> : <Welcome onCreate={g => { if (commit(g)) message('¡Tu club ya está en la liga!') }} importControl={importControl} />}
    <input type="file" ref={file} accept="application/json,.json" hidden onChange={e => void importFile(e.target.files?.[0])} />
    {notice && <div className={'toast ' + (problem ? 'toast-error' : '')} role={problem ? 'alert' : 'status'}>
      {!problem && <Check size={20} />}<span>{notice}</span><button className="icon-button" aria-label="Cerrar aviso" onClick={() => setNotice('')}><X size={18} /></button>
    </div>}
    {game && overlay && <div className="overlay">
      <div className="overlay-body" ref={overlayView} tabIndex={-1} role="dialog" aria-modal="true" aria-label={isStrike || overlay === 'arcade' || overlay === 'abandon' || overlay === 'date-drill' || overlay === 'date-shot' || overlay === 'legacy-truco' ? 'Minijuego' : 'Partido'}>
        {overlay === 'date' && journey && <DateDesk game={game} update={update} onClose={() => setOverlay(null)}
          onRoster={() => navigate('roster')} onShot={() => setOverlay('date-shot')} onDrill={() => {
            if (update(g => openDateDrill(g, Date.now()))) setOverlay('date-drill')
          }} />}
        {overlay === 'date-drill' && dateSession?.id === 'truco' && <TrucoTable session={dateSession} backgrounded={backgrounded}
          onAction={action => update(g => dateTrucoAction(g, dateSession, action))} onExit={() => setOverlay('date')}
          onFinish={() => concludeDateTruco('played')} onAuto={() => concludeDateTruco('auto')} />}
        {overlay === 'legacy-truco' && game.legacyTruco && <TrucoTable session={game.legacyTruco} backgrounded={backgrounded}
          onAction={action => update(g => legacyTrucoAction(g, game.legacyTruco!, action))}
          onExit={() => setOverlay(game.pending ? 'match' : null)}
          onFinish={() => concludeLegacyTruco('played')} onAuto={() => concludeLegacyTruco('auto')} />}
        {overlay === 'date-drill' && dateSession && isDrill(dateSession.id) && <DrillArena
          id={dateSession.id} session={dateSession} backgrounded={backgrounded} limit={practiceLimit(game)} onExit={() => setOverlay('date')}
          onAttempt={(score, reaction) => update(g => dateDrillAttempt(g, dateSession, score, reaction))}
          onFinish={() => {
            const action = journey?.state === 'CHALLENGE' ? finishPreparation : resolveMoment
            if (update(g => action(g, 'played', Date.now()))) setOverlay('date')
          }} />}
        {overlay === 'date-shot' && journey?.state === 'KEY_MOMENT' && dateMoment && !dateMoment.trucoTarget &&
          dateMoment.kind !== 'keeper' && <Strike kind={dateMoment.kind}
          chance={{ ...dateMoment, setup: dateMoment.setup ?? careerShot(game, dateMoment.kind, journey.partial, dateMoment.minute, game.seed) }}
          backgrounded={backgrounded} onClose={() => setOverlay('date')}
          onShoot={shot => update(g => lockMomentShot(g, shot.outcome, shot))}
          onResolve={result => { if (update(g => resolveMoment(g, result === 'auto' ? 'auto' : 'played', Date.now()))) setOverlay('date') }} />}
        {overlay === 'arcade' && session?.id === 'truco' && <TrucoTable session={session} backgrounded={backgrounded}
          onAction={action => update(g => changeSession(g, session, { action }))} onExit={() => setOverlay(null)}
          onAuto={session.offer ? () => conclude(session, { score: 0, duration: 0, outcome: 'miss' }, true) : undefined}
          onFinish={() => conclude(session, {
            score: 0, duration: Math.max(0, Math.min(86_400_000, Date.now() - session.started)), outcome: replayTruco(session).winner === 0 ? 'success' : 'miss',
          })} />}
        {overlay === 'arcade' && session && isDrill(session.id) && <DrillArena id={session.id} session={session} backgrounded={backgrounded}
          onAttempt={(score, reaction) => update(g => changeSession(g, session, { score, reaction }))} onExit={() => setOverlay(null)}
          onFinish={() => conclude(session, { score: drillScore(session.rounds),
            duration: Math.max(0, Math.min(86_400_000, Date.now() - session.started)),
            outcome: drillScore(session.rounds) >= 65 ? 'success' : 'miss' })} />}
        {overlay === 'abandon' && session && <Section title="Abandonar minijuego"><div className="event-card">
          <p>El progreso de esta sesión se pierde. Si era un desafío, podés seguir la carrera en las condiciones habituales.</p>
          <div className="button-group"><button className="button secondary" onClick={() => setOverlay(null)}>Volver</button>
            <button className="button primary" onClick={() => conclude(session, { score: 0, duration: 0, outcome: 'skip' })}>Abandonar</button></div>
        </div></Section>}
        {(overlay === 'penalty' || overlay === 'freeKick') && <Strike key={overlay} kind={overlay} chance={practicing || !game.pending ? undefined : { ...game.pending, setup: game.pending.setup ?? careerShot(game, overlay, game.pending.game.find(match => match.home === USER || match.away === USER)!, game.pending.minute, game.seed) }} onResolve={!practicing && game.pending ? resolve : undefined}
          onClose={() => setOverlay(!practicing && game.pending ? 'match' : null)} backgrounded={backgrounded} onRecord={result => update(g => savePracticeRecord(g, overlay, result))}
          onShoot={!practicing && game.pending ? shot => update(g => saveChanceShot(g, shot.outcome, shot)) : undefined} />}
        {isMatch && displayedMatch && <Section title={overlay === 'match' ? 'Ocasión decisiva' : 'Final del partido'} icon={<Trophy size={22} />}
          action={<button className="icon-button" aria-label="Cerrar partido" onClick={() => setOverlay(null)}><X size={21} /></button>}>
          <MatchTeams game={game} fixture={displayedMatch} score={displayedMatch} />
          <div className="event-card">
            {game.pending && overlay === 'match' ? <>
              <p>Minuto {game.pending.minute}′ · {game.pending.kind === 'penalty' ? 'Penal' : 'Tiro libre'} para {game.profile.name}.</p>
              {game.pending.trucoTarget && <p>Truco · {trucoDuration(game.pending.trucoTarget)}.</p>}
              <div className="button-group">
                <button className="button primary" onClick={game.pending.trucoTarget ? openLegacyTruco : () => setOverlay(game.pending!.kind)}>
                  {game.pending.shot ? 'Ver resultado del tiro' : game.legacyTruco ? 'Continuar truco' : 'Jugar la ocasión'} <ArrowRight size={19} /></button>
                {!game.pending.shot && <button className="button secondary" onClick={() => resolve('auto')}>Resolver automáticamente</button>}
              </div>
            </> : <>
              <p>Fecha {game.round} completa. Ya se actualizaron los cuatro resultados y la tabla.</p>
              <button autoFocus className="button primary" onClick={() => setOverlay(null)}><ArrowLeft size={19} /> Seguir</button>
            </>}
          </div>
        </Section>}
      </div>
    </div>}
    {importing && <div className="overlay"><div className="overlay-body" ref={overlayView} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Importar partida">
      <Section title="Recuperar una partida"><div className="event-card">
        <p>El archivo es de <strong>{importing.profile.name}</strong>, temporada {importing.season}. Importarlo reemplaza el guardado actual.</p>
        <div className="button-group"><button className="button secondary" onClick={() => setImporting(null)}>Cancelar</button>
          <button className="button primary" onClick={() => { if (commit(importing)) { setImporting(null); navigate('home'); message('Partida recuperada.') } }}>Reemplazar partida</button></div>
      </div></Section>
    </div></div>}
  </>
}

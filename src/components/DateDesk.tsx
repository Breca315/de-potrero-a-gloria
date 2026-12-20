import { trucoDuration } from './GameplaySettings'
import { ArrowRight, CalendarDays, Crosshair, Dumbbell, FastForward, Shield, X } from 'lucide-react'
import { GAMES } from '../data/arcade'
import { EVENTS, featuredTransfer } from '../engine/dateEvents'
import { ownScore } from '../engine/competition'
import { roundPayroll, setTactics } from '../engine/game'
import { answerDateEvent, fastDate, finalizeDate, finishPreparation, matchPreview, nextDate, prepareDate, resolveMoment, simulateDate } from '../engine/journey'
import { USER, type Game } from '../engine/model'
import { SHAPES, STYLES } from '../data/league'
import { table } from '../engine/simulation'
import type { Update } from './Club'
import { MatchTeams } from './Season'
import { Form, money, Section } from './shared'

export const dateLabels = {
  PRE_MATCH: 'Previa del encuentro', EVENT: 'Decisión del club', CHALLENGE: 'Preparación en cancha',
  MATCH: 'Todo listo', KEY_MOMENT: 'Ocasión decisiva', POST_MATCH: 'Final del partido', COMPLETED: 'Fecha completa',
}
const rhythm = ['PRE_MATCH', 'EVENT', 'CHALLENGE', 'MATCH', 'KEY_MOMENT', 'POST_MATCH', 'COMPLETED']
const descriptions = {
  goal: 'Convertiste la ocasión decisiva.', miss: 'La ocasión quedó sin gol.',
  save: 'Tu arquero evitó un gol rival.', conceded: 'El rival convirtió su ocasión.',
}

export function DateDesk({ game, update, onClose, onRoster, onDrill, onShot }: {
  game: Game; update: Update; onClose: () => void; onRoster: () => void; onDrill: () => void; onShot: () => void
}) {
  const stage = game.journey!
  const complete = stage.state === 'COMPLETED'
  const date = complete ? game.round : game.round + 1
  const preview = matchPreview(game)
  const score = stage.state === 'KEY_MOMENT' ? stage.partial :
    stage.state === 'POST_MATCH' ? stage.results.find(r => r.home === USER || r.away === USER) :
      complete ? game.results.at(-1)?.find(r => r.home === USER || r.away === USER) : undefined
  const event = stage.state === 'EVENT' ? EVENTS[stage.event] : undefined
  const cash = complete ? game.ledger.filter(entry => entry.season === game.season &&
    (entry.label === 'Sueldos · fecha ' + date || entry.label === 'Sueldos parciales · fecha ' + date ||
      entry.label === 'Aporte de liga · fecha ' + date || entry.label === 'Recaudación · fecha ' + date)) : []
  return <div className="date-desk">
    <Section title={dateLabels[stage.state]} icon={<CalendarDays size={20} />}
      action={<button className="icon-button" aria-label="Cerrar jornada" onClick={onClose}><X size={19} /></button>}>
      <div className="date-progress" aria-label={'Fecha ' + date + ' de ' + game.schedule.length + ' · ' + dateLabels[stage.state]}>
        <span className="eyebrow">Fecha {date} de {game.schedule.length}</span>
        <div aria-hidden="true">{rhythm.map((step, index) => <i key={step} className={index <= rhythm.indexOf(stage.state) ? 'is-filled' : ''} />)}</div>
      </div>
      {(score || preview) && <MatchTeams game={game} fixture={score ?? preview!.fixture} score={score} />}
      <div className="date-content">
        {stage.state === 'PRE_MATCH' && preview && <>
          <div className="scout-head"><b>Informe del rival</b><span className="tag">Importancia {preview.importance.toLowerCase()}</span></div>
          <details className="scout-details" open><summary>Forma y estilo de juego</summary>
            <div className="scout-grid">
              <div><span>Posición del rival</span><b>{game.round ? '#' + preview.position : 'Sin jugar'}</b></div>
              <div><span>Forma reciente</span><Form form={preview.form} /></div>
              <div><span>Ataque y defensa</span><b>{preview.rival.attack ?? preview.rival.rating} / {preview.rival.defense ?? preview.rival.rating}</b></div>
              <div><span>Táctica probable</span><b>{preview.rival.style ?? 'Equilibrado'}</b></div>
              <div><span>Presupuesto del rival</span><b>$ {money(preview.rival.budget ?? 0)}</b></div>
              <div><span>Reputación</span><b>{preview.rival.reputation ?? 0}/100</b></div>
            </div>
          </details>
          <details className="scout-details"><summary>Enfrentamientos anteriores</summary>
            {preview.previous.length ? preview.previous.map(meeting => <p key={meeting.season}>Temporada {meeting.season} · Fecha {meeting.date} · {meeting.gf}–{meeting.ga}</p>) :
              <p>Primer cruce registrado contra {preview.rival.name}.</p>}
          </details>
          <div className="scout-head"><b>Tu plantel</b><span className="tag">{preview.injuries ? preview.injuries + ' bajas' : 'Sin bajas'}</span></div>
          <div className="scout-grid">
            <div><span>Estado físico del once</span><b>{preview.fitness}%</b></div>
            <div><span>Moral colectiva</span><b>{game.morale}%</b></div>
          </div>
          <div className="drill-options">
            <label>Formación<select aria-label="Formación en la previa" value={game.shape} onChange={e => update(g => setTactics(g, { shape: e.target.value as Game['shape'] }))}>
              {Object.keys(SHAPES).map(shape => <option key={shape}>{shape}</option>)}</select></label>
            <label>Estilo<select aria-label="Estilo en la previa" value={game.style} onChange={e => update(g => setTactics(g, { style: e.target.value as Game['style'] }))}>
              {STYLES.map(style => <option key={style}>{style}</option>)}</select></label>
          </div>
          <div className="button-group"><button className="button primary" onClick={() => update(prepareDate)}>Continuar previa <ArrowRight size={18} /></button>
            <button className="button secondary" onClick={onRoster}>Gestionar plantel</button></div>
        </>}
        {stage.state === 'EVENT' && event && <>
          <h3>{event.title}</h3><p>{event.story}</p>
          {stage.trucoTarget && <p>Truco · {trucoDuration(stage.trucoTarget)}. Si ganás, se aplica «{event.yes}». Si perdés, se aplica «{event.no}».</p>}
          {stage.event === 'transfer' && featuredTransfer(game) && <p>Jugador destacado · <strong>{featuredTransfer(game).name}</strong></p>}
          <div className="button-group">
            <button className="button primary" disabled={stage.event === 'fans' && game.funds < 120}
              onClick={stage.trucoTarget ? onDrill : () => update(g => answerDateEvent(g, true))}>
              {stage.trucoTarget ? stage.session ? 'Continuar truco' : 'Definir con truco' : event.yes}</button>
            {stage.trucoTarget && <button className="button secondary" onClick={() => update(g => answerDateEvent(g, true, 'auto'))}>Automatizar decisión</button>}
            <button className="button secondary" onClick={() => update(g => answerDateEvent(g, false))}>{event.no}</button>
          </div>
        </>}
        {stage.state === 'CHALLENGE' && <>
          <span className="tag"><Dumbbell size={17} /> {stage.prep.trucoTarget ? trucoDuration(stage.prep.trucoTarget) : 'Nivel ' + stage.prep.difficulty}</span>
          <h3>{GAMES[stage.prep.id].title}</h3><p>{stage.prep.reason} El rendimiento suma hasta 3,6 puntos de fuerza en este partido.</p>
          <div className="button-group"><button className="button primary" onClick={onDrill}>{stage.session ? 'Continuar preparación' : 'Jugar preparación'}</button>
            <button className="button secondary" onClick={() => update(g => finishPreparation(g, 'auto', Date.now()))}>Automatizar preparación</button></div>
        </>}
        {stage.state === 'MATCH' && <>
          <p>Preparación {stage.score}/100. El once y la táctica ya están listos.</p>
          <button className="button primary" onClick={() => update(simulateDate)}>Empezar partido <ArrowRight size={18} /></button>
        </>}
        {stage.state === 'KEY_MOMENT' && <>
          <span className="tag"><Crosshair size={17} /> Minuto {stage.moment.minute}′</span>
          <h3>{stage.moment.kind === 'keeper' ? 'Ataque peligroso del rival' : stage.moment.kind === 'penalty' ? 'Penal para tu club' : 'Tiro libre para tu club'}</h3>
          {stage.moment.trucoTarget && <p>Truco · {trucoDuration(stage.moment.trucoTarget)}. Ganar resuelve esta ocasión a favor de tu club.</p>}
          <p>El marcador es parcial. Después de esta jugada se simula lo que queda del partido.</p>
          <div className="button-group">
            <button className="button primary" onClick={stage.moment.kind === 'keeper' || stage.moment.trucoTarget ? onDrill : onShot}>
              {stage.moment.shot ? 'Ver resultado del tiro' : stage.session ? 'Continuar ocasión' : 'Jugar la ocasión'}
            </button>
            {!stage.moment.shot && <button className="button secondary" onClick={() => update(g => resolveMoment(g, 'auto', Date.now()))}>Automatizar ocasión</button>}
          </div>
        </>}
        {stage.state === 'POST_MATCH' && <>
          <p>{stage.occasion ? descriptions[stage.occasion] + ' ' : ''}Los diez partidos terminaron. Cerrá la fecha para actualizar la tabla y liquidar los ingresos y sueldos.</p>
          <button className="button primary" onClick={() => update(finalizeDate)}>Cerrar fecha <ArrowRight size={18} /></button>
        </>}
        {complete && <>
          <div className="scout-grid">
            <div><span>Posición actual</span><b>#{table(game).findIndex(row => row.id === USER) + 1}</b></div>
            <div><span>Puntos en la fecha</span><b>{score ? ownScore(score).gf > ownScore(score).ga ? 3 : score.homeGoals === score.awayGoals ? 1 : 0 : 0}</b></div>
          </div>
          <p>Preparación {stage.score}/100. {stage.occasion ? descriptions[stage.occasion] : 'No hubo una ocasión para intervenir.'}</p>
          {cash.map(entry => <p key={entry.label}>{entry.label} · {entry.amount < 0 ? '−' : '+'}$ {money(Math.abs(entry.amount))}</p>)}
          <div className="button-group">
            <button className="button primary" onClick={onClose}>Salir al club</button>
            {game.round < game.schedule.length && <button className="button secondary" onClick={() => update(nextDate)}>Próxima fecha</button>}
          </div>
        </>}
        {!complete && <div className="quick-play"><button className="button secondary" onClick={() => update(g => fastDate(g, undefined, Date.now()))}><FastForward size={18} /> Avance rápido</button>
          {stage.state === 'PRE_MATCH' && <small><Shield size={14} /> Sueldos estimados $ {money(roundPayroll(game))}</small>}</div>}
      </div>
    </Section>
  </div>
}

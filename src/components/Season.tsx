import type { ReactNode } from 'react'
import { ArrowRight, CalendarDays, CircleDollarSign, Flag, Goal, Heart, Play, Shield, Sparkles, Target, Trophy, Users } from 'lucide-react'
import { OBJECTIVES, TIERS } from '../data/league'
import { currentOpponent, formatSize, playerStats, recentForm, zone } from '../engine/competition'
import { closeSeason, decideEvent, setTactics } from '../engine/game'
import { USER, type Fixture, type Game, type Result } from '../engine/model'
import { table } from '../engine/simulation'
import type { Update } from './Club'
import { Crest, Form, Heading, money, Section, SeasonHistory, Stadium } from './shared'

const team = (game: Game, id: string) => id === USER ? game.profile : (() => {
  const rival = game.opponents.find(opponent => opponent.id === id)!
  return { name: rival.name, primary: rival.color, shield: rival.shield }
})()

export function MatchTeams({ game, fixture, score }: { game: Game; fixture: Fixture; score?: Result }) {
  const names = [team(game, fixture.home), team(game, fixture.away)]
  return <div className="match-teams">
    <div><Crest {...names[0]} /><strong>{names[0].name}</strong><small>LOCAL</small></div>
    <b className="match-score">{score ? score.homeGoals + ' : ' + score.awayGoals : 'VS'}</b>
    <div><Crest {...names[1]} /><strong>{names[1].name}</strong><small>VISITANTE</small></div>
  </div>
}

export function LeagueTable({ game, compact = false }: { game: Game; compact?: boolean }) {
  const rows = table(game).map((row, index) => ({ ...row, position: index + 1 }))
  const visible = compact ? rows.filter(row => row.position <= 5 || row.id === USER) : rows
  return <table className={'league-table ' + (compact ? '' : 'full-standings')}>
    <caption className="sr-only">Tabla de posiciones</caption>
    <thead><tr><th scope="col">#</th><th scope="col">Club</th><th scope="col">PJ</th>
      {!compact && <><th scope="col"><abbr title="Goles a favor">GF</abbr></th><th scope="col"><abbr title="Goles en contra">GC</abbr></th><th scope="col"><abbr title="Diferencia de gol">DG</abbr></th></>}
      <th scope="col">PTS</th></tr></thead>
    <tbody>{visible.map(row => {
      const movement = zone(game.tier, row.position, rows.length)
      const rival = game.opponents.find(team => team.id === row.id)
      return <tr key={row.id} className={row.id === USER ? 'our-row' : ''}>
        <td className={movement.promoted ? 'positive' : movement.relegated ? 'negative' : ''} aria-label={String(row.position) +
          (movement.promoted ? ' · Ascenso' : movement.relegated ? ' · Descenso' : '')}>{row.position}</td>
        <th scope="row"><span><Crest name={row.name} primary={row.color} shield={rival?.shield ?? game.profile.shield} />{row.name}</span>
          {!compact && <Form form={recentForm(game, row.id)} />}</th><td>{row.played}</td>
        {!compact && <><td>{row.gf}</td><td>{row.ga}</td><td>{row.gd > 0 ? '+' : ''}{row.gd}</td></>}<td><strong>{row.points}</strong></td>
      </tr>
    })}</tbody>
  </table>
}

export function EventCard({ game, update, onTruco }: { game: Game; update: Update; onTruco: () => void }) {
  if (!game.event) return null
  const barrio = game.event === 'barrio'
  return <Section title={barrio ? 'El barrio quiere alentar' : 'Charla de vestuario'} icon={<Sparkles size={20} />}>
    <div className="event-card"><p>{barrio ? 'Los hinchas pidieron ver el próximo entrenamiento.' : 'El plantel quiere una charla durante el próximo entrenamiento.'}</p>
      <div className="button-group">
        <button className="button primary" disabled={barrio && game.funds < 400}
          onClick={game.legacyEventTarget ? onTruco : () => update(g => decideEvent(g, true))}>{game.legacyEventTarget ? 'Definir con truco' : barrio ? 'Abrir · $ 400, +10 hinchas, +5 moral' : 'Dar la charla · +8 moral individual, −3 directiva'}</button>
        {game.legacyEventTarget && <button className="button secondary" onClick={() => update(g => decideEvent(g, true, 'auto'))}>Automatizar decisión</button>}
        <button className="button secondary" onClick={() => update(g => decideEvent(g, false))}>
          {barrio ? 'Entrenar a puertas cerradas' : 'Entrenar normalmente · +4 directiva'}</button>
      </div>
    </div>
  </Section>
}

export function NextMatch({ game, onPlay, update }: { game: Game; onPlay: () => void; update: Update }) {
  const fixture = game.schedule[game.round]?.find(f => f.home === USER || f.away === USER)
  return <Section title={fixture ? 'Próximo partido' : 'Temporada completa'} icon={<CalendarDays size={21} />}
    action={<span className="tag">{(fixture ? 'FECHA ' + (game.round + 1) : game.schedule.length) + ' / ' + game.schedule.length}</span>}>
    {fixture ? <>
      <MatchTeams game={game} fixture={fixture} />
      {currentOpponent(game) && <div className="next-form"><span>Forma del rival</span><Form form={recentForm(game, currentOpponent(game)!.id)} /></div>}
      <div className="panel-actions"><button className="button primary" disabled={!!game.event} onClick={onPlay}>
        <Play size={17} fill="currentColor" />{game.pending ? 'Continuar partido' : game.journey?.state === 'COMPLETED' ? 'Ver fecha cerrada' : game.journey && game.journey.state !== 'PRE_MATCH' ? 'Continuar fecha' : 'Jugar fecha'}<ArrowRight size={19} />
      </button></div>
    </> : <div className="finish-season">
      <Trophy size={38} /><p>Terminaste en el puesto <strong>{table(game).findIndex(row => row.id === USER) + 1} de {formatSize(game)}</strong>.</p>
      {game.journey?.state === 'COMPLETED' && <button className="button secondary" onClick={onPlay}>Ver última fecha</button>}
      <button className="button primary" onClick={() => update(closeSeason, 'Temporada cerrada. ¡Revisá el historial y prepará la próxima!')}>
        Cobrar premio y seguir <ArrowRight size={19} />
      </button>
    </div>}
  </Section>
}

export function Home({ game, update, onPlay, onLeague, onPractice, challenges, onTruco }: {
  game: Game; update: Update; onPlay: () => void; onLeague: () => void; onPractice: (kind: 'penalty' | 'freeKick') => void; challenges?: ReactNode; onTruco: () => void
}) {
  const pos = table(game).findIndex(row => row.id === USER) + 1
  const standings = game.round ? '#' + pos : '—'
  const stats = [
    { label: 'Presupuesto', value: '$ ' + money(game.funds), icon: CircleDollarSign },
    { label: 'Puesto en liga', value: standings, icon: Trophy },
    { label: 'Moral del equipo', value: game.morale + '%', icon: Heart },
    { label: 'Hinchas', value: game.fans + '/100', icon: Users },
  ]
  return <>
    <section className="hero">
      <div className="hero-content">
        <div className="eyebrow"><span /> TEMPORADA {game.season} · {TIERS[game.tier]}</div>
        <h1>{game.profile.name}</h1>
        <p>{game.profile.dedication || 'Cada fecha cuenta. Hacé historia con tu club.'}</p>
        <div className="hero-meta"><Crest {...game.profile} /><div><span>PRESTIGIO</span><strong>{game.prestige} <small>/ 100</small></strong></div></div>
      </div>
      <Stadium level={game.facilities.estadio} />
    </section>
    <div className="stat-grid">{stats.map(({ label, value, icon: Icon }) => <div className="stat" key={label}>
      <Icon size={18} /><div><span>{label}</span><strong>{value}</strong></div>
    </div>)}</div>
    <EventCard game={game} update={update} onTruco={onTruco} />
    <div className="columns">
      <div className="stack">
        <NextMatch game={game} onPlay={onPlay} update={update} />
        {challenges}
        <Section title="Objetivo de temporada" icon={<Target size={20} />}>
          <div className="event-card"><p>La directiva está al <strong>{game.board}%</strong>. Cumplir el objetivo suma un premio al cierre.</p>
            <div className="segmented">
              {OBJECTIVES.filter(objective => game.journey ?
                objective === 'Top 12' || objective === 'Top 8' || objective === 'Top 4' || objective === (game.tier === TIERS.length - 1 ? 'Ser campeón' : 'Ascender') :
                objective === 'Top 6' || objective === 'Top 4' || objective === 'Ascender').map(objective => <button key={objective} disabled={game.round !== 0 || !!game.pending} aria-pressed={game.objective === objective}
                onClick={() => update(g => setTactics(g, { objective }))}>{objective}</button>)}
            </div>
          </div>
        </Section>
      </div>
      <div className="stack">
        <Section title="Posiciones" icon={<Trophy size={20} />} action={<button className="button text" onClick={onLeague}>Ver liga <ArrowRight size={17} /></button>}>
          <LeagueTable game={game} compact />
        </Section>
        <Section title="Entrá a la cancha" icon={<Goal size={22} />}>
          <div className="panel-actions button-group">
            <button className="button secondary" onClick={() => onPractice('penalty')}>Practicar penales</button>
            <button className="button secondary" onClick={() => onPractice('freeKick')}>Practicar tiros libres</button>
          </div>
        </Section>
      </div>
    </div>
  </>
}

export function Competition({ game, update, onPlay, onTruco }: { game: Game; update: Update; onPlay: () => void; onTruco: () => void }) {
  const stats = playerStats(game)
  const latest = game.results.at(-1)
  const recent = game.positions ?? []
  return <>
    <Heading tag={'TEMPORADA ' + game.season} title={TIERS[game.tier]} description={game.tier === TIERS.length - 1 ?
      game.journey ? 'Veinte clubes. Peleá por el título mundial y evitá los últimos dos puestos.' : 'Estás en el nivel más alto. Peleá por el título mundial.' :
      (game.journey ? 'Veinte clubes, diecinueve fechas. Los primeros dos ascienden.' +
        (game.tier > 0 ? ' Los últimos dos descienden.' : '') : 'Ocho clubes, siete fechas. Los primeros dos ascienden.')} />
    <EventCard game={game} update={update} onTruco={onTruco} />
    <div className="columns"><div className="stack">
      <NextMatch game={game} update={update} onPlay={onPlay} />
      {latest && <Section title="Última fecha" icon={<Flag size={20} />}>
        <div className="calendar">{latest.map(match => <div key={match.home} className={'fixture ' + (match.home === USER || match.away === USER ? 'ours' : '')}>
          <span>{team(game, match.home).name}</span><b>{match.homeGoals} : {match.awayGoals}</b><span>{team(game, match.away).name}</span>
        </div>)}</div>
      </Section>}
      <Section title="Calendario" icon={<Flag size={20} />}>
        <div className="calendar">{game.schedule.map((round, i) => <details key={i} open={i === game.round ? true : undefined}>
          <summary><span>Fecha {i + 1}</span><small>{i < game.round ? 'Jugado' : i === game.round ? 'En agenda' : 'Programado'}</small></summary>
          {round.map((fixture, j) => {
            const score = game.results[i]?.[j]
            return <div className={'fixture ' + (fixture.home === USER || fixture.away === USER ? 'ours' : '')} key={fixture.home}>
              <span>{team(game, fixture.home).name}</span><b>{score ? score.homeGoals + ' : ' + score.awayGoals : 'vs'}</b><span>{team(game, fixture.away).name}</span>
            </div>
          })}
        </details>)}</div>
      </Section>
    </div><div className="stack">
      <Section title="Tabla de posiciones" icon={<Shield size={20} />}>
        <div className="position-legend">{game.tier < TIERS.length - 1 && <span className="positive">● Ascenso</span>}
          {game.journey && game.tier > 0 && <span className="negative">● Descenso</span>}</div>
        <LeagueTable game={game} />
      </Section>
      {recent.length > 0 && <Section title="Evolución del club" icon={<Target size={20} />}>
        <div className="position-history">{recent.map((place, index) => <div key={index} title={'Fecha ' + (index + 1) + ' · Puesto ' + place}>
          <b style={{ '--position': place } as import('react').CSSProperties}>{place}</b><small>F{index + 1}</small></div>)}</div>
      </Section>}
      {stats.length > 0 && <Section title="Goles y asistencias del club" icon={<Goal size={20} />}>
        <div className="club-stats">{stats.map(row => <div key={row.id}><b>{row.name}</b><span>{row.goals} G · {row.assists} A</span></div>)}</div>
      </Section>}
      <SeasonHistory game={game} />
    </div></div>
  </>
}

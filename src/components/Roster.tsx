import type { Offer } from '../engine/arcadeModel'
import { useState } from 'react'
import { ArrowRightLeft, BadgeDollarSign, ClipboardList, Search, Shirt } from 'lucide-react'
import { POSITIONS, SHAPES, STYLES } from '../data/league'
import { canSell, OFFERS, offerPrice, transferPrice, salePrice, sell, setTactics, sign } from '../engine/game'
import type { Game, Player, Position } from '../engine/model'
import { fitnessOf, lineup, strengths } from '../engine/simulation'
import type { Update } from './Club'
import { Dialog, Heading, initials, money, Section } from './shared'

const names = { ARQ: 'Arqueros', DEF: 'Defensores', MED: 'Mediocampistas', DEL: 'Delanteros' }

function PlayerHeader({ player }: { player: Player }) {
  return <div className="player-head"><div className={'player-avatar pos-' + player.position} aria-hidden="true">{initials(player.name)}</div>
    <div><strong>{player.name}</strong><small>{player.position} · {player.age} años{player.loan ? ' · Préstamo' : ''}</small></div>
    <b title="Media">{player.rating}</b></div>
}

export function Roster({ game, update }: { game: Game; update: Update }) {
  const [position, setPosition] = useState<Position | ''>('')
  const [selling, setSelling] = useState<Player | null>(null)
  const starters = new Map(lineup(game).map(slot => [slot.player.id, slot.position]))
  const power = strengths(game)
  const show = game.players.filter(p => !position || p.position === position)
  return <>
    <Heading tag="DIRECCIÓN TÉCNICA" title="Plantel" description={game.players.length + ' jugadores. Elegí tu once y ajustá el plan de juego.'} />
    <Section title="Tácticas" icon={<ClipboardList size={20} />}><div className="tactics">
      <label>Formación<select value={game.shape} disabled={!!game.pending} onChange={e => update(g => setTactics(g, { shape: e.target.value as Game['shape'] }))}>
        {Object.keys(SHAPES).map(shape => <option key={shape}>{shape}</option>)}</select></label>
      <label>Estilo<select value={game.style} disabled={!!game.pending} onChange={e => update(g => setTactics(g, { style: e.target.value as Game['style'] }))}>
        {STYLES.map(style => <option key={style}>{style}</option>)}</select></label>
      <div className="tactic-stat"><span>Ataque</span><strong>{Math.round(power.attack)}</strong></div>
      <div className="tactic-stat"><span>Defensa</span><strong>{Math.round(power.defense)}</strong></div>
    </div>
    <p className="panel-note">Presión suma llegada y deja espacios. Contraataque funciona mejor de visitante, y posesión de local. El once se completa por puesto y nivel.</p></Section>
    <Section title="Jugadores" icon={<Shirt size={21} />} action={<select aria-label="Filtrar plantel por puesto" value={position} onChange={e => setPosition(e.target.value as Position | '')}>
      <option value="">Todos los puestos</option>{POSITIONS.map(pos => <option key={pos} value={pos}>{names[pos]}</option>)}</select>}>
      <div className="cards">{show.map(player => <article className="player-card" key={player.id}>
        <PlayerHeader player={player} />
        <div className="player-data"><span>Potencial <b>{player.potential}</b></span><span>Moral <b>{player.morale}%</b></span>{game.journey && <span>Físico <b>{player.injury ? 'Baja · ' + player.injury : fitnessOf(player) + '%'}</b></span>}<span>Valor <b>$ {money(player.value)}</b></span></div>
        <div className="button-group">
          <button className="button secondary" disabled={!!game.pending} aria-pressed={game.preferred.includes(player.id)} onClick={() => update(g => setTactics(g, {
            preferred: g.preferred.includes(player.id) ? g.preferred.filter(id => id !== player.id) : [...g.preferred, player.id],
          }))}>{game.preferred.includes(player.id) ? 'Preferido' : 'Dar prioridad'}</button>
          <span className="lineup-label">{starters.has(player.id) ? 'Titular · ' + starters.get(player.id) : 'Suplente'}</span>
          {!player.loan && <button onClick={() => setSelling(player)} disabled={!!game.pending || !canSell(game, player)} className="button text">Vender</button>}
        </div>
      </article>)}
      {!show.length && <p>No tenés jugadores en este puesto.</p>}</div>
    </Section>
    {selling && <Dialog title={'Vender a ' + selling.name} onDismiss={() => setSelling(null)}><p>El club recibe $ {money(salePrice(selling))} y el jugador se va del plantel.</p>
      <div className="button-group"><button className="button secondary" onClick={() => setSelling(null)}>Cancelar</button><button className="button primary"
        onClick={() => { if (update(g => sell(g, selling.id), 'Venta confirmada.')) setSelling(null) }}>Confirmar venta</button></div>
    </Dialog>}
  </>
}

export function Market({ game, update, notice, offer, onOffer }: { game: Game; update: Update; notice: (message: string) => void; offer?: Offer; onOffer: (offer: Offer) => void }) {
  const [position, setPosition] = useState<Position | ''>('')
  const [selected, setSelected] = useState<string | null>(null)
  const active = game.market.find(p => p.id === selected)
  const show = game.market.filter(p => !position || position === p.position)
  function bid(player: Player, offer: keyof typeof OFFERS | 'loan') {
    let message = ''
    const success = update(g => {
      const deal = sign(g, player.id, offer)
      message = deal.message
      return deal.game
    })
    if (success) notice(message)
  }
  return <>
    <Heading tag="FICHAJES" title="Mercado" description="Negociá una oferta o pedí un préstamo hasta el cierre de temporada." />
    <Section title="Disponibles" icon={<ArrowRightLeft size={21} />} action={<span className="tag"><BadgeDollarSign size={16} /> $ {money(game.funds)}</span>}>
      <div className="market-filter"><Search size={19} /><select aria-label="Filtrar mercado por puesto" value={position} onChange={e => setPosition(e.target.value as Position | '')}>
        <option value="">Todos los puestos</option>{POSITIONS.map(pos => <option key={pos} value={pos}>{names[pos]}</option>)}</select></div>
      <div className="cards">{show.map(player => <article key={player.id} className="player-card"><PlayerHeader player={player} />
        {game.arcade?.transfer === player.id && <span className="tag">Acuerdo de fecha · −15%</span>}
        <div className="player-data"><span>Potencial <b>{player.potential}</b></span><span>Precio <b>$ {money(player.value)}</b></span></div>
        <button disabled={!!game.pending || game.players.length >= 30} className="button secondary" onClick={() => setSelected(player.id)}>Negociar</button>
      </article>)}
      {!show.length && <p>No hay jugadores disponibles en este puesto. El mercado se renueva cada dos fechas.</p>}</div>
    </Section>
    {active && <Dialog title={'Negociar por ' + active.name} onDismiss={() => setSelected(null)}>
      <p>{game.approached.includes(active.id) ? 'Rechazaron tu oferta anterior. Queda disponible pagar el precio completo o pedir un préstamo.' : 'Si rechazan la oferta, conservás el dinero.'}</p>
      {offer?.subject === active.id && !game.arcade?.active && <button className="button primary" onClick={() => {
        setSelected(null)
        onOffer(offer)
      }}>Jugar por 15% de descuento</button>}
      <div className="offer-list">{([80, 90, 100] as const).map(percent => <button key={percent} className="button secondary"
        disabled={game.funds < transferPrice(game, active, percent) || (percent !== 100 && game.approached.includes(active.id))}
        onClick={() => bid(active, percent)}><span>{percent === 100 && game.arcade?.transfer === active.id ? '−15% acordado' : percent + '%'} · $ {money(transferPrice(game, active, percent))}</span><b>{Math.round(OFFERS[percent] * 100)}% de aceptación</b></button>)}
        <button className="button secondary" disabled={game.funds < transferPrice(game, active, 'loan')} onClick={() => bid(active, 'loan')}>
          <span>Préstamo · $ {money(transferPrice(game, active, 'loan'))}</span><b>Hasta fin de temporada</b></button>
      </div>
      <button className="button text" onClick={() => setSelected(null)}>Cerrar negociación</button>
    </Dialog>}
  </>
}

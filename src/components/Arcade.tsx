import { ArrowRight, Dumbbell, Gamepad2, Sparkles, Trophy } from 'lucide-react'
import { useState } from 'react'
import { difficulty } from '../engine/arcade'
import { GAMES } from '../data/arcade'
import { ARCADE_IDS, type ArcadeId, type Offer, type Session } from '../engine/arcadeModel'
import type { Game } from '../engine/model'
import { PERSONALITIES } from '../engine/truco/rival'
import { useFeedbackSettings, cue } from '../minigames/feedback'
import { Heading, Section } from './shared'

export type PracticeConfig = { target?: Session['target']; personality?: Session['personality']; level?: number }

export function InviteCard({ offers, active, onAccept, onSkip, onResume }: {
  offers: Offer[]; active?: Session; onAccept: (offer: Offer) => void; onSkip: (offer: Offer) => void; onResume: () => void
}) {
  return <>
    {active && <button className="button primary resume-game" onClick={onResume}>Continuar · {GAMES[active.id].title}<ArrowRight size={18} /></button>}
    {offers.length > 0 && <Section title="Desafíos del club" icon={<Sparkles size={20} />}>
      {offers.map(offer => <article className="arcade-invite" key={offer.key}>
        <span className="tag">{GAMES[offer.id].title} · Nivel {offer.difficulty}</span>
        <h3>{offer.title}</h3><p>{offer.text}</p>
        <div className="button-group"><button className="button primary" disabled={!!active} onClick={() => onAccept(offer)}>Aceptar desafío</button>
          <button className="button secondary" disabled={active?.offer?.key === offer.key} onClick={() => onSkip(offer)}>Seguir sin jugar</button>
        </div>
      </article>)}
    </Section>}
  </>
}

const icons = ['♦', '◇', '✦', '➜', '◈', '◎', '⚽', '◒']

export function ArcadeHub({ game, onStart, onAbandon }: {
  game: Game; onStart: (id: ArcadeId, config: PracticeConfig) => void; onAbandon: () => void
}) {
  const [id, setId] = useState<ArcadeId>('truco')
  const [target, setTarget] = useState<Session['target']>(6)
  const [personality, setPersonality] = useState<Session['personality']>('Calculador')
  const [level, setLevel] = useState(1)
  const [settings, setSettings] = useFeedbackSettings()
  const best = game.arcade?.records[id]
  return <>
    <Heading tag="TERCER TIEMPO" title="Minijuegos" description="Entrená en la cancha o sentate a la mesa. La práctica guarda tus récords y no suma premios a la carrera." />
    <Section title="Elegí tu próximo juego" icon={<Gamepad2 size={20} />}>
      <div className="arcade-menu">{ARCADE_IDS.map((gameId, index) => <button key={gameId} aria-pressed={id === gameId} onClick={() => { cue('tap'); setId(gameId); setLevel(difficulty(game, gameId)) }}>
        <span aria-hidden="true">{icons[index]}</span><strong>{GAMES[gameId].title}</strong>
        <small>{game.arcade?.records[gameId] ? game.arcade.records[gameId]?.score + '/100' : 'Sin récord'}</small>
      </button>)}</div>
      <div className="arcade-invite">
        <h3>{GAMES[id].title}</h3><p>{GAMES[id].tip}</p>
        {id === 'truco' ? <div className="drill-options">
          <label>Partida<select aria-label="Modalidad de truco" value={target} onChange={e => setTarget(Number(e.target.value) as Session['target'])}>
            <option value={6}>Rápida · 6 puntos</option><option value={15}>Clásica · 15 puntos</option><option value={30}>Clásica · 30 puntos</option>
          </select></label>
          <label>Rival<select aria-label="Rival" value={personality} onChange={e => setPersonality(e.target.value as Session['personality'])}>
            {PERSONALITIES.map(name => <option key={name}>{name}</option>)}
          </select></label>
        </div> : id !== 'penalty' && id !== 'freeKick' && <label>Dificultad<select aria-label="Dificultad de la práctica" value={level} onChange={e => setLevel(Number(e.target.value))}>
          {[1, 2, 3, 4, 5].map(number => <option key={number} value={number}>Nivel {number}</option>)}
        </select></label>}
        {best && <span className="tag"><Trophy size={16} /> Récord {best.score}/100 · {Math.round(best.duration / 1000)} s</span>}
        <div className="button-group">
          <button className="button primary" disabled={!!game.arcade?.active} onClick={() => onStart(id, { target, personality, level })}>Practicar <ArrowRight size={18} /></button>
          {game.arcade?.active && <button className="button secondary" onClick={onAbandon}>Abandonar sesión guardada</button>}
        </div>
      </div>
    </Section>
    <Section title="Ajustes de juego" icon={<Dumbbell size={20} />}>
      <div className="arcade-settings">
        <label>Volumen · {settings.volume}%<input type="range" min="0" max="100" value={settings.volume}
          onChange={e => setSettings({ ...settings, volume: Number(e.target.value) })} onPointerUp={() => cue('tap')} /></label>
        <label><input type="checkbox" checked={settings.vibration} onChange={e => setSettings({ ...settings, vibration: e.target.checked })} /> Vibración si el dispositivo la admite</label>
        <label><input type="checkbox" checked={settings.reduced} onChange={e => setSettings({ ...settings, reduced: e.target.checked })} /> Animaciones reducidas</label>
      </div>
    </Section>
  </>
}

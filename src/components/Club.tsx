import { DEFAULT_GAMEPLAY, gameplayOf } from '../engine/gameplay'
import { CareerSettings } from './GameplaySettings'
import { useState, type FormEvent } from 'react'
import { ArrowRight, Building2, Download, Flag, Paintbrush, Shield, Users } from 'lucide-react'
import { FACILITIES, SHIELDS, STAFF } from '../data/league'
import { changeStaff, createGame, facilityCost, upgrade } from '../engine/game'
import { profileSchema, type Facility, type Game, type Profile } from '../engine/model'
import { Brand, Crest, Finance, Heading, money, Section, SeasonHistory, Stadium } from './shared'

export const starterProfile: Profile = { name: '', primary: '#b5f448', secondary: '#174439', shield: 'clásico', dedication: '' }
const palettes = [
  { label: 'Verde potrero', primary: '#b5f448', secondary: '#174439' },
  { label: 'Celeste', primary: '#69cdf6', secondary: '#1c4272' },
  { label: 'Rojo', primary: '#ff746a', secondary: '#681c30' },
  { label: 'Violeta', primary: '#c29afa', secondary: '#3d286d' },
  { label: 'Dorado', primary: '#ffcc58', secondary: '#573914' },
]

export type Update = (mutation: (game: Game) => Game, success?: string) => boolean

function ProfileForm({ initial, onSubmit, edit = false, extra }: { initial: Profile; onSubmit: (profile: Profile) => void; edit?: boolean; extra?: React.ReactNode }) {
  const [profile, setProfile] = useState(initial)
  const [error, setError] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    const validated = profileSchema.safeParse(profile)
    if (!validated.success) { setError('Escribí un nombre para tu club.'); return }
    setError('')
    onSubmit(validated.data)
  }
  return <form className="profile-form" onSubmit={submit}>
    <div className="crest-preview"><Crest {...profile} name={profile.name || 'Tu club'} /><strong>{profile.name.trim() || 'Tu club'}</strong></div>
    <label>Nombre del club<input autoComplete="off" required maxLength={32} placeholder="Ej. Atlético del Barrio" value={profile.name} onChange={e => setProfile({ ...profile, name: e.target.value })} /></label>
    <fieldset><legend>Colores</legend><div className="palette">
      {palettes.map(color => <button type="button" key={color.primary} title={color.label} aria-label={color.label}
        aria-pressed={profile.primary === color.primary && profile.secondary === color.secondary}
        onClick={() => setProfile({ ...profile, primary: color.primary, secondary: color.secondary })}><i style={{ background: color.primary }} /></button>)}
      <label className="color-input">Principal<input aria-label="Color principal" type="color" value={profile.primary} onChange={e => setProfile({ ...profile, primary: e.target.value })} /></label>
      <label className="color-input">Secundario<input aria-label="Color secundario" type="color" value={profile.secondary} onChange={e => setProfile({ ...profile, secondary: e.target.value })} /></label>
    </div></fieldset>
    <fieldset><legend>Escudo</legend><div className="segmented">
      {SHIELDS.map(shield => <button type="button" key={shield} aria-pressed={profile.shield === shield} onClick={() => setProfile({ ...profile, shield })}>{shield}</button>)}
    </div></fieldset>
    <label>Dedicatoria <span className="muted">(opcional)</span><input maxLength={160} placeholder="Una frase para quien va a jugar" value={profile.dedication} onChange={e => setProfile({ ...profile, dedication: e.target.value })} /></label>
    {extra}
    {error && <p role="alert" className="negative">{error}</p>}
    <button className="button primary" type="submit">{edit ? 'Guardar identidad' : 'Fundar mi club'}<ArrowRight size={19} /></button>
  </form>
}

export function Welcome({ onCreate, importControl }: { onCreate: (game: Game) => void; importControl: React.ReactNode }) {
  const [settings, setSettings] = useState(DEFAULT_GAMEPLAY)
  return <main className="welcome">
    <div className="welcome-intro"><Brand /><div className="welcome-copy">
      <div className="eyebrow"><span /> MODO CARRERA</div>
      <h1>Donde nacen<br /> los <em>campeones.</em></h1>
      <p>Fundá tu club de barrio, armá el plantel y dirigilo fecha a fecha hasta el Mundial de Clubes.</p>
    </div><Stadium level={1} /></div>
    <div className="welcome-form"><Section title="Fundá tu club" icon={<Flag size={22} />}>
      <ProfileForm initial={starterProfile} extra={<CareerSettings settings={settings} onChange={setSettings} />} onSubmit={profile => onCreate({ ...createGame(profile), gameplay: settings })} />
      <div className="backup">{importControl}</div>
    </Section></div>
  </main>
}

export function Club({ game, update, onExport, importControl }: { game: Game; update: Update; onExport: () => void; importControl: React.ReactNode }) {
  return <>
    <Heading tag="INSTITUCIÓN" title="Mi club" description="Mejorá tu casa y construí el futuro del equipo." />
    <div className="columns">
      <div className="stack">
        <Section title="Instalaciones" icon={<Building2 size={22} />}>
          <Stadium level={game.facilities.estadio} />
          <div className="item-list">{(Object.keys(FACILITIES) as Facility[]).map(facility => {
            const level = game.facilities[facility]
            const cost = facilityCost(game, facility)
            return <div className="action-row" key={facility}>
              <div><strong>{FACILITIES[facility].name} · nivel {level}</strong><small>{FACILITIES[facility].description}</small></div>
              <button className="button secondary" disabled={level === 5 || game.funds < cost || !!game.pending}
                onClick={() => update(g => upgrade(g, facility), 'Instalación mejorada.')}>{level === 5 ? 'Nivel máximo' : 'Mejorar · $ ' + money(cost)}</button>
            </div>
          })}</div>
        </Section>
        <Section title="Cuerpo técnico" icon={<Users size={22} />}>
          <div className="item-list">{(Object.keys(STAFF) as Game['staff'][]).map(staff => <div className="action-row" key={staff}>
            <div><strong>{staff}</strong><small>{STAFF[staff].description}</small></div>
            <button className="button secondary" disabled={staff === game.staff || game.funds < STAFF[staff].cost || !!game.pending}
              onClick={() => update(g => changeStaff(g, staff), 'Cuerpo técnico actualizado.')}>
              {staff === game.staff ? 'Actual' : STAFF[staff].cost ? 'Contratar · $ ' + money(STAFF[staff].cost) : 'Elegir sin costo'}
            </button>
          </div>)}</div>
        </Section>
        <Finance game={game} />
      </div>
      <div className="stack">
        <Section title="Identidad" icon={<Paintbrush size={20} />}>
          <ProfileForm key={JSON.stringify(game.profile)} initial={game.profile} edit onSubmit={profile => update(g => ({ ...g, profile }), 'Identidad guardada.')} />
        </Section>
        <Section title="Ajustes de carrera">
          <CareerSettings settings={gameplayOf(game)} onChange={gameplay => update(g => ({ ...g, gameplay }), 'Ajustes guardados para el próximo desafío.')} />
        </Section>
        <SeasonHistory game={game} />
        <Section title="Partida" icon={<Shield size={20} />}>
          <div className="backup"><p>La partida se guarda en este dispositivo. Podés hacer una copia o recuperar una anterior.</p>
            <button className="button secondary" onClick={onExport}><Download size={18} /> Exportar partida</button>{importControl}</div>
        </Section>
      </div>
    </div>
  </>
}

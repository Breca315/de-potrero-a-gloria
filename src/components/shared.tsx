import { recentForm } from '../engine/competition'
import { useEffect, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Flag, Shield, Star, Trophy } from 'lucide-react'
import type { Game, Profile } from '../engine/model'

export const money = (value: number) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(value)
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()

export function Crest({ name, primary, secondary = '#132720', shield = 'clásico' }: Pick<Profile, 'name' | 'primary'> & Partial<Profile>) {
  return <span className={'crest crest-' + shield} style={{ '--primary': primary, '--secondary': secondary } as CSSProperties} aria-hidden="true"><span>{initials(name)}</span></span>
}

export function Brand() {
  return <div className="brand"><div className="brand-mark"><Shield size={27} /><Star size={11} fill="currentColor" /></div><div>DE POTRERO<br /><strong>A GLORIA</strong></div></div>
}

export function Section({ title, children, action, icon }: { title: string; children: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return <section className="panel"><div className="section-head"><h2>{icon}{title}</h2>{action}</div>{children}</section>
}

export function Heading({ tag, title, description }: { tag: string; title: string; description: string }) {
  return <header className="page-heading"><div className="eyebrow"><span />{tag}</div><h1>{title}</h1><p>{description}</p></header>
}

export function Stadium({ level }: { level: number }) {
  return <div className={'stadium stadium-' + level} aria-hidden="true">
    <div className="stadium-grid" /><div className="stadium-haze" />
    <div className="stadium-lamp lamp-left" /><div className="stadium-lamp lamp-right" />
    <div className="stadium-world"><div className="stands" /><div className="pitch">
      <i className="pitch-middle" /><i className="pitch-circle" /><i className="pitch-box left" /><i className="pitch-box right" />
      <i className="pitch-goal left" /><i className="pitch-goal right" />
    </div></div>
    {level >= 3 && <div className="stadium-banner" />}
    <Flag className="stadium-flag" size={32} strokeWidth={1.5} />
    <div className="stadium-caption"><span>LOCAL</span> ESTADIO NIVEL {level}</div>
  </div>
}

export function Finance({ game }: { game: Game }) {
  return <Section title="Movimientos" icon={<ArrowUpRight size={20} />}>
    <ul className="ledger">{game.ledger.slice(-15).reverse().map((entry, index) => <li key={index}>
      <span className={entry.amount >= 0 ? 'positive' : 'negative'}>{entry.amount >= 0 ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}</span>
      <div>{entry.label}<small>Temporada {entry.season}</small></div>
      <strong className={entry.amount >= 0 ? 'positive' : ''}>{entry.amount >= 0 ? '+' : '−'} $ {money(Math.abs(entry.amount))}</strong>
    </li>)}</ul>
  </Section>
}

export function SeasonHistory({ game }: { game: Game }) {
  return <Section title="Historial" icon={<Trophy size={20} />}><ul className="ledger">
    {game.history.length === 0 && <li>Tu primera temporada todavía está en juego.</li>}
    {[...game.history].reverse().map(entry => <li key={entry.season}>
      <span className={entry.trophy ? 'positive' : 'muted'}>{entry.trophy ? <Trophy size={18} /> : <Flag size={18} />}</span>
      <div>Temporada {entry.season}<small>{entry.points} pts · {entry.trophy ? 'Campeón' : entry.promoted ? 'Ascenso' : entry.relegated ? 'Descenso' : 'Permanencia'}{entry.trophy && entry.promoted ? ' y ascenso' : ''}</small></div>
      <strong>#{entry.place}</strong>
    </li>)}
  </ul></Section>
}

export function Dialog({ title, children, onDismiss }: { title: string; children: ReactNode; onDismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={dialog} aria-label={title} className="floating-dialog"
    onCancel={event => { event.preventDefault(); onDismiss() }}><h2>{title}</h2>{children}</dialog>
}

export function Form({ form }: { form: ReturnType<typeof recentForm> }) {
  return <span className="form-markers" aria-label={form.length ? 'Forma · ' + form.map(item => ({ G: 'victoria', E: 'empate', P: 'derrota' })[item]).join(', ') : 'Sin partidos'}>
    {form.length ? form.map((item, index) => <b className={'form-' + item} key={index}>{item}</b>) : <span>Sin partidos</span>}
  </span>
}

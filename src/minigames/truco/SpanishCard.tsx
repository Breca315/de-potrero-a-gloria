import { cardName, rank, suit, type Card } from '../../engine/truco/cards'

function Emblem({ color }: { color: string }) {
  return <g stroke="#2c2119" strokeWidth="1.7" strokeLinejoin="round">
    {color === 'espadas' && <>
      <path d="M16 5c4 5 6 12 4 24l-4 8-4-8c-2-12 0-19 4-24Z" fill="#d6e5ed" />
      <path d="m16 8 1 23M8 35h16M16 35v9" stroke="#355970" strokeWidth="2.4" />
      <circle cx="16" cy="44" r="2.5" fill="#d5a842" />
    </>}
    {color === 'bastos' && <>
      <path d="M12 45 11 22 7 16l5-3 2 4 1-13 8 2-2 15 5-3 2 6-7 4-3 17Z" fill="#669958" />
      <path d="m16 43 2-20M17 13l3-4" stroke="#437448" />
    </>}
    {color === 'oros' && <>
      <circle cx="16" cy="25" r="13" fill="#ecb755" /><circle cx="16" cy="25" r="9.5" fill="#f8d77c" />
      <path d="m16 18 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#bb6728" />
    </>}
    {color === 'copas' && <>
      <path d="M7 11c-9 0-5 15 5 14m13-14c9 0 5 15-5 14" fill="none" stroke="#b76131" strokeWidth="2.5" />
      <path d="M6 9h20l-3 15-5 5v8l6 4H8l6-4v-8l-5-5Z" fill="#b74142" />
      <path d="M7 12h18M11 22h10M12 38h8" stroke="#f4c66a" strokeWidth="2" />
    </>}
  </g>
}

export function SpanishCard({ card }: { card: Card }) {
  const n = rank(card)
  const palo = suit(card)
  const pips = n === 1 ? [[38, 44, 1.1]] : Array.from({ length: n }, (_, index) => {
    const center = n % 2 === 1 && index === n - 1
    const rows = Math.floor(n / 2)
    return [center ? 48 : index % 2 ? 68 : 27, center ? 55 : 29 + Math.floor(index / 2) * (57 / Math.max(1, rows - 1)), n <= 3 ? .69 : .52]
  })
  return <svg viewBox="0 0 100 145" role="img" aria-label={cardName(card)} className="spanish-face">
    <rect x="1" y="1" width="98" height="143" rx="8" fill="#f8edcd" stroke="#b29365" strokeWidth="2" />
    <path d="M15 8h70v129H15z" fill="none" stroke="#866548" strokeWidth=".8" />
    <text x="8" y="21" fill="#32271c" fontSize="17" fontWeight="bold">{n}</text>
    <g transform="rotate(180 50 72.5)"><text x="8" y="21" fill="#32271c" fontSize="17" fontWeight="bold">{n}</text></g>
    {n < 10 ? pips.map(([x, y, scale], index) => <g key={index} transform={'translate(' + (x - 8) + ' ' + y + ') scale(' + scale + ')'}><Emblem color={palo} /></g>) :
      <g>
        <path d="M28 120 28 82 40 69 60 69 74 82 74 120Z" fill={n === 10 ? '#537851' : n === 11 ? '#5f7296' : '#a4463d'} stroke="#392e27" strokeWidth="2" />
        <path d="M33 83c17 12 28 27 38 34l-12 3-30-28Z" fill="#e6b850" />
        <ellipse cx="49" cy="54" rx="14" ry="16" fill="#e7b77b" stroke="#392e27" strokeWidth="2" />
        <path d={n === 12 ? 'm34 43-4-16 12 6 7-11 7 11 12-6-4 16Z' : 'm33 45 2-15 21-6 13 15-19-2Z'} fill="#d4a54b" stroke="#392e27" strokeWidth="2" />
        <path d="M43 53h2m9 0h2m-11 9h10" stroke="#392e27" strokeWidth="2" />
        <g transform="translate(63 40) scale(.77)"><Emblem color={palo} /></g>
      </g>}
  </svg>
}

export const SUITS = ['espadas', 'bastos', 'oros', 'copas'] as const
export const RANKS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12] as const
export type Card = number
export const DECK: readonly Card[] = Array.from({ length: 40 }, (_, index) => index)
export const suit = (card: Card) => SUITS[Math.floor(card / 10)]
export const rank = (card: Card) => RANKS[card % 10]
export const cardName = (card: Card) => rank(card) + ' de ' + suit(card)

export function power(card: Card) {
  const n = rank(card)
  const palo = suit(card)
  if (n === 1 && palo === 'espadas') return 13
  if (n === 1 && palo === 'bastos') return 12
  if (n === 7 && palo === 'espadas') return 11
  if (n === 7 && palo === 'oros') return 10
  return { 3: 9, 2: 8, 1: 7, 12: 6, 11: 5, 10: 4, 7: 3, 6: 2, 5: 1, 4: 0 }[n]
}

export function envido(hand: readonly Card[]) {
  const values = hand.map(card => rank(card) >= 10 ? 0 : rank(card))
  let best = Math.max(...values, 0)
  for (let i = 0; i < hand.length; i++) {
    for (let j = i + 1; j < hand.length; j++) {
      if (suit(hand[i]) === suit(hand[j])) best = Math.max(best, 20 + values[i] + values[j])
    }
  }
  return best
}

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const deck = [...items]
  for (let index = deck.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    const card = deck[index]
    deck[index] = deck[other]
    deck[other] = card
  }
  return deck
}

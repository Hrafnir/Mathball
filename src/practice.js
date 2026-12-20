// Each topic draws without replacement. Interleave topics and their subgroups
// so even a short match covers the selected skills, regardless of pool size.
function deck(items) {
  let cards = [], last
  return () => {
    if (!cards.length) {
      cards = [...items]
      for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[cards[i], cards[j]] = [cards[j], cards[i]]
      }
      const end = cards.length - 1
      if (end && cards[end] === last) [cards[end], cards[0]] = [cards[0], cards[end]]
    }
    last = cards.pop()
    return last
  }
}

function interleave(draws) {
  const choose = deck(draws)
  return () => choose()()
}

const range = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => first + i)
const tables = new Map(range(3, 12).map(a => [
  a, range(1, 12).map(b => ({ op: '×', a, b, answer: a * b })),
]))
const sums = range(1, 19).flatMap(a =>
  range(1, 20 - a).map(b => ({ op: '+', a, b, answer: a + b })))
const differences = range(1, 20).flatMap(a =>
  range(1, a).map(b => ({ op: '−', a, b, answer: a - b })))
const quotients = range(2, 12).map(b =>
  range(1, 12).map(answer => ({ op: '÷', a: answer * b, b, answer })))

// Use familiar, reduced fractions. The whole is an exact multiple of the
// denominator, so the part and every intermediate result are whole numbers.
function gcd(a, b) {
  return b ? gcd(b, a % b) : a
}
const parts = [2, 3, 4, 5, 6, 8, 10].flatMap(b =>
  range(1, b - 1).filter(a => gcd(a, b) === 1).map(a =>
    range(2, 10).map(unit => ({ op: 'brøk', a, b, c: unit * b, answer: unit * a }))))

// a is the known operand, b is the right-hand side. Each form has 90 variants.
function equations(kind, make) {
  return range(1, 9).flatMap(n => range(1, 10).map(m => {
    const [a, b, answer] = make(n, m)
    return { op: 'algebra', kind, a, b, answer }
  }))
}
const equationsByForm = [
  equations('add', (n, m) => [n, n + m, m]),
  equations('subtract', (n, m) => [n, m, n + m]),
  equations('missing', (n, m) => [n + m, n, m]),
  equations('multiply', (n, m) => [n + 1, (n + 1) * m, m]),
  equations('divide', (n, m) => [n + 1, m, (n + 1) * m]),
]

export function createPractice({ tables: selected = [], addition, subtraction, division, fractions, algebra }) {
  const draws = []
  const times = [...new Set(selected)].filter(n => tables.has(n))
  if (times.length) draws.push(interleave(times.map(n => deck(tables.get(n)))))
  if (addition) draws.push(deck(sums))
  if (subtraction) draws.push(deck(differences))
  if (division) draws.push(interleave(quotients.map(deck)))
  if (fractions) draws.push(interleave(parts.map(deck)))
  if (algebra) draws.push(interleave(equationsByForm.map(deck)))
  if (!draws.length) throw new Error('Velg minst én regneart.')
  const next = interleave(draws)
  // A match may hide the answer for serialization. Keep that change private.
  return () => ({ ...next() })
}

export function formatQuestion({ a, b, c, op, kind }) {
  if (op === 'brøk') return `${a}/${b} av ${c} =`
  if (op === 'algebra') {
    const left = {
      add: `x + ${a}`, subtract: `x − ${a}`, missing: `${a} − x`,
      multiply: `${a} × x`, divide: `x ÷ ${a}`,
    }
    return `${left[kind]} = ${b}, x =`
  }
  return `${a} ${op} ${b} =`
}

export function hint({ a, b, c, op, kind }) {
  if (op === '×') {
    if (b === 1) return 'Du har én gruppe. Hvor mange er det i gruppen?'
    if (b === 2) return `Doble ${a}.`
    if (b === 4) return `Doble ${a} og doble én gang til.`
    if (b === 5) return `Gang ${a} med 10 og ta halvparten.`
    if (b === 9) return `Gang ${a} med 10 og trekk fra ${a}.`
    if (b === 10) return `Hvor mye er ${a} tiere?`
    const k = b > 10 ? 10 : b > 5 ? 5 : 2
    return `Regn ut ${a} × ${k} og ${a} × ${b - k}. Legg sammen svarene.`
  }
  if (op === '+') {
    if (a === b) return `Prøv å doble ${a}.`
    if (a < 10 && b < 10 && a + b > 10) return `Fyll opp fra ${a} til 10. Legg så til resten av ${b}.`
    return `Start på ${Math.max(a, b)} og tell ${Math.min(a, b)} steg framover.`
  }
  if (op === '−') {
    if (a === b) return `Du har ${a} kuler og bruker alle. Hvor mange har du igjen?`
    if (a > 10 && a - b < 10 && b < 10) return `Gå først ned fra ${a} til 10. Trekk så fra resten av ${b}.`
    if (b > a / 2) return `Hvor mange steg er det fra ${b} opp til ${a}?`
    return `Start på ${a} og tell ${b} steg bakover.`
  }
  if (op === '÷') {
    if (b === 2) return `Finn halvparten av ${a}.`
    return `Hvilket tall må du gange med ${b} for å få ${a}?`
  }
  if (op === 'brøk') {
    if (a === 1) return `Del ${c} i ${b} like store deler. Hvor stor er én del?`
    if (a === b - 1) return `Del ${c} på ${b} for å finne én del. Trekk den fra ${c}.`
    return `Del ${c} på ${b} for å finne én del. Gang så med ${a}.`
  }
  return {
    add: `Trekk fra ${a} på begge sider av likhetstegnet.`,
    subtract: `Legg til ${a} på begge sider av likhetstegnet.`,
    missing: `Tell stegene fra ${b} opp til ${a}. Hvor mange steg tok du?`,
    multiply: `Del begge sider av likningen på ${a}.`,
    divide: `Gang begge sider av likningen med ${a}.`,
  }[kind]
}

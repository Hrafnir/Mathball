import test from 'node:test'
import assert from 'node:assert/strict'
import { createPractice, formatQuestion, hint } from '../src/practice.js'

const tables = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
const topics = [
  ['×', { tables }, 120],
  ['+', { addition: true }, 190],
  ['−', { subtraction: true }, 210],
  ['÷', { division: true }, 132],
  ['brøk', { fractions: true }, 171],
  ['algebra', { algebra: true }, 450],
]

function verify({ a, b, c, op, kind, answer }) {
  assert.ok([a, b, answer].every(Number.isInteger))
  assert.ok(a > 0 && b > 0 && answer >= 0)
  assert.ok(Math.max(a, b, answer) <= 144)
  switch (op) {
    case '×':
      assert.ok(tables.includes(a) && b <= 12)
      assert.equal(answer, a * b)
      break
    case '+':
      assert.equal(answer, a + b)
      assert.ok(answer <= 20)
      break
    case '−':
      assert.equal(answer, a - b)
      assert.ok(a <= 20)
      break
    case '÷':
      assert.ok(b >= 2 && b <= 12 && answer <= 12)
      assert.equal(answer * b, a)
      break
    case 'brøk':
      assert.ok(Number.isInteger(c) && c > 0 && c <= 100)
      assert.ok(a < b && [2, 3, 4, 5, 6, 8, 10].includes(b))
      assert.equal(c % b, 0)
      assert.equal(answer * b, c * a)
      for (let d = 2; d <= a; d++) assert.ok(a % d || b % d, 'Fraction must be reduced')
      break
    case 'algebra': {
      // Substitute the solution into the equation the student actually sees.
      const left = {
        add: [`x + ${a}`, answer + a],
        subtract: [`x − ${a}`, answer - a],
        missing: [`${a} − x`, a - answer],
        multiply: [`${a} × x`, a * answer],
        divide: [`x ÷ ${a}`, answer / a],
      }[kind]
      assert.equal(left[1], b)
      assert.ok(Math.max(a, b, answer) <= 100)
      return `${left[0]} = ${b}, x =`
    }
    default: assert.fail('Unexpected operation')
  }
  return op === 'brøk' ? `${a}/${b} av ${c} =` : `${a} ${op} ${b} =`
}

for (const [op, options, count] of topics) {
  test(`${op} has ${count} distinct solvable prompts with hints that work without the answer`, () => {
    const next = createPractice(options)
    const prompts = new Set()
    let last
    for (let i = 0; i < count; i++) {
      const q = next()
      assert.equal(q.op, op)
      const expected = verify(q)
      const { answer, ...publicFields } = q
      const wire = JSON.parse(JSON.stringify(publicFields))
      const fields = ['a', 'b', 'op']
      if (op === 'brøk') fields.push('c')
      if (op === 'algebra') fields.push('kind')
      assert.deepEqual(Object.keys(wire).sort(), fields.sort())
      assert.equal(formatQuestion(wire), expected)
      assert.equal(formatQuestion(q), expected)
      assert.equal(hint(wire), hint(q))
      assert.ok(hint(wire).length > 5)
      assert.doesNotMatch(hint(wire), /undefined|NaN|=|svaret er/i)
      assert.ok(!prompts.has(expected), expected)
      prompts.add(expected)
      last = expected
    }
    assert.equal(prompts.size, count)
    assert.notEqual(formatQuestion(next()), last)
  })
}

test('Short mixed sessions cover all enabled topics, tables, divisors and equation forms', () => {
  const next = createPractice(Object.assign({}, ...topics.map(([, options]) => options)))
  const ops = topics.map(([op]) => op).sort()
  const factors = [], divisors = [], forms = [], fractions = []
  let previous
  for (let round = 0; round < 19; round++) {
    const draws = Array.from({ length: ops.length }, next)
    assert.deepEqual(draws.map(q => q.op).sort(), ops)
    assert.notEqual(draws[0].op, previous)
    previous = draws.at(-1).op
    factors.push(draws.find(q => q.op === '×').a)
    divisors.push(draws.find(q => q.op === '÷').b)
    forms.push(draws.find(q => q.op === 'algebra').kind)
    const { a, b } = draws.find(q => q.op === 'brøk')
    fractions.push(`${a}/${b}`)
  }
  assert.equal(new Set(factors.slice(0, 10)).size, 10)
  assert.equal(new Set(divisors.slice(0, 11)).size, 11)
  assert.equal(new Set(forms.slice(0, 5)).size, 5)
  assert.equal(new Set(fractions).size, 19)
})

test('Table filters, repeated decks and simultaneous players remain independent', () => {
  assert.throws(() => createPractice({ tables: [2, 13] }))
  const next = createPractice({ tables: [8, 8, 11, 1, 13] })
  const prompts = new Set()
  for (let i = 0; i < 24; i++) {
    const q = next()
    assert.ok(q.a === 8 || q.a === 11)
    prompts.add(formatQuestion(q))
    Object.defineProperty(q, 'answer', { enumerable: false })
  }
  assert.equal(prompts.size, 24)
  const other = createPractice({ tables: [8, 11] })
  for (const draw of [next, other]) {
    for (let i = 0; i < 24; i++) {
      const q = draw()
      assert.ok(prompts.has(formatQuestion(q)))
      assert.equal(q.answer, q.a * q.b)
    }
  }
})

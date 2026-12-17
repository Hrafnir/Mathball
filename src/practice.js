// A shuffled deck keeps the selected tables evenly represented across reloads.
export function createPractice({tables, addition, subtraction}) {
  let deck = [], last
  const operations = []
  if (tables.length) operations.push('×')
  if (addition) operations.push('+')
  if (subtraction) operations.push('−')
  if (!operations.length) throw new Error('Velg minst én regneart.')
  function refill() {
    deck = []
    const repeats = Math.max(1,tables.length)
    for (let n=1;n<=12;n++) {
      for (const op of operations) {
        for (let i=0;i<repeats;i++) {
          let a = tables[i], b = n
          if (op !== '×') {
            a = 2 + Math.floor(Math.random()*18)
            b = 1 + Math.floor(Math.random() * (op==='+' ? 20-a : a))
          }
          deck.push({a,b,op, answer:op==='×' ? a*b : op==='+' ? a+b : a-b})
        }
      }
    }
    for (let i=deck.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1))
      ;[deck[i],deck[j]]=[deck[j],deck[i]]
    }
  }
  return function next() {
    if (!deck.length) refill()
    const at=deck.findIndex(q=>!last || q.a!==last.a || q.b!==last.b || q.op!==last.op)
    last=deck.splice(Math.max(0,at),1)[0]
    return last
  }
}

export function hint({a,b,op}) {
  if (op==='×') {
    if (b===1) return 'Et tall ganger 1 er tallet selv.'
    const k=b>10?10:b>5?5:Math.floor(b/2)
    return 'Del opp stykket: '+a+' × '+k+' + '+a+' × '+(b-k)
  }
  if (op==='+') return a<10 && a+b>10 ? 'Regn til 10 først. Legg så til '+(a+b-10)+'.' : 'Start på '+a+' og tell '+b+' opp.'
  return 'Start på '+a+' og tell '+b+' ned.'
}

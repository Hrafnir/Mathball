import { $, dialog, showDialog, closeDialog, ic, settings, save } from './ui.js'
import { arenas } from './arenas.js'
import createElement from 'lucide/dist/esm/createElement.mjs'
import Copy from 'lucide/dist/esm/icons/copy.mjs'
import ArrowLeftRight from 'lucide/dist/esm/icons/arrow-left-right.mjs'
import './lobby.css'

const symbol = icon => createElement(icon, { 'aria-hidden': 'true' }).outerHTML
const preview = `<div class="mp-preview">
  <img alt=""><div><strong></strong><span></span><span></span></div>
</div>`

function showPreview(options) {
  const arena = arenas[options.map] ?? arenas[0]
  const [mode, math] = dialog.querySelectorAll('.mp-preview span')
  const tables = options.tables || []
  const topics = []
  if (tables.length) {
    topics.push(tables.length === 10 ? '3–12-gangen' : tables.length === 1 ? tables[0] + '-gangen' : 'Ganging')
  }
  if (options.addition) topics.push('Pluss')
  if (options.subtraction) topics.push('Minus')
  const image = $('.mp-preview img')
  const src = './' + arena.id + '.jpg'
  if (image.getAttribute('src') !== src) image.src = src
  $('.mp-preview strong').textContent = arena.name
  mode.textContent = options.mode === 'time' ? 'Lagkamp · ' + options.minutes + ' min' : 'Sonekamp · ' + options.target + ' p'
  math.textContent = topics.join(' · ')
}

export function showMultiplayer({ code = '', onCreate, onJoin, onClose = closeDialog, error = '' }) {
  showDialog('Flerspiller', `
    <form id="mp-form" novalidate>
      <label for="room-name">Kallenavn</label>
      <input id="room-name" type="text" autocomplete="nickname" maxlength="16" required>
      <label for="join-code">Romkode</label>
      <div class="mp-row">
        <input id="join-code" type="text" inputmode="numeric" autocomplete="off"
          placeholder="6 sifre" pattern="[0-9]{6}" maxlength="6" required>
        <button id="join-room" class="secondary">Bli med ${ic('ArrowRight')}</button>
      </div>
      <p class="error" role="alert"></p>
      <h3 class="mp-divider">Eller lag et nytt rom</h3>
      ${preview}
      <p>Som vert velger du bane, spillmodus og matte i <b>Kampoppsett</b> på hovedmenyen.</p>
      <label class="mp-option">
        Fyll ledige plasser med boter
        <input type="checkbox" id="fill-bots" checked>
      </label>
      <button type="button" class="confirm" id="create-room">${ic('Users')} Opprett rom</button>
    </form>`, onClose, 'mp-entry')
  showPreview(settings)
  const nickname = $('#room-name'), pin = $('#join-code'), message = $('#mp-form .error')
  nickname.value = settings.name
  function updateCode(value) {
    pin.value = String(value).replace(/\D/g, '').slice(0, 6)
    const ready = pin.value.length === 6
    $('#join-room').className = ready ? 'confirm' : 'secondary'
    $('#create-room').className = ready ? 'secondary' : 'confirm'
  }
  updateCode(code)
  message.textContent = error
  pin.oninput = () => updateCode(pin.value)
  pin.onpaste = e => {
    const pasted = e.clipboardData.getData('text').replace(/\s/g, '')
    if (!/^\d{6}$/.test(pasted)) return
    e.preventDefault()
    updateCode(pasted)
    pin.dispatchEvent(new Event('input', { bubbles: true }))
  }
  $('#mp-form').oninput = e => {
    message.textContent = ''
    e.target.removeAttribute('aria-invalid')
  }
  function submit(join) {
    const name = nickname.value.trim()
    const invalid = !name || name.length > 16 ? nickname : join && !/^\d{6}$/.test(pin.value) ? pin : null
    if (invalid) {
      message.textContent = invalid === nickname ? 'Velg et kallenavn på 1–16 tegn.' : 'Skriv inn de seks sifrene i romkoden.'
      invalid.setAttribute('aria-invalid', 'true')
      invalid.focus()
      return
    }
    settings.name = name
    save()
    if (join) onJoin(name, pin.value)
    else onCreate(name, $('#fill-bots').checked)
  }
  $('#mp-form').onsubmit = event => { event.preventDefault(); submit(true) }
  $('#create-room').onclick = () => submit(false)
  nickname.focus({ preventScroll: true })
  nickname.select()
}

const teamList = (color, label) => `<section class="mp-team t-${color}">
  <h3>${label} <span></span></h3>
  <ul aria-label="${label}">${'<li></li>'.repeat(4)}</ul>
</section>`
const copyLabel = symbol(Copy) + ' Kopier lenke'

function openRoom(code) {
  showDialog('Venterom', `
    <div class="mp-invite">
      <div><span>Romkode</span><strong id="room-code"></strong></div>
      <button id="copy-invite" class="choice" aria-live="polite">${copyLabel}</button>
    </div>
    <p class="error" id="copy-error" role="status"></p>
    ${preview}
    <div class="mp-teams" aria-live="polite">
      ${teamList('blue', 'Blått lag')}${teamList('orange', 'Oransje lag')}
    </div>
    <div class="mp-row">
      <span id="room-fill"></span>
      <button id="switch-team" class="choice">${symbol(ArrowLeftRight)} Bytt lag</button>
    </div>
    <p id="room-status" role="status"></p>
    <button class="confirm" id="start-room">${ic('Play')} Start kamp</button>
    <button id="leave-room" class="sub-link">Forlat rommet</button>`,
    () => $('#leave-room').onclick(), 'mp-room')
  $('#close').setAttribute('aria-label', 'Forlat rommet')
  $('#room-code').textContent = code
  $('#copy-invite').focus({ preventScroll: true })
}

function updateSlot(slot, player, room) {
  const mine = player?.id === room.self
  const state = JSON.stringify([player?.name, player?.connected, mine, player?.id === room.host])
  if (slot.dataset.state === state) return
  slot.dataset.state = state
  slot.classList.toggle('mp-me', mine)
  slot.classList.toggle('mp-empty', !player)
  slot.classList.toggle('mp-offline', !!player && !player.connected)
  if (!player) {
    slot.textContent = 'Ledig plass'
    return
  }
  const name = document.createElement('bdi')
  name.title = name.textContent = player.name
  slot.replaceChildren(name)
  if (player.id === room.host) {
    const host = document.createElement('span')
    host.className = 'mp-host'
    host.title = 'Vert'
    host.innerHTML = ic('Star') + '<span>Vert</span>'
    slot.append(host)
  }
  if (mine || !player.connected) {
    const badge = document.createElement('small')
    badge.textContent = !player.connected ? 'Frakoblet' : 'Du'
    slot.append(badge)
  }
}

async function copyInvite(button, onCopy) {
  if (button.ariaBusy === 'true') return
  button.ariaBusy = 'true'
  let copied = false
  try { copied = await onCopy() } catch {}
  if (!button.isConnected) return
  button.ariaBusy = 'false'
  $('#copy-error').textContent = copied ? '' : 'Kunne ikke kopiere lenken. Del romkoden i stedet.'
  button.innerHTML = copied ? ic('Check') + ' Kopiert!' : copyLabel
  if (copied) setTimeout(() => { button.innerHTML = copyLabel }, 2400)
}

export function showRoom(room, { onStart, onLeave = closeDialog, onTeam, onCopy }) {
  const { code, self, host, roster, settings: options } = room
  // Keep keyboard focus, scroll position and copy feedback during roster updates.
  if (!dialog.open || $('#room-code')?.textContent !== String(code)) {
    openRoom(code)
  }
  showPreview(options)
  const connected = roster.filter(p => p.connected)
  const blueCount = connected.filter(p => p.id < 4).length
  const orangeCount = connected.length - blueCount
  const waiting = connected.length < 2 ? 'Venter på minst én spiller til.'
    : !options.bots && !(blueCount && orangeCount) ? 'Begge lag må ha minst én spiller.' : ''
  $('.mp-team.t-blue h3 span').textContent = blueCount + '/4'
  $('.mp-team.t-orange h3 span').textContent = orangeCount + '/4'
  dialog.querySelectorAll('.mp-team li').forEach((slot, id) => {
    updateSlot(slot, roster.find(p => p.id === id), room)
  })
  $('#room-fill').textContent = options.bots ? 'Boter fyller ledige plasser' : 'Ingen boter'
  $('#switch-team').disabled = roster.filter(p => (p.id < 4) !== (self < 4)).length >= 4
  $('#switch-team').onclick = () => onTeam()
  $('#room-status').textContent = waiting || (self === host ? '' : 'Venter på at verten starter kampen.')
  $('#start-room').hidden = self !== host
  $('#start-room').disabled = self !== host || !!waiting
  $('#start-room').onclick = () => onStart()
  $('#copy-invite').onclick = event => copyInvite(event.currentTarget, onCopy)
  $('#leave-room').onclick = () => onLeave()
}

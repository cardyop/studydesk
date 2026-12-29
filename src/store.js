// Everything StudyDesk knows and does, without any of the drawing.
// Tasks and subjects live in localStorage under the same keys as version 2.0.
import { useSyncExternalStore } from 'react'

const KEY = 'studydesk_tasks', SUBJECTS_KEY = 'studydesk_subjects', THEME_KEY = 'studydesk_theme'
const COLORS = ['#3b6fd4', '#3f8f6b', '#c27a2c', '#8a5fc0', '#c2554d', '#2f8c9c', '#b0558a', '#6f7f36', '#5b6b85', '#a0683f']
export const REPEATS = { day: 'Every day', week: 'Every week', fortnight: 'Every 2 weeks', month: 'Every month' }
export const PRIORITIES = { high: 'High', mid: 'Medium', low: 'Low' }
const HOUR = 60 * 60 * 1000, DAY = 24 * HOUR
export const desktop = window.studydeskApp // only there in the desktop app

let tasks = read(KEY, list => list)
let subjects = read(SUBJECTS_KEY, cleanSubjects) // [{ name, color }]
let toast = null // { msg, action, onAction }
let toastTimer

// --- Telling the page about changes ---
const listeners = new Set()
let snapshot
function changed() {
  rememberSubjects()
  snapshot = { tasks, subjects, toast }
  listeners.forEach(tell => tell())
}
const subscribe = tell => { listeners.add(tell); return () => listeners.delete(tell) }
export const useStore = () => useSyncExternalStore(subscribe, () => snapshot)

// --- Saving ---
function read(key, clean) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(saved) ? clean(saved) : []
  } catch { return [] }
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(tasks))
  changed()
}

function saveSubjects() {
  localStorage.setItem(SUBJECTS_KEY, JSON.stringify(subjects))
}

// Another tab changed the tasks: show them here too.
window.addEventListener('storage', e => {
  if (e.key !== KEY && e.key !== SUBJECTS_KEY) return
  tasks = read(KEY, list => list)
  subjects = read(SUBJECTS_KEY, cleanSubjects)
  changed()
})

function newId() {
  let id = Date.now()
  while (tasks.some(t => t.id === id)) id++
  return id
}

export function say(msg, action, onAction) {
  toast = { msg, action, onAction }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(hideToast, action ? 7000 : 3000)
  changed()
}

export function hideToast() {
  toast = null
  changed()
}

// --- Subjects ---
function cleanSubjects(list) {
  return (Array.isArray(list) ? list : [])
    .filter(s => s && typeof s.name === 'string' && s.name.trim() && /^#[0-9a-f]{6}$/i.test(s.color))
    .map(s => ({ name: s.name, color: s.color }))
}

export const sameSubject = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase()
export const findSubject = name => subjects.find(s => sameSubject(s.name, name))
export const colorOf = name => findSubject(name)?.color || '#6b7280'
export const nextColor = () => COLORS.find(c => !subjects.some(s => s.color === c)) || COLORS[subjects.length % COLORS.length]

// Remembers every subject in use, including those from tasks made in older versions.
function rememberSubjects() {
  const before = subjects.length
  for (const t of tasks) if (String(t.subject || '').trim() && !findSubject(t.subject)) subjects = [...subjects, { name: String(t.subject).trim(), color: nextColor() }]
  if (subjects.length !== before) saveSubjects()
}

export function recolorSubject(name, color) {
  subjects = subjects.map(s => sameSubject(s.name, name) ? { ...s, color } : s)
  saveSubjects(); changed()
}

export function forgetSubject(name) {
  subjects = subjects.filter(s => !sameSubject(s.name, name))
  saveSubjects(); changed()
}

// --- Dates ---
export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const dueAt = task => new Date(`${task.date}T${task.time || '23:59'}`)
export const isOverdue = task => !task.done && dueAt(task) < new Date()

export function formatTime(t) {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

export function showDate(date) {
  const d = new Date(`${date}T00:00`)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })
}

const daysAway = date => Math.round((new Date(`${date}T00:00`) - new Date(`${localDate()}T00:00`)) / DAY)

// "Today", "In 3 days", "2 days late" and so on.
export function relativeDue(task) {
  const n = daysAway(task.date)
  if (isOverdue(task)) return n === 0 ? 'Late today' : n === -1 ? '1 day late' : `${-n} days late`
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  return n > 0 ? `In ${n} days` : `${-n} ${n === -1 ? 'day' : 'days'} ago`
}

export function groupOf(task) {
  if (task.done) return 'Completed'
  if (isOverdue(task)) return 'Overdue'
  const n = daysAway(task.date)
  return n === 0 ? 'Today' : n <= 7 ? 'Next 7 days' : 'Later'
}

// Nearest deadline first; finished work goes last, newest first.
export const byDeadline = (a, b) => a.done - b.done || (a.done ? dueAt(b) - dueAt(a) : dueAt(a) - dueAt(b))

export function matches(task, search) {
  const text = [task.desc, task.subject, task.notes || '', ...(task.steps || []).map(s => s.text)].join('\n').toLowerCase()
  return search.toLowerCase().split(/\s+/).every(word => text.includes(word))
}

// --- Adding and editing ---
export function saveTask(id, form) {
  const { date, time, repeat, priority } = form
  const known = findSubject(form.subject)
  const subject = known ? known.name : form.subject.trim()
  subjects = known ? subjects.map(s => s === known ? { ...s, color: form.color } : s) : [...subjects, { name: subject, color: form.color }]
  saveSubjects()

  const old = tasks.find(t => t.id === id)
  const task = old ? { ...old } : { id: newId(), done: false }

  // A step that is still in the list keeps its tick.
  const ticked = (task.steps || []).filter(s => s.done).map(s => s.text)
  const steps = form.steps.split('\n').map(s => s.trim()).filter(Boolean).map(text => {
    const i = ticked.indexOf(text)
    if (i >= 0) ticked.splice(i, 1)
    return { text, done: i >= 0 }
  })
  // Remembers the 31st, so a monthly task goes back to it after a shorter month.
  if (repeat === 'month' && (task.date !== date || !task.monthDay)) task.monthDay = Number(date.slice(8))
  if (repeat !== 'month') delete task.monthDay
  const moved = task.date !== date || task.time !== time
  Object.assign(task, { desc: form.desc.trim(), subject, date, time, repeat, steps, notes: form.notes.trim(), priority, updated: Date.now() })
  delete task.sample // once edited, it is the student's own task
  if (moved) task.reminded = remindersGone(task)
  tasks = old ? tasks.map(t => t === old ? task : t) : [...tasks, task]
  save()
  say(old ? 'Changes saved' : 'Task added')
}

// Reminders whose moment has already passed, so saving a task never sets one off.
function remindersGone(task) {
  const left = dueAt(task) - Date.now()
  return { day: left <= DAY, hour: left <= HOUR }
}

// --- Repeating tasks ---
// The next date that is still to come, so catching up late does not leave a pile of old copies.
function nextDate(task) {
  let [y, m, d] = task.date.split('-').map(Number)
  let date
  do {
    if (task.repeat === 'month') {
      m++
      const last = new Date(y, m, 0).getDate()
      date = localDate(new Date(y, m - 1, Math.min(task.monthDay || d, last)))
    } else {
      d += { day: 1, week: 7, fortnight: 14 }[task.repeat]
      date = localDate(new Date(y, m - 1, d))
    }
  } while (dueAt({ date, time: task.time }) <= new Date())
  return date
}

// --- Task buttons ---
export function toggleDone(id) {
  const old = tasks.find(t => t.id === id)
  if (!old) return
  const t = { ...old, done: !old.done, updated: Date.now() }
  tasks = tasks.map(x => x === old ? t : x)
  if (t.done && REPEATS[t.repeat]) {
    const { next: _, ...copy } = t
    const next = { ...copy, id: newId(), done: false, date: nextDate(t), steps: (t.steps || []).map(s => ({ text: s.text, done: false })) }
    next.reminded = remindersGone(next)
    tasks = [...tasks, next]
    t.next = { id: next.id, updated: next.updated, repeat: t.repeat }
    t.repeat = ''
    say(`Completed. The next one is due ${showDate(next.date)}.`, 'Undo', () => toggleDone(id))
  } else if (t.done) {
    say('Task completed', 'Undo', () => toggleDone(id))
  } else {
    toast = null // its Undo no longer applies
    if (t.next) {
      // Ticked by mistake: take the next copy away again, unless it has been changed since.
      const next = tasks.find(x => x.id === t.next.id)
      if (next && !next.done && next.updated === t.next.updated) {
        tasks = tasks.filter(x => x !== next)
        t.repeat = t.next.repeat
      }
      delete t.next
    }
  }
  save()
}

export function toggleStep(id, i) {
  tasks = tasks.map(t => t.id !== id ? t : { ...t, updated: Date.now(), steps: t.steps.map((s, n) => n === i ? { ...s, done: !s.done } : s) })
  save()
}

export function deleteTask(id) {
  const gone = tasks.find(t => t.id === id)
  if (!gone) return
  tasks = tasks.filter(t => t.id !== id)
  save()
  say('Task deleted', 'Undo', () => {
    if (!tasks.some(t => t.id === id)) tasks = [...tasks, gone]
    save()
  })
}

// --- Sample tasks, only added when the student asks for them ---
export function addSamples() {
  const on = (days, time) => { const d = new Date(); d.setDate(d.getDate() + days); return { date: localDate(d), time } }
  const step = (text, done = false) => ({ text, done })
  const list = [
    { desc: 'Submit lab record: CPU scheduling simulations', subject: 'Operating Systems', priority: 'high', ...on(-2, '17:00'), steps: [step('FCFS and SJF output', true), step('Round robin output', true), step('Gantt charts'), step('Get it signed by the lab instructor')] },
    { desc: 'Normalise the library schema to BCNF', subject: 'Database Systems', priority: 'high', ...on(0, '23:59'), steps: [step('List functional dependencies', true), step('Decompose to 3NF'), step('Check for lossless join')], notes: 'Use the ER diagram from Tuesday’s tutorial.' },
    { desc: 'Problem set 6: graph colouring and planarity', subject: 'Discrete Mathematics', priority: 'mid', ...on(1, '10:00'), repeat: 'week' },
    { desc: 'Read the chapters on paging and TLBs', subject: 'Operating Systems', priority: 'low', ...on(3, '20:00'), notes: 'Free online: https://pages.cs.wisc.edu/~remzi/OSTEP/' },
    { desc: 'Wireshark capture and TCP handshake write-up', subject: 'Computer Networks', priority: 'mid', ...on(5, '16:30'), steps: [step('Capture the traffic', true), step('Annotate SYN, SYN-ACK and ACK'), step('Write two pages of analysis')] },
    { desc: 'Rehearse the seminar talk on renewable microgrids', subject: 'Technical Communication', priority: 'mid', ...on(6, '09:15') },
    { desc: 'Mini project report: hostel mess feedback portal', subject: 'Database Systems', priority: 'high', ...on(16, '17:00'), steps: [step('Agree on scope with the team', true), step('Build the schema and queries'), step('Write the report'), step('Prepare the viva slides')] },
    { desc: 'Quiz 2 revision: subnetting and CIDR', subject: 'Computer Networks', priority: 'mid', ...on(-4, '11:00'), done: true },
    { desc: 'Draft a formal complaint letter', subject: 'Technical Communication', priority: 'low', ...on(-6, '15:00'), done: true },
  ]
  for (const t of list) tasks = [...tasks, { done: false, repeat: '', steps: [], notes: '', ...t, id: newId(), sample: true, updated: Date.now(), reminded: { day: true, hour: true } }]
  save()
}

export function clearSamples() {
  const names = tasks.filter(t => t.sample).map(t => t.subject)
  tasks = tasks.filter(t => !t.sample)
  subjects = subjects.filter(s => !names.some(n => sameSubject(n, s.name)) || tasks.some(t => sameSubject(t.subject, s.name)))
  saveSubjects(); save()
}

// --- Reminders: a day before and an hour before each deadline ---
function notify(title, body) {
  if (desktop) { desktop.remind(title, body); return true }
  if (!('Notification' in window) || Notification.permission !== 'granted') return false
  try {
    const n = new Notification(title, { body, tag: title + body })
    n.onclick = () => { window.focus(); n.close() }
    return true
  } catch { return false } // some phone browsers do not allow this
}

function minutesLeft(ms) {
  const m = Math.max(1, Math.round(ms / 60000))
  return m === 60 ? 'in 1 hour' : `in ${m} minute${m === 1 ? '' : 's'}`
}

export function checkReminders() {
  tasks = read(KEY, list => list) // another tab may have changed or already announced something
  let told = false
  for (const t of tasks) {
    const left = dueAt(t) - Date.now()
    if (t.done || t.sample || !(left > 0) || left > DAY) continue
    const kind = left <= HOUR ? 'hour' : 'day'
    if ((t.reminded || {})[kind]) continue
    const day = t.date === localDate() ? 'today' : 'tomorrow'
    const when = kind === 'hour' ? minutesLeft(left) : `${day} at ${formatTime(t.time || '23:59')}`
    if (notify(`Due ${when}`, `${t.subject}: ${t.desc}`)) {
      t.reminded = { day: true, hour: kind === 'hour' }
      told = true
    }
  }
  if (told) save()
  else changed()
}

export const reminderState = () => desktop ? 'desktop' : !('Notification' in window) ? 'none' : Notification.permission

// --- Backup ---
export function exportTasks() {
  if (!tasks.length) return say('There are no tasks to back up yet')
  const data = JSON.stringify({ app: 'studydesk', version: 2, tasks, subjects }, null, 2)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  a.download = `studydesk-backup-${localDate()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

function cleanTask(t) {
  if (!t || !Number.isSafeInteger(t.id) || typeof t.desc !== 'string' || typeof t.subject !== 'string') return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date) || (t.time && !/^\d{2}:\d{2}$/.test(t.time)) || isNaN(dueAt(t))) return null
  const next = t.next && Number.isSafeInteger(t.next.id) && Object.hasOwn(REPEATS, t.next.repeat) ? { id: t.next.id, updated: Number(t.next.updated) || 0, repeat: t.next.repeat } : undefined
  return {
    notes: typeof t.notes === 'string' ? t.notes : '',
    steps: (Array.isArray(t.steps) ? t.steps : []).filter(s => s && typeof s.text === 'string').map(s => ({ text: s.text, done: s.done === true })),
    repeat: Object.hasOwn(REPEATS, t.repeat || '') ? t.repeat : '',
    ...(t.monthDay >= 1 && t.monthDay <= 31 && { monthDay: Math.floor(t.monthDay) }),
    ...(next && { next }),
    ...(t.sample === true && { sample: true }),
    id: t.id, desc: t.desc, subject: t.subject, date: t.date, time: t.time || '',
    priority: Object.hasOwn(PRIORITIES, t.priority) ? t.priority : 'mid',
    done: t.done === true, updated: Number(t.updated) || 0,
    reminded: { day: t.reminded?.day === true, hour: t.reminded?.hour === true },
  }
}

// Adds the backup to what is here. If a task is in both, the most recently changed one is kept.
export async function importTasks(file) {
  let found, colors
  try { ({ tasks: found, subjects: colors } = JSON.parse(await file.text())) } catch { /* handled below */ }
  if (!Array.isArray(found)) return say('That is not a StudyDesk backup')

  for (const s of cleanSubjects(colors)) if (!findSubject(s.name)) subjects = [...subjects, s]
  saveSubjects()

  let added = 0, updated = 0, skipped = 0
  for (const raw of found) {
    const t = cleanTask(raw)
    if (!t) { skipped++; continue }
    const old = tasks.find(x => x.id === t.id)
    if (!old) { tasks = [...tasks, t]; added++ }
    else if (t.updated > (old.updated || 0)) { tasks = tasks.map(x => x === old ? t : x); updated++ }
  }
  save()
  say(`Backup restored: ${added} added, ${updated} updated${skipped ? `, ${skipped} unreadable` : ''}`)
}

// --- Theme ---
export const getTheme = () => document.documentElement.dataset.theme
export function setTheme(theme) {
  localStorage.setItem(THEME_KEY, theme)
  document.documentElement.dataset.theme = theme
}

changed()

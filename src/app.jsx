import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bell, BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, CircleCheck, Clock, Download, Inbox, ListChecks, Pencil,
  Plus, Repeat, Search, Settings as Gear, SignalHigh, SignalLow, SignalMedium, StickyNote, Trash2, TriangleAlert, Upload, X,
} from 'lucide-react'
import {
  PRIORITIES, REPEATS, addSamples, byDeadline, checkReminders, clearSamples, colorOf, deleteTask, desktop, dueAt, exportTasks,
  findSubject, forgetSubject, formatTime, getTheme, groupOf, hideToast, importTasks, isOverdue, localDate, matches, nextColor,
  recolorSubject, relativeDue, reminderState, sameSubject, saveTask, setTheme, showDate, toggleDone, toggleStep, useStore,
} from './store.js'

const cx = (...names) => names.filter(Boolean).join(' ')
const priorityOf = task => Object.hasOwn(PRIORITIES, task.priority) ? task.priority : 'mid'

const TABS = {
  all: ['All', () => true],
  pending: ['Pending', t => !t.done],
  today: ['Today', t => groupOf(t) === 'Today'],
  overdue: ['Overdue', isOverdue],
  done: ['Completed', t => t.done],
}

// --- Small pieces ---
const Dot = ({ color }) => <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />

function Priority({ value }) {
  const [Icon, color] = { high: [SignalHigh, 'text-bad'], mid: [SignalMedium, 'text-warn'], low: [SignalLow, 'text-muted'] }[value]
  return <span className="flex items-center gap-1 text-xs"><Icon size={16} className={color} aria-hidden />{PRIORITIES[value]}</span>
}

function Tick({ task }) {
  return (
    <button role="checkbox" aria-checked={task.done} aria-label={`Completed: ${task.desc}`} onClick={() => toggleDone(task.id)}
      className={cx('relative z-10 inline-flex size-[18px] shrink-0 items-center justify-center rounded border transition-colors before:absolute before:-inset-2',
        task.done ? 'border-good bg-good text-surface' : 'border-line-strong bg-surface text-transparent hover:border-good hover:text-good')}>
      <Check size={12} strokeWidth={3} aria-hidden />
    </button>
  )
}

function Bar({ value, total }) {
  return <div className="h-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-good transition-[width]" style={{ width: `${total ? value / total * 100 : 0}%` }} /></div>
}

function Segmented({ options, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="flex h-8 rounded-md border border-line bg-surface p-0.5">
      {Object.entries(options).map(([key, name]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
          className={cx('flex-1 rounded px-3 text-xs font-medium whitespace-nowrap transition-colors', value === key ? 'bg-ink text-surface' : 'text-muted hover:text-ink')}>{name}</button>
      ))}
    </div>
  )
}

// Makes web addresses clickable and keeps everything else as plain text.
function Linkified({ text }) {
  return String(text).split(/(https?:\/\/[^\s<>"']+)/i).map((part, i) => {
    if (i % 2 === 0) return part
    const end = part.match(/[.,;:!?)\]]*$/)[0]
    const url = part.slice(0, part.length - end.length)
    return <span key={i}><a href={url} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">{url}</a>{end}</span>
  })
}

// A panel from the right, or a box in the middle. The browser keeps the keyboard inside it.
function Dialog({ label, onClose, center, children }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const d = ref.current
    d.showModal()
    d.querySelector('[data-autofocus]')?.focus()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={label} onCancel={e => { if (e.target !== ref.current) return; e.preventDefault(); onClose() }} onMouseDown={e => e.target === ref.current && onClose()}
      className={cx('sheet fixed overflow-hidden border-line bg-surface p-0 text-ink', center
        ? 'm-auto max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-lg rounded-lg border'
        : 'my-0 mr-0 ml-auto h-dvh max-h-none w-full max-w-none border-l sm:w-[440px]')}>
      <div className={cx('flex flex-col', center ? 'max-h-[calc(100dvh-34px)]' : 'h-full')}>{children}</div>
    </dialog>
  )
}

function DialogHead({ title, onClose, children }) {
  return (
    <div className="flex h-14 shrink-0 items-center gap-1 border-b border-line pr-3 pl-6">
      <h2 className="flex-1 truncate font-semibold">{title}</h2>
      {children}
      <button className="icon-btn" aria-label="Close" title="Close" onClick={onClose}><X size={16} /></button>
    </div>
  )
}

// --- Task details ---
function Details({ task, onEdit, onClose }) {
  const steps = task.steps || [], done = steps.filter(s => s.done).length
  const row = (name, value) => <div className="flex min-h-8 items-center gap-4"><dt className="w-20 shrink-0 text-xs text-muted">{name}</dt><dd className="min-w-0 break-words">{value}</dd></div>
  return <>
    <DialogHead title="Task details" onClose={onClose}>
      <button className="icon-btn" aria-label="Edit task" title="Edit" onClick={onEdit}><Pencil size={16} /></button>
      <button className="icon-btn hover:text-bad" aria-label="Delete task" title="Delete" onClick={() => { onClose(); deleteTask(task.id) }}><Trash2 size={16} /></button>
    </DialogHead>
    <div className="flex-1 space-y-6 overflow-y-auto p-6">
      <h3 className={cx('text-lg leading-6 font-semibold break-words whitespace-pre-wrap', task.done && 'text-muted line-through')}>{task.desc}</h3>
      <dl className="border-y border-line py-2">
        {row('Due', <span className={cx(isOverdue(task) && 'text-bad')}>{showDate(task.date)}{task.time && `, ${formatTime(task.time)}`}<span className={cx('ml-2 text-xs', !isOverdue(task) && 'text-muted')}>{!task.done && relativeDue(task)}</span></span>)}
        {row('Subject', <span className="inline-flex items-center gap-2"><Dot color={colorOf(task.subject)} />{task.subject}</span>)}
        {row('Priority', <Priority value={priorityOf(task)} />)}
        {REPEATS[task.repeat] && row('Repeats', REPEATS[task.repeat])}
      </dl>
      {steps.length > 0 && <section>
        <div className="mb-2 flex justify-between"><h4 className="font-medium">Steps</h4><span className="text-xs text-muted">{done} of {steps.length} done</span></div>
        <Bar value={done} total={steps.length} />
        <div className="mt-2">
          {steps.map((s, i) => (
            <label key={i} className="-mx-2 flex cursor-pointer items-start gap-3 rounded-md px-2 py-2 transition-colors hover:bg-hover">
              <input type="checkbox" checked={s.done} onChange={() => toggleStep(task.id, i)} className="mt-0.5 size-4 shrink-0 accent-good" />
              <span className={cx('min-w-0 break-words', s.done && 'text-muted line-through')}>{s.text}</span>
            </label>
          ))}
        </div>
      </section>}
      {task.notes && <section><h4 className="mb-2 font-medium">Notes</h4><p className="leading-6 break-words whitespace-pre-wrap"><Linkified text={task.notes} /></p></section>}
    </div>
    <div className="flex gap-2 border-t border-line px-6 py-4">
      <button data-autofocus className={cx('btn flex-1', !task.done && 'btn-primary')} onClick={() => { onClose(); toggleDone(task.id) }}>{task.done ? 'Mark as not completed' : <><Check size={16} />Mark as completed</>}</button>
      <button className="btn" onClick={onEdit}>Edit</button>
    </div>
  </>
}

// --- Adding and editing ---
function TaskForm({ task, date, subject, subjects, dirty, onDone, onClose }) {
  const [form, setForm] = useState(() => {
    const name = task?.subject ?? subject ?? ''
    return {
      desc: task?.desc ?? '', subject: name, color: findSubject(name)?.color ?? nextColor(),
      date: task?.date ?? date ?? localDate(), time: task ? task.time || '' : '23:59', priority: task ? priorityOf(task) : 'mid',
      repeat: task?.repeat || '', steps: (task?.steps || []).map(s => s.text).join('\n'), notes: task?.notes || '',
    }
  })
  const [errors, setErrors] = useState({})
  const box = useRef()
  const set = change => { dirty.current = true; setForm({ ...form, ...change }); setErrors({}) }

  function submit(e) {
    e.preventDefault()
    const missing = {
      ...(!form.desc.trim() && { desc: 'Describe the work' }),
      ...(!form.subject.trim() && { subject: 'Add a subject' }),
      ...(!form.date && { date: 'Pick a due date' }),
    }
    setErrors(missing)
    const first = Object.keys(missing)[0]
    if (first) return box.current.querySelector(`#task-${first}`).focus()
    saveTask(task?.id, form)
    onDone()
  }

  const field = name => ({ id: `task-${name}`, className: 'field', value: form[name], onChange: e => set({ [name]: e.target.value }), 'aria-invalid': !!errors[name], 'aria-describedby': errors[name] && `error-${name}` })
  const error = name => errors[name] && <p id={`error-${name}`} className="mt-1 text-xs text-bad">{errors[name]}</p>

  return (
    <form ref={box} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-6">
        <div>
          <label className="label" htmlFor="task-desc">What’s the work?</label>
          <textarea {...field('desc')} data-autofocus rows={3} placeholder="Write the introduction for the sociology essay" />
          {error('desc')}
        </div>
        <div>
          <label className="label" htmlFor="task-subject">Subject</label>
          <div className="flex gap-2">
            <input {...field('subject')} list="subject-list" autoComplete="off" placeholder="Pick one, or type a new one"
              onChange={e => set({ subject: e.target.value, color: findSubject(e.target.value)?.color ?? nextColor() })} />
            <input type="color" value={form.color} onChange={e => set({ color: e.target.value })} aria-label="Colour for this subject" title="Colour for this subject" className="h-auto w-10 shrink-0 rounded-md border border-line bg-surface p-1" />
          </div>
          <datalist id="subject-list">{subjects.map(s => <option key={s.name} value={s.name} />)}</datalist>
          {error('subject')}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div><label className="label" htmlFor="task-date">Due date</label><input {...field('date')} type="date" />{error('date')}</div>
          <div><label className="label" htmlFor="task-time">Due time</label><input {...field('time')} type="time" /></div>
        </div>
        <div><span className="label">Priority</span><Segmented label="Priority" options={{ low: 'Low', mid: 'Medium', high: 'High' }} value={form.priority} onChange={priority => set({ priority })} /></div>
        <div>
          <label className="label" htmlFor="task-repeat">Repeat</label>
          <select {...field('repeat')}><option value="">Does not repeat</option>{Object.entries(REPEATS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>
        </div>
        <div><label className="label" htmlFor="task-steps">Steps, one on each line</label><textarea {...field('steps')} rows={4} placeholder={'Collect readings\nDraw the graph\nWrite the conclusion'} /></div>
        <div><label className="label" htmlFor="task-notes">Notes and links</label><textarea {...field('notes')} rows={3} placeholder="Web addresses starting with https:// become links" /></div>
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary">{task ? 'Save changes' : 'Add task'}</button>
      </div>
    </form>
  )
}

// --- Settings ---
function Settings({ tasks, subjects, onClose }) {
  const [theme, pickTheme] = useState(getTheme)
  const [reminders, setReminders] = useState(reminderState)
  const [startup, setStartup] = useState(null) // null when this computer does not support it
  const file = useRef()
  useEffect(() => { desktop?.getStartup().then(setStartup) }, [])
  const section = (title, children) => <section className="space-y-3 border-b border-line p-6 last:border-0"><h3 className="font-medium">{title}</h3>{children}</section>
  return <>
    <DialogHead title="Settings" onClose={onClose} />
    <div className="overflow-y-auto">
      {section('Theme', <Segmented label="Theme" options={{ auto: 'Same as device', light: 'Light', dark: 'Dark' }} value={theme} onChange={t => { setTheme(t); pickTheme(t) }} />)}
      {section('Reminders', <>
        <p className="text-muted">{{
          desktop: 'Reminders arrive a day and an hour before each deadline, even with this window closed. Quit from the tray icon to stop them.',
          granted: 'Reminders arrive a day and an hour before each deadline while StudyDesk is open in a tab.',
          default: 'Get a reminder a day and an hour before each deadline while StudyDesk is open in a tab.',
          denied: 'Reminders are blocked. Allow notifications for this site in your browser settings to get them.',
          none: 'This browser cannot show reminders.',
        }[reminders]}</p>
        {reminders === 'default' && <button className="btn" onClick={async () => { await Notification.requestPermission(); setReminders(reminderState()); checkReminders() }}><Bell size={16} />Turn on reminders</button>}
        {startup !== null && <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="size-4 accent-accent" checked={startup} onChange={async e => setStartup(await desktop.setStartup(e.target.checked))} />Open StudyDesk when I log in</label>}
      </>)}
      {subjects.length > 0 && section('Subjects', <ul className="divide-y divide-line rounded-md border border-line">
        {subjects.map(s => (
          <li key={s.name} className="flex h-10 items-center gap-3 px-3">
            <input type="color" value={s.color} onChange={e => recolorSubject(s.name, e.target.value)} aria-label={`Colour for ${s.name}`} className="size-6 shrink-0 rounded border-0 bg-transparent p-0" />
            <span className="flex-1 truncate">{s.name}</span>
            {tasks.some(t => sameSubject(t.subject, s.name))
              ? <span className="text-xs text-muted">{tasks.filter(t => sameSubject(t.subject, s.name)).length} in use</span>
              : <button className="icon-btn -mr-2" aria-label={`Remove ${s.name}`} title="Remove" onClick={() => forgetSubject(s.name)}><X size={16} /></button>}
          </li>
        ))}
      </ul>)}
      {section('Backup', <>
        <p className="text-muted">Tasks are kept only on this device. Save a backup to move them or keep them safe.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => { onClose(); exportTasks() }}><Download size={16} />Save a backup</button>
          <button className="btn" onClick={() => file.current.click()}><Upload size={16} />Restore a backup</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files[0]; if (f) { onClose(); importTasks(f) } }} />
        </div>
      </>)}
    </div>
  </>
}

// --- The task table ---
const COLUMNS = 'lg:grid-cols-[18px_minmax(0,1fr)_176px_88px_176px]'

function Row({ task, onOpen }) {
  const steps = task.steps || [], late = isOverdue(task)
  return (
    <li className={cx('relative grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-hover lg:min-h-12 lg:py-2', COLUMNS)}>
      <Tick task={task} />
      <div className="flex min-w-0 items-center gap-3">
        <button onClick={() => onOpen(task.id)} className={cx('line-clamp-2 text-left font-medium break-words lg:line-clamp-1 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent', task.done && 'font-normal text-muted line-through')}>{task.desc}</button>
        <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
          {steps.length > 0 && <span className="inline-flex items-center gap-1" title="Steps done"><ListChecks size={14} aria-hidden />{steps.filter(s => s.done).length}/{steps.length}</span>}
          {task.notes && <StickyNote size={14} aria-label="Has notes" />}
          {REPEATS[task.repeat] && <Repeat size={14} aria-label={REPEATS[task.repeat]} />}
        </span>
      </div>
      <span className="col-start-2 row-start-2 flex min-w-0 items-center gap-2 text-xs text-muted lg:col-start-auto lg:row-start-auto lg:text-ink"><Dot color={colorOf(task.subject)} /><span className="truncate">{task.subject}</span></span>
      <span className="col-start-3 row-start-1 lg:col-start-auto lg:row-start-auto"><Priority value={priorityOf(task)} /></span>
      <span className={cx('col-start-3 row-start-2 text-right text-xs lg:col-start-auto lg:row-start-auto', late && 'text-bad')}>
        <span className="hidden lg:inline">{showDate(task.date)}{task.time && `, ${formatTime(task.time)}`}</span>
        <span className={cx('lg:block', !late && 'text-muted')}>{task.done ? <span className="lg:hidden">{showDate(task.date)}</span> : relativeDue(task)}</span>
      </span>
    </li>
  )
}

function Table({ tasks, onOpen }) {
  const groups = Object.entries(Object.groupBy ? Object.groupBy(tasks, groupOf) : tasks.reduce((all, t) => ((all[groupOf(t)] ??= []).push(t), all), {}))
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div aria-hidden className={cx('hidden gap-x-4 border-b border-line px-4 py-2 text-xs text-muted lg:grid', COLUMNS)}><span /><span>Task</span><span>Subject</span><span>Priority</span><span className="text-right">Due</span></div>
      {groups.map(([name, list]) => (
        <section key={name} className="border-b border-line last:border-0">
          <h3 className={cx('flex gap-2 border-b border-line bg-canvas px-4 py-2 text-xs font-medium', name === 'Overdue' && 'text-bad')}>{name}<span className="font-normal text-muted">{list.length}</span></h3>
          <ul className="divide-y divide-line">{list.map(t => <Row key={t.id} task={t} onOpen={onOpen} />)}</ul>
        </section>
      ))}
    </div>
  )
}

function Empty({ title, text, children }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-line bg-surface px-6 py-16 text-center">
      <Inbox size={24} className="mb-4 text-muted" aria-hidden />
      <h3 className="font-medium">{title}</h3>
      <p className="mt-1 max-w-sm text-muted">{text}</p>
      {children && <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  )
}

function Summary({ tasks, tab, onPick }) {
  const count = name => tasks.filter(t => groupOf(t) === name).length
  const done = count('Completed'), late = count('Overdue'), today = count('Today')
  const tile = 'bg-surface p-4 text-left'
  const inside = (Icon, name, value, note, tone) => <>
    <span className="flex items-center gap-2 text-xs text-muted"><Icon size={14} aria-hidden />{name}</span>
    <span className={cx('mt-2 block text-2xl leading-8 font-semibold tracking-tight', tone)}>{value}</span>
    {note}
  </>
  const note = text => <span className="block text-xs text-muted">{text}</span>
  const first = tasks.filter(t => groupOf(t) === 'Next 7 days').sort(byDeadline)[0]
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
      <button aria-pressed={tab === 'overdue'} onClick={() => onPick('overdue')} className={cx(tile, 'transition-colors hover:bg-hover focus-visible:-outline-offset-2')}>{inside(TriangleAlert, 'Overdue', late, note(late ? 'Needs attention' : 'Nothing is late'), late > 0 && 'text-bad')}</button>
      <button aria-pressed={tab === 'today'} onClick={() => onPick('today')} className={cx(tile, 'transition-colors hover:bg-hover focus-visible:-outline-offset-2')}>{inside(Clock, 'Due today', today, note(today ? 'Still to finish' : 'Nothing left today'))}</button>
      <div className={tile}>{inside(CalendarDays, 'Next 7 days', count('Next 7 days'), note(first ? `Next is ${relativeDue(first).toLowerCase()}` : 'Nothing coming up'))}</div>
      <div className={tile}>{inside(CircleCheck, 'Completed', <>{done}<span className="text-sm font-normal tracking-normal text-muted"> of {tasks.length}</span></>, <div className="mt-2"><Bar value={done} total={tasks.length} /></div>)}</div>
    </div>
  )
}

// --- Calendar ---
function Calendar({ tasks, onOpen, onAdd }) {
  const [mode, setMode] = useState('month')
  const [shown, setShown] = useState(() => new Date()) // the week or month on screen contains this day
  const [picked, setPicked] = useState(localDate)
  const y = shown.getFullYear(), m = shown.getMonth(), week = mode === 'week'

  const first = week ? new Date(y, m, shown.getDate()) : new Date(y, m, 1)
  const back = (first.getDay() + 6) % 7 // back to Monday
  const count = week ? 7 : Math.ceil((back + new Date(y, m + 1, 0).getDate()) / 7) * 7
  const days = Array.from({ length: count }, (_, i) => new Date(first.getFullYear(), first.getMonth(), first.getDate() - back + i))
  const say = (d, options) => d.toLocaleDateString('en-IN', options)
  const short = d => say(d, { day: 'numeric', month: 'short' })
  const title = week ? `${short(days[0])} – ${short(days[6])} ${days[6].getFullYear()}` : say(shown, { month: 'long', year: 'numeric' })
  const room = week ? Infinity : 3
  const move = by => { setShown(week ? new Date(y, m, shown.getDate() + 7 * by) : new Date(y, m + by, 1)); setPicked('') }
  const today = () => { setShown(new Date()); setPicked(localDate()) }
  const here = tasks.filter(t => t.date === picked)

  return <>
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="w-full text-base font-semibold sm:mr-auto sm:w-auto">{title}</h2>
      <Segmented label="Calendar size" options={{ week: 'Week', month: 'Month' }} value={mode} onChange={v => { setMode(v); today() }} />
      <div className="ml-auto flex gap-1 sm:ml-0">
        <button className="btn w-8 px-0" aria-label="Earlier" onClick={() => move(-1)}><ChevronLeft size={16} /></button>
        <button className="btn" onClick={today}>Today</button>
        <button className="btn w-8 px-0" aria-label="Later" onClick={() => move(1)}><ChevronRight size={16} /></button>
      </div>
    </div>
    <div className="overflow-hidden rounded-lg border border-line bg-line">
      <div aria-hidden className={cx('grid-cols-7 gap-px border-b border-line', week ? 'hidden sm:grid' : 'grid')}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(n => <div key={n} className="bg-canvas py-2 text-center text-xs text-muted">{n}</div>)}
      </div>
      <div className={cx('grid gap-px', week ? 'grid-cols-1 sm:grid-cols-7' : 'grid-cols-7')}>
        {days.map(d => {
          const day = localDate(d), items = tasks.filter(t => t.date === day)
          const isToday = day === localDate(), other = !week && d.getMonth() !== m
          return (
            <button key={day} aria-pressed={day === picked} onClick={() => setPicked(day)}
              aria-label={`${say(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${items.length} ${items.length === 1 ? 'task' : 'tasks'}`}
              className={cx('flex min-w-0 flex-col gap-1 p-1 text-left transition-colors focus-visible:-outline-offset-2 sm:p-2', week ? 'min-h-12 sm:min-h-56' : 'min-h-14 sm:min-h-26',
                day === picked ? 'bg-accent-soft' : other ? 'bg-canvas hover:bg-hover' : 'bg-surface hover:bg-hover')}>
              <span className="flex items-center gap-2 text-xs">
                <span className={cx('inline-flex h-5 min-w-5 items-center justify-center rounded px-1 font-medium', isToday ? 'bg-accent text-on-accent' : other && 'text-muted')}>{d.getDate()}</span>
                {week && <span className="text-muted sm:hidden">{say(d, { weekday: 'long' })}</span>}
              </span>
              {!week && items.length > 0 && <span className="flex flex-wrap gap-1 px-1 sm:hidden">{items.slice(0, 4).map(t => <Dot key={t.id} color={colorOf(t.subject)} />)}</span>}
              {items.slice(0, room).map(t => (
                <span key={t.id} className={cx('w-full items-start gap-1.5 text-xs leading-4', week ? 'flex' : 'hidden sm:flex', t.done ? 'text-muted line-through' : isOverdue(t) && 'text-bad')}>
                  <span className="mt-1 flex"><Dot color={colorOf(t.subject)} /></span><span className={week ? 'min-w-0 break-words' : 'truncate'}>{t.desc}</span>
                </span>
              ))}
              {items.length > room && <span className="hidden text-xs text-muted sm:block">{items.length - room} more</span>}
            </button>
          )
        })}
      </div>
    </div>
    {picked && <section className="space-y-3">
      <div className="flex items-center justify-between"><h3 className="font-medium">{say(new Date(`${picked}T00:00`), { weekday: 'long', day: 'numeric', month: 'long' })}</h3><button className="btn" onClick={() => onAdd(picked)}><Plus size={16} />Add for this day</button></div>
      {here.length ? <Table tasks={here} onOpen={onOpen} /> : <p className="text-muted">Nothing is due on this day.</p>}
    </section>}
  </>
}

// --- The whole page ---
function App() {
  const { tasks, subjects, toast } = useStore()
  const [page, setPage] = useState('tasks')
  const [tab, setTab] = useState('all')
  const [pickedSubject, setSubject] = useState('')
  const [priority, setPriority] = useState('')
  const [search, setSearch] = useState('')
  const [panel, setPanel] = useState(null) // { kind: 'details' | 'edit' | 'new' | 'settings', id, date }
  const searchBox = useRef(), dirty = useRef(false)

  // Keeps lateness and reminders up to date.
  useEffect(() => { checkReminders(); const timer = setInterval(checkReminders, 20000); return () => clearInterval(timer) }, [])

  const open = next => { dirty.current = false; setPanel(next) }
  const close = () => { if (!dirty.current || confirm('Discard what you typed?')) open(null) }
  const openTask = id => open({ kind: 'details', id })

  useEffect(() => {
    const press = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || e.target.closest('input, textarea, select')) return
      if (e.key === 'n') { e.preventDefault(); open({ kind: 'new' }) }
      if (e.key === '/') { e.preventDefault(); searchBox.current?.focus() }
    }
    document.addEventListener('keydown', press)
    return () => document.removeEventListener('keydown', press)
  }, [])

  const used = subjects.filter(s => tasks.some(t => sameSubject(t.subject, s.name)))
  const subject = used.some(s => sameSubject(s.name, pickedSubject)) ? pickedSubject : ''
  const inSubject = subject ? tasks.filter(t => sameSubject(t.subject, subject)) : tasks
  const found = inSubject.filter(t => (!priority || priorityOf(t) === priority) && matches(t, search)).sort(byDeadline)
  const list = found.filter(TABS[tab][1])
  const filtered = search.trim() || subject || priority
  const task = panel?.id && tasks.find(t => t.id === panel.id)
  const samples = tasks.some(t => t.sample)
  const pages = [['tasks', 'Tasks', ListChecks], ['calendar', 'Calendar', CalendarDays]]
  const navItem = on => cx('flex h-8 w-full items-center gap-3 rounded-md px-2 text-left transition-colors', on ? 'bg-hover font-medium text-ink' : 'text-muted hover:bg-hover hover:text-ink')

  return (
    <div className="min-h-dvh md:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-surface md:flex">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-4 font-semibold"><BookOpen size={18} className="text-accent" aria-hidden />StudyDesk</div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto p-2">
          {pages.map(([key, name, Icon]) => (
            <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => setPage(key)} className={navItem(page === key)}><Icon size={16} aria-hidden /><span className="flex-1">{name}</span>
              {key === 'tasks' && <span className="text-xs text-muted">{tasks.filter(t => !t.done).length}</span>}</button>
          ))}
          {used.length > 0 && <h2 className="mt-6 mb-1 px-2 text-xs font-medium text-muted">Subjects</h2>}
          {used.map(s => {
            const on = sameSubject(s.name, subject)
            return <button key={s.name} aria-pressed={on} onClick={() => setSubject(on ? '' : s.name)} className={navItem(on)}><span className="flex w-4 justify-center"><Dot color={s.color} /></span><span className="flex-1 truncate">{s.name}</span>
              {on ? <X size={14} aria-hidden /> : <span className="text-xs text-muted">{tasks.filter(t => !t.done && sameSubject(t.subject, s.name)).length}</span>}</button>
          })}
        </nav>
        <div className="border-t border-line p-2"><button onClick={() => open({ kind: 'settings' })} className={navItem(false)}><Gear size={16} aria-hidden />Settings</button></div>
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-canvas px-4 md:px-8">
        <h1 className="mr-auto truncate text-base font-semibold">{subject || (page === 'tasks' ? 'Tasks' : 'Calendar')}</h1>
        <button className="btn btn-primary" title="New task (N)" onClick={() => open({ kind: 'new' })}><Plus size={16} />New task</button>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-6 pb-24 md:px-8 md:pb-12">
        {samples && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-accent-soft px-4 py-2"><p className="mr-auto">You’re looking at sample tasks. Edit one to keep it.</p><button className="btn" onClick={clearSamples}>Clear samples</button></div>}

        {!tasks.length && page === 'tasks'
          ? <Empty title="Your desk is clear" text="Add your first assignment, or look around with a set of sample tasks you can clear at any time.">
              <button className="btn btn-primary" onClick={() => open({ kind: 'new' })}><Plus size={16} />Add a task</button>
              <button className="btn" onClick={addSamples}>Try sample tasks</button>
            </Empty>
          : <>
            {page === 'tasks' && <Summary tasks={inSubject} tab={tab} onPick={t => setTab(tab === t ? 'all' : t)} />}

            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <div className="relative min-w-0 flex-[1_1_240px]">
                  <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
                  <input ref={searchBox} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tasks, steps and notes" aria-label="Search tasks" title="Press / to search" className="field h-8 py-0 pl-9" />
                </div>
                <select aria-label="Subject" value={subject} onChange={e => setSubject(e.target.value)} className="field h-8 w-auto max-w-44 flex-1 py-0 md:hidden"><option value="">All subjects</option>{used.map(s => <option key={s.name}>{s.name}</option>)}</select>
                <select aria-label="Priority" value={priority} onChange={e => setPriority(e.target.value)} className="field h-8 w-auto flex-1 py-0 md:flex-none"><option value="">Any priority</option>{Object.entries(PRIORITIES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>
              </div>

              {page === 'tasks' && <>
                <div role="group" aria-label="Show" className="flex gap-6 overflow-x-auto [scrollbar-width:none] border-b border-line">
                  {Object.entries(TABS).map(([key, [name, wanted]]) => (
                    <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}
                      className={cx('flex h-10 shrink-0 items-center gap-2 border-b-2 transition-colors focus-visible:-outline-offset-2', tab === key ? 'border-accent font-medium text-ink' : 'border-transparent text-muted hover:text-ink')}>{name}<span className="text-xs font-normal text-muted">{found.filter(wanted).length}</span></button>
                  ))}
                </div>
                {list.length ? <Table tasks={list} onOpen={openTask} />
                  : filtered ? <Empty title="No tasks match" text="Try a different search, or clear the filters."><button className="btn" onClick={() => { setSearch(''); setSubject(''); setPriority(''); setTab('all') }}>Clear filters</button></Empty>
                  : <Empty title={{ pending: 'All caught up', today: 'Nothing due today', overdue: 'Nothing is overdue', done: 'Nothing completed yet' }[tab]} text={tab === 'done' ? 'Tasks you tick off will show up here.' : 'New work will show up here as you add it.'} />}
              </>}
            </div>

            {page === 'calendar' && <Calendar tasks={found} onOpen={openTask} onAdd={date => open({ kind: 'new', date })} />}
          </>}
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {pages.map(([key, name, Icon]) => <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => setPage(key)} className={cx('flex h-14 flex-col items-center justify-center gap-1 text-xs focus-visible:-outline-offset-2', page === key ? 'font-medium text-accent' : 'text-muted')}><Icon size={18} aria-hidden />{name}</button>)}
        <button onClick={() => open({ kind: 'settings' })} className="flex h-14 flex-col items-center justify-center gap-1 text-xs text-muted focus-visible:-outline-offset-2"><Gear size={18} aria-hidden />Settings</button>
      </nav>

      {panel?.kind === 'settings' && <Dialog center label="Settings" onClose={close}><Settings tasks={tasks} subjects={subjects} onClose={close} /></Dialog>}
      {panel?.kind === 'details' && task && <Dialog key="details" label="Task details" onClose={close}><Details task={task} onClose={close} onEdit={() => open({ kind: 'edit', id: task.id })} /></Dialog>}
      {(panel?.kind === 'new' || panel?.kind === 'edit' && task) && <Dialog key="form" label={task ? 'Edit task' : 'New task'} onClose={close}>
        <DialogHead title={task ? 'Edit task' : 'New task'} onClose={close} />
        <TaskForm task={task || undefined} date={panel.date} subject={subject} subjects={subjects} dirty={dirty} onDone={() => open(null)} onClose={close} />
      </Dialog>}

      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-20 z-30 flex justify-center md:bottom-6 md:left-64">
        {toast && <div key={toast.msg} className="toast pointer-events-auto flex min-h-10 items-center gap-4 rounded-md bg-ink px-4 py-2 text-surface">{toast.msg}
          {toast.action && <button className="font-medium underline underline-offset-2" onClick={() => { const go = toast.onAction; hideToast(); go() }}>{toast.action}</button>}</div>}
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')).render(<App />)

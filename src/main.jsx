import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, AudioLines, Bell, CalendarDays, Check, Clock3, Flame, Guitar, LayoutDashboard, LogIn, LogOut, Music2, Piano, Target } from 'lucide-react'
import './style.css'
import SongLibrary, { songUnlocks } from './SongLibrary'

const instruments = ['Guitar', 'Piano', 'Violin', 'Drums', 'Voice', 'Bass', 'Flute', 'Ukulele']
const tabs = [[LayoutDashboard, 'Overview'], [Guitar, 'Instruments'], [Activity, 'Progress'], [Bell, 'Reminders']]
const localDate = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-')
function shift(date, count) {
  const result = new Date(date)
  result.setDate(result.getDate() + count)
  return result
}
function readDemo() {
  try { return JSON.parse(localStorage.getItem('tempo-demo') || '{}') || {} }
  catch { return {} }
}
async function api(path, method = 'GET', body) {
  const offlineMessage = 'Tempo’s API is offline. Run npm run expo, then open the address shown in the terminal.'
  let response
  try {
    response = await fetch('/api/' + path, {
      method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: JSON.stringify(body),
    })
  } catch {
    throw new Error(offlineMessage)
  }
  if (response.status === 204) return
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || offlineMessage)
  return data
}

function App() {
  const [account, setAccount] = useState(null)
  const [demo, setDemo] = useState(readDemo)
  const [tab, setTab] = useState('Overview')
  const [auth, setAuth] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [reminderNotice, setReminderNotice] = useState('')
  useEffect(() => {
    let active = true
    api('session').then(user => { if (active) setAccount(user) }).catch(() => {})
    const timer = setInterval(() => setNow(new Date()), 10000)
    return () => { active = false; clearInterval(timer) }
  }, [])
  const { instrument = 'Piano', goal = 30, reminder = '', sessions = {} } = account?.practice ?? demo
  const today = localDate(now)
  const done = sessions[today]
  const monday = shift(now, -((now.getDay() + 6) % 7))
  const week = Array.from({ length: 7 }, (_, index) => shift(monday, index))
  const weekMinutes = week.reduce((total, date) => total + (sessions[localDate(date)]?.minutes ?? 0), 0)
  const history = Object.entries(sessions).sort(([a], [b]) => b.localeCompare(a))
  const instrumentDays = history.filter(([date, session]) => date <= today && session.instrument === instrument).length
  const nextSong = songUnlocks.find(song => song.days > instrumentDays)
  let streak = 0
  for (let date = done ? now : shift(now, -1); sessions[localDate(date)]; date = shift(date, -1)) streak++

  useEffect(() => {
    const time = now.toTimeString().slice(0, 5)
    const key = 'tempo-reminded-' + (account?.id ?? 'demo')
    if (!reminder || done || time !== reminder || localStorage.getItem(key) === today) return
    localStorage.setItem(key, today)
    const message = `Time for your ${instrument.toLowerCase()} practice.`
    setReminderNotice(message)
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Tempo practice reminder', { body: message }) }
      catch { /* The in-app reminder is still visible. */ }
    }
  }, [now, reminder, done, today, instrument, account])

  async function update(field, value, date) {
    setError('')
    setBusy(true)
    try {
      if (account) {
        const practice = await api('practice', 'PATCH', { field, value, date })
        setAccount({ ...account, practice })
      } else {
        const next = { ...demo }
        if (field === 'session') {
          next.sessions = { ...sessions }
          if (value === null) delete next.sessions[date]
          else next.sessions[date] = value
        } else next[field] = value
        localStorage.setItem('tempo-demo', JSON.stringify(next))
        setDemo(next)
      }
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  async function authenticate(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const data = Object.fromEntries(new FormData(event.currentTarget))
      const user = await api('auth/' + auth, 'POST', data)
      setAccount(user)
      setAuth('')
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  async function signOut() {
    setError('')
    setBusy(true)
    try {
      await api('session', 'DELETE')
      setAccount(null)
      setTab('Overview')
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  function showAuth(mode) {
    setError('')
    setAuth(mode)
  }
  const dateText = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
  const shortDate = date => date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const InstrumentIcon = instrument === 'Piano' ? Piano : instrument === 'Guitar' ? Guitar : Music2

  return <>
    <header className="topbar">
      <div className="nav-wrap">
        <button className="brand" onClick={() => setTab('Overview')}><span><AudioLines size={22}/></span> tempo<span className="brand-dot">.</span></button>
        <nav aria-label="Main navigation">
          {tabs.map(([Icon, title]) => <button key={title} aria-current={tab === title ? 'page' : undefined} className={tab === title ? 'nav-active' : ''} onClick={() => { setTab(title); setError('') }}><Icon size={17}/>{title}</button>)}
        </nav>
        {account ? <button className="outline account" disabled={busy} onClick={signOut}><LogOut size={16}/> Log out</button> :
          <button className="outline account" onClick={() => showAuth('login')}><LogIn size={16}/> Sign in</button>}
      </div>
    </header>
    <main>
      <div className="page-heading">
        <div>
          <h1>{tab === 'Overview' ? (account ? `Welcome, ${account.name.split(' ')[0]}.` : 'Practice dashboard') : tab}</h1>
          <p>{{
            Overview: 'Build a routine, one session at a time.',
            Instruments: 'Choose what you’re working on and set your daily goal.',
            Progress: 'See your weekly activity and review past sessions.',
            Reminders: 'Pick a time to practice each day.',
          }[tab]}</p>
        </div>
        <div className="date"><CalendarDays size={16}/> {dateText}</div>
      </div>
      {error && !auth && <p className="notice" role="alert">{error}</p>}
      {reminderNotice && <div className="notice" role="status">{reminderNotice} <button className="text-btn" onClick={() => setReminderNotice('')}>Dismiss</button></div>}
      {tab === 'Overview' && <>
        <section className="hero">
          <div className="hero-text">
            <div className="hero-label"><span/> {done ? 'SESSION COMPLETE' : 'TODAY’S SESSION'}</div>
            <h2>{done ? 'You showed up.' : 'Ready to play?'}</h2>
            <div className="session-meta"><span><InstrumentIcon size={17}/> {done?.instrument ?? instrument}</span><span><Clock3 size={17}/> {done?.minutes ?? goal} min {done ? 'practiced' : 'goal'}</span></div>
            <form className="practice-form" key={today + (done ? '-done' : '') + goal} onSubmit={event => {
              event.preventDefault()
              const minutes = Number(new FormData(event.currentTarget).get('minutes'))
              update('session', done ? null : { instrument, minutes }, today)
            }}>
              {!done && <label className="minutes"><input name="minutes" type="number" min="1" max="600" defaultValue={goal} required aria-label="Minutes practiced"/> min</label>}
              <button className={done ? 'outline' : 'primary'} disabled={busy}>{done ? 'Undo check-off' : <><Check size={17}/> Mark as practiced</>}</button>
            </form>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="staff">{Array.from({ length: 9 }, (_, index) => <i key={index}/>)}</div>
            <div className="music-disc"><div><AudioLines size={49} strokeWidth={1.4}/></div></div>
            <Music2 className="note note-one" size={40}/><Music2 className="note note-two" size={24}/>
          </div>
        </section>
        <div className="stats">
          {[[Flame, 'Current streak', streak, streak === 1 ? 'day' : 'days'], [Clock3, 'This week', weekMinutes, 'min'], [Target, 'Total sessions', history.length, history.length === 1 ? 'session' : 'sessions']].map(([Icon, title, value, unit]) =>
            <article className="card stat" key={title}><div className="stat-icon"><Icon size={20}/></div><div><p>{title}</p><strong>{value}</strong> <span>{unit}</span></div></article>)}
        </div>
      </>}
      {(tab === 'Overview' || tab === 'Progress') && <div className={tab === 'Overview' ? 'dashboard-grid' : 'progress-grid'}><section className="card weekly">
        <div className="section-heading"><div><h2>Weekly activity</h2><p>{shortDate(week[0])} – {shortDate(week[6])}</p></div><span className="week-total">{week.filter(date => sessions[localDate(date)]).length} / 7 days practiced</span></div>
        <div className="week-grid">{week.map(date => {
          const key = localDate(date)
          const session = sessions[key]
          return <div key={key} className={`day ${key === today ? 'today' : ''} ${session ? 'completed' : ''}`} aria-label={`${date.toDateString()}, ${session ? session.minutes + ' minutes practiced' : 'no session logged'}`}>
            <span>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span><b>{session ? <Check size={16}/> : date.getDate()}</b>
            <span className="activity-meter" aria-hidden="true"><i style={{ '--fill': `${Math.min(100, (session?.minutes ?? 0) / goal * 100)}%` }}/></span>
            <small>{session ? `${session.minutes} min` : key === today ? 'Today' : '—'}</small>
          </div>
        })}</div>
      </section>{tab === 'Overview' && <section className="card unlock">
        <div className="unlock-icon"><Music2 size={22}/></div>
        <div><h2>{nextSong ? 'Next song unlock' : 'Song library unlocked'}</h2>
          <p>{nextSong ? nextSong.title : instrument}</p></div>
        <progress value={Math.min(instrumentDays, nextSong?.days ?? instrumentDays)} max={nextSong?.days ?? Math.max(1, instrumentDays)} aria-label={`${instrument} practice days toward next song`}/>
        <small>{nextSong ? `${instrumentDays} of ${nextSong.days} ${instrument.toLowerCase()} practice days` : `${instrumentDays} practice days`}</small>
        <button className="outline" onClick={() => setTab('Instruments')}>Browse songs</button>
      </section>}</div>}
      {tab === 'Progress' && <section className="card panel"><h2>Practice history</h2>
        {!history.length ? <p>Your completed sessions will appear here.</p> : <ul className="history">{history.map(([date, session]) => <li key={date}><Music2 size={18}/><strong>{session.instrument}</strong><span>{shortDate(new Date(date + 'T12:00:00'))}</span><b>{session.minutes} min</b></li>)}</ul>}
      </section>}
      {tab === 'Instruments' && <><section className="card panel"><h2>Active instrument</h2><div className="instrument-grid">
        {instruments.map(item => <button key={item} disabled={busy} aria-pressed={item === instrument} className={item === instrument ? 'selected' : ''} onClick={() => update('instrument', item)}>
          {item === 'Piano' ? <Piano/> : item === 'Guitar' ? <Guitar/> : <Music2/>} {item} {item === instrument && <Check size={17}/>}
        </button>)}
        </div><form className="settings-form" key={goal} onSubmit={event => {
          event.preventDefault()
          update('goal', Number(new FormData(event.currentTarget).get('goal')))
        }}><label>Daily goal (minutes)<input name="goal" type="number" min="1" max="600" required defaultValue={goal}/></label><button className="primary" disabled={busy}>Save goal</button></form>
      </section><SongLibrary key={`${instrument}-${instrumentDays}`} instrument={instrument} practiceDays={instrumentDays}/></>}
      {tab === 'Reminders' && <section className="card panel"><h2>Daily practice reminder</h2>
        <p>Tempo reminds you at your chosen time while the app is open.</p>
        <p role="status">{reminder ? `Reminder set for ${reminder} (local time).` : 'No reminder set.'}</p>
        <form className="settings-form" key={reminder} onSubmit={event => {
          event.preventDefault()
          update('reminder', new FormData(event.currentTarget).get('reminder'))
        }}><label>Reminder time<input name="reminder" type="time" defaultValue={reminder || '18:00'} required/></label>
          <button className="primary" disabled={busy}>Save reminder</button>
          {reminder && <button className="outline" type="button" disabled={busy} onClick={() => update('reminder', '')}>Turn off</button>}
        </form>
        {'Notification' in window && <button className="outline notification-btn" onClick={async () => {
          const permission = await Notification.requestPermission()
          setReminderNotice(permission === 'granted' ? 'Desktop notifications enabled.' : 'Desktop notifications are unavailable. In-app reminders still work.')
        }}>Enable desktop notifications</button>}
      </section>}
      <footer><AudioLines size={16}/> Tempo {account ? '' : <span>· Demo data is saved in this browser</span>}</footer>
    </main>
    {auth && <AuthDialog auth={auth} busy={busy} error={error} authenticate={authenticate} showAuth={showAuth}/>}
  </>
}

function AuthDialog({ auth, busy, error, authenticate, showAuth }) {
  const dialog = React.useRef(null)
  useEffect(() => { dialog.current.showModal() }, [])
  return <dialog ref={dialog} className="card auth" onCancel={event => { event.preventDefault(); if (!busy) showAuth('') }}>
    <button className="close" aria-label="Close" disabled={busy} onClick={() => showAuth('')}>×</button>
    <h2>{auth === 'login' ? 'Sign in to Tempo' : 'Create your account'}</h2>
    <form key={auth} onSubmit={authenticate}>
      {auth === 'register' && <label>Name<input name="name" autoComplete="name" maxLength="60" required/></label>}
      <label>Email<input name="email" type="email" autoComplete="email" maxLength="254" required/></label>
      <label>Password<input name="password" type="password" autoComplete={auth === 'login' ? 'current-password' : 'new-password'} minLength="8" maxLength="128" required/></label>
      {error && <p className="notice" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{auth === 'login' ? 'Sign in' : 'Create account'}</button>
    </form>
    <button className="text-btn" disabled={busy} onClick={() => showAuth(auth === 'login' ? 'register' : 'login')}>{auth === 'login' ? 'Create an account' : 'Back to sign in'}</button>
  </dialog>
}

createRoot(document.getElementById('root')).render(<App/>)

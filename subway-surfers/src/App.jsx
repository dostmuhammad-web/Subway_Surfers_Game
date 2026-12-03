import { useEffect, useRef, useState } from 'react'
import { Game } from './game/Game.js'
import {
  MEGA_THRESHOLD,
  clearSession,
  getAccount,
  isMegaUnlocked,
  leaderboard,
  loadSession,
  login,
  register,
  updateAccount,
} from './lib/accounts.js'
import './App.css'

const initialHud = {
  score: 0,
  coins: 0,
  best: 0,
  distance: 0,
  level: 1,
  proximity: 0,
  mega: 0,
  megaSeconds: 0,
  unlocked: false,
  totalCoins: 0,
}

const emptyForm = { username: '', password: '', confirm: '' }

function Icon({ name }) {
  if (name === 'play') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.3v13.4c0 .8.9 1.3 1.6.9l10-6.7a1.1 1.1 0 0 0 0-1.8l-10-6.7A1.1 1.1 0 0 0 8 5.3Z" fill="currentColor" /></svg>
    )
  }
  if (name === 'coin') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" opacity=".28" /><circle cx="12" cy="12" r="6.6" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 8v8M10 10h3.2a1.6 1.6 0 0 1 0 3.2H10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
    )
  }
  if (name === 'pause') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4.5" height="16" rx="1.5" fill="currentColor" /><rect x="13.5" y="4" width="4.5" height="16" rx="1.5" fill="currentColor" /></svg>
  }
  if (name === 'sound') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
  }
  if (name === 'mute') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" /><path d="m16 9 5 6m0-6-5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
  }
  if (name === 'star') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3-5.8 3 1.1-6.5L2.6 9.6l6.5-.9L12 2.8Z" fill="currentColor" /></svg>
  }
  if (name === 'shield') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 4.5 5.6v6c0 4.8 3.1 8.5 7.5 10 4.4-1.5 7.5-5.2 7.5-10v-6L12 2.5Z" fill="currentColor" opacity=".28" /><path d="M12 2.5 4.5 5.6v6c0 4.8 3.1 8.5 7.5 10 4.4-1.5 7.5-5.2 7.5-10v-6L12 2.5Z" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M9 12h6m-3-3v6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
  }
  if (name === 'boot') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3.5h3.8v7.6l5.6 3.4c1.5.2 2.6 1.4 2.6 2.9v.4c0 1.4-1.1 2.6-2.6 2.6H6.6C5.2 20.4 4 19.2 4 17.8V12h4V3.5Z" fill="currentColor" /><path d="M4 15.2h16" stroke="rgba(15,23,42,.5)" strokeWidth="1.6" /></svg>
  }
  if (name === 'trophy') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8v2.2h3v1.6a4.1 4.1 0 0 1-3.3 4A4.6 4.6 0 0 1 13.2 14v3h2.8v3H8v-3h2.8v-3.1a4.6 4.6 0 0 1-2.5-3.1A4.1 4.1 0 0 1 5 6.8V5.2h3V3Z" fill="currentColor" opacity=".92" /></svg>
  }
  if (name === 'exit') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="m15 8 4 4-4 4M19 12H9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
  }
  return null
}

export default function App() {
  const canvasRef = useRef(null)
  const gameRef = useRef(null)
  const [account, setAccount] = useState(() => {
    const username = loadSession()
    return username ? getAccount(username) : null
  })
  const accountRef = useRef(account)

  const [phase, setPhase] = useState('ready')
  const [hud, setHud] = useState(initialHud)
  const [muted, setMuted] = useState(false)
  const [result, setResult] = useState(null)
  const [summary, setSummary] = useState(null)
  const [toast, setToast] = useState(null)
  const [boardOpen, setBoardOpen] = useState(false)
  const [board, setBoard] = useState([])

  const [authMode, setAuthMode] = useState('login')
  const [form, setForm] = useState(emptyForm)
  const [authError, setAuthError] = useState(null)
  const [authBusy, setAuthBusy] = useState(false)

  useEffect(() => {
    accountRef.current = account
  }, [account])

  useEffect(() => {
    window.__effectRan = true
    const game = new Game(
      canvasRef.current,
      {
        onHud: setHud,
        onPhaseChange: setPhase,
        onMuteChange: setMuted,
        onGameOver: (payload) => {
          setResult(payload)
          const acc = accountRef.current
          if (!acc) return
          const previousBest = acc.best || 0
          const wasUnlocked = isMegaUnlocked(acc)
          const updated = updateAccount(acc.username, {
            best: Math.max(previousBest, payload.score),
            totalCoins: (acc.totalCoins || 0) + payload.coins,
            runs: (acc.runs || 0) + 1,
          })
          if (!updated) return
          accountRef.current = updated
          setAccount(updated)
          gameRef.current?.setProfile(updated)
          setSummary({
            isRecord: payload.score > previousBest,
            unlockedNow: isMegaUnlocked(updated) && !wasUnlocked,
            totalCoins: updated.totalCoins,
            gained: payload.coins,
          })
        },
        onMegaUnlockActivated: () => setToast({ id: Date.now(), text: 'MEGA ETIK! Endi poyezdlardan balandroq sakray olasan!' }),
        onMegaBootSpawn: () => setToast({ id: Date.now(), text: 'KATTA ETIK PAYDO BO\'LDI! Uni ushlab ol!' }),
      },
      accountRef.current,
    )
    gameRef.current = game
    return () => {
      game.dispose()
      gameRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const start = () => {
    const acc = accountRef.current
    if (!acc) return
    gameRef.current?.setProfile(acc)
    setResult(null)
    setSummary(null)
    gameRef.current?.start()
  }

  const restart = () => {
    const acc = accountRef.current
    if (!acc) return
    gameRef.current?.setProfile(acc)
    setResult(null)
    setSummary(null)
    gameRef.current?.restart()
  }

  const toMenu = () => {
    setResult(null)
    setSummary(null)
    gameRef.current?.returnToMenu()
  }

  const pause = () => gameRef.current?.togglePause()

  const openBoard = () => {
    setBoard(leaderboard(10))
    setBoardOpen(true)
  }

  const updateField = (event) => {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
  }

  const switchAuthMode = (mode) => {
    setAuthMode(mode)
    setAuthError(null)
    setForm((previous) => ({ ...previous, password: '', confirm: '' }))
  }

  const submitAuth = async (event) => {
    event.preventDefault()
    if (authBusy) return
    setAuthError(null)
    if (authMode === 'register' && form.password !== form.confirm) {
      setAuthError('Parollar mos kelmadi. Qayta tekshiring.')
      return
    }
    setAuthBusy(true)
    try {
      const response = authMode === 'login'
        ? await login(form.username, form.password)
        : await register(form.username, form.password)
      if (response.error) {
        setAuthError(response.error)
        return
      }
      accountRef.current = response.account
      setAccount(response.account)
      gameRef.current?.setProfile(response.account)
      setForm(emptyForm)
      setAuthError(null)
    } catch {
      setAuthError('Xatolik yuz berdi. Qayta urinib ko\'ring.')
    } finally {
      setAuthBusy(false)
    }
  }

  const logout = () => {
    clearSession()
    accountRef.current = null
    setAccount(null)
    setResult(null)
    setSummary(null)
    setBoardOpen(false)
    setAuthMode('login')
    setForm(emptyForm)
    setAuthError(null)
  }

  const megaUnlocked = isMegaUnlocked(account)
  const megaProgress = account ? Math.min(1, (account.totalCoins || 0) / MEGA_THRESHOLD) : 0
  const megaRemaining = account ? Math.max(0, MEGA_THRESHOLD - (account.totalCoins || 0)) : MEGA_THRESHOLD
  const totalCoins = account?.totalCoins || 0

  return (
    <main className="game-shell">
      <canvas ref={canvasRef} className="game-canvas" aria-label="Subway Surfers o'yini" />

      <div className="hud" aria-hidden={phase !== 'playing' && phase !== 'crashing'}>
        <div className="hud-left">
          <div className="stat stat-score">
            <span className="stat-label">BALL</span>
            <strong>{hud.score.toLocaleString('uz-UZ')}</strong>
          </div>
          <div className="stat stat-coin">
            <Icon name="coin" />
            <strong>{hud.coins}</strong>
          </div>
          <div className="stat stat-best">
            <Icon name="star" />
            <strong>{hud.best.toLocaleString('uz-UZ')}</strong>
          </div>
        </div>
        <div className="hud-right">
          <span className="level-pill">TEZLIK {hud.level}</span>
          <button className="icon-button" onClick={() => gameRef.current?.toggleMute()} aria-label={muted ? 'Tovushni yoqish' : 'Tovushni o\'chirish'}>
            <Icon name={muted ? 'mute' : 'sound'} />
          </button>
          <button className="icon-button" onClick={pause} aria-label="Pauza">
            <Icon name="pause" />
          </button>
        </div>
        <div className={`chase-bar ${hud.proximity > 0.6 ? 'danger' : ''}`}>
          <span className="chase-icon"><Icon name="shield" /></span>
          <span className="chase-label">POLITSIYA</span>
          <span className="chase-track"><span className="chase-fill" style={{ width: `${Math.max(8, hud.proximity * 100)}%` }} /></span>
        </div>
        {hud.mega > 0 && (
          <div className="mega-hud">
            <span className="mega-hud-icon"><Icon name="boot" /></span>
            <div className="mega-hud-body">
              <span className="mega-hud-label">MEGA ETIK <strong>{hud.megaSeconds}s</strong></span>
              <span className="mega-hud-track"><span className="mega-hud-fill" style={{ width: `${hud.mega * 100}%` }} /></span>
            </div>
          </div>
        )}
      </div>

      {!account && (
        <section className="screen auth-screen">
          <div className="start-card auth-card">
            <span className="eyebrow">3D ENDLESS RUNNER</span>
            <h1 className="title"><span>SUBWAY</span><span>SURFERS</span></h1>
            <p className="tagline">Hisobingizga kiring — rekordlaringiz va tangalaringiz shu qurilmada saqlanadi.</p>

            <div className="auth-tabs" role="tablist" aria-label="Kirish yoki ro'yxatdan o'tish">
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'login'}
                className={authMode === 'login' ? 'active' : ''}
                onClick={() => switchAuthMode('login')}
              >
                KIRISH
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'register'}
                className={authMode === 'register' ? 'active' : ''}
                onClick={() => switchAuthMode('register')}
              >
                RO&apos;YXATDAN O&apos;TISH
              </button>
            </div>

            <form className="auth-form" onSubmit={submitAuth}>
              <label className="field">
                <span>FOYDALANUVCHI NOMI</span>
                <input
                  name="username"
                  value={form.username}
                  onChange={updateField}
                  autoComplete="username"
                  placeholder="masalan: yuguruvchi"
                  maxLength={18}
                  disabled={authBusy}
                />
              </label>
              <label className="field">
                <span>PAROL</span>
                <input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={updateField}
                  autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="Kamida 4 ta belgi"
                  disabled={authBusy}
                />
              </label>
              {authMode === 'register' && (
                <label className="field">
                  <span>PAROLNI TASDIQLANG</span>
                  <input
                    type="password"
                    name="confirm"
                    value={form.confirm}
                    onChange={updateField}
                    autoComplete="new-password"
                    placeholder="Parolni qayta kiriting"
                    disabled={authBusy}
                  />
                </label>
              )}
              {authError && <p className="auth-error" role="alert">{authError}</p>}
              <button className="primary-button auth-submit" type="submit" disabled={authBusy}>
                <Icon name="play" />
                {authBusy ? 'TEKSHIRILMOQDA...' : authMode === 'login' ? 'KIRISH' : 'HISOB YARATISH'}
              </button>
            </form>
            <p className="auth-hint">Hisob ma&apos;lumotlari faqat shu qurilmada saqlanadi.</p>
          </div>
        </section>
      )}

      {account && phase === 'ready' && (
        <section className="screen start-screen">
          <div className="start-card menu-card">
            <div className="profile-bar">
              <div className="profile-id">
                <span className="avatar">{account.username.slice(0, 1).toUpperCase()}</span>
                <div>
                  <span className="profile-label">SALOM</span>
                  <strong className="profile-name">{account.username}</strong>
                </div>
              </div>
              <div className="profile-actions">
                <button className="chip-button" onClick={openBoard}><Icon name="trophy" /> REYTING</button>
                <button className="chip-button danger" onClick={logout}><Icon name="exit" /> CHIQISH</button>
              </div>
            </div>

            <h1 className="title"><span>SUBWAY</span><span>SURFERS</span></h1>
            <p className="tagline">Poyezdlar orasida yugur, tangalar yig&apos; va politsiya itidan qochib qutul!</p>

            <div className="menu-stats">
              <div><span>ENG YAXSHI</span><strong>{account.best.toLocaleString('uz-UZ')}</strong></div>
              <div><span>TANGALAR</span><strong>{totalCoins.toLocaleString('uz-UZ')}</strong></div>
              <div><span>O&apos;YINLAR</span><strong>{account.runs || 0}</strong></div>
            </div>

            <div className={`mega-progress ${megaUnlocked ? 'unlocked' : ''}`}>
              <div className="mega-progress-head">
                <span><Icon name="boot" /> MEGA ETIK</span>
                <strong>{megaUnlocked ? 'OCHILGAN' : `${Math.min(totalCoins, MEGA_THRESHOLD).toLocaleString('uz-UZ')} / ${MEGA_THRESHOLD.toLocaleString('uz-UZ')}`}</strong>
              </div>
              <span className="progress-track"><span className="progress-fill" style={{ width: `${megaProgress * 100}%` }} /></span>
              <p>
                {megaUnlocked
                  ? 'Tangalar yetarli! O&apos;yinda katta etik paydo bo&apos;ladi — uni bossang poyezdlardan balandroq sakraysan.'
                  : `Yana ${megaRemaining.toLocaleString('uz-UZ')} tanga yig'ing va mega etikni oching.`}
              </p>
            </div>

            <button className="primary-button" onClick={start}>
              <Icon name="play" />
              YUGURISHNI BOSHLASH
            </button>

            <div className="controls">
              <div><kbd>←</kbd><kbd>→</kbd><span>Yo&apos;l almashtirish</span></div>
              <div><kbd>↑</kbd><span>Sakrash</span></div>
              <div><kbd>↓</kbd><span>Eg&apos;ilish</span></div>
              <div><kbd>P</kbd><span>Pauza</span></div>
            </div>

            <p className="touch-line">Telefonda barmog&apos;ingizni surib boshqaring</p>
          </div>
        </section>
      )}

      {phase === 'intro' && (
        <div className="intro-overlay">
          <div className="intro-caption">
            <span className="eyebrow">DEVORGA KRASKA</span>
            <p>Yuguruvchi o&apos;z belgisini chizmoqda... orqada esa politsiya yaqinlashmoqda!</p>
          </div>
          <button className="intro-skip" onClick={() => gameRef.current?.skipIntro()}>
            O&apos;TKAZIB YUBORISH <kbd>Enter</kbd>
          </button>
        </div>
      )}

      {phase === 'paused' && (
        <section className="screen dim-screen">
          <div className="dialog">
            <span className="eyebrow">O&apos;YIN TO&apos;XTATILDI</span>
            <h2>PAUZA</h2>
            <p>Dam ol, keyin yana yuguramiz.</p>
            <div className="dialog-actions">
              <button className="primary-button" onClick={pause}><Icon name="play" /> DAVOM ETISH</button>
              <button className="ghost-button" onClick={restart}>QAYTADAN BOSHLASH</button>
              <button className="ghost-button" onClick={toMenu}>MENYU</button>
            </div>
          </div>
        </section>
      )}

      {phase === 'over' && result && (
        <section className="screen dim-screen over-screen">
          <div className="dialog result-dialog">
            <span className="eyebrow police-eyebrow"><Icon name="shield" /> POLITSIYA YETIB KELDI</span>
            {summary?.isRecord && <div className="record-badge">YANGI REKORD!</div>}
            <h2 className="result-title">USHLANDI!</h2>
            <p className="result-subtitle">Sakralar va poyezdlar orasida yugurib bo&apos;lmadi.</p>
            <div className="result-stats">
              <div><span>BALL</span><strong>{result.score.toLocaleString('uz-UZ')}</strong></div>
              <div><span>TANGA</span><strong>{result.coins}</strong></div>
              <div><span>ENG YAXSHI</span><strong>{result.best.toLocaleString('uz-UZ')}</strong></div>
            </div>
            {summary?.unlockedNow && (
              <div className="unlock-banner">
                <Icon name="boot" />
                <span>MEGA ETIK OCHILDI! Keyingi o&apos;yinda katta etikni topib, poyezdlardan balandroq sakra!</span>
              </div>
            )}
            {summary && (
              <p className="earned-line">
                +{summary.gained} tanga · Jami: <strong>{summary.totalCoins.toLocaleString('uz-UZ')}</strong>
              </p>
            )}
            <div className="dialog-actions">
              <button className="primary-button" onClick={restart}><Icon name="play" /> YANA URINISH</button>
              <button className="ghost-button" onClick={openBoard}><Icon name="trophy" /> REYTING</button>
              <button className="ghost-button" onClick={toMenu}>MENYU</button>
            </div>
            <p className="hint-line">Enter tugmasi bilan ham qayta boshlashingiz mumkin</p>
          </div>
        </section>
      )}

      {phase === 'crashing' && <div className="crash-flash" />}

      {toast && <div className="mega-toast" role="status">{toast.text}</div>}

      {boardOpen && (
        <section className="screen dim-screen board-screen">
          <div className="dialog board-dialog">
            <span className="eyebrow">ENG ZO&apos;R YUGURUVCHILAR</span>
            <h2>REYTING</h2>
            <div className="board-list">
              {board.length === 0 && <p>Hali hech kim o&apos;ynamagan. Birinchi bo&apos;ling!</p>}
              {board.map((entry, index) => (
                <div key={entry.username} className={`board-row ${entry.username === account?.username ? 'me' : ''}`}>
                  <span className={`board-rank rank-${index + 1}`}>{index + 1}</span>
                  <span className="board-name">{entry.username}</span>
                  <span className="board-score">{entry.best.toLocaleString('uz-UZ')}</span>
                  <span className="board-coins"><Icon name="coin" />{entry.totalCoins.toLocaleString('uz-UZ')}</span>
                </div>
              ))}
            </div>
            <button className="primary-button" onClick={() => setBoardOpen(false)}>YOPISH</button>
          </div>
        </section>
      )}
    </main>
  )
}

const ACCOUNTS_KEY = 'subway-accounts-v2'
const SESSION_KEY = 'subway-session-v2'
const MEGA_THRESHOLD = 5000

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or blocked */
  }
}

export function loadAccounts() {
  const accounts = readJson(ACCOUNTS_KEY, [])
  return Array.isArray(accounts) ? accounts : []
}

function saveAccounts(accounts) {
  writeJson(ACCOUNTS_KEY, accounts)
}

export function loadSession() {
  try {
    return localStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

function saveSession(username) {
  try {
    localStorage.setItem(SESSION_KEY, username)
  } catch {
    /* ignore */
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
}

export function getAccount(username) {
  return loadAccounts().find((account) => account.username === username) || null
}

function randomSalt() {
  const bytes = new Uint8Array(16)
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes)
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function fallbackHash(text) {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

async function hashPassword(password, salt) {
  const text = `${salt}:${password}`
  if (globalThis.crypto?.subtle) {
    const data = new TextEncoder().encode(text)
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data)
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  }
  return fallbackHash(text)
}

export function validateCredentials(username, password) {
  if (!username || username.trim().length < 3) return 'Foydalanuvchi nomi kamida 3 ta belgidan iborat bo\'lsin.'
  if (username.trim().length > 18) return 'Foydalanuvchi nomi 18 ta belgidan oshmasin.'
  if (/\s/.test(username.trim())) return 'Foydalanuvchi nomida bo\'sh joy bo\'lmasin.'
  if (!password || password.length < 4) return 'Parol kamida 4 ta belgidan iborat bo\'lsin.'
  return null
}

export async function register(username, password) {
  const clean = username.trim()
  const problem = validateCredentials(clean, password)
  if (problem) return { error: problem }
  const accounts = loadAccounts()
  if (accounts.some((account) => account.username.toLowerCase() === clean.toLowerCase())) {
    return { error: 'Bu nom allaqachon band. Boshqa nom tanlang.' }
  }
  const salt = randomSalt()
  const account = {
    username: clean,
    salt,
    passwordHash: await hashPassword(password, salt),
    best: 0,
    totalCoins: 0,
    runs: 0,
    createdAt: Date.now(),
    lastPlayed: Date.now(),
  }
  accounts.push(account)
  saveAccounts(accounts)
  saveSession(clean)
  return { account }
}

export async function login(username, password) {
  const clean = username.trim()
  const accounts = loadAccounts()
  const account = accounts.find((item) => item.username.toLowerCase() === clean.toLowerCase())
  if (!account) return { error: 'Bunday hisob topilmadi. Avval ro\'yxatdan o\'ting.' }
  const hash = await hashPassword(password, account.salt)
  if (hash !== account.passwordHash) return { error: 'Parol noto\'g\'ri. Qayta urinib ko\'ring.' }
  saveSession(account.username)
  return { account }
}

export function updateAccount(username, patch) {
  const accounts = loadAccounts()
  const index = accounts.findIndex((account) => account.username === username)
  if (index === -1) return null
  accounts[index] = { ...accounts[index], ...patch, lastPlayed: Date.now() }
  saveAccounts(accounts)
  return accounts[index]
}

export function leaderboard(limit = 8) {
  return loadAccounts()
    .slice()
    .sort((a, b) => b.best - a.best || b.totalCoins - a.totalCoins)
    .slice(0, limit)
}

export function isMegaUnlocked(account) {
  return (account?.totalCoins || 0) >= MEGA_THRESHOLD
}

export { MEGA_THRESHOLD }

import { useState, type FormEvent } from 'react'

export function LoginForm({ onLogin }: { onLogin: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    setBusy(true)
    setMessage('')
    try {
      const base = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/+$/, '')
      const response = await fetch(base + '/auth/login', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: fields.get('email'), password: fields.get('password') }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.message ?? 'Não foi possível entrar.')
      form.reset()
      onLogin()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível entrar.')
    } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="state-box">
      <h2>Entrar no painel</h2>
      <p>Use uma conta Supabase Auth com perfil ativo no estabelecimento.</p>
      <p><label>E-mail <input name="email" type="email" autoComplete="username" required disabled={busy} /></label></p>
      <p><label>Senha <input name="password" type="password" autoComplete="current-password" required disabled={busy} /></label></p>
      {message && <p role="alert">{message}</p>}
      <button className="button button-primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
    </form>
  )
}

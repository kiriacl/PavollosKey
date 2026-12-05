import { useState, type FormEvent } from 'react'
import { Brand } from '../components/ui/Brand'
import { ThemeToggle } from '../components/ui/ThemeToggle'
import { apiErrorMessage, usingMocks, writeJson } from '../services/http'

export function SetPasswordPage({ hash }: { hash: string }) {
  const params = new URLSearchParams(hash.slice(hash.startsWith('#definir-senha?') ? '#definir-senha?'.length : 1))
  const token = params.get('token_hash')
  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  const type = params.get('type')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const password = String(data.get('password') ?? '')
    if (password !== data.get('confirmation')) {
      setMessage('As senhas digitadas precisam ser iguais.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const credentials = token ? { token_hash: token } : { access_token: accessToken, refresh_token: refreshToken }
      await writeJson<void>('/auth/set-password', 'POST', { ...credentials, type, password })
      window.location.replace('#senha-definida')
    } catch (error) {
      setMessage(apiErrorMessage(error, 'Não foi possível salvar a senha. Confira a conexão e tente novamente.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="missing-page" id="conteudo" tabIndex={-1}>
      <section className="scope-card session-card">
        <div className="session-top"><Brand /><ThemeToggle /></div>
        <h1>Definir senha</h1>
        {hash === '#senha-definida' ? (
          <p>Senha definida. Entre no painel com seu e-mail e sua nova senha.</p>
        ) : usingMocks ? (
          <p>Abra o link na versão conectada à API para definir sua senha.</p>
        ) : (!token && !(accessToken && refreshToken)) || (type !== 'invite' && type !== 'recovery') ? (
          <p>Este link é inválido ou expirou. Solicite um novo link ao administrador.</p>
        ) : (
          <form className="operation-form" onSubmit={submit}>
            <p>Use pelo menos 12 caracteres.</p>
            <label>Nova senha<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required disabled={busy} /></label>
            <label>Confirmar senha<input name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={72} required disabled={busy} /></label>
            {message && <p role="alert">{message}</p>}
            <button className="button button-primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar senha'}</button>
          </form>
        )}
        <a className="text-link" href="#/painel">Ir para o painel</a>
      </section>
    </main>
  )
}

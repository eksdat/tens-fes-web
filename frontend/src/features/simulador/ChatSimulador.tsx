import { useMutation } from '@tanstack/react-query'
import axios from 'axios'
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { api } from '../../shared/api/client'
import { Alerta } from '../../shared/ui/Alerta'
import { Botao } from '../../shared/ui/Botao'
import { Campo } from '../../shared/ui/Campo'

import { CampoTextoLongo } from '../../shared/ui/CampoTextoLongo'
import { Dialogo } from '../../shared/ui/Dialogo'
import { IconeEnviar, IconeTens } from '../../shared/ui/Icones'
import type { Modalidade } from './api'
import { camposConfiguracaoIa, type ConfiguracaoIa } from './configuracaoIa'

type Mensagem = { papel: 'usuario' | 'assistente'; texto: string }
type Resposta = {
  foraDeEscopo: boolean
  resposta: string
  rascunho: string
  fontes: { id: string; titulo: string; referencias: string[] }[]
  simulacao: ConfiguracaoIa | null
  limites: Record<string, { minimo: number; maximo: number }>
}


type SessaoChat = {
  id: string; atualizada: number; modalidade: Modalidade; mensagens: Mensagem[]
  resposta?: Resposta; rascunho: string; valores: Record<string, string>; texto: string
}

const tresDias = 72 * 60 * 60 * 1000
const maxPerguntas = 12

function lerSessoes(prefixo: string): SessaoChat[] {
  const sessoes: SessaoChat[] = []
  for (const chave of Object.keys(localStorage).filter(chave => chave.startsWith(prefixo))) {
    try {
      const sessao: SessaoChat = JSON.parse(localStorage.getItem(chave) ?? 'null')
      if (sessao?.mensagens?.length && sessao.atualizada > Date.now() - tresDias) sessoes.push(sessao)
      else localStorage.removeItem(chave)
    } catch {
      localStorage.removeItem(chave)
    }
  }
  return sessoes.sort((a, b) => b.atualizada - a.atualizada)
}

export function ChatSimulador({ usuarioId, inicio }: { usuarioId: string; inicio?: HTMLDivElement | null }) {
  const prefixo = `fisiotech.clara.${usuarioId}.`
  const [lista, setLista] = useState<SessaoChat[]>([])
  const [exclusao, setExclusao] = useState<string>()
  const [noHistorico, setNoHistorico] = useState(false)
  const [id, setId] = useState<string>(() => crypto.randomUUID())
  const [atualizada, setAtualizada] = useState(0)
  const [falhaLocal, setFalhaLocal] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [modalidade, setModalidade] = useState<Modalidade>('TENS')
  const [texto, setTexto] = useState('')
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [resposta, setResposta] = useState<Resposta>()
  const [rascunho, setRascunho] = useState('')
  const [valores, setValores] = useState<Record<string, string>>({})
  const [avisoCopia, setAvisoCopia] = useState('')
  const listaMensagens = useRef<HTMLDivElement>(null)
  const { pathname, search } = useLocation()
  const navegar = useNavigate()
  const pedido = useMutation({
    mutationFn: async ({ historico, tipo }: { historico: Mensagem[]; tipo: Modalidade }) =>
      (await api.post<Resposta>('/simulacoes/ia/chat', { modalidade: tipo, mensagens: historico })).data,
  })
  const status = axios.isAxiosError(pedido.error) ? pedido.error.response?.status : undefined
  const perguntas = mensagens.filter(m => m.papel === 'usuario').length
  const lotada = perguntas >= maxPerguntas

  useEffect(() => {
    const lista = listaMensagens.current
    if (lista) lista.scrollTop = lista.scrollHeight
  }, [aberto, mensagens])

  useEffect(() => {
    if (!id || !mensagens.length || atualizada <= Date.now() - tresDias) return
    try {
      localStorage.setItem(prefixo + id, JSON.stringify({ id, atualizada, modalidade, mensagens, resposta, rascunho, valores, texto }))
      setFalhaLocal(false)
    } catch {
      setFalhaLocal(true)
    }
  }, [prefixo, id, atualizada, modalidade, mensagens, resposta, rascunho, valores, texto])

  function mostrarHistorico() {
    setExclusao(undefined)
    try {
      setLista(lerSessoes(prefixo))
    } catch {
      setLista([])
      setFalhaLocal(true)
    }
    setNoHistorico(true)
  }

  function excluir(sessao: SessaoChat) {
    try {
      localStorage.removeItem(prefixo + sessao.id)
      if (sessao.id === id) abrirSessao()
      mostrarHistorico()
    } catch {
      setFalhaLocal(true)
    }
  }

  function abrirSessao(sessao?: SessaoChat) {
    setId(sessao?.id ?? crypto.randomUUID())
    setAtualizada(sessao?.atualizada ?? 0)
    setModalidade(sessao?.modalidade ?? (pathname.startsWith('/fes') || new URLSearchParams(search).get('modalidade') === 'FES' ? 'FES' : 'TENS'))
    setMensagens(sessao?.mensagens ?? [])
    setResposta(sessao?.resposta)
    setRascunho(sessao?.rascunho ?? '')
    setValores(sessao?.valores ?? {})
    setTexto(sessao?.texto ?? '')
    setAvisoCopia('')
    pedido.reset()
    setNoHistorico(false)
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const pergunta = texto.trim()
    if (!pergunta || pergunta.length > 1000 || lotada || pedido.isPending) return
    const historico: Mensagem[] = [...mensagens, { papel: 'usuario', texto: pergunta }]
    const contexto = resposta?.simulacao
      ? `\nConfiguração em revisão: ${resposta.simulacao.modo}. ${resumoDosValores()}`
      : ''
    const entrada = historico.map((mensagem, indice) => indice === historico.length - 2 && contexto
      ? { ...mensagem, texto: (mensagem.texto + contexto).slice(0, 1000) } : mensagem)
    try {
      const mencoes = new Set(pergunta.toUpperCase().match(/\b(?:TENS|FES)\b/g))
      const tipo = mencoes.size === 1 ? (mencoes.has('FES') ? 'FES' : 'TENS') : modalidade
      const nova = await pedido.mutateAsync({ historico: entrada, tipo })
      setModalidade(tipo)
      setMensagens([...historico, { papel: 'assistente', texto: nova.resposta }])
      setAtualizada(Date.now())
      setResposta(nova)
      setRascunho(nova.rascunho)
      setValores(Object.fromEntries(Object.entries(nova.simulacao?.valores ?? {}).map(([campo, valor]) => [campo, String(valor)])))
      setTexto('')
      setAvisoCopia('')
    } catch {
      // A mensagem fica no campo para editar ou tentar novamente.
    }
  }

  function resumoDosValores() {
    return camposConfiguracaoIa.filter(({ id }) => valores[id]?.trim())
      .map(({ id, rotulo, unidade }) => `${rotulo}: ${valores[id]} ${unidade}`).join('\n')
  }

  async function copiar() {
    const configuracao = resposta?.simulacao
    const cabecalho = configuracao ? `${configuracao.modalidade} · ${configuracao.modo}` : ''
    const textoParaCopiar = ['Rascunho gerado por IA · Simulação educacional', rascunho.trim(), cabecalho, resumoDosValores()]
      .filter(Boolean).join('\n\n')
    try {
      await navigator.clipboard.writeText(textoParaCopiar)
      setAvisoCopia('Rascunho copiado.')
    } catch {
      setAvisoCopia('Não foi possível copiar. Selecione e copie o texto do rascunho.')
    }
  }

  function aplicar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!resposta?.simulacao) return
    const simulacao = resposta.simulacao
    const novosValores = Object.fromEntries(Object.keys(simulacao.valores).map((id) => [id, Number(valores[id])]))
    const editada = camposConfiguracaoIa.some(({ id }) => id in novosValores && novosValores[id] !== simulacao.valores[id])
    const destino = pathname === `/${simulacao.modalidade.toLowerCase()}/simulador` ? pathname : '/simulador'
    const parametros = new URLSearchParams({ modalidade: simulacao.modalidade, modo: simulacao.modo })
    setAberto(false)
    void navegar(`${destino}?${parametros}`, { state: {
      configuracaoIa: { ...simulacao, valores: novosValores }, configuracaoIaEditada: editada,
    } })
  }

  const conversa = (
      <div className="tf-chat">
        {falhaLocal && <Alerta titulo="O navegador não conseguiu guardar o histórico." />}
        {noHistorico ? <>
          <h3>Histórico das últimas sessões</h3>
          <Botao disabled={pedido.isPending} onClick={() => abrirSessao()}><span aria-hidden="true">＋ </span>Nova conversa</Botao>
          {lista.length === 0 ? <p>Nenhuma conversa nos últimos três dias neste navegador.</p> :
            <ul className="tf-chat-sessoes">{lista.map(sessao => <li key={sessao.id}>
              <button type="button" disabled={pedido.isPending} onClick={() => abrirSessao(sessao)}>
                <strong>{sessao.mensagens[0].texto}</strong>
                <small>{new Date(sessao.atualizada).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small>
              </button>
              {exclusao === sessao.id ? <div className="tf-linha">
                <Botao variante="secundario" onClick={() => setExclusao(undefined)}>Cancelar</Botao>
                <Botao onClick={() => excluir(sessao)}>Confirmar exclusão</Botao>
              </div> : <Botao variante="secundario" disabled={pedido.isPending} onClick={() => setExclusao(sessao.id)}>Excluir conversa</Botao>}
            </li>)}</ul>}
        </> : <>
          <div className="tf-chat-nova"><Botao variante="secundario" disabled={pedido.isPending} onClick={mostrarHistorico}>Histórico</Botao></div>
        <div className="tf-chat-historico" ref={listaMensagens}>
        {mensagens.length === 0 && <div className="tf-chat-boas-vindas">
          <p>Como posso ajudar com TENS, FES ou o simulador?</p>
          <div className="tf-linha">{['Como comparar os canais no FES?', 'Como levar um caso ao simulador?'].map(pergunta =>
            <Botao key={pergunta} variante="secundario" disabled={pedido.isPending} onClick={() => setTexto(pergunta)}>{pergunta}</Botao>
          )}</div>
        </div>}
        {mensagens.length > 0 && <ol className="tf-chat-mensagens" aria-label="Mensagens da conversa" role="log">
          {mensagens.map((mensagem, indice) => <li data-papel={mensagem.papel} key={indice}>
            <small>{mensagem.papel === 'usuario' ? 'Você' : 'Clara'}</small>
            <p>{mensagem.texto}</p>
          </li>)}
        </ol>}
        {resposta && !resposta.foraDeEscopo && resposta.fontes.length === 0 && (resposta.rascunho || resposta.simulacao) && <Alerta titulo="Nenhum trecho revisado encontrado">
          Use o resultado como exercício de simulação. Consulte a biblioteca para fundamentar a discussão.
        </Alerta>}
        {resposta && resposta.fontes.length > 0 && <details>
          <summary>Trechos revisados consultados</summary>
          <ul>{resposta.fontes.map((fonte) => <li key={fonte.id}>
            <strong>[{fonte.id}] {fonte.titulo}</strong>
            {fonte.referencias.length > 0 && <p>{fonte.referencias.join(' · ')}</p>}
          </li>)}</ul>
        </details>}
        {resposta && (resposta.rascunho || resposta.simulacao) && <form className="tf-cartao tf-pilha" onSubmit={aplicar}>
          <h3>Rascunho editável gerado por IA</h3>
          {resposta.rascunho && <CampoTextoLongo rotulo="Relato do rascunho" value={rascunho} maxLength={1000}
            onChange={(evento) => setRascunho(evento.target.value)} />}
          {resposta.simulacao && <>
            <p><strong>{resposta.simulacao.modalidade} · {resposta.simulacao.modo}</strong></p>
            <div className="tf-form-grade">
              {camposConfiguracaoIa.filter(({ id }) => id in valores).map(({ id, rotulo, unidade }) => (
                <Campo key={id} rotulo={`${rotulo} (${unidade})`} type="number"
                  min={resposta.limites[id]?.minimo} max={resposta.limites[id]?.maximo} step={0.01} required
                  value={valores[id]} onChange={(evento) => setValores({ ...valores, [id]: evento.target.value })} />
              ))}
            </div>
            <p className="tf-sub">Valores ilustrativos para o gráfico. Os dois canais começam em 0 mA.</p>
          </>}
          <div className="tf-linha">
            {resposta.simulacao && <Botao type="submit">Aplicar no simulador</Botao>}
            <Botao variante="secundario" onClick={() => void copiar()}>Copiar rascunho</Botao>
          </div>
          {avisoCopia && <output>{avisoCopia}</output>}
        </form>}
        </div>
        <nav className="tf-chat-atalhos" aria-label="Atalhos da conversa">
          <Link to={`/${modalidade.toLowerCase()}/simulador`} onClick={() => setAberto(false)}>Simulador {modalidade}</Link>
          <Link to={`/${modalidade.toLowerCase()}/casos`} onClick={() => setAberto(false)}>Casos {modalidade}</Link>
          <Link to="/pacientes/novo" onClick={() => setAberto(false)}>Novo paciente</Link>
          <Link to="/pacientes" onClick={() => setAberto(false)}>Selecionar paciente</Link>
          <Link to="/biblioteca" onClick={() => setAberto(false)}>Biblioteca</Link>
        </nav>
        {lotada ? <div className="tf-pilha">
          <p>Você chegou ao limite desta conversa. O histórico continua disponível para leitura.</p>
          <Botao onClick={() => abrirSessao()}>Nova conversa</Botao>
        </div> : <><small>{perguntas} de {maxPerguntas} perguntas · {texto.length}/1000 caracteres</small>
        <form className="tf-chat-envio" onSubmit={(evento) => void enviar(evento)}>
          <textarea aria-label="Mensagem para o assistente" placeholder="Escreva sua mensagem…" rows={2}
            value={texto} maxLength={1000} disabled={pedido.isPending} onChange={e => setTexto(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }} />
          <button type="submit" aria-label="Enviar mensagem" title="Enviar mensagem" disabled={!texto.trim() || pedido.isPending}>
            <IconeEnviar />
          </button>
        </form></>}
        {pedido.isPending && <small role="status">Respondendo…</small>}
        {pedido.isError && <Alerta intencao="atencao" titulo={status === 429 ? 'Limite de solicitações atingido nesta hora.' : 'O assistente está indisponível. Tente novamente em instantes.'} />}
        </>}
      </div>
  )

  if (inicio !== undefined) {
    return inicio && createPortal(
      <section className="tf-cartao tf-pilha tf-clara-inicio" aria-label="Conversar com a Clara">
        <header className="tf-clara-cabecalho">
          <span className="tf-clara-simbolo"><IconeTens /></span>
          <div>
            <h2 className="tf-titulo tf-titulo--secao">Conversar com a Clara</h2>
            <p>Assistente de IA do Fisiotech · Use casos fictícios.</p>
          </div>
        </header>
        {conversa}
      </section>, inicio)
  }
  return (
    <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo="Clara"
      descricao="Assistente de IA do Fisiotech · Use casos fictícios."
      gatilho={<button type="button" className="tf-acessibilidade tf-chat-gatilho" aria-label="Abrir Clara, assistente de IA"
        onClick={() => {
          mostrarHistorico()
          setAberto(true)
        }}>IA</button>}>
      {conversa}
    </Dialogo>
  )
}

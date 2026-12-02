import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Alerta } from '../../shared/ui/Alerta'
import { Botao } from '../../shared/ui/Botao'
import { Campo } from '../../shared/ui/Campo'
import { CampoTextoLongo } from '../../shared/ui/CampoTextoLongo'
import { Dialogo } from '../../shared/ui/Dialogo'
import { IconeEnviar, IconeTens } from '../../shared/ui/Icones'
import {
  buscarConversaChat,
  enviarMensagemChat,
  excluirConversasChat,
  listarConversasChat,
  type MensagemChat,
  type Modalidade,
  type RespostaChat,
  type ResumoConversaChat,
} from './api'
import { camposConfiguracaoIa } from './configuracaoIa'

const maxPerguntas = 12
type MensagemExibida = MensagemChat & { recusada?: boolean }

export function ChatSimulador({ usuarioId, inicio }: { usuarioId: string; inicio?: HTMLDivElement | null }) {
  const queryClient = useQueryClient()
  const chaveHistorico = ['clara-conversas', usuarioId] as const
  const [conversaId, setConversaId] = useState<string>()
  const [selecionando, setSelecionando] = useState(false)
  const [selecionadas, setSelecionadas] = useState<string[]>([])
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false)
  const [noHistorico, setNoHistorico] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [modalidade, setModalidade] = useState<Modalidade>('TENS')
  const [texto, setTexto] = useState('')
  const [mensagens, setMensagens] = useState<MensagemExibida[]>([])
  const [resposta, setResposta] = useState<RespostaChat>()
  const [rascunho, setRascunho] = useState('')
  const [valores, setValores] = useState<Record<string, string>>({})
  const [avisoCopia, setAvisoCopia] = useState('')
  const listaMensagens = useRef<HTMLDivElement>(null)
  const { pathname, search } = useLocation()
  const navegar = useNavigate()

  const historicoQuery = useQuery({
    queryKey: chaveHistorico,
    queryFn: listarConversasChat,
    enabled: noHistorico && (inicio !== undefined || aberto),
    staleTime: 0,
  })
  const lista = historicoQuery.data ?? []

  const pedido = useMutation({
    mutationFn: ({ historico, tipo, idAtual }: { historico: MensagemChat[]; tipo: Modalidade; idAtual?: string }) =>
      enviarMensagemChat({ modalidade: tipo, mensagens: historico, ...(idAtual ? { conversaId: idAtual } : {}) }),
  })
  const abertura = useMutation({ mutationFn: buscarConversaChat })
  const exclusaoMutation = useMutation({ mutationFn: excluirConversasChat })

  const status = axios.isAxiosError(pedido.error) ? pedido.error.response?.status : undefined
  const perguntas = mensagens.filter(m => m.papel === 'usuario').length
  const lotada = perguntas >= maxPerguntas
  const ocupado = pedido.isPending || abertura.isPending || exclusaoMutation.isPending

  useEffect(() => {
    const container = listaMensagens.current
    if (container) container.scrollTop = container.scrollHeight
  }, [aberto, mensagens])

  function modalidadePadrao(): Modalidade {
    return pathname.startsWith('/fes') || new URLSearchParams(search).get('modalidade') === 'FES' ? 'FES' : 'TENS'
  }

  function mostrarHistorico() {
    setSelecionando(false)
    setSelecionadas([])
    setConfirmandoExclusao(false)
    abertura.reset()
    exclusaoMutation.reset()
    setNoHistorico(true)
    void queryClient.invalidateQueries({ queryKey: chaveHistorico })
  }

  function iniciarSelecao() {
    setSelecionando(true)
    setSelecionadas([])
    setConfirmandoExclusao(false)
    exclusaoMutation.reset()
  }

  function cancelarSelecao() {
    setSelecionando(false)
    setSelecionadas([])
    setConfirmandoExclusao(false)
    exclusaoMutation.reset()
  }

  function alternarSelecao(sessaoId: string) {
    setSelecionadas(atuais => atuais.includes(sessaoId)
      ? atuais.filter(item => item !== sessaoId)
      : [...atuais, sessaoId])
    setConfirmandoExclusao(false)
  }

  function abrirNovaConversa() {
    setSelecionando(false)
    setSelecionadas([])
    setConfirmandoExclusao(false)
    setConversaId(undefined)
    setModalidade(modalidadePadrao())
    setMensagens([])
    setResposta(undefined)
    setRascunho('')
    setValores({})
    setTexto('')
    setAvisoCopia('')
    pedido.reset()
    abertura.reset()
    exclusaoMutation.reset()
    setNoHistorico(false)
  }

  async function abrirConversaSalva(resumo: ResumoConversaChat) {
    if (ocupado) return
    try {
      const detalhe = await abertura.mutateAsync(resumo.id)
      const ultima = detalhe.ultimaResposta ?? undefined
      setSelecionando(false)
      setSelecionadas([])
      setConfirmandoExclusao(false)
      setConversaId(detalhe.id)
      setModalidade(detalhe.modalidade)
      setMensagens(detalhe.mensagens)
      setResposta(ultima)
      setRascunho(ultima?.rascunho ?? '')
      setValores(Object.fromEntries(Object.entries(ultima?.simulacao?.valores ?? {}).map(([campo, valor]) => [campo, String(valor)])))
      setTexto('')
      setAvisoCopia('')
      pedido.reset()
      exclusaoMutation.reset()
      setNoHistorico(false)
    } catch (erro) {
      if (axios.isAxiosError(erro) && erro.response?.status === 404) {
        void queryClient.invalidateQueries({ queryKey: chaveHistorico })
      }
    }
  }

  async function excluirSelecionadas() {
    if (selecionadas.length === 0 || exclusaoMutation.isPending) return
    const excluidas = selecionadas
    try {
      await exclusaoMutation.mutateAsync(excluidas)
      if (conversaId && excluidas.includes(conversaId)) {
        abrirNovaConversa()
      }
      setSelecionando(false)
      setSelecionadas([])
      setConfirmandoExclusao(false)
      setNoHistorico(true)
      queryClient.setQueryData<ResumoConversaChat[]>(chaveHistorico, (atuais) =>
        (atuais ?? []).filter((item) => !excluidas.includes(item.id)),
      )
      await queryClient.invalidateQueries({ queryKey: chaveHistorico })
    } catch (erro) {
      if (axios.isAxiosError(erro) && erro.response?.status === 404) {
        void queryClient.invalidateQueries({ queryKey: chaveHistorico })
      }
    }
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const pergunta = texto.trim()
    if (!pergunta || pergunta.length > 1000 || lotada || pedido.isPending) return
    const historicoEnvio: MensagemChat[] = [
      ...mensagens.filter(m => !m.recusada).map(({ papel, texto: conteudo }) => ({ papel, texto: conteudo })),
      { papel: 'usuario', texto: pergunta },
    ]
    const contexto = resposta?.simulacao && !(mensagens.at(-1)?.recusada)
      ? `\nConfiguração em revisão: ${resposta.simulacao.modo}. ${resumoDosValores()}`
      : ''
    const entrada = historicoEnvio.map((mensagem, indice) => indice === historicoEnvio.length - 2 && contexto
      ? { ...mensagem, texto: (mensagem.texto + contexto).slice(0, 1000) } : mensagem)
    try {
      const mencoes = new Set(pergunta.toUpperCase().match(/\b(?:TENS|FES)\b/g))
      const tipo = mencoes.size === 1 ? (mencoes.has('FES') ? 'FES' : 'TENS') : modalidade
      const nova = await pedido.mutateAsync({ historico: entrada, tipo, idAtual: conversaId })
      if (nova.conversaId) setConversaId(nova.conversaId)
      setModalidade(tipo)
      setMensagens([
        ...mensagens,
        { papel: 'usuario', texto: pergunta, ...(nova.foraDeEscopo ? { recusada: true } : {}) },
        { papel: 'assistente', texto: nova.resposta, ...(nova.foraDeEscopo ? { recusada: true } : {}) },
      ])
      setResposta(nova)
      setRascunho(nova.rascunho)
      setValores(Object.fromEntries(Object.entries(nova.simulacao?.valores ?? {}).map(([campo, valor]) => [campo, String(valor)])))
      setTexto('')
      setAvisoCopia('')
      if (!nova.foraDeEscopo && nova.conversaId) {
        void queryClient.invalidateQueries({ queryKey: chaveHistorico })
      }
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
        {noHistorico ? <>
          <div className="tf-linha">
            <h3>Histórico das últimas sessões</h3>
            {!selecionando && <div className="tf-linha tf-chat-acoes-historico">
              <Botao disabled={ocupado} onClick={abrirNovaConversa}><span aria-hidden="true">＋ </span>Nova conversa</Botao>
              {lista.length > 0 && <Botao variante="secundario" disabled={ocupado} onClick={iniciarSelecao}>Selecionar para excluir</Botao>}
            </div>}
          </div>
          {selecionando && <div className="tf-cartao tf-pilha tf-chat-barra-selecao">
            <output>
              {selecionadas.length === 0
                ? 'Marque as conversas que deseja excluir da sua conta.'
                : selecionadas.length === 1
                  ? '1 conversa selecionada.'
                  : `${selecionadas.length} conversas selecionadas.`}
            </output>
            {confirmandoExclusao ? <div className="tf-pilha">
              <p>
                {selecionadas.length === 1
                  ? 'Excluir 1 conversa selecionada da sua conta? Esta ação não pode ser desfeita.'
                  : `Excluir ${selecionadas.length} conversas selecionadas da sua conta? Esta ação não pode ser desfeita.`}
              </p>
              <div className="tf-linha">
                <Botao variante="secundario" disabled={exclusaoMutation.isPending} onClick={() => setConfirmandoExclusao(false)}>Cancelar</Botao>
                <Botao variante="perigo" carregando={exclusaoMutation.isPending} onClick={() => void excluirSelecionadas()}>Confirmar exclusão</Botao>
              </div>
            </div> : <div className="tf-linha">
              <Botao variante="secundario" disabled={exclusaoMutation.isPending} onClick={cancelarSelecao}>Cancelar</Botao>
              <Botao variante="perigo" disabled={selecionadas.length === 0 || ocupado} onClick={() => setConfirmandoExclusao(true)}>Excluir selecionadas</Botao>
            </div>}
            {exclusaoMutation.isError && <Alerta intencao="atencao" titulo="Não foi possível excluir as conversas selecionadas. Tente novamente." />}
          </div>}
          {abertura.isError && <Alerta intencao="atencao" titulo="Não foi possível abrir esta conversa." />}
          {historicoQuery.isPending ? <output>Carregando histórico…</output>
            : historicoQuery.isError ? <div className="tf-pilha">
              <Alerta intencao="atencao" titulo="Não foi possível carregar o histórico de conversas." />
              <Botao variante="secundario" onClick={() => void historicoQuery.refetch()}>Tentar novamente</Botao>
            </div>
            : lista.length === 0 ? <p>Nenhuma conversa salva ainda.</p> :
            <ul className="tf-chat-sessoes" aria-label="Conversas salvas na sua conta">{lista.map(sessao => {
              const titulo = sessao.titulo
              const data = new Date(sessao.atualizadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
              const marcada = selecionando && selecionadas.includes(sessao.id)
              return <li key={sessao.id} data-selecionada={marcada ? 'true' : undefined}>
                {selecionando ? <label className="tf-check tf-chat-sessao-selecao" aria-label={`${titulo} · ${data}`}>
                  <input type="checkbox" checked={marcada} disabled={ocupado} onChange={() => alternarSelecao(sessao.id)} />
                  <span className="tf-chat-sessao-texto">
                    <strong>{titulo}</strong>
                    <small>{data}</small>
                  </span>
                </label> : <button type="button" className="tf-chat-sessao-abrir" disabled={ocupado} onClick={() => void abrirConversaSalva(sessao)}>
                  <strong>{titulo}</strong>
                  <small>{data}</small>
                </button>}
              </li>
            })}</ul>}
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
                  min={resposta.limites?.[id]?.minimo} max={resposta.limites?.[id]?.maximo} step={0.01} required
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
          <Botao onClick={abrirNovaConversa}>Nova conversa</Botao>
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
        {pedido.isPending && <output>Respondendo…</output>}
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

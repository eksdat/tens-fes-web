import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet, Route, useLocation } from 'react-router'
import { ChatSimulador } from '@/features/simulador/ChatSimulador'
import { api } from '@/shared/api/client'
import { renderComRotas } from '../../renderComRotas'

function Destino() {
  const localizacao = useLocation()
  return <output aria-label="Configuração aplicada">{JSON.stringify(localizacao.state)}</output>
}

test.each([
  [429, 'Limite de solicitações atingido nesta hora.'],
  [503, 'O assistente está indisponível. Tente novamente em instantes.'],
] as const)('preserva a conversa e permite corrigir o texto após HTTP %i', async (status, aviso) => {
  const primeiraResposta = 'Você pode consultar o atlas no módulo.'
  const post = vi.spyOn(api, 'post')
    .mockResolvedValueOnce({ data: { resposta: primeiraResposta, fontes: [], rascunho: '', simulacao: null } })
    .mockRejectedValueOnce({ isAxiosError: true, response: { status } })
  const usuario = userEvent.setup()
  try {
    renderComRotas(<Route path="/" element={<ChatSimulador usuarioId="falha" />} />, '/')
    await usuario.click(screen.getByRole('button', { name: 'Abrir Clara, assistente de IA' }))
    await usuario.click(screen.getByRole('button', { name: 'Nova conversa' }))
    const campo = screen.getByRole('textbox', { name: 'Mensagem para o assistente' })
    const enviar = screen.getByRole('button', { name: 'Enviar mensagem' })
    await usuario.type(campo, 'Onde encontro o atlas?')
    await usuario.click(enviar)
    await screen.findByText(primeiraResposta)
    await usuario.type(campo, 'E o aparelho?')
    await usuario.click(enviar)
    expect(await screen.findByText(aviso)).toBeVisible()
    expect(screen.getByRole('log')).toHaveTextContent(primeiraResposta)
    expect(screen.getByRole('log')).not.toHaveTextContent('E o aparelho?')
    expect(campo).toHaveValue('E o aparelho?')
    await usuario.clear(campo)
    await usuario.type(campo, 'Qual o modelo?')
    expect(enviar).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Aplicar no simulador' })).toBeNull()
    expect(post.mock.calls.map(([url]) => url)).toEqual(['/simulacoes/ia/chat', '/simulacoes/ia/chat'])
  } finally {
    post.mockRestore()
  }
})

test('deveEnviarCasoFicticioEAplicarValoresEditadosDoRascunho', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValueOnce({ data: {
    resposta: 'Compare o espaçamento entre os pulsos [F1].',
    rascunho: 'Exercício fictício de TENS.',
    fontes: [{ id: 'F1', titulo: 'Leitura da frequência', referencias: ['Guia técnico'] }],
    simulacao: { modalidade: 'TENS', modo: 'Convencional', valores: { frequencia: 80, largura: 100 } },
    limites: { frequencia: { minimo: 60, maximo: 100 }, largura: { minimo: 50, maximo: 150 } },
  } })
  try {
    renderComRotas(
      <>
        <Route path="/" element={<ChatSimulador usuarioId="profissional" />} />
        <Route path="/simulador" element={<Destino />} />
      </>,
      '/',
    )
    const usuario = userEvent.setup()
    await usuario.click(screen.getByRole('button', { name: 'Abrir Clara, assistente de IA' }))
    await usuario.click(screen.getByRole('button', { name: 'Nova conversa' }))
    await usuario.type(screen.getByRole('textbox', { name: 'Mensagem para o assistente' }), 'Quero um exemplo de TENS.')
    await usuario.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    expect(post).toHaveBeenCalledWith('/simulacoes/ia/chat', {
      modalidade: 'TENS', mensagens: [{ papel: 'usuario', texto: 'Quero um exemplo de TENS.' }],
    })
    const frequencia = await screen.findByRole('spinbutton', { name: 'Frequência (Hz)' })
    expect(frequencia).toHaveValue(80)
    await usuario.clear(frequencia)
    await usuario.type(frequencia, '90')
    await usuario.click(screen.getByRole('button', { name: 'Aplicar no simulador' }))
    const destino = await screen.findByLabelText('Configuração aplicada')
    expect(destino).toHaveTextContent('"frequencia":90')
    expect(destino).toHaveTextContent('"configuracaoIaEditada":true')
  } finally {
    post.mockRestore()
  }
})

test('deveManterConversaAoAbrirSimuladorPeloAtalho', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {
    resposta: 'Abra o simulador do módulo FES.', fontes: [], rascunho: '', simulacao: null, limites: {},
  } })
  try {
    renderComRotas(<Route element={<><ChatSimulador usuarioId="profissional" /><Outlet /></>}>
      <Route path="/tens" element={<p>Módulo TENS</p>} />
      <Route path="/fes/simulador" element={<h1>Simulador FES</h1>} />
    </Route>, '/tens')
    const usuario = userEvent.setup()
    const abrir = () => usuario.click(screen.getByRole('button', { name: 'Abrir Clara, assistente de IA' }))
    await abrir()
    await usuario.click(screen.getByRole('button', { name: 'Nova conversa' }))
    await usuario.type(screen.getByLabelText('Mensagem para o assistente'), 'Onde fica o simulador de FES?')
    await usuario.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    await screen.findByText('Abra o simulador do módulo FES.')
    expect(post).toHaveBeenCalledWith('/simulacoes/ia/chat', expect.objectContaining({ modalidade: 'FES' }))
    expect(screen.queryByLabelText('Modalidade do chat')).toBeNull()
    await usuario.click(screen.getByRole('link', { name: 'Simulador FES' }))
    await screen.findByRole('heading', { name: 'Simulador FES' })
    await abrir()
    await usuario.click(screen.getByRole('button', { name: /Onde fica o simulador de FES/ }))
    expect(screen.getByText('Onde fica o simulador de FES?')).toBeVisible()
    expect(screen.getByText('Abra o simulador do módulo FES.')).toBeVisible()
  } finally {
    post.mockRestore()
  }
})

test('deveListarSomenteSessoesDaContaComMenosDe72Horas', async () => {
  const agora = Date.UTC(2026, 10, 27, 12)
  const relogio = vi.spyOn(Date, 'now').mockReturnValue(agora)
  const gravar = (conta: string, titulo: string, horas: number) => {
    localStorage.setItem(`fisiotech.clara.${conta}.${titulo}`, JSON.stringify({
      id: titulo, atualizada: agora - horas * 3600000, mensagens: [{ papel: 'usuario', texto: titulo }],
    }))
  }
  try {
    gravar('teste', 'Recente', 71)
    gravar('teste', 'Expirada', 72)
    gravar('outra', 'Outra conta', 1)
    renderComRotas(<Route path="/" element={<ChatSimulador usuarioId="teste" />} />, '/')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir Clara, assistente de IA' }))
    expect(screen.getByRole('button', { name: /Recente/ })).toBeVisible()
    expect(screen.queryByText('Outra conta')).toBeNull()
    expect(localStorage.getItem('fisiotech.clara.teste.Expirada')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Excluir conversa' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão' }))
    expect(localStorage.getItem('fisiotech.clara.teste.Recente')).toBeNull()
    expect(localStorage.getItem('fisiotech.clara.outra.Outra conta')).not.toBeNull()
  } finally {
    relogio.mockRestore()
    localStorage.clear()
  }
})

test('deveAbrirConversaDiretoNoInicioSemGatilhoFlutuante', async () => {
  const destino = document.createElement('div')
  document.body.appendChild(destino)
  try {
    renderComRotas(<Route path="/" element={<ChatSimulador usuarioId="teste" inicio={destino} />} />, '/')
    expect(screen.getByRole('textbox', { name: 'Mensagem para o assistente' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Abrir Clara, assistente de IA' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Histórico/ }))
    expect(screen.getByRole('button', { name: 'Nova conversa' })).toBeVisible()
  } finally {
    destino.remove()
  }
})

test('envia desde a primeira pergunta até o limite e mantém a conversa para leitura', async () => {
  const mensagens = Array.from({ length: 11 }, (_, i) => [
    { papel: 'usuario', texto: `Pergunta ${i + 1}` }, { papel: 'assistente', texto: 'Resposta' },
  ]).flat()
  const chave = 'fisiotech.clara.limite.sessao'
  localStorage.setItem(chave, JSON.stringify({ id: 'sessao', atualizada: Date.now(), modalidade: 'FES', mensagens }))
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { resposta: 'Última resposta', fontes: [], rascunho: '', simulacao: null } })
  try {
    renderComRotas(<Route path="/" element={<ChatSimulador usuarioId="limite" />} />, '/')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir Clara, assistente de IA' }))
    await userEvent.click(screen.getByRole('button', { name: /Pergunta 1/ }))
    await userEvent.type(screen.getByLabelText('Mensagem para o assistente'), 'E agora?')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    expect(post).toHaveBeenCalledWith('/simulacoes/ia/chat', {
      modalidade: 'FES', mensagens: [...mensagens, { papel: 'usuario', texto: 'E agora?' }],
    })
    expect(await screen.findByText('Última resposta')).toBeVisible()
    expect(screen.queryByLabelText('Mensagem para o assistente')).toBeNull()
    expect(screen.getByText('Pergunta 1')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Nova conversa' }))
    expect(screen.getByLabelText('Mensagem para o assistente')).toHaveValue('')
    expect(JSON.parse(localStorage.getItem(chave)!).mensagens).toHaveLength(24)
  } finally {
    post.mockRestore()
    localStorage.removeItem(chave)
  }
})

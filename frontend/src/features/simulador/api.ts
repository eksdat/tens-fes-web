import { api } from '../../shared/api/client'
import type { ConfiguracaoIa } from './configuracaoIa'

export type Modalidade = 'TENS' | 'FES'

export type MensagemChat = { papel: 'usuario' | 'assistente'; texto: string }

export type FonteChat = { id: string; titulo: string; referencias: string[] }

export type RespostaChat = {
  conversaId?: string
  foraDeEscopo: boolean
  resposta: string
  rascunho: string
  fontes: FonteChat[]
  simulacao: ConfiguracaoIa | null
  limites: Record<string, { minimo: number; maximo: number }>
}

export type ResumoConversaChat = {
  id: string
  titulo: string
  modalidade: Modalidade
  atualizadoEm: string
  quantidadePerguntas: number
}

export type DetalheConversaChat = {
  id: string
  titulo: string
  modalidade: Modalidade
  atualizadoEm: string
  mensagens: MensagemChat[]
  ultimaResposta: RespostaChat | null
}

/** Faixa de um parâmetro num modo: EDUCATIVA vem do guia técnico; APARELHO, do manual do Neurodyn. */
export type FaixaApi = {
  modalidade: string
  modo: string
  parametro: string
  unidade: string
  unidadeExtenso: string
  origem: 'EDUCATIVA' | 'APARELHO'
  minimo: number
  maximo: number
  fonte: string
}

export async function buscarFaixas(modalidade: Modalidade): Promise<FaixaApi[]> {
  const resposta = await api.get<FaixaApi[]>('/parametros/faixas', { params: { modalidade } })
  return resposta.data
}

export async function enviarMensagemChat(pedido: {
  modalidade: Modalidade
  mensagens: MensagemChat[]
  conversaId?: string
}): Promise<RespostaChat> {
  return (await api.post<RespostaChat>('/simulacoes/ia/chat', pedido)).data
}

export async function listarConversasChat(): Promise<ResumoConversaChat[]> {
  return (await api.get<ResumoConversaChat[]>('/simulacoes/ia/chat/conversas')).data
}

export async function buscarConversaChat(id: string): Promise<DetalheConversaChat> {
  return (await api.get<DetalheConversaChat>(`/simulacoes/ia/chat/conversas/${id}`)).data
}

export async function excluirConversasChat(ids: string[]): Promise<void> {
  await api.delete('/simulacoes/ia/chat/conversas', { data: { ids } })
}


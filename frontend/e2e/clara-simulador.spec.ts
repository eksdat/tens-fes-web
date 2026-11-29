import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from './apoio/fixtures'
import { GANCHO } from './apoio/dados'

type Modalidade = 'FES' | 'TENS'
type Resposta = {
  resposta: string
  simulacao: { modalidade: Modalidade; modo: string; valores: Record<string, number> }
  limites: Record<string, { minimo: number; maximo: number }>
}

const perguntaFes = 'No FES recíproco, quero uma configuração para comparar a alternância no gráfico.'
const perguntaMemoria = 'E quando entra o segundo canal?'
const perguntaTens = 'Agora quero ver pulsos regulares no TENS convencional. Pode preencher o simulador?'
const provedor = process.env.CLARA_REPLAY_PROVEDOR

function arquivoResposta(etapa: string) {
  return resolve('../backend/target', 'clara-fluxo-' + provedor + '-' + etapa + '.json')
}

function lerResposta(caminho: string) {
  return JSON.parse(readFileSync(caminho, 'utf8').replace(/^\uFEFF/, '')) as Resposta
}

function resposta(modalidade: Modalidade) {
  if (provedor) {
    if (!['gemini', 'groq'].includes(provedor)) throw new Error('Provedor de replay desconhecido')
    return lerResposta(arquivoResposta(modalidade.toLowerCase()))
  }
  const fes = modalidade === 'FES'
  return {
    foraDeEscopo: false, resposta: 'Confira os ajustes para o exercício.', fontes: [], rascunho: '',
    simulacao: { modalidade, modo: fes ? 'FES recíproco' : 'Convencional',
      valores: fes ? { frequencia: 35, largura: 300, subida: 2, plato: 4, descida: 2, repouso: 6 } : { frequencia: 80, largura: 100 } },
    limites: { frequencia: { minimo: fes ? 20 : 60, maximo: fes ? 50 : 100 } },
  } satisfies Resposta & { foraDeEscopo: boolean; resposta: string; fontes: unknown[]; rascunho: string }
}

test('aplica o FES revisado ao gráfico e troca para TENS na mesma conversa', async ({ page, entrarComo }, info) => {
  const fes = resposta('FES')
  const tens = resposta('TENS')
  const memoria = provedor
    ? (existsSync(arquivoResposta('memoria')) ? lerResposta(arquivoResposta('memoria')) : null)
    : { ...fes, resposta: 'O canal 2 inicia depois do tempo ativo do canal 1.' }
  await page.route('**/simulacoes/ia/chat', async rota => {
    const pedido = rota.request().postDataJSON()
    if (pedido.mensagens.at(-1).texto === perguntaMemoria) {
      expect(pedido.modalidade).toBe('FES')
      expect(pedido.mensagens[0].texto).toBe(perguntaFes)
      expect(pedido.mensagens[1].texto).toContain(fes.resposta)
      return memoria ? rota.fulfill({ json: memoria }) : rota.fulfill({ status: 503, json: {} })
    }
    if (pedido.modalidade === 'TENS') {
      expect(pedido.mensagens[0].texto).toBe(perguntaFes)
      expect(pedido.mensagens.at(-1).texto).toBe(perguntaTens)
      expect(pedido.mensagens.some((mensagem: { texto: string }) => mensagem.texto === perguntaMemoria)).toBe(Boolean(memoria))
    }
    await rota.fulfill({ json: pedido.modalidade === 'FES' ? fes : tens })
  })
  await entrarComo(GANCHO)
  const inicio = page.getByRole('region', { name: 'Conversar com a Clara' })
  await inicio.getByLabel('Mensagem para o assistente').fill(perguntaFes)
  await inicio.getByRole('button', { name: 'Enviar mensagem' }).click()

  const revisao = inicio.getByRole('spinbutton', { name: 'Frequência (Hz)' })
  await expect(revisao).toHaveValue(String(fes.simulacao.valores.frequencia))
  const frequencia = fes.simulacao.valores.frequencia === fes.limites.frequencia.minimo
    ? fes.limites.frequencia.maximo : fes.limites.frequencia.minimo
  await revisao.fill(String(frequencia))
  await inicio.getByRole('button', { name: 'Aplicar no simulador' }).click()
  const campo = (name: string) => page.getByRole('textbox', { name, exact: true })
  await expect(page.getByText('Gerado por IA e ajustado manualmente · Apenas para simulação educacional')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Modo' })).toHaveValue('FES recíproco')
  await expect(campo('Frequência')).toHaveValue(String(frequencia))
  await expect(campo('Largura de pulso')).toHaveValue(String(fes.simulacao.valores.largura))
  await expect(campo('Rampa de subida')).toHaveValue(String(fes.simulacao.valores.subida))
  await expect(campo('Platô')).toHaveValue(String(fes.simulacao.valores.plato))
  await expect(campo('Rampa de descida')).toHaveValue(String(fes.simulacao.valores.descida))
  await expect(campo('Repouso')).toHaveValue(String(fes.simulacao.valores.repouso))
  await expect(campo('Intensidade do canal 1')).toHaveValue('0')
  await expect(campo('Intensidade do canal 2')).toHaveValue('0')
  const grafico = page.getByRole('region', { name: 'Pulso' })
  await expect(grafico.getByRole('button', { name: 'Iniciar simulação' })).toBeVisible()
  await expect(page.getByTestId('descricao-pulso')).toContainText(frequencia + ' pulsos por segundo')
  await grafico.screenshot({ path: info.outputPath('fes.png') })

  await page.getByRole('button', { name: 'Abrir Clara, assistente de IA' }).click()
  const painel = page.getByRole('dialog')
  await painel.getByRole('button', { name: new RegExp(perguntaFes.slice(0, 25)) }).click()
  await painel.getByLabel('Mensagem para o assistente').fill(perguntaMemoria)
  await painel.getByRole('button', { name: 'Enviar mensagem' }).click()
  if (memoria) {
    await expect(painel.getByText(memoria.resposta, { exact: true })).toBeVisible()
  } else {
    await expect(painel.getByText('O assistente está indisponível. Tente novamente em instantes.')).toBeVisible()
    await expect(painel.getByLabel('Mensagem para o assistente')).toHaveValue(perguntaMemoria)
  }
  await painel.getByLabel('Mensagem para o assistente').fill(perguntaTens)
  await painel.getByRole('button', { name: 'Enviar mensagem' }).click()
  await expect(painel.getByRole('spinbutton', { name: 'Frequência (Hz)' })).toHaveValue(String(tens.simulacao.valores.frequencia))
  await painel.getByRole('button', { name: 'Aplicar no simulador' }).click()
  await expect(page.getByRole('combobox', { name: 'Modo' })).toHaveValue('Convencional')
  await expect(campo('Frequência')).toHaveValue(String(tens.simulacao.valores.frequencia))
  await expect(campo('Largura de pulso')).toHaveValue(String(tens.simulacao.valores.largura))
  await expect(campo('Rampa de subida')).toHaveCount(0)
  await expect(campo('Intensidade do canal 1')).toHaveValue('0')
  await expect(campo('Intensidade do canal 2')).toHaveValue('0')
  await expect(grafico.getByRole('button', { name: 'Iniciar simulação' })).toBeVisible()
  await expect(page.getByTestId('descricao-pulso')).toContainText(new Intl.NumberFormat('pt-BR').format(tens.simulacao.valores.frequencia) + ' pulsos por segundo')
  await grafico.screenshot({ path: info.outputPath('tens.png') })
})

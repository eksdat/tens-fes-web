import { expect, test } from './apoio/fixtures'
import { GANCHO, SININHO } from './apoio/dados'

test('deve mostrar a Clara no Início e pelo botão IA no Prontuário', async ({ page, entrarComo }, info) => {
  await entrarComo(GANCHO)
  const clara = page.getByRole('region', { name: 'Conversar com a Clara' })
  await clara.getByRole('button', { name: 'Como comparar os canais no FES?' }).click()
  await expect(clara.getByRole('textbox')).toHaveValue('Como comparar os canais no FES?')
  await expect(page.getByRole('button', { name: 'Abrir Clara, assistente de IA' })).toHaveCount(0)
  await clara.screenshot({ path: info.outputPath('clara-inicio.png') })
  await page.route('**/simulacoes/ia/chat', rota => rota.fulfill({ json: {
    foraDeEscopo: false, resposta: 'No simulador FES, compare os traçados dos canais nos modos síncrono e recíproco.',
    rascunho: '', fontes: [], simulacao: null, limites: {},
  } }))
  await clara.getByRole('button', { name: 'Enviar mensagem' }).click()
  await expect(clara.getByRole('log')).toContainText('compare os traçados')
  await page.getByRole('link', { name: 'Abrir prontuário' }).click()
  await page.getByRole('button', { name: 'Abrir Clara, assistente de IA' }).click()
  const painel = page.getByRole('dialog')
  await painel.getByRole('button', { name: /Como comparar os canais/ }).click()
  await expect(painel.getByRole('textbox')).toBeVisible()
  await expect(painel.getByRole('log')).toContainText('compare os traçados')
  await painel.screenshot({ path: info.outputPath('clara-painel.png') })
})

test('deve abrir o atlas pelo Início do estudante', async ({ page, entrarComo }) => {
  await entrarComo(SININHO)
  await page.getByRole('link', { name: 'Abrir o atlas de eletrodos' }).click()
  await expect(page).toHaveURL('/tens/eletrodos')
  await expect(page.getByRole('heading', { name: 'Eletrodos', level: 2 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Joelho', exact: true })).toBeVisible()
})

test('deve abrir os parâmetros de TENS pelo Início do estudante', async ({ page, entrarComo }) => {
  await entrarComo(SININHO)
  await page.getByRole('link', { name: 'Abrir parâmetros de TENS' }).click()
  await expect(page).toHaveURL('/tens/parametros')
  await expect(page.getByRole('heading', { name: 'Parâmetros', level: 2 })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Testar no simulador' })).toBeVisible()
})

test('deve abrir o atlas pelo Início do profissional', async ({ page, entrarComo }) => {
  await entrarComo(GANCHO)
  await page.getByRole('link', { name: 'Abrir o atlas de eletrodos' }).click()
  await expect(page).toHaveURL('/tens/eletrodos')
  await expect(page.getByRole('heading', { name: 'Eletrodos', level: 2 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Joelho', exact: true })).toBeVisible()
})

test('deve abrir a lista de pacientes pelo Início do profissional', async ({ page, entrarComo }) => {
  await entrarComo(GANCHO)
  await page.getByRole('link', { name: 'Abrir prontuário' }).click()
  await expect(page).toHaveURL('/pacientes')
  await expect(page.getByRole('heading', { name: 'Prontuário', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Novo paciente' })).toBeVisible()
})

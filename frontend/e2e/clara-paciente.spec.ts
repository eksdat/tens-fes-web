import { readFileSync } from 'node:fs'
import { expect, test } from './apoio/fixtures'
import { GANCHO } from './apoio/dados'

const relato = 'Caso fictício. Nome Ana, sobrenome Silva, código CASO-12.'
const arquivo = process.env.CLARA_RASCUNHO_PACIENTE_TESTE
const rascunho = arquivo
  ? JSON.parse(readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, ''))
  : { nome: 'Ana', sobrenome: 'Silva', identificador: 'CASO-12' }

test('prepara cadastro, admite correção e só grava após confirmação', async ({ page, entrarComo, api }) => {
  await entrarComo(GANCHO)
  await page.route('**/pacientes/rascunho', async rota => {
    expect(rota.request().postDataJSON()).toEqual({ texto: relato })
    await rota.fulfill({ json: rascunho })
  })
  await page.getByRole('link', { name: 'Novo paciente' }).click()
  await page.getByText('Preparar rascunho com a Clara').click()
  await page.getByLabel('Dados fictícios para o cadastro').fill(relato)
  await page.getByRole('button', { name: 'Gerar rascunho' }).click()
  await expect(page.getByRole('button', { name: 'Aplicar campos ao formulário' })).toBeVisible()
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('')
  await page.getByRole('button', { name: 'Aplicar campos ao formulário' }).click()
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Ana')
  await expect(page.getByLabel('E-mail (opcional)')).toHaveValue('')
  await expect(page.getByLabel('Data de nascimento')).toHaveValue('')
  expect(api.pacientes).toHaveLength(0)
  await page.getByLabel('Sobrenome').fill('Lima')
  await page.getByLabel('Data de nascimento').fill('2000-02-29')
  await page.getByRole('button', { name: 'Cadastrar paciente' }).click()
  await expect(page.getByText('Paciente cadastrado', { exact: true })).toBeVisible()
  expect(api.pacientes).toHaveLength(1)
  await page.goto(`/pacientes/${api.pacientes[0].id}`)
  await page.reload()
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Ana')
  await expect(page.getByLabel('Sobrenome')).toHaveValue('Lima')
  await expect(page.getByLabel('Identificador interno')).toHaveValue('CASO-12')
  await expect(page.getByLabel('E-mail (opcional)')).toHaveValue('')
})

test('preserva os campos omitidos ao aplicar o rascunho numa ficha existente', async ({ page, entrarComo, api }) => {
  api.adicionarPaciente(GANCHO, { nome: 'Beatriz', sobrenome: 'Costa', identificador: 'CASO-22', dataNascimento: '2001-01-01' })
  const paciente = api.pacientes[0]
  paciente.email = 'teste@example.org'
  await entrarComo(GANCHO)
  await page.route('**/pacientes/rascunho', rota => rota.fulfill({ json: rascunho }))
  const url = `/pacientes/${paciente.id}`
  await page.goto(url)
  await page.getByText('Preparar rascunho com a Clara').click()
  await page.getByLabel('Dados fictícios para o cadastro').fill(relato)
  await page.getByRole('button', { name: 'Gerar rascunho' }).click()
  await page.getByRole('button', { name: 'Aplicar campos ao formulário' }).click()
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Ana')
  expect(paciente.nome).toBe('Beatriz')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByText('Paciente atualizado', { exact: true })).toBeVisible()
  await page.goto(url)
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Ana')
  await expect(page.getByLabel('E-mail (opcional)')).toHaveValue('teste@example.org')
  await expect(page.getByLabel('Data de nascimento')).toHaveValue('2001-01-01')
})

test('mantém o relato e o formulário sem gravação quando o provedor falha', async ({ page, entrarComo, api }) => {
  await entrarComo(GANCHO)
  await page.route('**/pacientes/rascunho', rota => rota.fulfill({ status: 503, json: {} }))
  await page.goto('/pacientes/novo')
  await page.getByText('Preparar rascunho com a Clara').click()
  await page.getByLabel('Dados fictícios para o cadastro').fill(relato)
  await page.getByRole('button', { name: 'Gerar rascunho' }).click()
  await expect(page.getByText(/Não foi possível gerar o rascunho/)).toBeVisible()
  await expect(page.getByLabel('Dados fictícios para o cadastro')).toHaveValue(relato)
  await expect(page.getByRole('button', { name: 'Aplicar campos ao formulário' })).toHaveCount(0)
  expect(api.pacientes).toHaveLength(0)
})

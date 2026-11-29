import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../shared/api/client'
import { Botao } from '../../shared/ui/Botao'
import { CampoTextoLongo } from '../../shared/ui/CampoTextoLongo'

const rotulos = {
  nome: 'Nome', sobrenome: 'Sobrenome', identificador: 'Identificador interno',
  email: 'E-mail', dataNascimento: 'Data de nascimento',
}
type CampoCadastro = keyof typeof rotulos
export type RascunhoCadastro = Partial<Record<CampoCadastro, string>>

export function RascunhoPaciente({ aplicar }: { aplicar: (campos: RascunhoCadastro) => void }) {
  const [texto, setTexto] = useState('')
  const [aplicado, setAplicado] = useState(false)
  const pedido = useMutation({
    mutationFn: async () => (await api.post<RascunhoCadastro>('/pacientes/rascunho', { texto })).data,
  })
  const entradas = Object.entries(pedido.data ?? {}) as [CampoCadastro, string][]
  return <details className="tf-cartao">
    <summary>Preparar rascunho com a Clara</summary>
    <div className="tf-pilha">
      <CampoTextoLongo rotulo="Dados fictícios para o cadastro" rows={3} maxLength={1000} value={texto}
        dica="Ao gerar, este texto será enviado ao provedor de IA. Exemplo: Ana Silva, código CASO-12, nasceu em 1990-05-14."
        disabled={pedido.isPending} onChange={e => { setTexto(e.target.value); pedido.reset(); setAplicado(false) }} />
      <Botao disabled={!texto.trim() || pedido.isPending} onClick={() => { setAplicado(false); pedido.mutate() }}>
        {pedido.isPending ? 'Preparando…' : 'Gerar rascunho'}
      </Botao>
      {pedido.isError && <p role="alert">Não foi possível gerar o rascunho. Verifique sua conexão e o limite de IA ou preencha os campos manualmente.</p>}
      {pedido.isSuccess && (entradas.length ? <>
        <dl>{entradas.map(([campo, valor]) => <div key={campo}><dt>{rotulos[campo]}</dt><dd>{valor}</dd></div>)}</dl>
        <Botao disabled={aplicado} onClick={() => { aplicar(pedido.data); setAplicado(true) }}>Aplicar campos ao formulário</Botao>
        {aplicado && <output>Campos preenchidos. Revise o cadastro antes de salvar.</output>}
      </> : <p>Não encontrei dados de cadastro no texto. Inclua os campos que deseja preencher.</p>)}
    </div>
  </details>
}

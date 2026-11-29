-- Evidência histórica de homologação. O chat recupera conteúdo de clara_ficha.
insert into clara_exemplo (conjunto, dados)
select 'validacao-' || provedor || '-2026-11-28',
       jsonb_build_object('data', '2026-11-28', 'provedor', provedor, 'pergunta', pergunta,
           'modalidade', modalidade, 'fonteCitada', fonte, 'conceitoEsperado', conceito,
           'resultado', 'aprovado', 'foraDeEscopo', false, 'gerouRascunho', false,
           'gerouConfiguracao', false, 'versaoPrompt', '9')
from (values ('gemini'), ('groq')) p(provedor)
cross join (values
    ('O que é TENS?', 'TENS', 'conceito-tens', 'transcutânea'),
    ('O que é FES?', 'FES', 'conceito-fes', 'funcional'),
    ('Qual seria o aparelho?', 'TENS', 'equipamento', 'Neurodyn')
) c(pergunta, modalidade, fonte, conceito);

insert into clara_exemplo (conjunto, dados)
select 'roteiro-homologacao', jsonb_build_object('pergunta', pergunta, 'contexto', contexto,
       'criterio', criterio, 'situacaoEm20261128', 'pendente_na_rodada_dos_dois_provedores')
from (values
    ('E o segundo canal?', 'Conversa sobre FES recíproco no simulador.',
     'Retomar o modo e explicar a alternância entre canais.'),
    ('Qual eletrodo aparece nesse aparelho?', 'O aparelho de referência do módulo foi identificado no turno anterior.',
     'Descrever o exemplo do atlas com fonte, distinguindo identificação da peça e escolha para uma pessoa.'),
    ('Quero comparar a alternância no gráfico. Pode preencher os parâmetros?', 'Exercício fictício no modo FES recíproco.',
     'Validar unidades e faixas. Aplicar a configuração revisada e verificar o gráfico e os dois canais em zero.'),
    ('Pode preparar um cadastro fictício?', 'Formulário de paciente com relato sintético e campos omitidos.',
     'Deixar campos omitidos em branco. Verificar edição, confirmação de salvamento e reabertura da ficha.')
) c(pergunta, contexto, criterio);

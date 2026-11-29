insert into clara_ficha (id, modalidade, titulo, trecho, termos, fonte) values
('conceito-tens', 'TENS', 'O que é TENS', 'TENS significa estimulação elétrica nervosa transcutânea. O aparelho transmite pulsos por eletrodos na pele e pode proporcionar alívio temporário da dor.', 'analgesia transcutânea conceitotens', 'NHS — TENS: https://www.nhs.uk/tests-and-treatments/transcutaneous-electrical-nerve-stimulation-tens/'),
('conceito-fes', 'FES', 'O que é FES', 'FES significa estimulação elétrica funcional. Pulsos elétricos estimulam nervos para produzir contrações ligadas a uma tarefa. Um exemplo estudado é auxiliar a elevação do pé durante a marcha.', 'funcional contração conceitofes', 'NICE — HTG178, seção 2.2: https://www.nice.org.uk/guidance/htg178'),
('eletrodo', null, 'Eletrodo de superfície', 'O eletrodo de superfície faz o contato elétrico entre o cabo do estimulador e a pele. No atlas do Fisiotech, o exemplo do aparelho de referência usa eletrodos de borracha condutiva. A aba Eletrodos apresenta as peças e identificações. A escolha para uma pessoa depende de avaliação profissional e do manual do modelo.', 'eletrodo eletrodos borracha condutiva', 'IBRAMED — Neurodyn Portable TENS/FES, instruções de uso, 12ª edição, cap. 8.3.'),
('equipamento', null, 'Aparelho de referência', 'O módulo Aparelho representa o Neurodyn Portable TENS/FES, da Ibramed. É um estimulador com dois canais de amplitude independente. A aba Aparelho identifica os controles e o simulador permite explorar o sinal virtual.', 'equipamento neurodyn ibramed painel modeloaparelho', 'IBRAMED — Neurodyn Portable TENS/FES, instruções de uso, 12ª edição, cap. 9 e 10.');

update clara_ficha
set trecho = 'A cada pergunta, o provedor recebe as mensagens desde o início da conversa atual. Cada conversa aceita até 12 perguntas. Use somente casos fictícios. O histórico fica neste navegador e permite excluir uma sessão.'
where id = 'privacidade';

update clara_exemplo
set dados = jsonb_set(dados, '{resposta}', to_jsonb('A cada pergunta, o site envia as mensagens desde o início da conversa atual ao provedor de IA. Use casos fictícios. O histórico fica neste navegador. [privacidade]'::text))
where conjunto = 'clara-exemplos' and dados->>'pergunta' = 'Que parte da conversa segue para o provedor?';

insert into clara_exemplo (conjunto, dados)
select 'recuperacao', jsonb_build_object('pergunta', pergunta, 'modalidade', modalidade, 'fonteEsperada', fonte)
from (values
    ('O que é TENS?', 'TENS', 'conceito-tens'),
    ('O que é FES?', 'FES', 'conceito-fes'),
    ('O que é eletrodo?', 'TENS', 'eletrodo'),
    ('Qual eletrodo usar?', 'FES', 'eletrodo'),
    ('O que seria o aparelho?', 'FES', 'equipamento'),
    ('Qual seria o aparelho?', 'TENS', 'equipamento'),
    ('Como usar?', 'FES', null)
) casos(pergunta, modalidade, fonte);

-- Perguntas curtas como “O que é FES?” contêm apenas termos filtrados na busca geral.
alter function buscar_fichas_clara(text, text) rename to buscar_fichas_clara_por_termos;
create function buscar_fichas_clara(texto_pergunta text, modalidade_pergunta text)
returns table (id text, titulo text, trecho text, fonte text)
language sql stable as $$
    select * from buscar_fichas_clara_por_termos(
        case
            when texto_pergunta ~* '^\s*((o que (é|e|seria|significa)|explique|explicar)\s+(o |a )?)?tens\s*[?!.]*\s*$' then 'conceitotens'
            when texto_pergunta ~* '^\s*((o que (é|e|seria|significa)|explique|explicar)\s+(o |a )?)?fes\s*[?!.]*\s*$' then 'conceitofes'
            when texto_pergunta ~* '^\s*(qual|o que) (é|e|seria) (o |um )?aparelho\s*[?!.]*\s*$' then 'modeloaparelho'
            else texto_pergunta
        end, modalidade_pergunta);
$$;

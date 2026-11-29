create table clara_ficha (
    id text primary key,
    modalidade text check (modalidade in ('TENS', 'FES')),
    titulo text not null,
    trecho text not null,
    termos text not null,
    fonte text not null
);

alter table clara_ficha enable row level security;

insert into clara_ficha (id, modalidade, titulo, trecho, termos, fonte) values
    ('simulador', null, 'Abrir o simulador', 'Abra TENS ou FES e escolha Simulador. O Início também oferece um atalho para o simulador.', 'abrir acessar entrar encontrar aba simulador', 'Navegação do Fisiotech'),
    ('casos', null, 'Aba Casos', 'Abra a aba Casos do módulo TENS ou FES para estudar cenários fictícios.', 'casos aba exercícios cenários', 'Navegação do Fisiotech'),
    ('biblioteca', null, 'Biblioteca digital', 'Abra a Biblioteca para consultar as referências bibliográficas listadas no site.', 'biblioteca referências bibliografia fontes', 'Navegação do Fisiotech'),
    ('zero', null, 'Canais em zero', 'Os canais começam em 0 mA. Sem amplitude positiva, o sinal permanece sem amplitude no gráfico.', 'canais zerados zero amplitude 0 ma', 'Simulador do Fisiotech'),
    ('burst', 'TENS', 'Modo Burst', 'No Burst, a frequência interna e o ritmo das rajadas são fixos. A largura do pulso é ajustável.', 'burst rajada rajadas fixa', 'Simulador do Fisiotech'),
    ('reciproco', 'FES', 'Modo recíproco', 'Os canais alternam os períodos ativos. O canal 2 começa depois do tempo ativo do canal 1.', 'recíproco alternar alternância alternam', 'Simulador do Fisiotech'),
    ('sincrono', 'FES', 'Modo síncrono', 'Os canais iniciam seus períodos ativos juntos no modo síncrono.', 'síncrono simultâneo juntos simultaneamente', 'Simulador do Fisiotech'),
    ('repouso', 'FES', 'Repouso efetivo', 'No modo recíproco, o repouso efetivo pode aumentar para acomodar o tempo ativo do outro canal.', 'repouso efetivo pausa', 'Simulador do Fisiotech'),
    ('largura', null, 'Largura do pulso', 'A tabela do simulador mostra a largura como duração de cada fase em µs. No pulso bifásico simétrico, as duas fases somam o dobro desse valor.', 'largura fase fases microssegundos bifásico', 'Simulador do Fisiotech'),
    ('frequencia', null, 'Frequência do pulso', 'O simulador usa Hz para a frequência. Aumentar a frequência diminui o intervalo entre pulsos no modo contínuo.', 'frequência hz espaçamento intervalo', 'Simulador do Fisiotech'),
    ('troca', null, 'Troca de modo', 'Trocar de modo reinicia as amplitudes dos dois canais. Os ajustes passam a respeitar as faixas do novo modo.', 'trocar troca mudar modo reinicia', 'Simulador do Fisiotech'),
    ('rampas', 'FES', 'Rampas e platô', 'O simulador FES apresenta subida, platô, descida e repouso em segundos. O tempo ativo soma subida, platô e descida.', 'rampa subida descida platô tempo ativo', 'Simulador do Fisiotech'),
    ('ciclo', 'FES', 'Ciclo de trabalho', 'A tabela do gráfico mostra o ciclo e o ciclo de trabalho. O percentual corresponde à fração ativa do ciclo.', 'ciclo trabalho percentual duty', 'Simulador do Fisiotech'),
    ('carga', null, 'Carga por fase', 'A tabela apresenta carga por fase em µC para cada canal, usando a intensidade e a largura da fase.', 'carga microcoulomb coulomb', 'Simulador do Fisiotech'),
    ('historico', null, 'Histórico da Clara', 'Abra o botão IA e selecione a sessão. O histórico mostra conversas das últimas 72 horas desde a última resposta, neste navegador.', 'histórico retomar conversa antiga sessões', 'Interface da Clara'),
    ('nova', null, 'Nova conversa', 'Abra o histórico da Clara e selecione Nova conversa para começar outra sessão.', 'nova começar iniciar conversa', 'Interface da Clara'),
    ('rascunho', null, 'Rascunho editável', 'Quando a Clara oferece um rascunho, você pode editar o relato e copiar o resultado.', 'rascunho copiar editar relato', 'Interface da Clara'),
    ('aplicar', null, 'Aplicar no simulador', 'Se a configuração passar na validação, Aplicar no simulador transfere os valores da revisão para o gráfico. Os canais entram com amplitude zero.', 'aplicar transferir configuração valores', 'Interface da Clara'),
    ('atalhos', null, 'Atalhos da Clara', 'Os atalhos da Clara abrem Simulador, Casos ou Biblioteca. Para voltar à conversa, abra o histórico e selecione a sessão.', 'atalho atalhos redireciona navegar', 'Interface da Clara'),
    ('privacidade', null, 'Dados enviados à IA', 'Use casos fictícios no chat. O site envia as mensagens recentes ao provedor de IA e mantém o histórico neste navegador.', 'dados privacidade provedor fictício mensagens', 'Política de Privacidade do Fisiotech');

create function buscar_fichas_clara(texto_pergunta text, modalidade_pergunta text)
returns table (id text, titulo text, trecho text, fonte text)
language sql stable
as $$
with pergunta as (
    select tsvector_to_array(to_tsvector('portuguese', texto_pergunta)) as termos
), resultados as (
    select f.*, (select count(*) from unnest(p.termos) as palavra
        where palavra = any(tsvector_to_array(to_tsvector('portuguese', f.termos)))
          and palavra <> all(array['tens','fes','cla','clar','pod','fic','faz','mod','canal','pul','ond','poss','funcion','vei','us'])) as pontos
    from clara_ficha f cross join pergunta p
    where f.modalidade is null or f.modalidade = modalidade_pergunta
)
select id, titulo, trecho, fonte from resultados
where pontos > 0
order by pontos desc, id
limit 3;
$$;

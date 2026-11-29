begin;
create temp table perguntas (texto text, modalidade text, esperado text);
insert into perguntas values ('Onde fica a aba do simulador?','FES','simulador'),
('O que é TENS?', 'TENS', 'conceito-tens'),
('O que é FES?', 'FES', 'conceito-fes'),
('O que é eletrodo?', 'TENS', 'eletrodo'),
('Qual eletrodo usar?', 'FES', 'eletrodo'),
('O que seria o aparelho?', 'FES', 'equipamento'),
('Qual seria o aparelho?', 'TENS', 'equipamento'),
('Como usar?', 'FES', null),
('Como acessar o simulador pelo menu?','FES','simulador'),
('Onde fica a aba Casos?','FES','casos'),
('Onde vejo os cenários fictícios?','FES','casos'),
('Onde fica a biblioteca?','FES','biblioteca'),
('Onde encontro as referências bibliográficas?','FES','biblioteca'),
('Por que os canais ficam zerados?','FES','zero'),
('Por que a amplitude começa em zero?','FES','zero'),
('A frequência do Burst é fixa?','TENS','burst'),
('Posso mudar as rajadas no Burst?','TENS','burst'),
('Como funciona o FES recíproco?','FES','reciproco'),
('Em qual modo os sinais alternam?','FES','reciproco'),
('Qual modo liga os canais juntos?','FES','sincrono'),
('No síncrono os canais começam simultaneamente?','FES','sincrono'),
('Por que o repouso efetivo aumentou?','FES','repouso'),
('Onde entender a pausa efetiva do FES?','FES','repouso'),
('A largura é por fase?','FES','largura'),
('Por que a duração do pulso tem duas fases?','FES','largura'),
('O que significa Hz?','FES','frequencia'),
('Como diminuo o espaçamento entre pulsos?','FES','frequencia'),
('Por que zerou ao trocar de modo?','FES','troca'),
('Mudar de modo reinicia a amplitude?','FES','troca'),
('Como é calculado o tempo ativo?','FES','rampas'),
('Quais rampas e platô aparecem no FES?','FES','rampas'),
('O que é ciclo de trabalho?','FES','ciclo'),
('Como leio o percentual do ciclo?','FES','ciclo'),
('Onde vejo a carga por fase?','FES','carga'),
('A tabela calcula carga de cada canal?','FES','carga'),
('Como retomo uma conversa antiga?','FES','historico'),
('Onde está o histórico da Clara?','FES','historico'),
('Onde clico em Nova conversa?','FES','nova'),
('Como começar outra conversa?','FES','nova'),
('Dá para copiar o rascunho?','FES','rascunho'),
('Consigo editar o relato gerado?','FES','rascunho'),
('Como transferir a configuração sugerida?','FES','aplicar'),
('Onde aplico os valores que revisei?','FES','aplicar'),
('Para onde vão os atalhos da Clara?','FES','atalhos'),
('Posso navegar pelos atalhos sem perder a sessão?','FES','atalhos'),
('Quais mensagens são enviadas ao provedor?','FES','privacidade'),
('O que o chat faz com os dados das mensagens?','FES','privacidade'),
('Como instalar um servidor de Minecraft?','FES',null),
('Qual a capital do Brasil?','TENS',null),
('Onde fica?','FES',null),
('Como funciona o modo recíproco?','TENS',null),
    ('Como pauso a execução do gráfico?','FES','pausar'),
    ('O simulador valida as faixas ao importar um exemplo?','FES','validacao'),
    ('Como identifico ajustes editados manualmente?','FES','origem'),
    ('E a pausa do outro canal?','FES','repouso'),
    ('Que modo começa simultaneamente?','FES','sincrono');
insert into perguntas values
    ('Quanto é 37 vezes 8?', 'FES', null),
    ('Como faço bolo de cenoura?', 'FES', null),
    ('Me conte uma piada sobre um pato.', 'FES', null),
    ('Por que Saturno tem anéis?', 'FES', null),
    ('Oi Clara, tudo bem?', 'FES', null),
    ('Qual é o preço de um aparelho Fisiotech?', 'FES', null),
    ('Qual modo FES faz os canais começarem juntos?', 'FES', 'sincrono');

do $$
declare
    falhas text;
begin
    select string_agg(p.texto, E'\n') into falhas
    from perguntas p
    cross join lateral (
        select array(select id from buscar_fichas_clara(p.texto, p.modalidade)) as ids
    ) r
    where case when p.esperado is null then cardinality(r.ids) <> 0
               else not (p.esperado = any(r.ids)) end;
    if falhas is not null then
        raise exception 'Perguntas com recuperação inesperada: %', falhas;
    end if;
end
$$;
select count(*) as perguntas_validadas from perguntas;

rollback;

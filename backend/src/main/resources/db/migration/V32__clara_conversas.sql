create table clara_conversa (
    id              uuid         primary key,
    usuario_id      uuid         not null references usuario(id) on delete cascade,
    modalidade      varchar(4)   not null check (modalidade in ('TENS', 'FES')),
    titulo          varchar(200) not null check (length(trim(titulo)) >= 1),
    ultima_resposta jsonb        check (ultima_resposta is null or octet_length(ultima_resposta::text) <= 16384),
    criado_em       timestamptz  not null default now(),
    atualizado_em   timestamptz  not null default now()
);

create index idx_clara_conversa_usuario on clara_conversa (usuario_id, atualizado_em desc);

alter table clara_conversa enable row level security;

create table clara_mensagem (
    conversa_id uuid          not null references clara_conversa(id) on delete cascade,
    ordem       smallint      not null check (ordem between 1 and 24),
    papel       varchar(12)   not null check (papel in ('usuario', 'assistente')),
    texto       varchar(1000) not null check (length(trim(texto)) >= 1),
    criado_em   timestamptz   not null default now(),
    primary key (conversa_id, ordem)
);

alter table clara_mensagem enable row level security;

update clara_ficha
set trecho = 'Abra o botão IA ou clique em Histórico para ver suas conversas salvas na conta e retomar qualquer sessão.'
where id = 'historico';

update clara_ficha
set trecho = 'A cada pergunta, o provedor recebe as mensagens desde o início da conversa atual. Cada conversa aceita até 12 perguntas. Use somente casos fictícios. Suas conversas ficam salvas na sua conta e você pode selecionar e excluir conversas a qualquer momento pelo histórico.'
where id = 'privacidade';

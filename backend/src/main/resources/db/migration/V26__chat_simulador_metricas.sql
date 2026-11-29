create table chat_simulador_metricas (
    dia date not null,
    modalidade varchar(4) not null check (modalidade in ('TENS', 'FES')),
    modelo varchar(120) not null,
    versao_prompt varchar(16) not null,
    respostas bigint not null,
    com_base bigint not null,
    com_configuracao bigint not null,
    primary key (dia, modalidade, modelo, versao_prompt)
);
alter table chat_simulador_metricas enable row level security;

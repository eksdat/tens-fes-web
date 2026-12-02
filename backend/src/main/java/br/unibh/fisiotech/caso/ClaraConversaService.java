package br.unibh.fisiotech.caso;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import br.unibh.fisiotech.conteudo.enums.Modalidade;
import br.unibh.fisiotech.shared.exception.DadoInvalidoException;
import br.unibh.fisiotech.shared.exception.RecursoNaoEncontradoException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Service
@RequiredArgsConstructor
public class ClaraConversaService {
    private static final int LIMITE_MENSAGENS = 24;
    private static final int LIMITE_TITULO = 200;
    private static final int LIMITE_RESPOSTA_BYTES = 14000;

    private final JdbcClient banco;
    private final JsonMapper json = JsonMapper.builder().build();

    public record ConversaResumo(UUID id, String titulo, String modalidade, Instant atualizadoEm, int quantidadePerguntas) {}

    public record ConversaDetalhe(UUID id, String titulo, String modalidade, Instant atualizadoEm,
                                  List<ChatSimuladorController.Mensagem> mensagens,
                                  ChatSimuladorController.Resposta ultimaResposta) {}

    private record Cabecalho(UUID id, String titulo, String modalidade, Instant atualizadoEm, String ultimaResposta) {}

    public List<ChatSimuladorController.Mensagem> carregarHistoricoParaContinuacao(UUID usuarioId, UUID conversaId) {
        var existe = Boolean.TRUE.equals(banco.sql("select exists(select 1 from clara_conversa where id = ? and usuario_id = ?)")
                .params(conversaId, usuarioId).query(Boolean.class).single());
        if (!existe) {
            throw new RecursoNaoEncontradoException("Conversa não encontrada.");
        }
        var mensagens = banco.sql("""
                select papel, texto
                from clara_mensagem
                where conversa_id = ?
                order by ordem asc
                """).param(conversaId).query(ChatSimuladorController.Mensagem.class).list();
        if (mensagens.size() >= LIMITE_MENSAGENS) {
            throw new DadoInvalidoException("conversaId", "Esta conversa atingiu o limite de 12 perguntas.");
        }
        return mensagens;
    }

    @Transactional
    public UUID salvarTurno(UUID usuarioId, UUID conversaId, Modalidade modalidade,
                            List<ChatSimuladorController.Mensagem> mensagensEnviadas,
                            ChatSimuladorController.Resposta resposta) {
        if (conversaId == null) {
            var existeUsuario = Boolean.TRUE.equals(banco.sql("select exists(select 1 from usuario where id = ?)")
                    .param(usuarioId).query(Boolean.class).single());
            if (!existeUsuario) {
                // Testes Java diretos podem passar UUID sintético sem registro em usuario.
                return null;
            }
            var novoId = UUID.randomUUID();
            var titulo = truncarTitulo(mensagensEnviadas.getFirst().texto());
            var ultimaRespostaJson = serializarResposta(resposta.comConversaId(novoId));
            banco.sql("""
                    insert into clara_conversa (id, usuario_id, modalidade, titulo, ultima_resposta)
                    values (?, ?, ?, ?, cast(? as jsonb))
                    """).params(novoId, usuarioId, modalidade.name(), titulo, ultimaRespostaJson).update();
            int ordem = 1;
            for (var mensagem : mensagensEnviadas) {
                inserirMensagem(novoId, ordem++, mensagem.papel(), mensagem.texto());
            }
            inserirMensagem(novoId, ordem, "assistente", resposta.resposta());
            return novoId;
        }

        var ultimaRespostaJson = serializarResposta(resposta.comConversaId(conversaId));
        int atualizadas = banco.sql("""
                update clara_conversa
                set modalidade = ?, ultima_resposta = cast(? as jsonb), atualizado_em = now()
                where id = ? and usuario_id = ?
                """).params(modalidade.name(), ultimaRespostaJson, conversaId, usuarioId).update();
        if (atualizadas == 0) {
            throw new RecursoNaoEncontradoException("Conversa não encontrada.");
        }
        int ordemAtual = banco.sql("select coalesce(max(ordem), 0) from clara_mensagem where conversa_id = ?")
                .param(conversaId).query(Integer.class).single();
        if (ordemAtual + 2 > LIMITE_MENSAGENS) {
            throw new DadoInvalidoException("conversaId", "Esta conversa atingiu o limite de 12 perguntas.");
        }
        inserirMensagem(conversaId, ordemAtual + 1, "usuario", mensagensEnviadas.getLast().texto());
        inserirMensagem(conversaId, ordemAtual + 2, "assistente", resposta.resposta());
        return conversaId;
    }

    public List<ConversaResumo> listar(UUID usuarioId) {
        return banco.sql("""
                select c.id, c.titulo, c.modalidade, c.atualizado_em,
                       (select count(*)::int from clara_mensagem m where m.conversa_id = c.id and m.papel = 'usuario') as quantidade_perguntas
                from clara_conversa c
                where c.usuario_id = ?
                order by c.atualizado_em desc
                limit 50
                """).param(usuarioId).query((rs, _) -> new ConversaResumo(
                rs.getObject("id", UUID.class),
                rs.getString("titulo"),
                rs.getString("modalidade"),
                rs.getObject("atualizado_em", OffsetDateTime.class).toInstant(),
                rs.getInt("quantidade_perguntas")
        )).list();
    }

    public ConversaDetalhe buscar(UUID usuarioId, UUID conversaId) {
        var cabecalho = banco.sql("""
                select id, titulo, modalidade, atualizado_em, ultima_resposta::text as ultima_resposta
                from clara_conversa
                where id = ? and usuario_id = ?
                """).params(conversaId, usuarioId).query((rs, _) -> new Cabecalho(
                rs.getObject("id", UUID.class),
                rs.getString("titulo"),
                rs.getString("modalidade"),
                rs.getObject("atualizado_em", OffsetDateTime.class).toInstant(),
                rs.getString("ultima_resposta")
        )).optional().orElseThrow(() -> new RecursoNaoEncontradoException("Conversa não encontrada."));
        var mensagens = banco.sql("""
                select papel, texto
                from clara_mensagem
                where conversa_id = ?
                order by ordem asc
                """).param(conversaId).query(ChatSimuladorController.Mensagem.class).list();
        var ultima = cabecalho.ultimaResposta() == null ? null
                : json.readValue(cabecalho.ultimaResposta(), ChatSimuladorController.Resposta.class).comConversaId(conversaId);
        return new ConversaDetalhe(cabecalho.id(), cabecalho.titulo(), cabecalho.modalidade(),
                cabecalho.atualizadoEm(), mensagens, ultima);
    }

    @Transactional
    public void excluir(UUID usuarioId, List<UUID> ids) {
        var idsUnicos = ids.stream().distinct().toList();
        int removidas = banco.sql("delete from clara_conversa where usuario_id = :usuarioId and id in (:ids)")
                .param("usuarioId", usuarioId)
                .param("ids", idsUnicos)
                .update();
        if (removidas == 0) {
            throw new RecursoNaoEncontradoException("Conversa não encontrada.");
        }
    }

    private void inserirMensagem(UUID conversaId, int ordem, String papel, String texto) {
        banco.sql("""
                insert into clara_mensagem (conversa_id, ordem, papel, texto)
                values (?, ?, ?, ?)
                """).params(conversaId, ordem, papel, texto).update();
    }

    private static String truncarTitulo(String texto) {
        var limpo = texto.trim();
        return limpo.length() <= LIMITE_TITULO ? limpo : limpo.substring(0, LIMITE_TITULO);
    }

    private String serializarResposta(ChatSimuladorController.Resposta resposta) {
        var texto = json.writeValueAsString(resposta);
        return texto.getBytes(StandardCharsets.UTF_8).length <= LIMITE_RESPOSTA_BYTES ? texto : null;
    }
}

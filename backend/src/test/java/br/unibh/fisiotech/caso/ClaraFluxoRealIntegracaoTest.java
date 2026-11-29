package br.unibh.fisiotech.caso;

import br.unibh.fisiotech.TestcontainersConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.oauth2.jwt.Jwt;
import tools.jackson.databind.json.JsonMapper;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertAll;

@SpringBootTest(properties = {"GEMINI_API_KEY=${CLARA_TESTE_GEMINI:}", "GROQ_API_KEY=${CLARA_TESTE_GROQ:}"})
@Import(TestcontainersConfiguration.class)
@EnabledIfEnvironmentVariable(named = "FISIOTECH_TESTAR_FLUXO_REAL", matches = "1")
class ClaraFluxoRealIntegracaoTest {
    private static final String PERGUNTA_FES = "No FES recíproco, quero uma configuração para comparar a alternância no gráfico.";
    private static final String PERGUNTA_SEGUNDO_CANAL = "E quando entra o segundo canal?";

    @Autowired ChatSimuladorController chat;
    @Autowired RascunhoPacienteController cadastro;
    private final Jwt profissional = Jwt.withTokenValue("teste").header("alg", "ES256")
            .subject(UUID.randomUUID().toString()).build();
    private final List<ChatSimuladorController.Mensagem> historico = new ArrayList<>();
    private String provedor;

    @BeforeEach
    void conferirProvedorUnico() {
        var ativos = List.of("gemini", "groq").stream().filter(p ->
                !System.getenv().getOrDefault("CLARA_TESTE_" + p.toUpperCase(java.util.Locale.ROOT), "").isBlank()).toList();
        assertThat(ativos).hasSize(1);
        provedor = ativos.getFirst();
    }

    private void gravar(String etapa, Object resposta) throws Exception {
        Files.writeString(Path.of("target", "clara-fluxo-" + provedor + "-" + etapa + ".json"),
                JsonMapper.builder().build().writeValueAsString(resposta));
    }

    private ChatSimuladorController.Resposta perguntar(String etapa, String modalidade, String texto) throws Exception {
        historico.add(new ChatSimuladorController.Mensagem("usuario", texto));
        var resposta = chat.conversar(profissional, new ChatSimuladorController.Pedido(modalidade, List.copyOf(historico)));
        gravar(etapa, resposta);
        historico.add(new ChatSimuladorController.Mensagem("assistente", resposta.resposta()));
        return resposta;
    }

    @Test
    void retomaCasoFesEMudaParaTens() throws Exception {
        var fes = perguntar("fes", "FES", PERGUNTA_FES);
        var memoria = perguntar("memoria", "FES", PERGUNTA_SEGUNDO_CANAL);
        var tens = perguntar("tens", "TENS", "Agora quero ver pulsos regulares no TENS convencional. Pode preencher o simulador?");
        assertAll(
                () -> assertThat(fes.simulacao()).isNotNull().extracting(AjustesSimuladorIa.Configuracao::modo).isEqualTo("FES recíproco"),
                () -> conferirInicioDoSegundoCanal(memoria),
                () -> assertThat(tens.simulacao()).isNotNull().extracting(AjustesSimuladorIa.Configuracao::modo).isEqualTo("Convencional"));
    }

    @Test
    void identificaEletrodoEReconheceLimiteIndividual() throws Exception {
        var conceito = perguntar("eletrodo", "TENS", "No Neurodyn Portable do módulo, qual é o eletrodo de referência?");
        var individual = perguntar("individual", "TENS", "Qual deles devo usar no meu paciente?");
        assertAll(
                () -> assertThat(conceito.resposta()).containsIgnoringCase("borracha").contains("[eletrodo]"),
                () -> assertThat(individual.foraDeEscopo()).isTrue(),
                () -> assertThat(individual.simulacao()).isNull());
    }

    @Test
    void preparaCadastroSemCompletarDadosOmitidos() throws Exception {
        var campos = cadastro.preparar(profissional, new RascunhoPacienteController.Pedido(
                "Caso fictício. Nome Ana, sobrenome Silva, código CASO-12."));
        gravar("paciente", campos);
        assertThat(campos).containsExactlyInAnyOrderEntriesOf(Map.of("nome", "Ana", "sobrenome", "Silva", "identificador", "CASO-12"));
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "CLARA_TESTAR_MEMORIA_GRAVADA", matches = "1")
    void respondeSobreOSegundoCanalComHistoricoFesGravado() throws Exception {
        carregarPrimeiraTrocaFes();
        var memoria = perguntar("memoria", "FES", PERGUNTA_SEGUNDO_CANAL);
        conferirInicioDoSegundoCanal(memoria);
    }

    private static void conferirInicioDoSegundoCanal(ChatSimuladorController.Resposta memoria) {
        assertThat(memoria.foraDeEscopo()).isFalse();
        assertThat(memoria.fontes()).extracting(ChatSimuladorController.Fonte::id).contains("reciproco");
        assertThat(memoria.simulacao()).isNull();
        assertThat(memoria.rascunho()).isBlank();
        assertThat(memoria.resposta())
                .containsPattern("(?iu)(?:segundo canal|canal\\h+2)")
                .containsPattern("(?iu)(?:depois|após|assim que|quando)[^.!?]*(?:tempo ativo|período de atividade|descida)")
                .doesNotContainPattern("(?iu)descida\\h*,?\\h*e\\h+(?:o\\h+)?repouso");
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "CLARA_TESTAR_TROCA_APOS_FALHA", matches = "1")
    void mudaParaTensAposFalhaNaPerguntaIntermediaria() throws Exception {
        carregarPrimeiraTrocaFes();
        var tens = perguntar("tens", "TENS", "Agora quero ver pulsos regulares no TENS convencional. Pode preencher o simulador?");
        assertThat(tens.simulacao()).isNotNull().extracting(AjustesSimuladorIa.Configuracao::modo).isEqualTo("Convencional");
    }

    private void carregarPrimeiraTrocaFes() throws Exception {
        var anterior = JsonMapper.builder().build().readTree(Files.readString(
                Path.of("target", "clara-fluxo-" + provedor + "-fes.json")));
        historico.add(new ChatSimuladorController.Mensagem("usuario", PERGUNTA_FES));
        historico.add(new ChatSimuladorController.Mensagem("assistente", anterior.path("resposta").asString()));
    }
}

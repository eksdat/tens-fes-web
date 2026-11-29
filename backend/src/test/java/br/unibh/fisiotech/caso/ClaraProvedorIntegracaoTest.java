package br.unibh.fisiotech.caso;

import br.unibh.fisiotech.TestcontainersConfiguration;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Uma chamada por pergunta ao provedor escolhido, com o catálogo e as fontes do banco descartável. */
@SpringBootTest(properties = {"GEMINI_API_KEY=${CLARA_TESTE_GEMINI:}", "GROQ_API_KEY=${CLARA_TESTE_GROQ:}"})
@Import(TestcontainersConfiguration.class)
@EnabledIfEnvironmentVariable(named = "FISIOTECH_TESTAR_CHAT_REAL", matches = "1")
class ClaraProvedorIntegracaoTest {
    @Autowired ChatSimuladorController chat;

    @ParameterizedTest
    @CsvSource({
            "TENS,O que é TENS?,conceito-tens,transcutânea",
            "FES,O que é FES?,conceito-fes,funcional",
            "TENS,Qual seria o aparelho?,equipamento,Neurodyn"
    })
    void respondePerguntaComFonteDoCatalogo(String modalidade, String pergunta, String fonte, String conceito) {
        assertThat(List.of("CLARA_TESTE_GEMINI", "CLARA_TESTE_GROQ").stream()
                .filter(nome -> !System.getenv().getOrDefault(nome, "").isBlank()).count())
                .as("Escolha exatamente um provedor por execução").isEqualTo(1);
        var jwt = Jwt.withTokenValue("teste").header("alg", "ES256").subject(UUID.randomUUID().toString()).build();
        var resultado = chat.conversar(jwt, new ChatSimuladorController.Pedido(modalidade,
                List.of(new ChatSimuladorController.Mensagem("usuario", pergunta))));
        System.out.printf("Clara | %s | %s%n", pergunta, resultado.resposta());
        assertThat(resultado.foraDeEscopo()).isFalse();
        assertThat(resultado.resposta()).containsIgnoringCase(conceito).contains("[" + fonte + "]");
        assertThat(resultado.fontes()).extracting(ChatSimuladorController.Fonte::id).contains(fonte);
        assertThat(resultado.simulacao()).isNull();
        assertThat(resultado.rascunho()).isEmpty();
    }
}

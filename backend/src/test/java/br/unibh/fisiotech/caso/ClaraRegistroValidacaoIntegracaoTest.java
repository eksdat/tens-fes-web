package br.unibh.fisiotech.caso;

import br.unibh.fisiotech.TestcontainersConfiguration;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class ClaraRegistroValidacaoIntegracaoTest {
    @Autowired JdbcClient banco;

    @ParameterizedTest
    @CsvSource({
            "O que é TENS?,TENS,conceito-tens",
            "O que é FES?,FES,conceito-fes",
            "Qual seria o aparelho?,TENS,equipamento"
    })
    void preservaResultadoDosDoisProvedoresComFonteRecuperavel(String pergunta, String modalidade, String fonte) {
        var dentroDoEsperado = banco.sql("""
                select dados->>'provedor' from clara_exemplo
                where conjunto in ('validacao-gemini-2026-11-28', 'validacao-groq-2026-11-28')
                  and dados->>'pergunta' = ? and dados->>'modalidade' = ?
                  and dados->>'fonteCitada' = ? and dados->>'resultado' = 'aprovado'
                  and dados @> '{"versaoPrompt":"9","foraDeEscopo":false,"gerouRascunho":false,"gerouConfiguracao":false}'::jsonb
                  and exists (select 1 from buscar_fichas_clara(?, ?) where id = ?)
                """).params(pergunta, modalidade, fonte, pergunta, modalidade, fonte).query(String.class).list();
        assertThat(dentroDoEsperado).containsExactlyInAnyOrder("gemini", "groq");
    }
}

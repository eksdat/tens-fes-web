package br.unibh.fisiotech.caso;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class RascunhoPacienteTest {
    private static final jakarta.validation.ValidatorFactory FACTORY = jakarta.validation.Validation.buildDefaultValidatorFactory();
    @org.junit.jupiter.api.AfterAll static void fechar() { FACTORY.close(); }
    @Test
    void conservaSomenteCamposPresentesNoTextoDoProfissional() {
        var json = JsonMapper.builder().build().readTree("""
                {"nome":"Ana","sobrenome":"Inventado","identificador":"CASO-12","email":"","diagnostico":"Ana"}
                """);
        assertThat(new RascunhoPacienteController(null, FACTORY.getValidator()).conferir("Nome Ana, código CASO-12.", json))
                .containsExactlyInAnyOrderEntriesOf(java.util.Map.of("nome","Ana","identificador","CASO-12"));
    }
    @Test
    void rejeitaDadosLiteraisInvalidosMesmoQuandoModeloOsSugere() {
        var json = JsonMapper.builder().build().readTree("""
                {"nome":"123","sobrenome":"Silva","identificador":"00000000000","email":"sem-arroba","dataNascimento":"2023-02-29"}
                """);
        assertThat(new RascunhoPacienteController(null, FACTORY.getValidator()).conferir("123 Silva 00000000000 sem-arroba 2023-02-29", json))
                .containsExactlyEntriesOf(java.util.Map.of("sobrenome","Silva"));
    }

    @Test
    @org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable(named="FISIOTECH_TESTAR_RASCUNHO_REAL", matches="1")
    void extraiCadastroSinteticoComProvedorReal() {
        var ia = new AvaliacaoCasoIa();
        org.springframework.test.util.ReflectionTestUtils.setField(ia, "gemini", "");
        org.springframework.test.util.ReflectionTestUtils.setField(ia, "groq", System.getenv("GROQ_API_KEY"));
        org.springframework.test.util.ReflectionTestUtils.setField(ia, "modeloGroq", "openai/gpt-oss-20b");
        var jwt = org.mockito.Mockito.mock(org.springframework.security.oauth2.jwt.Jwt.class);
        org.mockito.Mockito.when(jwt.getSubject()).thenReturn(java.util.UUID.randomUUID().toString());
        var resultado = new RascunhoPacienteController(ia, FACTORY.getValidator()).preparar(jwt, new RascunhoPacienteController.Pedido(
                "Caso fictício. Nome Ana, sobrenome Silva, código CASO-12, nasceu em 2000-02-29. E-mail ana@example.org."));
        assertThat(resultado).containsExactlyInAnyOrderEntriesOf(java.util.Map.of("nome","Ana","sobrenome","Silva",
                "identificador","CASO-12","dataNascimento","2000-02-29","email","ana@example.org"));
    }
}

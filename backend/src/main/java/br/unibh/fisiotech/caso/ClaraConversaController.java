package br.unibh.fisiotech.caso;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/simulacoes/ia/chat/conversas")
public class ClaraConversaController {
    private final ClaraConversaService service;

    public record ExclusaoPedido(@NotEmpty @Size(max = 50) List<@NotNull UUID> ids) {}

    @GetMapping
    public List<ClaraConversaService.ConversaResumo> listar(@AuthenticationPrincipal Jwt jwt) {
        return service.listar(UUID.fromString(jwt.getSubject()));
    }

    @GetMapping("/{id}")
    public ClaraConversaService.ConversaDetalhe buscar(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return service.buscar(UUID.fromString(jwt.getSubject()), id);
    }

    @DeleteMapping
    public ResponseEntity<Void> excluir(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ExclusaoPedido pedido) {
        service.excluir(UUID.fromString(jwt.getSubject()), pedido.ids());
        return ResponseEntity.noContent().build();
    }
}

package com.project.analyticsservice.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

class InternalTokenFilterTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void constructorRejectsBlankSecret() {
        assertThatThrownBy(() -> new InternalTokenFilter(" ", objectMapper))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("app.internal-token");
    }

    @Test
    void publicRequestBypassesInternalTokenValidation() throws Exception {
        InternalTokenFilter filter = new InternalTokenFilter("secret", objectMapper);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/analytics");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
        assertThat(response.getStatus()).isEqualTo(200);
    }

    @Test
    void internalRequestRejectsMissingOrWrongToken() throws Exception {
        InternalTokenFilter filter = new InternalTokenFilter("secret", objectMapper);
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/internal/analytics/snapshot");
        request.addHeader("X-Internal-Token", "wrong");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        assertThat(response.getStatus()).isEqualTo(401);
        assertThat(response.getContentType()).startsWith("application/json");
        assertThat(response.getContentAsString()).contains("INTERNAL_TOKEN_INVALID");
        verify(chain, never()).doFilter(request, response);
    }

    @Test
    void internalRequestWithContextPathAndValidTokenContinues() throws Exception {
        InternalTokenFilter filter = new InternalTokenFilter("secret", objectMapper);
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/analytics/internal/jobs");
        request.setContextPath("/analytics");
        request.addHeader("X-Internal-Token", "secret");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
    }
}

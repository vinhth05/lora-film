package com.project.notificationservice.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

class InternalTokenFilterTest {

    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    @Test
    void publicRequestBypassesCredentialCheck() throws Exception {
        InternalTokenFilter filter = new InternalTokenFilter("secret", objectMapper);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/notifications");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
    }

    @Test
    void internalRequestRejectsMissingTokenOrBlankConfiguration() throws Exception {
        InternalTokenFilter filter = new InternalTokenFilter("", objectMapper);
        MockHttpServletRequest request =
                new MockHttpServletRequest("POST", "/api/v1/internal/notifications");
        request.addHeader("X-Internal-Token", "anything");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        assertThat(response.getStatus()).isEqualTo(401);
        assertThat(response.getContentAsString()).contains("INTERNAL_UNAUTHORIZED");
        verify(chain, never()).doFilter(request, response);
    }

    @Test
    void internalRequestWithMatchingTokenContinues() throws Exception {
        InternalTokenFilter filter = new InternalTokenFilter("secret", objectMapper);
        MockHttpServletRequest request =
                new MockHttpServletRequest("POST", "/api/v1/internal/notifications");
        request.addHeader("X-Internal-Token", "secret");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
        assertThat(response.getStatus()).isEqualTo(200);
    }
}

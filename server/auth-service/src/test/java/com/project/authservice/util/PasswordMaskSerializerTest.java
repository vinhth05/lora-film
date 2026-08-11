package com.project.authservice.util;

import com.fasterxml.jackson.core.JsonGenerator;
import org.junit.jupiter.api.Test;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class PasswordMaskSerializerTest {

    @Test
    void serializeAlwaysWritesMaskInsteadOfSecret() throws Exception {
        JsonGenerator generator = mock(JsonGenerator.class);

        new PasswordMaskSerializer().serialize("super-secret", generator, null);

        verify(generator).writeString("********");
    }
}

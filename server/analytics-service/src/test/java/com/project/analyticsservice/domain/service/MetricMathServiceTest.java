package com.project.analyticsservice.domain.service;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Arrays;

import static org.assertj.core.api.Assertions.assertThat;

class MetricMathServiceTest {

    private final MetricMathService math = new MetricMathService();

    @Test
    void moneyNormalizesNullAndRoundsHalfUp() {
        assertThat(math.money(null)).isEqualByComparingTo("0.00");
        assertThat(math.money(new BigDecimal("10.125"))).isEqualByComparingTo("10.13");
    }

    @Test
    void ratioHandlesZeroDenominatorAndRoundsToSixDecimals() {
        assertThat(math.ratio(1L, 3L)).isEqualByComparingTo("0.333333");
        assertThat(math.ratio(new BigDecimal("10"), 0L)).isEqualByComparingTo("0.000000");
        assertThat(math.ratio(10L, -1L)).isEqualByComparingTo("0.000000");
    }

    @Test
    void divideHandlesNullValuesAndZeroDenominator() {
        assertThat(math.divide(null, new BigDecimal("4"), 2)).isEqualByComparingTo("0.00");
        assertThat(math.divide(BigDecimal.TEN, BigDecimal.ZERO, 3)).isEqualByComparingTo("0.000");
        assertThat(math.divide(BigDecimal.TEN, null, 3)).isEqualByComparingTo("0.000");
        assertThat(math.divide(BigDecimal.ONE, new BigDecimal("8"), 3)).isEqualByComparingTo("0.125");
    }

    @Test
    void sumTreatsNullElementsAsZero() {
        assertThat(math.sum(Arrays.asList(new BigDecimal("2.50"), null, new BigDecimal("3.25"))))
                .isEqualByComparingTo("5.75");
    }
}

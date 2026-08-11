package com.project.analyticsservice.domain.service.calculator;

import com.project.analyticsservice.domain.service.FactAnalysisService;
import com.project.analyticsservice.domain.service.MetricMathService;
import com.project.analyticsservice.domain.service.PerformanceAggregationService;
import com.project.analyticsservice.entity.FactBookingMetric;
import com.project.analyticsservice.entity.PromotionPerformanceDaily;
import com.project.analyticsservice.repository.PromotionPerformanceDailyRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PromotionKpiCalculatorTest {

    @Mock private FactAnalysisService facts;
    @Mock private PerformanceAggregationService aggregation;
    @Mock private PromotionPerformanceDailyRepository repository;

    @Test
    void calculatePersistsPromotionMetricsAndUsesFirstNonBlankName() {
        LocalDate date = LocalDate.of(2026, 8, 1);
        FactBookingMetric blankName = new FactBookingMetric();
        blankName.setPromotionName(" ");
        FactBookingMetric named = new FactBookingMetric();
        named.setPromotionName("Summer 2026");
        FactAnalysisService.FactBundle bundle = bundle();
        var aggregate = new PerformanceAggregationService.PerformanceAggregate(
                List.of(blankName, named), new BigDecimal("200"), new BigDecimal("25"),
                new BigDecimal("10"), new BigDecimal("165"), 2, 4, 1);
        when(facts.load(date)).thenReturn(bundle);
        when(aggregation.aggregate(eq(bundle), any()))
                .thenReturn(Map.of("promo-1", aggregate));
        when(repository.findByPromotionKeyAndStatDate("promo-1", date)).thenReturn(Optional.empty());

        PromotionKpiCalculator calculator =
                new PromotionKpiCalculator(facts, aggregation, repository, new MetricMathService());
        calculator.calculate(date);

        ArgumentCaptor<PromotionPerformanceDaily> captor =
                ArgumentCaptor.forClass(PromotionPerformanceDaily.class);
        verify(repository).save(captor.capture());
        PromotionPerformanceDaily value = captor.getValue();
        assertThat(calculator.stage()).isEqualTo("PROMOTION_KPI");
        assertThat(value.getPromotionKey()).isEqualTo("promo-1");
        assertThat(value.getPromotionName()).isEqualTo("Summer 2026");
        assertThat(value.getUsageCount()).isEqualTo(2);
        assertThat(value.getDiscountCost()).isEqualByComparingTo("25.00");
        assertThat(value.getGeneratedRevenue()).isEqualByComparingTo("165.00");
        assertThat(value.getRoi()).isEqualByComparingTo("6.600000");
    }

    private FactAnalysisService.FactBundle bundle() {
        return new FactAnalysisService.FactBundle(
                List.of(), List.of(), List.of(), List.of(), List.of(), Map.of());
    }
}

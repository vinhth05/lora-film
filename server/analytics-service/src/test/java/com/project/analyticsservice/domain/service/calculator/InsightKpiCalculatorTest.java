package com.project.analyticsservice.domain.service.calculator;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.analyticsservice.domain.service.MetricMathService;
import com.project.analyticsservice.domain.service.RootCauseAnalysisService;
import com.project.analyticsservice.entity.AnomalyDetection;
import com.project.analyticsservice.entity.BusinessInsight;
import com.project.analyticsservice.entity.DailyBusinessKpi;
import com.project.analyticsservice.repository.AnomalyDetectionRepository;
import com.project.analyticsservice.repository.BusinessInsightRepository;
import com.project.analyticsservice.repository.DailyBusinessKpiRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InsightKpiCalculatorTest {

    @Mock private DailyBusinessKpiRepository dailyRepository;
    @Mock private BusinessInsightRepository insightRepository;
    @Mock private AnomalyDetectionRepository anomalyRepository;
    @Mock private RootCauseAnalysisService rootCauseService;

    @Test
    void calculateSkipsDateWithoutDailyKpi() {
        LocalDate date = LocalDate.of(2026, 8, 10);
        when(dailyRepository.findByStatDate(date)).thenReturn(Optional.empty());

        calculator(new ObjectMapper()).calculate(date);

        verify(insightRepository, never()).save(any());
        verify(anomalyRepository, never()).findAllByStatDate(date);
    }

    @Test
    void calculateResolvesOldInsightsAndCreatesAllThresholdInsights() {
        LocalDate date = LocalDate.of(2026, 8, 10);
        DailyBusinessKpi current = kpi(date, "40", "0.25", "0.10", "0.70", 5);
        List<DailyBusinessKpi> history = List.of(
                kpi(date.minusDays(7), "100", "0", "0.5", "1", 1),
                kpi(date.minusDays(14), "100", "0", "0.5", "1", 1),
                kpi(date.minusDays(21), "100", "0", "0.5", "1", 1));
        BusinessInsight old = new BusinessInsight();
        old.setResolved(false);
        when(dailyRepository.findByStatDate(date)).thenReturn(Optional.of(current));
        when(insightRepository.findAllByStatDate(date)).thenReturn(List.of(old));
        when(dailyRepository.findAllByStatDateBetweenOrderByStatDateAsc(
                date.minusDays(28), date.minusDays(1))).thenReturn(history);
        when(insightRepository.findByFingerprint(any())).thenReturn(Optional.empty());
        when(anomalyRepository.findAllByStatDate(date)).thenReturn(List.of());
        AtomicLong ids = new AtomicLong(1);
        List<String> categories = new ArrayList<>();
        when(insightRepository.save(any())).thenAnswer(invocation -> {
            BusinessInsight insight = invocation.getArgument(0);
            if (insight.getId() == null) {
                insight.setId(ids.getAndIncrement());
                categories.add(insight.getCategory());
            }
            return insight;
        });
        when(rootCauseService.analyzeAndStore(any())).thenReturn("root cause");

        InsightKpiCalculator calculator = calculator(new ObjectMapper());
        calculator.calculate(date);

        assertThat(calculator.stage()).isEqualTo("INSIGHT_AND_ROOT_CAUSE");
        assertThat(old.getResolved()).isTrue();
        assertThat(old.getResolvedAt()).isNotNull();
        verify(insightRepository).saveAll(List.of(old));
        assertThat(categories).containsExactlyInAnyOrder(
                "REVENUE_DROP", "HIGH_REFUND_RATE", "LOW_OCCUPANCY", "LOW_DATA_COMPLETENESS");
        verify(rootCauseService, org.mockito.Mockito.times(4)).analyzeAndStore(any());
    }

    @Test
    void activeUnmappedAnomalyCreatesInsightAndLinksIt() {
        LocalDate date = LocalDate.of(2026, 8, 10);
        DailyBusinessKpi current = kpi(date, "100", "0", "0.5", "1", 1);
        AnomalyDetection anomaly = new AnomalyDetection();
        anomaly.setMetricName("TICKET_COUNT");
        anomaly.setStatus("ACTIVE");
        anomaly.setSeverity("HIGH");
        anomaly.setActualValue(new BigDecimal("5"));
        anomaly.setExpectedValue(new BigDecimal("10"));
        anomaly.setDeviationRate(new BigDecimal("-0.5"));
        anomaly.setAnomalyScore(new BigDecimal("3.2"));
        anomaly.setDetectionMethod("ROBUST_Z_SCORE");
        when(dailyRepository.findByStatDate(date)).thenReturn(Optional.of(current));
        when(insightRepository.findAllByStatDate(date)).thenReturn(List.of());
        when(dailyRepository.findAllByStatDateBetweenOrderByStatDateAsc(any(), any()))
                .thenReturn(List.of());
        when(anomalyRepository.findAllByStatDate(date)).thenReturn(List.of(anomaly));
        when(insightRepository.findByFingerprint("ANOMALY_TICKET_COUNT:SYSTEM:" + date))
                .thenReturn(Optional.empty());
        when(insightRepository.save(any())).thenAnswer(invocation -> {
            BusinessInsight insight = invocation.getArgument(0);
            insight.setId(44L);
            return insight;
        });
        when(rootCauseService.analyzeAndStore(any())).thenReturn("root cause");

        calculator(new ObjectMapper()).calculate(date);

        assertThat(anomaly.getInsightId()).isEqualTo(44L);
        verify(anomalyRepository).save(anomaly);
    }

    @Test
    void evidenceSerializationFailureStopsInsightCreation() throws Exception {
        LocalDate date = LocalDate.of(2026, 8, 10);
        DailyBusinessKpi current = kpi(date, "100", "0.20", "0.5", "1", 1);
        when(dailyRepository.findByStatDate(date)).thenReturn(Optional.of(current));
        when(insightRepository.findAllByStatDate(date)).thenReturn(List.of());
        when(dailyRepository.findAllByStatDateBetweenOrderByStatDateAsc(any(), any()))
                .thenReturn(List.of());
        when(insightRepository.findByFingerprint(any())).thenReturn(Optional.empty());
        ObjectMapper objectMapper = org.mockito.Mockito.mock(ObjectMapper.class);
        when(objectMapper.writeValueAsString(any()))
                .thenThrow(new JsonProcessingException("boom") { });

        assertThatThrownBy(() -> calculator(objectMapper).calculate(date))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("insight evidence");
    }

    private InsightKpiCalculator calculator(ObjectMapper objectMapper) {
        return new InsightKpiCalculator(
                dailyRepository, insightRepository, anomalyRepository, rootCauseService,
                new MetricMathService(), objectMapper,
                new BigDecimal("0.20"), new BigDecimal("0.10"), new BigDecimal("0.25"));
    }

    private DailyBusinessKpi kpi(
            LocalDate date, String revenue, String refundRate,
            String occupancy, String completeness, long bookings) {
        DailyBusinessKpi value = new DailyBusinessKpi();
        value.setStatDate(date);
        value.setNetRevenue(new BigDecimal(revenue));
        value.setRefundRate(new BigDecimal(refundRate));
        value.setOccupancyRate(new BigDecimal(occupancy));
        value.setDataCompleteness(new BigDecimal(completeness));
        value.setBookingCount(bookings);
        return value;
    }
}

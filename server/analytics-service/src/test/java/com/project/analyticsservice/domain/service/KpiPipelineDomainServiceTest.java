package com.project.analyticsservice.domain.service;

import com.project.analyticsservice.domain.service.calculator.KpiCalculator;
import com.project.analyticsservice.entity.KpiCalculationRun;
import com.project.analyticsservice.entity.ProcessedAnalyticsEvent;
import com.project.analyticsservice.repository.KpiCalculationRunRepository;
import com.project.analyticsservice.repository.ProcessedAnalyticsEventRepository;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class KpiPipelineDomainServiceTest {

    @Mock private KpiCalculationRunRepository runRepository;
    @Mock private ProcessedAnalyticsEventRepository processedEventRepository;
    @Mock private KpiCalculator first;
    @Mock private KpiCalculator second;

    @Test
    void calculateRunsStagesInOrderAndMarksRunSuccessful() {
        LocalDate date = LocalDate.of(2026, 8, 7);
        when(first.stage()).thenReturn("DAILY");
        when(second.stage()).thenReturn("MOVIE");
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        KpiPipelineDomainService service = service(List.of(first, second), registry);

        service.calculate(date);

        InOrder order = inOrder(first, second);
        order.verify(first).calculate(date);
        order.verify(second).calculate(date);
        ArgumentCaptor<KpiCalculationRun> captor = ArgumentCaptor.forClass(KpiCalculationRun.class);
        verify(runRepository, org.mockito.Mockito.atLeast(4)).save(captor.capture());
        KpiCalculationRun finalRun = captor.getValue();
        assertThat(finalRun.getRunId()).isNotBlank();
        assertThat(finalRun.getStatDate()).isEqualTo(date);
        assertThat(finalRun.getStatus()).isEqualTo("SUCCESS");
        assertThat(finalRun.getCompletedStage()).isEqualTo("MOVIE");
        assertThat(finalRun.getCompletedAt()).isNotNull();
        assertThat(registry.counter("analytics.kpi.pipeline", "status", "success").count())
                .isEqualTo(1.0);
    }

    @Test
    void calculateMarksRunFailedTruncatesMessageAndRethrows() {
        String longMessage = "x".repeat(1_050);
        org.mockito.Mockito.doThrow(new IllegalStateException(longMessage))
                .when(first).calculate(org.mockito.ArgumentMatchers.any());
        SimpleMeterRegistry registry = new SimpleMeterRegistry();

        assertThatThrownBy(() -> service(List.of(first), registry)
                .calculate(LocalDate.of(2026, 8, 7)))
                .isInstanceOf(IllegalStateException.class);

        ArgumentCaptor<KpiCalculationRun> captor = ArgumentCaptor.forClass(KpiCalculationRun.class);
        verify(runRepository, org.mockito.Mockito.atLeast(2)).save(captor.capture());
        KpiCalculationRun finalRun = captor.getValue();
        assertThat(finalRun.getStatus()).isEqualTo("FAILED");
        assertThat(finalRun.getErrorMessage()).hasSize(1_000);
        assertThat(finalRun.getCompletedAt()).isNotNull();
        assertThat(registry.counter("analytics.kpi.pipeline", "status", "failed").count())
                .isEqualTo(1.0);
    }

    @Test
    void calculateIfStaleSkipsWhenNoEventIsNewerThanLastSuccess() {
        LocalDate date = LocalDate.of(2026, 8, 7);
        KpiCalculationRun success = new KpiCalculationRun();
        success.setCompletedAt(Instant.parse("2026-08-07T10:00:00Z"));
        ProcessedAnalyticsEvent event = new ProcessedAnalyticsEvent();
        event.setProcessedAt(Instant.parse("2026-08-07T09:59:59Z"));
        when(runRepository.findFirstByStatDateAndStatusOrderByStartedAtDesc(date, "SUCCESS"))
                .thenReturn(Optional.of(success));
        when(processedEventRepository.findFirstByOrderByProcessedAtDesc()).thenReturn(Optional.of(event));

        boolean recalculated = service(List.of(first), new SimpleMeterRegistry()).calculateIfStale(date);

        assertThat(recalculated).isFalse();
        verify(first, never()).calculate(date);
    }

    @Test
    void calculateIfStaleRunsWhenLatestEventIsNewer() {
        LocalDate date = LocalDate.of(2026, 8, 7);
        KpiCalculationRun success = new KpiCalculationRun();
        success.setCompletedAt(Instant.parse("2026-08-07T10:00:00Z"));
        ProcessedAnalyticsEvent event = new ProcessedAnalyticsEvent();
        event.setProcessedAt(Instant.parse("2026-08-07T10:00:01Z"));
        when(runRepository.findFirstByStatDateAndStatusOrderByStartedAtDesc(date, "SUCCESS"))
                .thenReturn(Optional.of(success));
        when(processedEventRepository.findFirstByOrderByProcessedAtDesc()).thenReturn(Optional.of(event));
        when(first.stage()).thenReturn("DAILY");

        boolean recalculated = service(List.of(first), new SimpleMeterRegistry()).calculateIfStale(date);

        assertThat(recalculated).isTrue();
        verify(first).calculate(date);
    }

    private KpiPipelineDomainService service(
            List<KpiCalculator> calculators, SimpleMeterRegistry registry) {
        return new KpiPipelineDomainService(
                calculators, runRepository, processedEventRepository, registry);
    }
}

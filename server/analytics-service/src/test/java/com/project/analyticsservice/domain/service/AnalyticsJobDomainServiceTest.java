package com.project.analyticsservice.domain.service;

import com.project.analyticsservice.dto.AnalyticsCommands;
import com.project.analyticsservice.entity.AnalyticsJobRun;
import com.project.analyticsservice.exception.BusinessException;
import com.project.analyticsservice.repository.AnalyticsJobRunRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AnalyticsJobDomainServiceTest {

    @Mock private AnalyticsJobRunRepository jobRepository;
    @Mock private KpiPipelineDomainService pipeline;

    @Test
    void submitCreatesInclusiveQueuedJobWithNormalizedDefaults() {
        LocalDate start = LocalDate.of(2026, 8, 1);
        LocalDate end = LocalDate.of(2026, 8, 3);
        var request = new AnalyticsCommands.RebuildJob("request-1", start, end, " ");
        when(jobRepository.findByRequestId("request-1")).thenReturn(Optional.empty());
        when(jobRepository.save(org.mockito.ArgumentMatchers.any())).thenAnswer(invocation -> {
            AnalyticsJobRun job = invocation.getArgument(0);
            job.setId(12L);
            return job;
        });

        var result = service().submit(request, null);

        assertThat(result.id()).isEqualTo(12L);
        assertThat(result.mode()).isEqualTo("UPSERT");
        assertThat(result.requestedBy()).isEqualTo("unknown");
        assertThat(result.status()).isEqualTo("QUEUED");
        assertThat(result.processedDays()).isZero();
        assertThat(result.totalDays()).isEqualTo(3);
    }

    @Test
    void submitIsIdempotentByRequestId() {
        AnalyticsJobRun existing = job(21L, LocalDate.of(2026, 8, 1), LocalDate.of(2026, 8, 1));
        existing.setRequestId("same-request");
        existing.setStatus("SUCCESS");
        when(jobRepository.findByRequestId("same-request")).thenReturn(Optional.of(existing));
        var request = new AnalyticsCommands.RebuildJob(
                "same-request", existing.getStartDate(), existing.getEndDate(), "replace");

        var result = service().submit(request, "manager");

        assertThat(result.id()).isEqualTo(21L);
        assertThat(result.status()).isEqualTo("SUCCESS");
        verify(jobRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void submitRejectsReversedAndOversizedRanges() {
        LocalDate start = LocalDate.of(2026, 8, 2);
        when(jobRepository.findByRequestId(org.mockito.ArgumentMatchers.anyString()))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service().submit(
                new AnalyticsCommands.RebuildJob("reversed", start, start.minusDays(1), null), "manager"))
                .isInstanceOfSatisfying(BusinessException.class,
                        exception -> assertThat(exception.getErrorCode())
                                .isEqualTo("ANALYTICS_INVALID_REBUILD_JOB"));
        assertThatThrownBy(() -> service().submit(
                new AnalyticsCommands.RebuildJob("too-long", start, start.plusDays(367), null), "manager"))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void runProcessesEveryDayAndMarksJobSuccessful() {
        AnalyticsJobRun job = job(30L, LocalDate.of(2026, 8, 1), LocalDate.of(2026, 8, 3));
        when(jobRepository.findById(30L)).thenReturn(Optional.of(job));

        service().run(30L);

        verify(pipeline).calculate(LocalDate.of(2026, 8, 1));
        verify(pipeline).calculate(LocalDate.of(2026, 8, 2));
        verify(pipeline).calculate(LocalDate.of(2026, 8, 3));
        assertThat(job.getProcessedDays()).isEqualTo(3);
        assertThat(job.getStatus()).isEqualTo("SUCCESS");
        assertThat(job.getStartedAt()).isNotNull();
        assertThat(job.getCompletedAt()).isNotNull();
    }

    @Test
    void runCapturesFailureWithoutEscapingWorker() {
        AnalyticsJobRun job = job(31L, LocalDate.of(2026, 8, 1), LocalDate.of(2026, 8, 2));
        when(jobRepository.findById(31L)).thenReturn(Optional.of(job));
        org.mockito.Mockito.doThrow(new IllegalStateException("z".repeat(1_050)))
                .when(pipeline).calculate(LocalDate.of(2026, 8, 1));

        service().run(31L);

        assertThat(job.getStatus()).isEqualTo("FAILED");
        assertThat(job.getErrorMessage()).hasSize(1_000);
        assertThat(job.getCompletedAt()).isNotNull();
    }

    @Test
    void runIgnoresMissingJob() {
        when(jobRepository.findById(404L)).thenReturn(Optional.empty());

        service().run(404L);

        verify(pipeline, never()).calculate(org.mockito.ArgumentMatchers.any());
    }

    private AnalyticsJobDomainService service() {
        return new AnalyticsJobDomainService(jobRepository, pipeline);
    }

    private AnalyticsJobRun job(long id, LocalDate start, LocalDate end) {
        AnalyticsJobRun value = new AnalyticsJobRun();
        value.setId(id);
        value.setRequestId("request-" + id);
        value.setJobType("REBUILD");
        value.setMode("UPSERT");
        value.setStartDate(start);
        value.setEndDate(end);
        value.setStatus("QUEUED");
        value.setRequestedBy("manager");
        value.setRequestedAt(java.time.Instant.parse("2026-08-01T00:00:00Z"));
        value.setProcessedDays(0);
        value.setTotalDays((int) (java.time.temporal.ChronoUnit.DAYS.between(start, end) + 1));
        return value;
    }
}

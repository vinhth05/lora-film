package com.project.analyticsservice.scheduler;

import com.project.analyticsservice.application.KpiPipelineApplicationService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class KpiCalculationSchedulerTest {

    @Mock private KpiPipelineApplicationService pipeline;

    @Test
    void calculateRecentKpisProcessesConfiguredLookbackOldestFirst() {
        LocalDate yesterday = LocalDate.now(ZoneId.of("UTC")).minusDays(1);
        KpiCalculationScheduler scheduler = new KpiCalculationScheduler(pipeline, "UTC", 3);

        scheduler.calculateRecentKpis();

        ArgumentCaptor<LocalDate> dates = ArgumentCaptor.forClass(LocalDate.class);
        verify(pipeline, times(3)).calculate(dates.capture());
        assertThat(dates.getAllValues()).containsExactly(
                yesterday.minusDays(2), yesterday.minusDays(1), yesterday);
    }

    @Test
    void calculateTodayKpisDelegatesStalenessCheckForBusinessDate() {
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        KpiCalculationScheduler scheduler =
                new KpiCalculationScheduler(pipeline, "Asia/Ho_Chi_Minh", 0);

        scheduler.calculateTodayKpis();

        verify(pipeline).calculateIfStale(today);
    }

    @Test
    void overlappingInvocationIsSkippedWhileCalculationIsRunning() throws Exception {
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        org.mockito.Mockito.doAnswer(invocation -> {
            entered.countDown();
            assertThat(release.await(2, TimeUnit.SECONDS)).isTrue();
            return true;
        }).when(pipeline).calculateIfStale(org.mockito.ArgumentMatchers.any());
        KpiCalculationScheduler scheduler = new KpiCalculationScheduler(pipeline, "UTC", 1);

        CompletableFuture<Void> first = CompletableFuture.runAsync(scheduler::calculateTodayKpis);
        assertThat(entered.await(2, TimeUnit.SECONDS)).isTrue();
        scheduler.calculateTodayKpis();
        release.countDown();
        first.get(2, TimeUnit.SECONDS);

        verify(pipeline, times(1)).calculateIfStale(org.mockito.ArgumentMatchers.any());
    }
}

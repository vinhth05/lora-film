package com.project.analyticsservice.controller;

import com.project.analyticsservice.application.AnalyticsJobApplicationService;
import com.project.analyticsservice.application.AnalyticsLifecycleApplicationService;
import com.project.analyticsservice.application.AnalyticsQueryApplicationService;
import com.project.analyticsservice.dto.AnalyticsCommands;
import com.project.analyticsservice.dto.AnalyticsResponses;
import com.project.analyticsservice.security.ManagerCinemaScopeService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.security.Principal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AnalyticsControllerTest {

    @Mock private AnalyticsQueryApplicationService queryService;
    @Mock private AnalyticsLifecycleApplicationService lifecycleService;
    @Mock private AnalyticsJobApplicationService jobService;
    @Mock private ManagerCinemaScopeService cinemaScope;

    @Test
    void dashboardEnforcesManagerCinemaScopeBeforeQuerying() {
        AnalyticsResponses.Dashboard dashboard = org.mockito.Mockito.mock(AnalyticsResponses.Dashboard.class);
        when(queryService.dashboard("2026-08-01", "2026-08-08", "cinema-1"))
                .thenReturn(dashboard);

        var result = controller().dashboard("2026-08-01", "2026-08-08", "cinema-1");

        verify(cinemaScope).requireIfManager("cinema-1");
        assertThat(result.isSuccess()).isTrue();
        assertThat(result.getData()).isSameAs(dashboard);
    }

    @Test
    void cinemasFiltersManagerResponseToAssignedCinemaKeys() {
        AnalyticsResponses.CinemaKpi assigned = cinema("Cinema-A");
        AnalyticsResponses.CinemaKpi unassigned = cinema("cinema-b");
        when(queryService.cinemas(null, null, 10)).thenReturn(List.of(assigned, unassigned));
        when(cinemaScope.isManager()).thenReturn(true);
        when(cinemaScope.assignedCinemaKeys()).thenReturn(Set.of("cinema-a"));

        var result = controller().cinemas(null, null, 10);

        assertThat(result.getData()).containsExactly(assigned);
    }

    @Test
    void lifecycleEndpointsForwardPrincipalAndStatus() {
        Principal principal = () -> "manager-1";
        AnalyticsResponses.ActionResult action =
                new AnalyticsResponses.ActionResult(5L, "ACKNOWLEDGED", Instant.now());
        when(lifecycleService.acknowledgeAlert(5L, "manager-1")).thenReturn(action);
        when(lifecycleService.updateRecommendation(6L, "COMPLETED", "manager-1"))
                .thenReturn(new AnalyticsResponses.ActionResult(6L, "COMPLETED", Instant.now()));

        var acknowledged = controller().acknowledgeAlert(5L, principal);
        var updated = controller().updateRecommendation(
                6L, new AnalyticsCommands.RecommendationStatus("COMPLETED"), principal);

        assertThat(acknowledged.getData()).isSameAs(action);
        assertThat(updated.getData().status()).isEqualTo("COMPLETED");
    }

    @Test
    void jobEndpointsForwardAnonymousSubmitterAndRecentResults() {
        AnalyticsCommands.RebuildJob request = new AnalyticsCommands.RebuildJob(
                "request-1", LocalDate.of(2026, 8, 1), LocalDate.of(2026, 8, 2), null);
        AnalyticsResponses.Job job = new AnalyticsResponses.Job(
                1L, "request-1", "REBUILD", "UPSERT", request.startDate(), request.endDate(),
                "QUEUED", "unknown", Instant.now(), null, null, 0, 2, null);
        when(jobService.submit(request, null)).thenReturn(job);
        when(jobService.recent()).thenReturn(List.of(job));

        assertThat(controller().rebuild(request, null).getData()).isSameAs(job);
        assertThat(controller().jobs().getData()).containsExactly(job);
    }

    private AnalyticsController controller() {
        return new AnalyticsController(queryService, lifecycleService, jobService, cinemaScope);
    }

    private AnalyticsResponses.CinemaKpi cinema(String key) {
        return new AnalyticsResponses.CinemaKpi(
                key, key, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                0, 0, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);
    }
}

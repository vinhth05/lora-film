package com.project.analyticsservice.controller;

import com.project.analyticsservice.dto.DemandHistorySnapshotRequest;
import com.project.analyticsservice.dto.DemandHistorySnapshotResponse;
import com.project.analyticsservice.service.DemandHistorySnapshotService;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class InternalDemandHistoryControllerTest {

    @Test
    void snapshotWrapsServiceResultInSuccessfulApiResponse() {
        DemandHistorySnapshotService service = mock(DemandHistorySnapshotService.class);
        DemandHistorySnapshotRequest request = new DemandHistorySnapshotRequest(
                "cinema-1", LocalDate.of(2026, 7, 1), LocalDate.of(2026, 7, 31),
                "Asia/Ho_Chi_Minh", List.of("movie-1"));
        DemandHistorySnapshotResponse response = new DemandHistorySnapshotResponse(
                "v1", Instant.parse("2026-08-01T00:00:00Z"), request.historyFrom(),
                request.historyTo(), 0, 0, null, List.of(), List.of(), List.of());
        when(service.snapshot(request)).thenReturn(response);

        var result = new InternalDemandHistoryController(service).snapshot(request);

        assertThat(result.isSuccess()).isTrue();
        assertThat(result.getMessage()).isEqualTo("Demand history snapshot generated");
        assertThat(result.getData()).isSameAs(response);
        verify(service).snapshot(request);
    }
}

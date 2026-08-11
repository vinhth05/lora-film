package com.project.analyticsservice.domain.service.calculator;

import com.project.analyticsservice.domain.service.FactAnalysisService;
import com.project.analyticsservice.domain.service.MetricMathService;
import com.project.analyticsservice.domain.service.PerformanceAggregationService;
import com.project.analyticsservice.entity.FactBookingMetric;
import com.project.analyticsservice.entity.MoviePerformanceDaily;
import com.project.analyticsservice.repository.MoviePerformanceDailyRepository;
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
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MovieKpiCalculatorTest {

    @Mock private FactAnalysisService facts;
    @Mock private PerformanceAggregationService aggregation;
    @Mock private MoviePerformanceDailyRepository repository;

    @Test
    void calculateUsesHistoricalSnapshotForRefundOnlyAggregate() {
        LocalDate date = LocalDate.of(2026, 8, 5);
        FactBookingMetric snapshot = new FactBookingMetric();
        snapshot.setMovieKey("movie-1");
        snapshot.setMovieId(17L);
        snapshot.setMovieTitle("The Last Screening");
        var bundle = new FactAnalysisService.FactBundle(
                List.of(), List.of(), List.of(), List.of(snapshot), List.of(), Map.of());
        var aggregate = new PerformanceAggregationService.PerformanceAggregate(
                List.of(), BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("40"),
                new BigDecimal("-40"), 0, 0, 1);
        when(facts.load(date)).thenReturn(bundle);
        when(aggregation.aggregate(eq(bundle), any())).thenReturn(Map.of("movie-1", aggregate));
        when(facts.occupancyRate(List.of())).thenReturn(new BigDecimal("0.000000"));
        when(repository.findByMovieKeyAndStatDate("movie-1", date)).thenReturn(Optional.empty());

        MovieKpiCalculator calculator =
                new MovieKpiCalculator(facts, aggregation, repository, new MetricMathService());
        calculator.calculate(date);

        ArgumentCaptor<MoviePerformanceDaily> captor =
                ArgumentCaptor.forClass(MoviePerformanceDaily.class);
        verify(repository).save(captor.capture());
        MoviePerformanceDaily value = captor.getValue();
        assertThat(calculator.stage()).isEqualTo("MOVIE_KPI");
        assertThat(value.getMovieId()).isEqualTo(17L);
        assertThat(value.getMovieTitle()).isEqualTo("The Last Screening");
        assertThat(value.getRefundAmount()).isEqualByComparingTo("40.00");
        assertThat(value.getNetRevenue()).isEqualByComparingTo("-40.00");
        assertThat(value.getRefundRate()).isEqualByComparingTo("0.000000");
    }

    @Test
    void calculateSkipsAggregateWithoutCurrentOrHistoricalSnapshot() {
        LocalDate date = LocalDate.of(2026, 8, 5);
        var bundle = new FactAnalysisService.FactBundle(
                List.of(), List.of(), List.of(), List.of(), List.of(), Map.of());
        var aggregate = new PerformanceAggregationService.PerformanceAggregate(
                List.of(), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, 0, 0, 0);
        when(facts.load(date)).thenReturn(bundle);
        when(aggregation.aggregate(eq(bundle), any())).thenReturn(Map.of("unknown", aggregate));

        new MovieKpiCalculator(facts, aggregation, repository, new MetricMathService()).calculate(date);

        verify(repository, never()).save(any());
    }
}

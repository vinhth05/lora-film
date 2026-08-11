package com.project.analyticsservice.domain.service.calculator;

import com.project.analyticsservice.domain.service.FactAnalysisService;
import com.project.analyticsservice.domain.service.MetricMathService;
import com.project.analyticsservice.domain.service.PerformanceAggregationService;
import com.project.analyticsservice.entity.CinemaPerformanceDaily;
import com.project.analyticsservice.entity.FactBookingMetric;
import com.project.analyticsservice.repository.CinemaPerformanceDailyRepository;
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
class CinemaKpiCalculatorTest {

    @Mock private FactAnalysisService facts;
    @Mock private PerformanceAggregationService aggregation;
    @Mock private CinemaPerformanceDailyRepository repository;

    @Test
    void calculatePersistsRevenueOccupancyAndRates() {
        LocalDate date = LocalDate.of(2026, 8, 4);
        FactBookingMetric booking = new FactBookingMetric();
        booking.setCinemaName("LoraFilm District 1");
        List<FactBookingMetric> bookings = List.of(booking);
        var bundle = new FactAnalysisService.FactBundle(
                bookings, List.of(), List.of(), bookings, List.of(), Map.of());
        var aggregate = new PerformanceAggregationService.PerformanceAggregate(
                bookings, new BigDecimal("300"), new BigDecimal("30"),
                new BigDecimal("20"), new BigDecimal("250"), 2, 5, 1);
        when(facts.load(date)).thenReturn(bundle);
        when(aggregation.aggregate(eq(bundle), any())).thenReturn(Map.of("cinema-1", aggregate));
        when(facts.occupancyRate(bookings)).thenReturn(new BigDecimal("0.625000"));
        when(repository.findByCinemaKeyAndStatDate("cinema-1", date)).thenReturn(Optional.empty());

        CinemaKpiCalculator calculator =
                new CinemaKpiCalculator(facts, aggregation, repository, new MetricMathService());
        calculator.calculate(date);

        ArgumentCaptor<CinemaPerformanceDaily> captor =
                ArgumentCaptor.forClass(CinemaPerformanceDaily.class);
        verify(repository).save(captor.capture());
        CinemaPerformanceDaily value = captor.getValue();
        assertThat(calculator.stage()).isEqualTo("CINEMA_KPI");
        assertThat(value.getCinemaName()).isEqualTo("LoraFilm District 1");
        assertThat(value.getNetRevenue()).isEqualByComparingTo("250.00");
        assertThat(value.getOccupancyRate()).isEqualByComparingTo("0.625000");
        assertThat(value.getAverageBookingValue()).isEqualByComparingTo("125.00");
        assertThat(value.getRefundRate()).isEqualByComparingTo("0.500000");
        assertThat(value.getTicketCount()).isEqualTo(5);
    }
}

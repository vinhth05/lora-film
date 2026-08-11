package com.project.analyticsservice.domain.service.calculator;

import com.project.analyticsservice.domain.service.FactAnalysisService;
import com.project.analyticsservice.domain.service.MetricMathService;
import com.project.analyticsservice.entity.CustomerSegmentDaily;
import com.project.analyticsservice.entity.FactBookingMetric;
import com.project.analyticsservice.entity.FactPaymentRefund;
import com.project.analyticsservice.repository.CustomerSegmentDailyRepository;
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
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CustomerSegmentKpiCalculatorTest {

    @Mock private FactAnalysisService facts;
    @Mock private CustomerSegmentDailyRepository repository;

    @Test
    void calculateSeparatesNewReturningAndRefundAdjustedSpending() {
        LocalDate date = LocalDate.of(2026, 8, 8);
        FactBookingMetric previous = booking("old", "user-1", date.minusDays(3), "50");
        FactBookingMetric returning = booking("today-1", "user-1", date, "100");
        FactBookingMetric newcomer = booking("today-2", "user-2", date, "200");
        FactPaymentRefund refund = new FactPaymentRefund();
        refund.setBookingPublicId("today-2");
        refund.setRefundAmount(new BigDecimal("30"));
        Map<String, FactBookingMetric> byKey = Map.of(
                "old", previous, "today-1", returning, "today-2", newcomer);
        var bundle = new FactAnalysisService.FactBundle(
                List.of(returning, newcomer), List.of(), List.of(refund),
                List.of(previous, returning, newcomer), List.of(refund), byKey);
        when(facts.load(date)).thenReturn(bundle);
        when(repository.findByMembershipTierAndStatDate("GOLD", date)).thenReturn(Optional.empty());

        CustomerSegmentKpiCalculator calculator =
                new CustomerSegmentKpiCalculator(facts, repository, new MetricMathService());
        calculator.calculate(date);

        ArgumentCaptor<CustomerSegmentDaily> captor =
                ArgumentCaptor.forClass(CustomerSegmentDaily.class);
        verify(repository).save(captor.capture());
        CustomerSegmentDaily value = captor.getValue();
        assertThat(calculator.stage()).isEqualTo("CUSTOMER_SEGMENT");
        assertThat(value.getActiveUsers()).isEqualTo(2);
        assertThat(value.getNewUsers()).isEqualTo(1);
        assertThat(value.getReturningUsers()).isEqualTo(1);
        assertThat(value.getTotalSpending()).isEqualByComparingTo("320.00");
        assertThat(value.getAverageSpending()).isEqualByComparingTo("135.00");
        assertThat(value.getCustomerLifetimeValue()).isEqualByComparingTo("160.00");
    }

    @Test
    void calculateDoesNotCreateSegmentsWithoutIdentifiedUsers() {
        LocalDate date = LocalDate.of(2026, 8, 8);
        FactBookingMetric anonymous = new FactBookingMetric();
        anonymous.setMembershipTier("GOLD");
        var bundle = new FactAnalysisService.FactBundle(
                List.of(anonymous), List.of(), List.of(), List.of(anonymous), List.of(), Map.of());
        when(facts.load(date)).thenReturn(bundle);

        new CustomerSegmentKpiCalculator(facts, repository, new MetricMathService()).calculate(date);

        verify(repository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    private FactBookingMetric booking(
            String bookingId, String userId, LocalDate date, String revenue) {
        FactBookingMetric value = new FactBookingMetric();
        value.setBookingPublicId(bookingId);
        value.setUserPublicId(userId);
        value.setBusinessDate(date);
        value.setMembershipTier("GOLD");
        value.setNetRevenue(new BigDecimal(revenue));
        return value;
    }
}

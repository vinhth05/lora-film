package com.project.analyticsservice.domain.service.calculator;

import com.project.analyticsservice.entity.AnalyticsDataQualityDaily;
import com.project.analyticsservice.entity.DailyBusinessKpi;
import com.project.analyticsservice.repository.AnalyticsDataQualityDailyRepository;
import com.project.analyticsservice.repository.DailyBusinessKpiRepository;
import com.project.analyticsservice.repository.FactBookingCancellationRepository;
import com.project.analyticsservice.repository.FactBookingMetricRepository;
import com.project.analyticsservice.repository.FactPaymentRefundRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DataQualityKpiCalculatorTest {

    @Mock private DailyBusinessKpiRepository dailyRepository;
    @Mock private FactBookingMetricRepository bookingRepository;
    @Mock private FactBookingCancellationRepository cancellationRepository;
    @Mock private FactPaymentRefundRepository refundRepository;
    @Mock private AnalyticsDataQualityDailyRepository qualityRepository;

    @Test
    void calculateSkipsDateWithoutDailyKpi() {
        LocalDate date = LocalDate.of(2026, 8, 3);
        when(dailyRepository.findByStatDate(date)).thenReturn(Optional.empty());

        calculator().calculate(date);

        verify(qualityRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void calculatePersistsAcceptedCountsAndFreshStatus() {
        LocalDate date = LocalDate.of(2026, 8, 3);
        DailyBusinessKpi daily = new DailyBusinessKpi();
        daily.setDataCompleteness(new BigDecimal("0.85"));
        when(dailyRepository.findByStatDate(date)).thenReturn(Optional.of(daily));
        when(bookingRepository.findAllByBusinessDate(date)).thenReturn(List.of(new com.project.analyticsservice.entity.FactBookingMetric()));
        when(cancellationRepository.findAllByBusinessDate(date)).thenReturn(List.of(new com.project.analyticsservice.entity.FactBookingCancellation()));
        when(refundRepository.findAllByRefundDate(date)).thenReturn(List.of());
        when(qualityRepository.findByStatDateAndSourceServiceAndEventType(
                date, "ALL_SOURCES", "ALL_ANALYTICS_EVENTS")).thenReturn(Optional.empty());

        calculator().calculate(date);

        ArgumentCaptor<AnalyticsDataQualityDaily> captor =
                ArgumentCaptor.forClass(AnalyticsDataQualityDaily.class);
        verify(qualityRepository).save(captor.capture());
        AnalyticsDataQualityDaily value = captor.getValue();
        assertThat(value.getReceivedCount()).isEqualTo(2);
        assertThat(value.getAcceptedCount()).isEqualTo(2);
        assertThat(value.getDuplicateCount()).isZero();
        assertThat(value.getCompletenessScore()).isEqualByComparingTo("0.85");
        assertThat(value.getFreshnessStatus()).isEqualTo("FRESH");
        assertThat(value.getCalculatedAt()).isNotNull();
    }

    private DataQualityKpiCalculator calculator() {
        return new DataQualityKpiCalculator(
                dailyRepository, bookingRepository, cancellationRepository,
                refundRepository, qualityRepository);
    }
}

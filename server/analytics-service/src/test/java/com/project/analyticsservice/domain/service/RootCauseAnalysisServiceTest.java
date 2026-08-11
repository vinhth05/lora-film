package com.project.analyticsservice.domain.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.analyticsservice.entity.BusinessInsight;
import com.project.analyticsservice.entity.CinemaPerformanceDaily;
import com.project.analyticsservice.entity.RootCauseFactor;
import com.project.analyticsservice.repository.CinemaPerformanceDailyRepository;
import com.project.analyticsservice.repository.RootCauseFactorRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RootCauseAnalysisServiceTest {

    @Mock private CinemaPerformanceDailyRepository cinemaRepository;
    @Mock private RootCauseFactorRepository factorRepository;

    @Test
    void lowCompletenessStoresMissingSnapshotAsFullContribution() {
        BusinessInsight insight = insight("LOW_DATA_COMPLETENESS");

        String summary = service(new ObjectMapper()).analyzeAndStore(insight);

        ArgumentCaptor<RootCauseFactor> captor = ArgumentCaptor.forClass(RootCauseFactor.class);
        verify(factorRepository).deleteAllByInsightId(10L);
        verify(factorRepository).save(captor.capture());
        RootCauseFactor factor = captor.getValue();
        assertThat(factor.getRankOrder()).isEqualTo(1);
        assertThat(factor.getCauseType()).isEqualTo("MISSING_EVENT_SNAPSHOT");
        assertThat(factor.getContributionScore()).isEqualByComparingTo("1.000000");
        assertThat(factor.getEvidenceJson()).contains("requiredFields");
        assertThat(summary).isNotBlank();
    }

    @Test
    void unknownCategoryWithoutCinemaDataStoresSystemFallback() {
        BusinessInsight insight = insight("UNKNOWN_CATEGORY");
        when(cinemaRepository.findAllByStatDateBetween(insight.getStatDate(), insight.getStatDate()))
                .thenReturn(List.of());

        service(new ObjectMapper()).analyzeAndStore(insight);

        ArgumentCaptor<RootCauseFactor> captor = ArgumentCaptor.forClass(RootCauseFactor.class);
        verify(factorRepository).save(captor.capture());
        assertThat(captor.getValue().getCauseType()).isEqualTo("SYSTEM_METRIC_DEVIATION");
        assertThat(captor.getValue().getDimensionType()).isEqualTo("SYSTEM");
    }

    @Test
    void revenueDropRanksCinemaDeclinesAndNormalizesContributions() {
        BusinessInsight insight = insight("REVENUE_DROP");
        CinemaPerformanceDaily first = cinema("cinema-a", "Cinema A", insight.getStatDate(), "100");
        CinemaPerformanceDaily second = cinema("cinema-b", "Cinema B", insight.getStatDate(), "150");
        when(cinemaRepository.findAllByStatDateBetween(insight.getStatDate(), insight.getStatDate()))
                .thenReturn(List.of(first, second));
        when(cinemaRepository.findAllByStatDateBetween(
                insight.getStatDate().minusDays(28), insight.getStatDate().minusDays(1)))
                .thenReturn(List.of(
                        cinema("cinema-a", "Cinema A", insight.getStatDate().minusDays(1), "300"),
                        cinema("cinema-b", "Cinema B", insight.getStatDate().minusDays(1), "200")));

        service(new ObjectMapper()).analyzeAndStore(insight);

        ArgumentCaptor<RootCauseFactor> captor = ArgumentCaptor.forClass(RootCauseFactor.class);
        verify(factorRepository, org.mockito.Mockito.times(2)).save(captor.capture());
        List<RootCauseFactor> factors = captor.getAllValues();
        assertThat(factors).extracting(RootCauseFactor::getDimensionKey)
                .containsExactly("cinema-a", "cinema-b");
        assertThat(factors).extracting(RootCauseFactor::getContributionScore)
                .containsExactly(new BigDecimal("0.800000"), new BigDecimal("0.200000"));
    }

    @Test
    void refundAndOccupancyCategoriesOnlyKeepPositiveCandidates() {
        BusinessInsight refundInsight = insight("HIGH_REFUND_RATE");
        CinemaPerformanceDaily zeroRefund = cinema("zero", "Zero", refundInsight.getStatDate(), "10");
        zeroRefund.setRefundRate(BigDecimal.ZERO);
        CinemaPerformanceDaily refundPressure = cinema("refund", "Refund", refundInsight.getStatDate(), "10");
        refundPressure.setRefundRate(new BigDecimal("0.25"));
        when(cinemaRepository.findAllByStatDateBetween(
                refundInsight.getStatDate(), refundInsight.getStatDate()))
                .thenReturn(List.of(zeroRefund, refundPressure));

        service(new ObjectMapper()).analyzeAndStore(refundInsight);

        ArgumentCaptor<RootCauseFactor> captor = ArgumentCaptor.forClass(RootCauseFactor.class);
        verify(factorRepository).save(captor.capture());
        assertThat(captor.getValue().getCauseType()).isEqualTo("CINEMA_REFUND_PRESSURE");
        assertThat(captor.getValue().getDimensionKey()).isEqualTo("refund");
    }

    @Test
    void serializationFailureIsReportedAsIllegalState() throws Exception {
        BusinessInsight insight = insight("LOW_DATA_COMPLETENESS");
        ObjectMapper mapper = org.mockito.Mockito.mock(ObjectMapper.class);
        when(mapper.writeValueAsString(any())).thenThrow(new JsonProcessingException("boom") { });

        assertThatThrownBy(() -> service(mapper).analyzeAndStore(insight))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("root-cause evidence");
    }

    private RootCauseAnalysisService service(ObjectMapper objectMapper) {
        return new RootCauseAnalysisService(cinemaRepository, factorRepository, objectMapper);
    }

    private BusinessInsight insight(String category) {
        BusinessInsight value = new BusinessInsight();
        value.setId(10L);
        value.setCategory(category);
        value.setStatDate(LocalDate.of(2026, 8, 9));
        value.setActualValue(new BigDecimal("100"));
        value.setExpectedValue(new BigDecimal("200"));
        return value;
    }

    private CinemaPerformanceDaily cinema(
            String key, String name, LocalDate date, String revenue) {
        CinemaPerformanceDaily value = new CinemaPerformanceDaily();
        value.setCinemaKey(key);
        value.setCinemaName(name);
        value.setStatDate(date);
        value.setNetRevenue(new BigDecimal(revenue));
        value.setRefundRate(BigDecimal.ZERO);
        value.setOccupancyRate(new BigDecimal("0.50"));
        return value;
    }
}

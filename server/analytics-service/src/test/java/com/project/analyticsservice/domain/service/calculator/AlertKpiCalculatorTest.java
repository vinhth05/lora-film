package com.project.analyticsservice.domain.service.calculator;

import com.project.analyticsservice.entity.BusinessAlert;
import com.project.analyticsservice.entity.BusinessInsight;
import com.project.analyticsservice.repository.BusinessAlertRepository;
import com.project.analyticsservice.repository.BusinessInsightRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AlertKpiCalculatorTest {

    @Mock private BusinessInsightRepository insightRepository;
    @Mock private BusinessAlertRepository alertRepository;

    @Test
    void calculateCreatesWarningAlertForUnresolvedHighInsight() {
        LocalDate date = LocalDate.of(2026, 8, 2);
        BusinessInsight insight = insight(7L, "HIGH", false);
        when(insightRepository.findAllByStatDate(date)).thenReturn(List.of(insight));
        when(alertRepository.findByInsightId(7L)).thenReturn(Optional.empty());

        AlertKpiCalculator calculator = new AlertKpiCalculator(insightRepository, alertRepository);
        calculator.calculate(date);

        ArgumentCaptor<BusinessAlert> captor = ArgumentCaptor.forClass(BusinessAlert.class);
        verify(alertRepository).save(captor.capture());
        BusinessAlert alert = captor.getValue();
        assertThat(calculator.stage()).isEqualTo("ALERT");
        assertThat(alert.getInsightId()).isEqualTo(7L);
        assertThat(alert.getSeverity()).isEqualTo("WARNING");
        assertThat(alert.getTitle()).isEqualTo("Revenue anomaly");
        assertThat(alert.getAcknowledged()).isFalse();
        assertThat(alert.getResolved()).isFalse();
    }

    @Test
    void calculateResolvesExistingAlertWhenInsightIsResolved() {
        LocalDate date = LocalDate.of(2026, 8, 2);
        BusinessInsight insight = insight(9L, "CRITICAL", true);
        BusinessAlert existing = new BusinessAlert();
        existing.setResolved(false);
        when(insightRepository.findAllByStatDate(date)).thenReturn(List.of(insight));
        when(alertRepository.findByInsightId(9L)).thenReturn(Optional.of(existing));

        new AlertKpiCalculator(insightRepository, alertRepository).calculate(date);

        assertThat(existing.getResolved()).isTrue();
        assertThat(existing.getResolvedAt()).isNotNull();
        verify(alertRepository).save(existing);
    }

    @Test
    void calculateIgnoresLowSeverityInsight() {
        LocalDate date = LocalDate.of(2026, 8, 2);
        BusinessInsight insight = insight(11L, "LOW", false);
        when(insightRepository.findAllByStatDate(date)).thenReturn(List.of(insight));
        when(alertRepository.findByInsightId(11L)).thenReturn(Optional.empty());

        new AlertKpiCalculator(insightRepository, alertRepository).calculate(date);

        verify(alertRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    private BusinessInsight insight(Long id, String severity, boolean resolved) {
        BusinessInsight value = new BusinessInsight();
        value.setId(id);
        value.setEntityType("MOVIE");
        value.setEntityKey("movie-1");
        value.setSeverity(severity);
        value.setTitle("Revenue anomaly");
        value.setSummary("Revenue dropped");
        value.setResolved(resolved);
        return value;
    }
}

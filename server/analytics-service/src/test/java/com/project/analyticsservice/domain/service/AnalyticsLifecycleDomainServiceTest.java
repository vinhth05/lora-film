package com.project.analyticsservice.domain.service;

import com.project.analyticsservice.entity.BusinessAlert;
import com.project.analyticsservice.entity.Recommendation;
import com.project.analyticsservice.exception.BusinessException;
import com.project.analyticsservice.repository.BusinessAlertRepository;
import com.project.analyticsservice.repository.RecommendationRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AnalyticsLifecycleDomainServiceTest {

    @Mock private BusinessAlertRepository alertRepository;
    @Mock private RecommendationRepository recommendationRepository;

    @Test
    void acknowledgeAlertMarksUnacknowledgedAlertAndNormalizesBlankActor() {
        BusinessAlert alert = new BusinessAlert();
        alert.setId(3L);
        alert.setAcknowledged(false);
        when(alertRepository.findById(3L)).thenReturn(Optional.of(alert));

        var result = service().acknowledgeAlert(3L, " ");

        assertThat(alert.getAcknowledged()).isTrue();
        assertThat(alert.getAcknowledgedBy()).isEqualTo("unknown");
        assertThat(alert.getAcknowledgedAt()).isNotNull();
        assertThat(result.id()).isEqualTo(3L);
        assertThat(result.status()).isEqualTo("ACKNOWLEDGED");
        assertThat(result.updatedAt()).isEqualTo(alert.getAcknowledgedAt());
        verify(alertRepository).save(alert);
    }

    @Test
    void acknowledgeAlertIsIdempotentForExistingAcknowledgement() {
        Instant acknowledgedAt = Instant.parse("2026-08-01T00:00:00Z");
        BusinessAlert alert = new BusinessAlert();
        alert.setId(4L);
        alert.setAcknowledged(true);
        alert.setAcknowledgedAt(acknowledgedAt);
        when(alertRepository.findById(4L)).thenReturn(Optional.of(alert));

        var result = service().acknowledgeAlert(4L, "manager");

        assertThat(result.updatedAt()).isEqualTo(acknowledgedAt);
        verify(alertRepository, never()).save(alert);
    }

    @Test
    void acknowledgeAlertReportsTypedNotFoundError() {
        when(alertRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service().acknowledgeAlert(99L, "manager"))
                .isInstanceOfSatisfying(BusinessException.class, exception -> {
                    assertThat(exception.getErrorCode()).isEqualTo("ANALYTICS_ALERT_NOT_FOUND");
                    assertThat(exception.getStatus().value()).isEqualTo(404);
                });
    }

    @Test
    void updateRecommendationAcceptsCaseInsensitiveStatus() {
        Recommendation recommendation = new Recommendation();
        recommendation.setId(8L);
        recommendation.setCompletedAt(Instant.parse("2026-07-01T00:00:00Z"));
        when(recommendationRepository.findById(8L)).thenReturn(Optional.of(recommendation));

        var result = service().updateRecommendation(8L, " accepted ", "manager-1");

        assertThat(result.status()).isEqualTo("ACCEPTED");
        assertThat(recommendation.getStatus()).isEqualTo("ACCEPTED");
        assertThat(recommendation.getAcceptedBy()).isEqualTo("manager-1");
        assertThat(recommendation.getAcceptedAt()).isNotNull();
        assertThat(recommendation.getCompletedAt()).isNull();
        verify(recommendationRepository).save(recommendation);
    }

    @Test
    void updateRecommendationCompletesAndImplicitlyAcceptsPendingRecommendation() {
        Recommendation recommendation = new Recommendation();
        recommendation.setId(9L);
        when(recommendationRepository.findById(9L)).thenReturn(Optional.of(recommendation));

        service().updateRecommendation(9L, "COMPLETED", null);

        assertThat(recommendation.getAcceptedBy()).isEqualTo("unknown");
        assertThat(recommendation.getAcceptedAt()).isNotNull();
        assertThat(recommendation.getCompletedAt()).isNotNull();
    }

    @Test
    void updateRecommendationRejectsUnsupportedOrNullStatus() {
        Recommendation recommendation = new Recommendation();
        when(recommendationRepository.findById(10L)).thenReturn(Optional.of(recommendation));

        assertThatThrownBy(() -> service().updateRecommendation(10L, null, "manager"))
                .isInstanceOfSatisfying(BusinessException.class, exception -> {
                    assertThat(exception.getErrorCode())
                            .isEqualTo("ANALYTICS_INVALID_RECOMMENDATION_STATUS");
                    assertThat(exception.getStatus().value()).isEqualTo(400);
                });
        verify(recommendationRepository, never()).save(recommendation);
    }

    private AnalyticsLifecycleDomainService service() {
        return new AnalyticsLifecycleDomainService(alertRepository, recommendationRepository);
    }
}

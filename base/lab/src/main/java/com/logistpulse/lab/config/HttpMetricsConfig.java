package com.logistpulse.lab.config;

import io.micrometer.observation.ObservationRegistry;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.filter.ServerHttpObservationFilter;

/**
 * Métrica {@code http.server.requests} (en Prometheus, {@code http_server_requests_seconds}) para la API.
 *
 * <p>Spring Boot solo mide automáticamente Spring MVC; esta API usa Jersey. Un filtro de servlet mide cualquier
 * petición, sea cual sea el framework, con su método y su código de estado. Lo usa el panel «HTTP: peticiones/s por
 * estado» de Grafana.
 */
@Configuration
public class HttpMetricsConfig {

    @Bean
    FilterRegistrationBean<ServerHttpObservationFilter> httpServerObservationFilter(ObservationRegistry registry) {
        FilterRegistrationBean<ServerHttpObservationFilter> bean =
                new FilterRegistrationBean<>(new ServerHttpObservationFilter(registry));
        bean.addUrlPatterns("/api/*");
        bean.setOrder(Ordered.HIGHEST_PRECEDENCE + 1);   // mide también las respuestas 401/403/429 de los filtros de seguridad
        return bean;
    }
}

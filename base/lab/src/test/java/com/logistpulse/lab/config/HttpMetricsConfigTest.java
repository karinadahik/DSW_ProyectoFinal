package com.logistpulse.lab.config;

import static org.assertj.core.api.Assertions.assertThat;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "spring.datasource.url=jdbc:h2:mem:http-metrics-test",
    "spring.jpa.hibernate.ddl-auto=create-drop"
})
class HttpMetricsConfigTest {

    @LocalServerPort int port;
    @Autowired MeterRegistry meters;

    @Test
    void cadaPeticionALaApiQuedaMedidaConSuCodigoDeEstado() throws Exception {
        HttpClient http = HttpClient.newHttpClient();
        HttpResponse<Void> ok = http.send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/orders")).build(),
                HttpResponse.BodyHandlers.discarding());
        HttpResponse<Void> missing = http.send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/orders/999999")).build(),
                HttpResponse.BodyHandlers.discarding());

        assertThat(ok.statusCode()).isEqualTo(200);
        assertThat(missing.statusCode()).isEqualTo(404);
        Timer exitos = meters.find("http.server.requests").tag("status", "200").timer();
        Timer noEncontrados = meters.find("http.server.requests").tag("status", "404").timer();
        assertThat(exitos).isNotNull();
        assertThat(exitos.count()).isGreaterThanOrEqualTo(1);
        assertThat(noEncontrados).isNotNull();
    }
}

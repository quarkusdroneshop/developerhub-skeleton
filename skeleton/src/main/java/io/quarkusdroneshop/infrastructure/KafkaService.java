package io.quarkusdroneshop.infrastructure;

import io.quarkus.runtime.annotations.RegisterForReflection;
{%- if values.input_avro == "true" %}
import org.apache.avro.generic.GenericRecord;
{%- else %}
import io.quarkusdroneshop.domain.OrderBatch;
{%- endif %}

import org.eclipse.microprofile.reactive.messaging.Acknowledgment;
import org.eclipse.microprofile.reactive.messaging.Incoming;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import jakarta.enterprise.context.ApplicationScoped;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;

@ApplicationScoped
@RegisterForReflection
public class KafkaService {

    Logger logger = LoggerFactory.getLogger(KafkaService.class);

{%- if values.input_avro == "true" %}

    @Incoming("orders-in")
    @Acknowledgment(Acknowledgment.Strategy.PRE_PROCESSING)
    public CompletionStage<Void> onOrderIn(GenericRecord record) {
        return CompletableFuture.runAsync(() -> {
            // 入力は Avro (Apicurio Registry のスキーマ)。フィールドは record.get("<名前>") で読む。
            // スキーマは src/main/resources/avro/ に置く (Coding Agent が fetch_input_schemas で得て保存する)。
            logger.info("Received Avro record: schema={}", record.getSchema().getFullName());

            // TODO: ここにビジネスロジックを実装する
        });
    }
{%- else %}

    @Incoming("orders-in")
    @Acknowledgment(Acknowledgment.Strategy.PRE_PROCESSING)
    public CompletionStage<Void> onOrderIn(OrderBatch batch) {
        return CompletableFuture.runAsync(() -> {
            logger.info("Received OrderBatch: orderId={}, qdca10Items={}, qdca10proItems={}",
                batch.orderId,
                batch.qdca10LineItems != null ? batch.qdca10LineItems.size() : 0,
                batch.qdca10proLineItems != null ? batch.qdca10proLineItems.size() : 0);

            // TODO: ここにビジネスロジックを実装する
        });
    }
{%- endif %}
}

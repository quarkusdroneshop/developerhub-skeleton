package io.quarkusdroneshop.infrastructure;

import io.quarkus.runtime.annotations.RegisterForReflection;
{%- set topics = (values.receive_topics or []) if (values.receive_topics | length) else ["orders-in"] %}
{%- set nav = ((topics | join(" ")).split("dataproduct-") | length) - 1 %}
{%- if nav > 0 %}
import org.apache.avro.generic.GenericRecord;
{%- endif %}
{%- if nav < (topics | length) %}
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
{%- for t in topics %}
{%- set multi = (topics | length) > 1 %}
{%- set avro = ("dataproduct-" in t) %}
{%- set ch = (t | replace(r/^shop-[a-z]+\./, "") | replace("dataproduct-", "") | replace(".", "-")) if multi else "orders-in" %}
{%- if avro %}
${{ "" }}
{%- if multi %}
    // 入力 ${{ loop.index }}: ${{ t }} (Avro)
{%- endif %}
    @Incoming("${{ ch }}")
    @Acknowledgment(Acknowledgment.Strategy.PRE_PROCESSING)
    public CompletionStage<Void> ${{ ("onInput" ~ loop.index) if multi else "onOrderIn" }}(GenericRecord record) {
        return CompletableFuture.runAsync(() -> {
            // 入力は Avro (Apicurio Registry のスキーマ)。フィールドは record.get("<名前>") で読む。
            // スキーマは src/main/resources/avro/ に置く (Coding Agent が fetch_input_schemas で得て保存する)。
            logger.info("Received Avro record: schema={}", record.getSchema().getFullName());

            // TODO: ここにビジネスロジックを実装する
        });
    }
{%- else %}
${{ "" }}
{%- if multi %}
    // 入力 ${{ loop.index }}: ${{ t }} (JSON)
{%- endif %}
    @Incoming("${{ ch }}")
    @Acknowledgment(Acknowledgment.Strategy.PRE_PROCESSING)
    public CompletionStage<Void> ${{ ("onInput" ~ loop.index) if multi else "onOrderIn" }}(OrderBatch batch) {
        return CompletableFuture.runAsync(() -> {
            logger.info("Received OrderBatch: orderId={}, qdca10Items={}, qdca10proItems={}",
                batch.orderId,
                batch.qdca10LineItems != null ? batch.qdca10LineItems.size() : 0,
                batch.qdca10proLineItems != null ? batch.qdca10proLineItems.size() : 0);

            // TODO: ここにビジネスロジックを実装する
        });
    }
{%- endif %}
{%- endfor %}
}

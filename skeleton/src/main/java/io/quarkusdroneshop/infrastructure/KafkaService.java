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
{%- set out_on = values.kafka_out_channel and values.kafka_out_channel != "none" %}
{%- if out_on %}
import org.eclipse.microprofile.reactive.messaging.Channel;
{%- endif %}
{%- if out_on %}
import org.eclipse.microprofile.reactive.messaging.Emitter;
{%- endif %}
import org.eclipse.microprofile.reactive.messaging.Incoming;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import jakarta.enterprise.context.ApplicationScoped;
{%- if out_on %}
import jakarta.inject.Inject;
{%- endif %}
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;

@ApplicationScoped
@RegisterForReflection
public class KafkaService {

    Logger logger = LoggerFactory.getLogger(KafkaService.class);
{%- if out_on %}

    // 送信トピック (${{ values.kafka_topic_out }}) への出力。チャンネル名は、application.properties の
    // mp.messaging.outgoing.${{ values.kafka_out_channel }} と同じにする (変えると、別のトピックに書かれて、届かない)。
    // 型 (Object) は、送る JSON の POJO に変える。項目名と型は、受け取る側 (購読者) が読める形にする。
    @Inject
    @Channel("${{ values.kafka_out_channel }}")
    Emitter<Object> emitter;
{%- endif %}
{%- for t in topics %}
{%- set multi = (topics | length) > 1 %}
{%- set avro = ("dataproduct-" in t) %}
{%- set ch = (t | replace(r/^shop-[a-z]+\./, "") | replace("dataproduct-", "") | replace(".", "-")) if multi else "orders-in" %}
{%- if avro %}
${{ "" }}
{%- if multi %}
    // 入力 ${{ loop.index }}: ${{ t }} (Avro)
{%- endif %}
    // このメソッドに実装する。同じチャンネルを読む @Incoming を別のクラスに作らない (1 チャンネルにつき、購読者は 1 つ)。
    @Incoming("${{ ch }}")
    @Acknowledgment(Acknowledgment.Strategy.PRE_PROCESSING)
    public CompletionStage<Void> ${{ ("onInput" ~ loop.index) if multi else "onOrderIn" }}(GenericRecord record) {
        return CompletableFuture.runAsync(() -> {
            // upsert のトピック (dataproduct-*) は、削除マーカー (tombstone) が null で届く。読み飛ばす。
            if (record == null) {
                logger.debug("null のレコード (削除マーカー) を読み飛ばしました");
                return;
            }
            // 入力は Avro (Apicurio Registry のスキーマ)。フィールドは、AvroFields で読む (getString / getLong / getDecimal)。
            // 金額 (decimal) を、record.get(...) から自分で変換しない: スケールを誤り、120.00 が 12000 になる。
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
    // このメソッドに実装する。同じチャンネルを読む @Incoming を別のクラスに作らない (1 チャンネルにつき、購読者は 1 つ)。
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

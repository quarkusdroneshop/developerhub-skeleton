package io.quarkusdroneshop.infrastructure;

import io.quarkus.runtime.annotations.RegisterForReflection;
import io.quarkusdroneshop.domain.OrderBatch;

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
}

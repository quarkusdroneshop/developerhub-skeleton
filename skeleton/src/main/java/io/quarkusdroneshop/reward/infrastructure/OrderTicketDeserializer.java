package io.quarkusdroneshop.reward.infrastructure;

import io.quarkusdroneshop.reward.domain.OrderBatch;
import io.quarkusdroneshop.domain.valueobjects.OrderIn;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;
import org.apache.kafka.common.serialization.Deserializer;
import tools.jackson.core.JacksonException;

import io.quarkus.kafka.client.serialization.ObjectMapperDeserializer;

public class OrderTicketDeserializer implements Deserializer<OrderBatch> {

    private final ObjectMapper mapper = new JsonMapper();

    @Override
    public OrderBatch deserialize(String topic, byte[] data) {
        try {
            return mapper.readValue(data, OrderBatch.class);
            //return mapper.readValue(data, OrderIn.class);
        } catch (JacksonException e) {
            throw new RuntimeException("Failed to deserialize OrderBatch", e);
        }
    }
}
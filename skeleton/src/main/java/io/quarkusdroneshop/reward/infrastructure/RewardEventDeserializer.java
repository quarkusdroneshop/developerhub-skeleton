package io.quarkusdroneshop.reward.infrastructure;

import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import io.quarkusdroneshop.domain.valueobjects.RewardEvent;
import org.apache.kafka.common.serialization.Deserializer;
import tools.jackson.core.JacksonException;

public class RewardEventDeserializer implements Deserializer<RewardEvent> {

    private final ObjectMapper mapper = new JsonMapper();

    @Override
    public RewardEvent deserialize(String topic, byte[] data) {
        try {
            return mapper.readValue(data, RewardEvent.class);
        } catch (JacksonException e) {
            throw new RuntimeException("Failed to deserialize RewardEvent", e);
        }
    }
}

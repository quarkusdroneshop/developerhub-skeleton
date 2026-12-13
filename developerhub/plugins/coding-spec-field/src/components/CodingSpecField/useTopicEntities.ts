import { useEffect, useState } from 'react';
import { useApi } from '@backstage/frontend-plugin-api';
import { catalogApiRef } from '@backstage/plugin-catalog-react';

export type TopicEntities = {
  entities: Array<{
    metadata: { name: string; description?: string; annotations?: Record<string, string> };
    spec?: { system?: string };
  }>;
  loading: boolean;
  error?: string;
};

/** RHDH のカタログに登録済みの Kafka トピック (kind: Resource, spec.type: topic) を読む。 */
export function useTopicEntities(): TopicEntities {
  const catalog = useApi(catalogApiRef);
  const [state, setState] = useState<TopicEntities>({ entities: [], loading: true });
  useEffect(() => {
    let alive = true;
    catalog
      .getEntities({
        filter: { kind: 'Resource', 'spec.type': 'topic' },
        fields: ['metadata.name', 'metadata.description', 'metadata.annotations', 'spec.system'],
      })
      .then(r => alive && setState({ entities: r.items as TopicEntities['entities'], loading: false }))
      .catch(e => alive && setState({ entities: [], loading: false, error: String(e?.message ?? e) }));
    return () => {
      alive = false;
    };
  }, [catalog]);
  return state;
}

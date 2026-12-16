import { useEffect, useState } from 'react';
import { useApi } from '@backstage/frontend-plugin-api';
import { catalogApiRef } from '@backstage/plugin-catalog-react';

export type TopicEntities = {
  entities: Array<{
    kind?: string;
    metadata: { name: string; description?: string; annotations?: Record<string, string> };
    spec?: { system?: string; definition?: unknown };
  }>;
  loading: boolean;
  error?: string;
};

/**
 * RHDH のカタログに登録済みの Kafka トピックを読む。
 * - kind: Resource, spec.type: topic (サイトごとのトピック)
 * - kind: API, タグ data-product (データプロダクトの出力トピック。AsyncAPI の定義から、トピック名を取る)
 * 片方の取得に失敗しても、もう片方は使う。
 */
export function useTopicEntities(): TopicEntities {
  const catalog = useApi(catalogApiRef);
  const [state, setState] = useState<TopicEntities>({ entities: [], loading: true });
  useEffect(() => {
    let alive = true;
    const load = (filter: Record<string, string>, fields: string[]) =>
      catalog.getEntities({ filter, fields }).then(r => ({ items: r.items as TopicEntities['entities'] }));
    Promise.allSettled([
      load({ kind: 'Resource', 'spec.type': 'topic' }, ['kind', 'metadata.name', 'metadata.description', 'metadata.annotations', 'spec.system']),
      load({ kind: 'API', 'metadata.tags': 'data-product' }, ['kind', 'metadata.name', 'metadata.description', 'spec.definition']),
    ]).then(([topics, products]) => {
      if (!alive) return;
      const entities = [
        ...(topics.status === 'fulfilled' ? topics.value.items : []),
        ...(products.status === 'fulfilled' ? products.value.items : []),
      ];
      const failed = [topics, products].find(x => x.status === 'rejected') as PromiseRejectedResult | undefined;
      setState({ entities, loading: false, error: entities.length === 0 && failed ? String(failed.reason?.message ?? failed.reason) : undefined });
    });
    return () => {
      alive = false;
    };
  }, [catalog]);
  return state;
}

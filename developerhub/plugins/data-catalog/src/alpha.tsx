import { createFrontendPlugin } from '@backstage/frontend-plugin-api';
import { EntityContentBlueprint } from '@backstage/plugin-catalog-react/alpha';

// RHDH 2.1 は新フロントエンドシステム(NFS)が既定のため、旧 mountPoints/entityTabs ではなく
// EntityContentBlueprint でエンティティタブを登録する。
const dataCatalogEntityContent = EntityContentBlueprint.make({
  params: {
    path: 'data-catalog',
    title: 'データカタログ',
    group: 'development',
    filter: entity => ['resource', 'api'].includes(entity.kind.toLowerCase()),
    loader: () =>
      import('./components/DataCatalogPage').then(m => <m.DataCatalogContent />),
  },
});

// 型を明示(依存の入れ子 node_modules を .d.ts に露出させない)
const plugin: ReturnType<typeof createFrontendPlugin> = createFrontendPlugin({
  pluginId: 'data-catalog',
  extensions: [dataCatalogEntityContent],
});

export default plugin;

import { createFrontendPlugin } from '@backstage/frontend-plugin-api';
import { EntityContentBlueprint } from '@backstage/plugin-catalog-react/alpha';

// RHDH 2.1 は新フロントエンドシステム(NFS)が既定のため、旧 mountPoints/entityTabs ではなく
// EntityContentBlueprint でエンティティタブを登録する。
const testReportEntityContent = EntityContentBlueprint.make({
  params: {
    path: 'test-report',
    title: 'Test Report',
    group: 'development',
    filter: entity => entity.kind.toLowerCase() === 'component',
    loader: () =>
      import('./components/TestReportPage').then(m => <m.TestReportContent />),
  },
});

// 型を明示(依存の入れ子 node_modules を .d.ts に露出させない)
const plugin: ReturnType<typeof createFrontendPlugin> = createFrontendPlugin({
  pluginId: 'test-report',
  extensions: [testReportEntityContent],
});

export default plugin;

import { createFrontendPlugin, createRouteRef, PageBlueprint } from '@backstage/frontend-plugin-api';
import CategoryIcon from '@mui/icons-material/Category';
import DashboardIcon from '@mui/icons-material/Dashboard';
import StorageIcon from '@mui/icons-material/Storage';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import ScienceIcon from '@mui/icons-material/Science';
import { startTechDocsStyle } from './techdocsStyle';

// Topology / Tekton などの PatternFly 系プラグインを開くと、画面の文字サイズが 16px に変わってしまう。14px に固定する。
if (typeof document !== 'undefined' && !document.getElementById('datamesh-base-font-size')) {
  const style = document.createElement('style');
  style.id = 'datamesh-base-font-size';
  // PatternFly (Topology など) を読み込むと --pf-t--global--font--size--md が 1rem で定義され、テーマの 14px の指定を上書きして、
  // タブなどの文字が 16px になる。md を 14px に固定する。
  // 選択リスト (Kind など) の項目が横並びに壊れる件: MUI v4 の JSS のスタイルシートの順番が、ページ移動で入れ替わり、
  // ButtonBase の display:inline-flex などが、MenuItem の指定 (display:flex など) を上書きする。MenuItem 側を固定する。
  style.textContent =
    'body{font-size:.875rem !important}' +
    ':root,body{--pf-t--global--font--size--md:14px !important}' +
    '.MuiMenuItem-root{display:flex !important;justify-content:flex-start !important;text-align:left !important;min-height:36px !important;padding:6px 16px !important;box-sizing:border-box}';
  document.head.appendChild(style);
}

startTechDocsStyle();

const catalog = (filters: string) => `/catalog?${filters}`;

// ナビ項目は routeRef を持つページからだけ生成される(AppNav の仕様)ため、ページごとに routeRef を作る
const routeRefs = {
  dataproduct: createRouteRef(),
  openmetadata: createRouteRef(),
  'data-products': createRouteRef(),
  systems: createRouteRef(),
  'test-reports': createRouteRef(),
};

const page = (
  name: keyof typeof routeRefs,
  title: string,
  icon: JSX.Element,
  target: { internal: string } | { openMetadataPath: string },
) =>
  PageBlueprint.make({
    name,
    params: {
      path: `/menu-${name}`,
      routeRef: routeRefs[name],
      title,
      icon,
      loader: async () => {
        const m = await import('./MenuLink');
        return 'internal' in target ? (
          <m.InternalRedirect to={target.internal} />
        ) : (
          <m.ExternalRedirect to={`${m.openMetadataUrl()}${target.openMetadataPath}`} />
        );
      },
    },
  });

// 表示順は旧 priority(dataproduct=65 が最上位)に合わせて並べる
const plugin: ReturnType<typeof createFrontendPlugin> = createFrontendPlugin({
  pluginId: 'menu-links',
  routes: routeRefs,
  extensions: [
    page('dataproduct', 'DataProduct', <CategoryIcon />, {
      internal: catalog('filters%5Bkind%5D=api&filters%5Btags%5D=data-product&filters%5Buser%5D=all&limit=20'),
    }),
    page('openmetadata', 'データカタログ', <StorageIcon />, {
      openMetadataPath: '/my-data',
    }),
    page('data-products', 'データプロダクト', <DashboardIcon />, {
      openMetadataPath: '/dataProduct',
    }),
    page('systems', 'システム', <AccountTreeIcon />, {
      internal: catalog('filters%5Bkind%5D=system&limit=20'),
    }),
    page('test-reports', 'テスト', <ScienceIcon />, {
      internal: catalog('filters%5Bkind%5D=component&limit=20'),
    }),
  ],
});

export default plugin;

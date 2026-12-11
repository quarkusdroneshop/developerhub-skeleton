import { createFrontendPlugin, createRouteRef, PageBlueprint } from '@backstage/frontend-plugin-api';
import CategoryIcon from '@mui/icons-material/Category';
import DashboardIcon from '@mui/icons-material/Dashboard';
import StorageIcon from '@mui/icons-material/Storage';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import ScienceIcon from '@mui/icons-material/Science';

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
      internal: catalog('filters%5Bkind%5D=resource&filters%5Btype%5D=data-product&filters%5Buser%5D=all'),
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

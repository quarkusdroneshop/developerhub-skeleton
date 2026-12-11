import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';

// 旧 RHDH の dynamicPlugins.frontend.*.menuItems(外部/カタログ絞り込みリンク)の NFS 版。
// NFS ではサイドバー項目がページ extension から作られるため、リンク先へ遷移するだけのページを置く。
export const InternalRedirect = ({ to }: { to: string }) => <Navigate to={to} replace />;

export const ExternalRedirect = ({ to }: { to: string }) => {
  useEffect(() => {
    window.location.assign(to);
  }, [to]);
  return <p style={{ padding: 24 }}>Redirecting to {to} …</p>;
};

// OpenMetadata は <apps ドメイン> 上の openmetadata-openmetadata.<apps ドメイン>(data-catalog プラグインと同じ導出)
export const openMetadataUrl = (): string => {
  const m = window.location.host.match(/\.(apps\..+)$/);
  return `http://openmetadata-openmetadata.${m ? m[1] : window.location.host}`;
};

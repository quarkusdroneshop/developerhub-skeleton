import { useEffect, useState } from 'react';
import { useEntity } from '@backstage/plugin-catalog-react';
import { useApi, configApiRef } from '@backstage/core-plugin-api';

// クラスタのドメインは app-config の clusterDomains.<name> (デプロイ時に clusters.env から注入) を使う。
// 未設定のときは RHDH 自身のドメインにフォールバックする。
const CLUSTER_NAMES = ['a-cluster', 'b-cluster', 'c-cluster'];
const NAMESPACE = 'quarkusdroneshop-cicd';
// フロントエンドは app-config の clusterDomains を読めない (config.d.ts で frontend に公開していない) ため、
// ビルド時に script/patch-test-report-domains.py が、この表を secrets の CLUSTER_DOMAIN_A/B/C で置き換える。
// (置き換える形式は、キーを二重引用符で囲んだ 1 つのオブジェクト。形を変えないこと)
const DEFAULT_CLUSTER_DOMAINS: Record<string, string> = {"a-cluster":"apps.ocp.5v9sq.sandbox3948.opentlc.com","b-cluster":"apps.ocp.jkxjh.sandbox136.opentlc.com","c-cluster":"apps.ocp.rs8bq.sandbox417.opentlc.com"};

function extractDomain(baseUrl: string): string {
  const match = baseUrl.match(/https?:\/\/[^/]+?\.(apps\..+)/);
  return match ? match[1] : baseUrl.replace(/^https?:\/\/[^/]+\/.*$/, '');
}

function getTestReportUrl(entityName: string, cluster: string | undefined, defaultDomain: string, clusterDomains: Record<string, string>): string {
  const appName = entityName.replace(/^quarkusdroneshop-/, '');
  const domain = (cluster && clusterDomains[cluster]) || defaultDomain;
  return `http://${appName}-test-report-${NAMESPACE}.${domain}`;
}

export const TestReportContent = () => {
  const { entity } = useEntity();
  const config = useApi(configApiRef);
  const [available, setAvailable] = useState<boolean | null>(null);
  const cluster = entity.metadata.annotations?.['backstage.io/kubernetes-cluster'];
  const clusterDomains: Record<string, string> = { ...DEFAULT_CLUSTER_DOMAINS };
  CLUSTER_NAMES.forEach(n => {
    const v = config.getOptionalString(`clusterDomains.${n}`);
    if (v) clusterDomains[n] = v;
  });
  const defaultDomain = extractDomain(config.getString('app.baseUrl'));
  const reportUrl = getTestReportUrl(entity.metadata.name, cluster, defaultDomain, clusterDomains);

  useEffect(() => {
    setAvailable(null);
    fetch(reportUrl, { method: 'HEAD', mode: 'no-cors' })
      .then(() => setAvailable(true))
      .catch(() => setAvailable(false));
  }, [reportUrl]);

  return (
    <div style={{ padding: '24px', fontFamily: 'sans-serif' }}>
      <h2 style={{ marginBottom: '16px' }}>テストレポート</h2>

      <div style={{
        padding: '16px',
        background: 'rgba(128, 128, 128, 0.2)',
        borderRadius: '8px',
        marginBottom: '24px',
        wordBreak: 'break-all',
      }}>
        <strong>URL: </strong>
        <a href={reportUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>
          {reportUrl}
        </a>
      </div>

      <a
        href={reportUrl}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          display: 'inline-block',
          padding: '10px 24px',
          background: '#1976d2',
          color: '#fff',
          borderRadius: '4px',
          textDecoration: 'none',
          fontWeight: 'bold',
          fontSize: '14px',
        }}
      >
        テストレポートを開く ↗
      </a>

      {available === false && (
        <p style={{ marginTop: '16px', opacity: 0.75 }}>
          ※ テストレポートがまだ生成されていないか、サービスが起動していない可能性があります。
        </p>
      )}

      <div style={{ marginTop: '32px' }}>
        <p style={{ opacity: 0.75, fontSize: '13px' }}>
          ※ セキュリティポリシー（Mixed Content）のため、HTTPS の RHDH ページ内に
          HTTP のテストレポートを直接埋め込むことができません。<br />
          上のボタンから新しいタブで開いてください。
        </p>
      </div>
    </div>
  );
};

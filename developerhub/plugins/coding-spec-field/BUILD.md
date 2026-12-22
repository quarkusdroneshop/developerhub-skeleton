# coding-spec-field: ビルドと配備

Developer Hub のウィザード「機能の実装 (Coding Agent)」の仕様入力欄 (`ui:field: CodingSpecField`)。
前提条件と事後条件、具体例を左右に並べ、右側に、できあがる仕様と抜けの確認を出す。

## できていること (ローカルで確認済み)
- 単体テスト (検査・プレビューの組み立て) 8 件が通る: `backstage-cli package test`
- 型検査が通る: `tsc -p . --noEmit`
- `backstage-cli package build` が通る (`dist/` ができる)。ただし、型定義の出力が先に要る (下記)。

## できていないこと
- **RHDH の画面での表示の確認。** 画面の見え方 (余白、色、ダークモード) は、実際の RHDH で確認が要る。
- **動的プラグインとしての書き出し** (`export-dynamic`) と、RHDH への配備。

## ローカルで確認する手順 (Node 24)
```bash
cd developerhub/plugins/coding-spec-field
export PATH=<node24 の bin>:$PATH
../../node_modules/.bin/tsc -p . --noEmit
../../node_modules/.bin/backstage-cli package test --watchAll=false
# build の前に、このプラグインだけ型定義を出力する (ルートの yarn tsc は、全体の型検査になるため)
../../node_modules/.bin/tsc -p . --declaration --emitDeclarationOnly --noEmit false \
  --outDir ../../dist-types/plugins/coding-spec-field --rootDir .
../../node_modules/.bin/backstage-cli package build
```

## 配備 (RHDH 2.1)
`quarkusdroneshop-ansible/script/developer-hub.sh update-plugin-21` で配備する。このプラグインは、次のファイルに、登録済み。
- `script/developer-hub.sh`: ビルドと integrity 更新の対象 (`plugins=` の一覧)
- `openshift/plugin-server.yaml`: tgz の作成
- `openshift/dynamic-plugins-rhdh-2.1.yaml`: 配信元の登録 (integrity は、スクリプトが計算して書き換える)
- `developerhub/dockerfile-rhdh-2.1`: イメージへの組み込み (`COPY .../dist-dynamic`)

入力欄は、新フロントエンド (NFS) 用に、`src/alpha.tsx` の `FormFieldBlueprint` で登録する。`app-config` の `scaffolderFieldExtensions` は、不要。

**事前に要ること: `yarn.lock` の更新。** 新しいワークスペースが `yarn.lock` に無く、スクリプトの `yarn install --immutable` が失敗する。
`yarn install` (ネットワークが要る) で `yarn.lock` を更新し、コミットしてから実行する。

## 順序の注意 (重要)
- **プラグインを先に配備する。** テンプレート (`application-request-template.yaml`) は `ui:field: CodingSpecField` を使う。
  プラグインが無い RHDH で、テンプレートが読み込まれると、このステップの画面がエラーになる。
  (「実装させる」にチェックしない人にも、ステップの画面は出る。)
- tgz が plugin-proxy-server に無いのに、`dynamic-plugins` に書くと、RHDH が起動しなくなる (404)。tgz を置いてから書く。
- 戻すとき: テンプレートを前のコミット (`173b205`) に戻して push し、プラグインを `enabled: false` にする。

## 入力欄の値の形
`parameters.spec` に、次の文字列が入る。`fetch-spec` と `implement` が参照する。
`functional_requirement`, `precondition`, `on_violation`, `postcondition`, `example_given`, `example_when`, `example_then`
(必須)、`invalid_input_handling`, `amount_representation`, `agent_instruction` (任意)。

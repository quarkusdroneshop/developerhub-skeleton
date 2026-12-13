import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { FormFieldBlueprint, createFormField } from '@backstage/plugin-scaffolder-react/alpha';
import { CodingSpecFieldComponent } from './components/CodingSpecField';
import { codingSpecValidation } from './spec';

// RHDH 2.1 は新フロントエンドシステム(NFS)が既定のため、入力欄は、scaffolder のフォーム欄として登録する。
// (旧方式の `scaffolderFieldExtensions` の設定は使わない。index.ts の CodingSpecField は、旧方式 (RHDH 1.x) 用。)
const codingSpecFormField = FormFieldBlueprint.make({
  params: {
    field: () =>
      Promise.resolve(
        createFormField({
          name: 'CodingSpecField',
          component: CodingSpecFieldComponent,
          validation: codingSpecValidation,
        } as any), // createFormField の型は、zod のスキーマ前提。値の型 (CodingSpec) は、検証関数と入力欄で守る
      ),
  },
});

// 型を明示(依存の入れ子 node_modules を .d.ts に露出させない)
const module: ReturnType<typeof createFrontendModule> = createFrontendModule({
  pluginId: 'scaffolder',
  extensions: [codingSpecFormField],
});

export default module;

import { createPlugin } from '@backstage/core-plugin-api';
import { createScaffolderFieldExtension } from '@backstage/plugin-scaffolder-react';
import { CodingSpecFieldComponent } from './components/CodingSpecField';
import { codingSpecValidation } from './spec';

export const codingSpecFieldPlugin = createPlugin({ id: 'coding-spec-field' });

/** テンプレートの `ui:field: CodingSpecField` から使う。必須の欄が空なら、次へ進めない。 */
export const CodingSpecField = codingSpecFieldPlugin.provide(
  createScaffolderFieldExtension({
    name: 'CodingSpecField',
    component: CodingSpecFieldComponent,
    validation: codingSpecValidation,
  }),
);

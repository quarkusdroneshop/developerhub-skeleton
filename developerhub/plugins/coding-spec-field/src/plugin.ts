import { createPlugin } from '@backstage/core-plugin-api';
import { createScaffolderFieldExtension } from '@backstage/plugin-scaffolder-react';
import { CodingSpecFieldComponent } from './components/CodingSpecField';
import { CodingSpec, missingRequired } from './spec';

export const codingSpecFieldPlugin = createPlugin({ id: 'coding-spec-field' });

/** テンプレートの `ui:field: CodingSpecField` から使う。必須の欄が空なら、次へ進めない。 */
export const CodingSpecField = codingSpecFieldPlugin.provide(
  createScaffolderFieldExtension({
    name: 'CodingSpecField',
    component: CodingSpecFieldComponent,
    validation: (value: CodingSpec | undefined, validation) => {
      const missing = missingRequired(value ?? {});
      if (missing.length > 0) {
        validation.addError(`未入力の項目があります: ${missing.join('、')}`);
      }
    },
  }),
);

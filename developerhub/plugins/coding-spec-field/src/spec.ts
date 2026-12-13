// Coding Agent の仕様入力欄の、画面に依存しない部分 (検査、記入例、プレビューの組み立て)。
// プレビューは、spec-template (specs/<名前>.yaml) の出力と同じ形にする。値は JSON 文字列 (YAML の有効な文字列)。

export type CodingSpec = {
  functional_requirement?: string;
  precondition?: string;
  on_violation?: string;
  postcondition?: string;
  example_given?: string;
  example_when?: string;
  example_then?: string;
  invalid_input_handling?: string;
  amount_representation?: string;
  agent_instruction?: string;
};

export const REQUIRED: Array<{ key: keyof CodingSpec; label: string }> = [
  { key: 'functional_requirement', label: '何を作るか' },
  { key: 'precondition', label: '前提条件' },
  { key: 'postcondition', label: '事後条件' },
  { key: 'example_given', label: '最初の状態' },
  { key: 'example_when', label: '起きること' },
  { key: 'example_then', label: 'その結果' },
];

export const VIOLATION_CHOICES = [
  '何もせず正常終了する (冪等。エラーにしない)',
  '拒否してエラーにする',
  '記録だけ残して無視する',
];

export const EXAMPLE: CodingSpec = {
  functional_requirement:
    '注文の合計が 100 ドル以上のとき、会員にリワードポイント (合計の 10%) を付与する',
  precondition: '注文の合計が 100 ドル以上で、会員 ID がある',
  on_violation: VIOLATION_CHOICES[0],
  postcondition:
    '付与したポイント (合計の 10%、小数は切り捨て) が、会員のポイントに 1 回だけ加算されている',
  example_given:
    '会員 M1 の注文 O1。明細 2 件 (60.00 と 60.00)。両方とも完了済み',
  example_when: '2 件目の完了を受信する',
  example_then: 'O1 に 12 ポイントを付与し、付与の結果を 1 件出力する',
};

const filled = (s?: string) => (s ?? '').trim() !== '';

/** 未入力の必須項目の表示名。 */
export function missingRequired(v: CodingSpec): string[] {
  return REQUIRED.filter(r => !filled(v[r.key])).map(r => r.label);
}

export function progress(v: CodingSpec): { done: number; total: number } {
  const total = REQUIRED.length;
  return { done: total - missingRequired(v).length, total };
}

/** 入力はできているが、実装とテストが食い違いやすい点。 */
export function warnings(v: CodingSpec): string[] {
  const w: string[] = [];
  if (missingRequired(v).length > 0) {
    w.push('空欄があると、Agent は実装せず、質問を返して止まります。');
  }
  if (!filled(v.invalid_input_handling)) {
    w.push(
      'null・欠損の扱いが未入力です。書かないと、実装とテストで扱いが食い違うことがあります。',
    );
  }
  return w;
}

const q = (s?: string) => JSON.stringify((s ?? '').trim());

/** できあがる仕様 (specs/<名前>.yaml) のプレビュー。 */
export function buildPreview(v: CodingSpec, feature: string): string {
  const ph = '"…"';
  const val = (s?: string) => (filled(s) ? q(s) : ph);
  const inv: string[] = [];
  if (filled(v.invalid_input_handling)) inv.push(`  - ${q(v.invalid_input_handling)}`);
  if (filled(v.amount_representation)) inv.push(`  - ${q(v.amount_representation)}`);
  const lines = [
    `feature: ${JSON.stringify(feature || 'first-feature')}`,
    'functional_requirements:',
    '  - id: FR-1',
    `    text: ${val(v.functional_requirement)}`,
    'preconditions:',
    '  - id: PRE-1',
    `    text: ${val(v.precondition)}`,
    `    on_violation: ${val(v.on_violation)}`,
    'postconditions:',
    '  - id: POST-1',
    `    text: ${val(v.postcondition)}`,
    ...(inv.length ? ['invariants:', ...inv] : ['invariants: []']),
    'acceptance_examples:',
    `  - given: ${val(v.example_given)}`,
    `    when: ${val(v.example_when)}`,
    `    then: ${val(v.example_then)}`,
    'open_questions: []',
  ];
  return lines.join('\n');
}

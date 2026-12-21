// Coding Agent の仕様入力欄の、画面に依存しない部分 (検査、記入例、プレビューの組み立て)。
// プレビューは、spec-template (specs/<名前>.yaml) の出力と同じ形にする。値は JSON 文字列 (YAML の有効な文字列)。

export type CodingSpec = {
  /** 機能要件 (複数行。1 行が 1 つの要件 FR-n) */
  functional_requirements?: string[];
  precondition?: string;
  on_violation?: string;
  postcondition?: string;
  example_given?: string;
  example_when?: string;
  example_then?: string;
  invalid_input_handling?: string;
  amount_representation?: string;
  agent_instruction?: string;
  /** 受信トピック (カタログから選ぶ。実在のトピック名) */
  receive_topics?: string[];
  /** 送信トピック。選ぶか、入力する */
  send_topic?: string;
  /** 送信トピックが、カタログに無い新規のものか (入力欄が決める。作成の要否に使う) */
  send_topic_new?: boolean;
};

/** 文字列の入力欄 (トピックの配列・真偽値を除く)。 */
export type TextKey = Exclude<keyof CodingSpec, 'functional_requirements' | 'receive_topics' | 'send_topic_new'>;

export const REQUIRED: Array<{ key: TextKey; label: string }> = [
  { key: 'precondition', label: '前提条件' },
  { key: 'postcondition', label: '事後条件' },
  { key: 'example_given', label: '最初の状態' },
  { key: 'example_when', label: '起きること' },
  { key: 'example_then', label: 'その結果' },
];

export const REQUIREMENT_LABEL = '何を作るか';

export const VIOLATION_CHOICES = [
  '何もせず正常終了する (冪等。エラーにしない)',
  '拒否してエラーにする',
  '記録だけ残して無視する',
];

export const EXAMPLE: CodingSpec = {
  functional_requirements: [
    '注文の合計が 100 ドル以上のとき、会員にリワードポイント (合計の 10%) を付与する',
    '付与は、注文ごとに 1 回だけ行う (同じ完了を重複して受信しても、再び付与しない)',
  ],
  precondition: '注文の合計が 100 ドル以上で、会員 ID がある',
  on_violation: VIOLATION_CHOICES[0],
  postcondition:
    '付与したポイント (合計の 10%、小数は切り捨て) が、会員のポイントに 1 回だけ加算されている',
  example_given:
    '会員 M1 の注文 O1。明細 2 件 (60.00 と 60.00)。両方とも完了済み',
  example_when: '2 件目の完了を受信する',
  example_then: 'O1 に 12 ポイントを付与し、付与の結果を 1 件出力する',
  invalid_input_handling:
    '注文の合計が null のときは、付与しない。会員 ID や注文 ID が欠けたイベントは、捨てて、記録だけ残す (エラーにしない)',
  amount_representation:
    '金額は BigDecimal、小数 2 桁 (120.00 と 120.0 は別の値になるため、桁数を揃える)。比較は compareTo を使う。ポイントは、整数で、切り捨て',
  agent_instruction:
    '既存の Kafka コンシューマーの書き方 (@Incoming、冪等な処理) に合わせる。テストは、JUnit 5 で、境界値 (合計がちょうど 100) を含める',
};

const filled = (s?: string) => (s ?? '').trim() !== '';

/** 要件の入力行 (常に 1 行以上)。 */
export const requirementRows = (v: CodingSpec): string[] =>
  v.functional_requirements && v.functional_requirements.length
    ? v.functional_requirements.map(t => (typeof t === 'string' ? t : ''))   // minItems で、フォームが [undefined] を作る
    : [''];

/** 入力のある要件だけ。 */
export const filledRequirements = (v: CodingSpec): string[] =>
  (v.functional_requirements ?? []).map(t => (typeof t === 'string' ? t.trim() : '')).filter(Boolean);

/** 必須項目ごとの、入力の有無 (画面のチップと、進み具合に使う)。 */
export function checks(v: CodingSpec): Array<{ label: string; ok: boolean }> {
  return [
    { label: REQUIREMENT_LABEL, ok: filledRequirements(v).length > 0 },
    ...REQUIRED.map(r => ({ label: r.label, ok: filled(v[r.key]) })),
  ];
}

/** 未入力の必須項目の表示名。 */
export function missingRequired(v: CodingSpec): string[] {
  return checks(v).filter(c => !c.ok).map(c => c.label);
}

export function progress(v: CodingSpec): { done: number; total: number } {
  const all = checks(v);
  return { done: all.filter(c => c.ok).length, total: all.length };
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
  if (!(v.receive_topics ?? []).length && !filled(v.send_topic)) {
    w.push('受信・送信トピックが未選択です。メッセージを受け取る、または送る機能なら、選んでください。');
  }
  const bad = sendTopicError(v.send_topic);
  if (bad) w.push(bad);
  return w;
}

/** 実装前の確認項目。warnings の各項目を、満たしたかどうかで返す (満たすと、チェックが付く)。 */
export function checklist(v: CodingSpec): { label: string; hint: string; ok: boolean }[] {
  const bad = sendTopicError(v.send_topic);
  const items = [
    {
      label: '必須の項目に、空欄がない',
      hint: '空欄があると、Agent は実装せず、質問を返して止まります。',
      ok: missingRequired(v).length === 0,
    },
    {
      label: 'null・欠損の扱いを書いた',
      hint: '書かないと、実装とテストで扱いが食い違うことがあります。',
      ok: filled(v.invalid_input_handling),
    },
    {
      label: '受信・送信トピックを選んだ',
      hint: 'メッセージを受け取る、または送る機能なら、選んでください。',
      ok: (v.receive_topics ?? []).length > 0 || filled(v.send_topic),
    },
  ];
  if (bad) items.push({ label: '送信トピック名が正しい', hint: bad, ok: false });
  return items;
}

const q = (s?: string) => JSON.stringify((s ?? '').trim());

function kafkaPreview(v: CodingSpec): string[] {
  const rx = v.receive_topics ?? [];
  const tx = filled(v.send_topic);
  if (!rx.length && !tx) return [];
  const out = ['kafka:'];
  if (rx.length) out.push('  consumes:', ...rx.map(t => `    - topic: ${q(t)}`));
  if (tx) out.push('  produces:', `    - topic: ${q(v.send_topic)}`, `      create: ${v.send_topic_new ? 'true' : 'false'}`);
  return out;
}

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
    ...(filledRequirements(v).length ? filledRequirements(v) : ['']).flatMap((t, i) => [
      `  - id: FR-${i + 1}`,
      `    text: ${val(t)}`,
    ]),
    'preconditions:',
    '  - id: PRE-1',
    `    text: ${val(v.precondition)}`,
    `    on_violation: ${val(v.on_violation)}`,
    'postconditions:',
    '  - id: POST-1',
    `    text: ${val(v.postcondition)}`,
    ...(inv.length ? ['invariants:', ...inv] : ['invariants: []']),
    ...kafkaPreview(v),
    'acceptance_examples:',
    `  - given: ${val(v.example_given)}`,
    `    when: ${val(v.example_when)}`,
    `    then: ${val(v.example_then)}`,
    'open_questions: []',
  ];
  return lines.join('\n');
}

/** 必須の欄が空なら、エラーを足す (旧方式と新方式の入力欄で共通)。 */
export function codingSpecValidation(
  value: CodingSpec | undefined,
  validation: { addError: (message: string) => void },
): void {
  const missing = missingRequired(value ?? {});
  if (missing.length > 0) {
    validation.addError(`未入力の項目があります: ${missing.join('、')}`);
  }
  const rows = value?.functional_requirements ?? [];
  if (rows.length > 1 && rows.some(t => typeof t !== 'string' || !t.trim())) {
    validation.addError('空の要件の行があります。書くか、✕ で消してください。');
  }
  const bad = sendTopicError(value?.send_topic);
  if (bad) validation.addError(bad);
}

// ---------------- Kafka トピック (受信・送信) ----------------
export type TopicChoice = {
  topic: string;
  entity: string;
  description?: string;
  system?: string;
  /** 他のクラスタのトピック (このクラスタには、`shop-<サイト>.<トピック>` の名前で複製されている) */
  remote?: boolean;
  /** 元のサイト (A / B / C)。remote のときの表示用 */
  site?: string;
  /** データプロダクトの出力トピック (カタログの kind: API、タグ data-product)。受信だけに使う */
  dataProduct?: boolean;
};
type TopicEntity = {
  kind?: string;
  metadata: { name: string; description?: string; annotations?: Record<string, string> };
  spec?: { system?: string; definition?: unknown };
};

/** API (AsyncAPI) の定義から、Kafka のトピック名 (channels の最初のキー) を取り出す。読めなければ undefined。 */
function channelOf(definition: unknown): string | undefined {
  try {
    const doc = typeof definition === 'string' ? JSON.parse(definition) : definition;
    const name = Object.keys((doc as { channels?: Record<string, unknown> })?.channels ?? {})[0];
    return name && TOPIC_NAME.test(name) ? name : undefined;
  } catch {
    return undefined;
  }
}

/** Kafka のトピック名として許す形 (小文字英数字、ドット、ハイフン、アンダースコア)。 */
export const TOPIC_NAME = /^[a-z0-9][a-z0-9._-]*$/;

/** カタログのエンティティから、実在のトピック名を取り出す。OpenMetadata の URL (…:9094.orders-in) の末尾、無ければ shop-<サイト>- を除いた名前。 */
export function topicNameOf(e: TopicEntity): string {
  if (e.kind === 'API') return channelOf(e.spec?.definition) ?? e.metadata.name;   // データプロダクト: AsyncAPI のチャンネル名
  const url = e.metadata.annotations?.['openmetadata/explore-url'];
  if (url) {
    try {
      const last = decodeURIComponent(url.split('/').pop() ?? '');
      const i = last.indexOf(':');
      const tail = i >= 0 ? last.slice(last.indexOf('.', i) + 1) : '';
      if (tail) return tail;
    } catch {
      // URL が壊れていれば、名前から決める
    }
  }
  return e.metadata.name.replace(/^shop-[a-z]+-/, '');
}

/** エンティティ名 `shop-asite-orders-in` から、複製の名前の接頭辞 `shop-asite` を取り出す。 */
const aliasOf = (name: string): string | undefined => /^(shop-[a-z]+)-/.exec(name)?.[1];
const siteOf = (system?: string): string | undefined => system?.charAt(0).toUpperCase();

/**
 * カタログのトピックを、選択肢にする。
 * - 選んだクラスタ (system) のトピックは、実在の名前 (orders-up)。
 * - 他のクラスタのトピックは、このクラスタに複製された名前 `shop-asite.orders-in` (MirrorMaker 2 の `<元のサイト>.<トピック>`)。
 * クラスタが不明なら、全て実在の名前にする。重複は除き、このクラスタのものを先に並べる。
 */
export function topicChoices(entities: TopicEntity[], system?: string): TopicChoice[] {
  const seen = new Set<string>();
  const out: TopicChoice[] = [];
  for (const e of entities) {
    const dataProduct = e.kind === 'API';
    const remote = !dataProduct && !!system && !!e.spec?.system && e.spec.system !== system;
    const real = topicNameOf(e);
    const alias = dataProduct ? undefined : aliasOf(e.metadata.name);
    const topic = remote && alias ? `${alias}.${real}` : real;
    if (seen.has(topic)) continue;
    seen.add(topic);
    out.push({
      topic,
      entity: e.metadata.name,
      description: e.metadata.description,
      system: e.spec?.system,
      remote,
      site: siteOf(e.spec?.system),
      dataProduct,
    });
  }
  return out.sort((a, b) => Number(!!a.remote) - Number(!!b.remote) || a.topic.localeCompare(b.topic));
}

export const isNewTopic = (name: string, choices: TopicChoice[]) =>
  filled(name) && !choices.some(c => c.topic === name.trim());

/** 送信トピックの入力の誤り (無ければ undefined)。 */
export function sendTopicError(name?: string): string | undefined {
  if (!filled(name)) return undefined;
  return TOPIC_NAME.test(name!.trim())
    ? undefined
    : 'トピック名は、小文字の英数字と、ドット・ハイフン・アンダースコアだけが使えます (例: orders-up)';
}

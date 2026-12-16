import {
  EXAMPLE,
  VIOLATION_CHOICES,
  buildPreview,
  isNewTopic,
  sendTopicError,
  topicChoices,
  topicNameOf,
  missingRequired,
  progress,
  warnings,
  requirementRows,
  filledRequirements,
  codingSpecValidation,
} from './spec';

// 記入例は、任意の欄 (null・金額・追加の指示) も埋める。任意の欄が空の状態を試すときは、これを使う
const BARE = { ...EXAMPLE, invalid_input_handling: '', amount_representation: '', agent_instruction: '' };

describe('coding spec', () => {
  it('reports every required field as missing for an empty spec', () => {
    expect(missingRequired({})).toHaveLength(6);
    expect(progress({})).toEqual({ done: 0, total: 6 });
  });

  it('treats whitespace-only values as missing', () => {
    expect(missingRequired({ ...EXAMPLE, precondition: '   ' })).toEqual(['前提条件']);
  });

  it('accepts the example as complete', () => {
    expect(missingRequired(EXAMPLE)).toEqual([]);
    expect(progress(EXAMPLE)).toEqual({ done: 6, total: 6 });
  });

  it('warns about null handling even when the spec is complete', () => {
    const done = { ...BARE, send_topic: 'orders-up' };   // トピックは選択済みとする
    expect(warnings(done)).toHaveLength(1);
    expect(warnings(done)[0]).toContain('null');
    expect(warnings({ ...done, invalid_input_handling: 'null は付与なし' })).toEqual([]);
  });

  it('warns about blanks first for an empty spec', () => {
    expect(warnings({})[0]).toContain('空欄');
  });

  it('puts optional fields into invariants only when filled', () => {
    expect(buildPreview(BARE, 'x')).toContain('invariants: []');
    const p = buildPreview(
      { ...BARE, invalid_input_handling: 'null は "付与なし": 記録する', amount_representation: 'BigDecimal 2 桁' },
      'x',
    );
    expect(p).toContain('invariants:\n  - "null は \\"付与なし\\": 記録する"\n  - "BigDecimal 2 桁"');
  });

  it('quotes values so that YAML special characters stay safe', () => {
    const p = buildPreview({ ...EXAMPLE, functional_requirements: ['a: b # c'] }, 'x');
    expect(p).toContain('text: "a: b # c"');
  });

  it('uses the default feature name when none is given and keeps the violation choice', () => {
    expect(buildPreview(EXAMPLE, '')).toContain('feature: "first-feature"');
    expect(buildPreview(EXAMPLE, 'f')).toContain(`on_violation: ${JSON.stringify(VIOLATION_CHOICES[0])}`);
  });
});

describe('kafka topics', () => {
  const e = (name: string, system: string, url?: string) => ({
    metadata: { name, annotations: (url ? { 'openmetadata/explore-url': url } : {}) as Record<string, string> },
    spec: { system },
  });
  it('takes the real topic name from the OpenMetadata url, else from the entity name', () => {
    expect(topicNameOf(e('shop-asite-orders-in', 'a-cluster', 'http://om/topic/external-shop-cluster-kafka-asite%3A9094.orders-in'))).toBe('orders-in');
    expect(topicNameOf(e('shop-bsite-orders-up', 'b-cluster'))).toBe('orders-up');
  });
  it('names other clusters\' topics as replicated (shop-<site>.<topic>) and lists the own cluster first', () => {
    const all = [
      e('shop-asite-orders-in', 'a-cluster', 'http://om/topic/external-shop-cluster-kafka-asite%3A9094.orders-in'),
      e('shop-bsite-orders-up', 'b-cluster'),
      e('shop-asite-orders-up', 'a-cluster'),
    ];
    const b = topicChoices(all, 'b-cluster');
    expect(b.map(c => c.topic)).toEqual(['orders-up', 'shop-asite.orders-in', 'shop-asite.orders-up']);
    expect(b.map(c => !!c.remote)).toEqual([false, true, true]);
    expect(b[1].site).toBe('A');
    const a = topicChoices(all, 'a-cluster');
    expect(a.map(c => c.topic)).toEqual(['orders-in', 'orders-up', 'shop-bsite.orders-up']);
  });
  it('uses real names for everything when the cluster type is unknown, without duplicates', () => {
    const all = [e('shop-bsite-orders-up', 'b-cluster'), e('shop-asite-orders-up', 'a-cluster')];
    expect(topicChoices(all).map(c => c.topic)).toEqual(['orders-up']);
  });
  it('lists data-product API topics (AsyncAPI channel) as own, receive-only choices', () => {
    const api = (name: string, def?: unknown) => ({ kind: 'API', metadata: { name }, spec: { definition: def } });
    const dp = topicChoices(
      [
        e('shop-bsite-orders-in', 'b-cluster'),
        api('dataproduct-sales', JSON.stringify({ asyncapi: '2.6.0', channels: { 'dataproduct-sales': {} } })),
        api('orders-up-counter', JSON.stringify({ channels: { 'orders-up': {} } })),
        api('dataproduct-broken', '{not json'),
      ],
      'b-cluster',
    );
    expect(dp.filter(c => c.dataProduct).map(c => c.topic)).toEqual(['dataproduct-broken', 'dataproduct-sales', 'orders-up']);
    expect(dp.every(c => !c.remote)).toBe(true);
    expect(topicNameOf(api('x', { channels: { 'a.b': {} } }))).toBe('a.b');
  });
  it('decides whether a typed name is new', () => {
    const ch = topicChoices([e('shop-asite-orders-in', 'a-cluster')], 'a-cluster');
    expect(isNewTopic('orders-in', ch)).toBe(false);
    expect(isNewTopic(' orders-in ', ch)).toBe(false);
    expect(isNewTopic('reward-events', ch)).toBe(true);
    expect(isNewTopic('  ', ch)).toBe(false);
  });
  it('validates topic names', () => {
    expect(sendTopicError('orders-up')).toBeUndefined();
    expect(sendTopicError('shop-asite.orders_up')).toBeUndefined();
    expect(sendTopicError('Bad Name')).toBeDefined();
    expect(sendTopicError('')).toBeUndefined();
  });
  it('writes a kafka section only when topics are chosen', () => {
    expect(buildPreview(BARE, 'x')).not.toContain('kafka:');
    const p = buildPreview({ ...EXAMPLE, receive_topics: ['orders-in'], send_topic: 'orders-up', send_topic_new: true }, 'x');
    expect(p).toContain('kafka:\n  consumes:\n    - topic: "orders-in"\n  produces:\n    - topic: "orders-up"\n      create: true');
  });
  it('warns when no topic is chosen', () => {
    expect(warnings(BARE).some(w => w.includes('トピック'))).toBe(true);
    expect(warnings({ ...BARE, invalid_input_handling: 'x', send_topic: 'orders-up' })).toEqual([]);
  });
});

describe('multiple requirements', () => {
  it('numbers each filled requirement FR-1, FR-2 in the preview', () => {
    const p = buildPreview({ ...BARE, functional_requirements: ['A', '', 'B'] }, 'x');
    expect(p).toContain('  - id: FR-1\n    text: "A"\n  - id: FR-2\n    text: "B"');
  });
  it('counts a blank-only list as missing, and any filled row as present', () => {
    expect(missingRequired({ ...BARE, functional_requirements: ['  ', ''] })).toEqual(['何を作るか']);
    expect(missingRequired({ ...BARE, functional_requirements: ['', 'B'] })).toEqual([]);
  });
  it('the example has two requirements and fills the optional fields too', () => {
    expect(EXAMPLE.functional_requirements).toHaveLength(2);
    expect(EXAMPLE.invalid_input_handling).toContain('null');
    expect(EXAMPLE.amount_representation).toContain('BigDecimal');
    expect(EXAMPLE.agent_instruction).toBeTruthy();
    expect(warnings({ ...EXAMPLE, send_topic: 'orders-up' })).toEqual([]);
  });
  it('survives the form\'s initial [undefined] (minItems: 1) without throwing', () => {
    const v = { ...BARE, functional_requirements: [undefined] as unknown as string[] };
    expect(requirementRows(v)).toEqual(['']);
    expect(filledRequirements(v)).toEqual([]);
    expect(missingRequired(v)).toContain('何を作るか');
    expect(() => buildPreview(v, 'x')).not.toThrow();
    const errors = { __errors: [] as string[], addError(m: string) { this.__errors.push(m); } };
    expect(() => codingSpecValidation(v, errors as any)).not.toThrow();
  });
});

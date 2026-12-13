import {
  EXAMPLE,
  VIOLATION_CHOICES,
  buildPreview,
  missingRequired,
  progress,
  warnings,
} from './spec';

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
    expect(warnings(EXAMPLE)).toHaveLength(1);
    expect(warnings(EXAMPLE)[0]).toContain('null');
    expect(warnings({ ...EXAMPLE, invalid_input_handling: 'null は付与なし' })).toEqual([]);
  });

  it('warns about blanks first for an empty spec', () => {
    expect(warnings({})[0]).toContain('空欄');
  });

  it('puts optional fields into invariants only when filled', () => {
    expect(buildPreview(EXAMPLE, 'x')).toContain('invariants: []');
    const p = buildPreview(
      { ...EXAMPLE, invalid_input_handling: 'null は "付与なし": 記録する', amount_representation: 'BigDecimal 2 桁' },
      'x',
    );
    expect(p).toContain('invariants:\n  - "null は \\"付与なし\\": 記録する"\n  - "BigDecimal 2 桁"');
  });

  it('quotes values so that YAML special characters stay safe', () => {
    const p = buildPreview({ ...EXAMPLE, functional_requirement: 'a: b # c' }, 'x');
    expect(p).toContain('text: "a: b # c"');
  });

  it('uses the default feature name when none is given and keeps the violation choice', () => {
    expect(buildPreview(EXAMPLE, '')).toContain('feature: "first-feature"');
    expect(buildPreview(EXAMPLE, 'f')).toContain(`on_violation: ${JSON.stringify(VIOLATION_CHOICES[0])}`);
  });
});

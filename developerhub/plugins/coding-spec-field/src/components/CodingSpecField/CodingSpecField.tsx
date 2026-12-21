import { useState } from 'react';
import { FieldExtensionComponentProps } from '@backstage/plugin-scaffolder-react';
import { Button, TextField, Typography, makeStyles } from '@material-ui/core';
import {
  CodingSpec,
  EXAMPLE,
  REQUIRED,
  TextKey,
  VIOLATION_CHOICES,
  buildPreview,
  checks,
  filledRequirements,
  requirementRows,
  isNewTopic,
  sendTopicError,
  topicChoices,
  progress,
  checklist,
} from '../../spec';
import { useTopicEntities } from './useTopicEntities';

const useStyles = makeStyles(theme => ({
  root: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)',
    gap: theme.spacing(2),
    alignItems: 'start',
    [theme.breakpoints.down('sm')]: { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  card: {
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: 8,
    padding: theme.spacing(1.5, 2),
    marginBottom: theme.spacing(1.5),
    background: theme.palette.background.paper,
  },
  dashed: { borderStyle: 'dashed' },
  head: { display: 'flex', alignItems: 'center', gap: theme.spacing(1), marginBottom: theme.spacing(1) },
  num: {
    width: 22,
    height: 22,
    borderRadius: '50%',
    background: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
    fontSize: 12,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 'none',
  },
  numOptional: { background: theme.palette.action.selected, color: theme.palette.text.secondary },
  spacer: { flex: 1 },
  pair: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) 24px minmax(0, 1fr)',
    gap: theme.spacing(0.5),
    alignItems: 'stretch',
    [theme.breakpoints.down('xs')]: { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  triple: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) 16px minmax(0, 1fr) 16px minmax(0, 1fr)',
    gap: theme.spacing(0.5),
    alignItems: 'stretch',
    [theme.breakpoints.down('xs')]: { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  sub: {
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: 6,
    padding: theme.spacing(1),
    background: theme.palette.background.default,
  },
  arrow: { display: 'flex', alignItems: 'center', justifyContent: 'center', color: theme.palette.text.secondary },
  label: { fontSize: 12, fontWeight: 500, marginBottom: theme.spacing(0.5) },
  hint: { fontSize: 12, color: theme.palette.text.secondary },
  side: { position: 'sticky', top: theme.spacing(1) },
  bar: { height: 6, borderRadius: 3, background: theme.palette.action.selected, overflow: 'hidden', margin: theme.spacing(0.5, 0, 1) },
  barFill: { height: '100%', background: theme.palette.primary.main },
  chips: { display: 'flex', flexWrap: 'wrap', gap: theme.spacing(0.5) },
  chip: { fontSize: 12, padding: '2px 8px', borderRadius: 6, background: theme.palette.action.hover, color: theme.palette.text.secondary },
  chipOk: { background: theme.palette.success.main, color: theme.palette.success.contrastText },
  warn: {
    fontSize: 12,
    lineHeight: 1.5,
    padding: theme.spacing(0.75, 1),
    borderRadius: 6,
    marginTop: theme.spacing(0.75),
    background: theme.palette.warning.light,
    color: theme.palette.warning.contrastText,
  },
  checkOk: { fontSize: 12, lineHeight: 1.5, padding: theme.spacing(0.5, 1), color: theme.palette.success.dark },
  checkNg: {
    fontSize: 12,
    lineHeight: 1.5,
    padding: theme.spacing(0.5, 1),
    marginTop: theme.spacing(0.5),
    borderRadius: 6,
    background: theme.palette.warning.light,
    color: theme.palette.warning.contrastText,
  },
  pre: {
    margin: 0,
    fontFamily: 'monospace',
    fontSize: 11.5,
    lineHeight: 1.55,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
  },
  // RHDH のテーマや、MUI の複数行入力の既定 (padding: 0) に負けないよう、&& で、詳細度を上げる
  inputRoot: { '&&': { padding: 0 }, '& textarea': { padding: 0 }, fontSize: 12, lineHeight: 1.4 },
  input: { '&&': { padding: theme.spacing(0.75, 1) }, boxSizing: 'border-box' },
  select: { width: '100%', maxWidth: '100%', textOverflow: 'ellipsis', fontSize: 12, padding: theme.spacing(1, 1.5), background: theme.palette.background.paper, color: theme.palette.text.primary, border: `1px solid ${theme.palette.divider}`, borderRadius: 4 },
}));

const CUSTOM = '__custom__';

/** 選択肢の表示。説明は、最初の 1 文だけにして、途中で切る (長いと、リストが画面の外まで広がる)。 */
const OPTION_MAX = 56;
export function optionLabel(topic: string, description?: string): string {
  const first = (description ?? '').replace(/[#*`]/g, '').split(/[。\n]/)[0].trim();
  if (!first) return topic;
  const text = `${topic} — ${first}`;
  return text.length > OPTION_MAX ? `${text.slice(0, OPTION_MAX)}…` : text;
}

/** 仕様の入力欄。前提条件と事後条件、具体例を並べ、右側に、できあがる仕様のプレビューを出す。 */
export const CodingSpecFieldComponent = (
  props: FieldExtensionComponentProps<CodingSpec | undefined>,
) => {
  const { formData, onChange, formContext } = props;
  const c = useStyles();
  const v: CodingSpec = formData ?? {};
  const [touched, setTouched] = useState(false);
  const set = (key: TextKey) => (e: { target: { value: string } }) =>
    onChange({ ...v, [key]: e.target.value });

  const system = (formContext?.formData as { system_name?: string } | undefined)?.system_name;
  const topics = useTopicEntities();
  const choices = topicChoices(topics.entities, system);
  const ownChoices = choices.filter(x => !x.remote && !x.dataProduct);      // 送信先は、このクラスタのトピックだけ
  const rx = v.receive_topics ?? [];
  const sendErr = sendTopicError(v.send_topic);
  const reqRows = requirementRows(v);
  const setReq = (i: number, text: string) =>
    onChange({ ...v, functional_requirements: reqRows.map((t, j) => (j === i ? text : t)) });
  const removeReq = (i: number) =>
    onChange({ ...v, functional_requirements: reqRows.filter((_, j) => j !== i) });
  const feature =
    (formContext?.formData as { spec_name?: string } | undefined)?.spec_name ?? '';
  const { done, total } = progress(v);
  const isCustomViolation = !!v.on_violation && !VIOLATION_CHOICES.includes(v.on_violation);
  const [customMode, setCustomMode] = useState(isCustomViolation);

  const field = (key: TextKey, placeholder: string, rows = 3, extra?: object) => {
    const required = REQUIRED.some(r => r.key === key);
    const empty = required && touched && !(v[key] ?? '').trim();
    return (
      <TextField
        multiline
        minRows={rows}
        fullWidth
        variant="outlined"
        size="small"
        placeholder={placeholder}
        value={v[key] ?? ''}
        onChange={set(key)}
        onBlur={() => setTouched(true)}
        error={empty}
        helperText={empty ? '入力してください' : undefined}
        inputProps={{ 'aria-label': key }}
        InputProps={{ classes: { root: c.inputRoot, input: c.input } }}
        {...extra}
      />
    );
  };

  return (
    <div className={c.root}>
      <div>
        <div className={c.card}>
          <div className={c.head}>
            <span className={c.num}>1</span>
            <Typography variant="subtitle2">何を作りますか</Typography>
            <span className={c.spacer} />
            <Button size="small" variant="outlined" onClick={() => onChange({ ...v, ...EXAMPLE })}>
              記入例を入れる
            </Button>
            <Button size="small" onClick={() => { onChange({}); setTouched(false); setCustomMode(false); }}>
              クリア
            </Button>
          </div>
          {reqRows.map((t, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 8 }}>
              <span className={c.chip} style={{ marginTop: 4, flex: 'none' }}>FR-{i + 1}</span>
              <TextField
                multiline
                minRows={2}
                fullWidth
                variant="outlined"
                size="small"
                placeholder="1〜2 文で。誰が、いつ、何をするか"
                value={t}
                onChange={e => setReq(i, e.target.value)}
                onBlur={() => setTouched(true)}
                error={touched && i === 0 && !t.trim() && filledRequirements(v).length === 0}
                helperText={touched && i === 0 && !t.trim() && filledRequirements(v).length === 0 ? '入力してください' : undefined}
                InputProps={{ classes: { root: c.inputRoot, input: c.input } }}
                inputProps={{ 'aria-label': `functional_requirement_${i + 1}` }}
              />
              {reqRows.length > 1 && (
                <Button size="small" aria-label={`remove requirement ${i + 1}`} onClick={() => removeReq(i)}>
                  ✕
                </Button>
              )}
            </div>
          ))}
          <Button size="small" variant="outlined" onClick={() => onChange({ ...v, functional_requirements: [...reqRows, ''] })}>
            ＋ 要件を追加
          </Button>
        </div>

        <div className={c.card}>
          <div className={c.head}>
            <span className={c.num}>2</span>
            <Typography variant="subtitle2">条件</Typography>
            <span className={c.hint}>左の条件のとき処理し、右の状態にします</span>
          </div>
          <div className={c.pair}>
            <div className={c.sub}>
              <div className={c.label}>
                前提条件 <span className={c.hint}>処理を始めてよい状態</span>
              </div>
              {field('precondition', '例) 注文の合計が 100 ドル以上で、会員 ID がある', 4)}
              <div className={c.label} style={{ marginTop: 8 }}>満たさないときは</div>
              <select
                className={c.select}
                aria-label="on_violation"
                value={customMode ? CUSTOM : v.on_violation ?? VIOLATION_CHOICES[0]}
                onChange={e => {
                  if (e.target.value === CUSTOM) {
                    setCustomMode(true);
                    onChange({ ...v, on_violation: '' });
                  } else {
                    setCustomMode(false);
                    onChange({ ...v, on_violation: e.target.value });
                  }
                }}
              >
                {VIOLATION_CHOICES.map(x => (
                  <option key={x} value={x}>{x}</option>
                ))}
                <option value={CUSTOM}>その他 (自由に書く)</option>
              </select>
              {customMode && (
                <div style={{ marginTop: 6 }}>
                  <TextField fullWidth variant="outlined" size="small" placeholder="例) 保留にして、あとで再処理する"
                    InputProps={{ classes: { root: c.inputRoot, input: c.input } }}
                    value={v.on_violation ?? ''} onChange={set('on_violation')} />
                </div>
              )}
            </div>
            <div className={c.arrow} aria-hidden="true">→</div>
            <div className={c.sub}>
              <div className={c.label}>
                事後条件 <span className={c.hint}>処理後に必ず成り立つ状態</span>
              </div>
              {field('postcondition', '例) 付与したポイント (合計の 10%、切り捨て) が、会員に 1 回だけ加算されている', 8)}
            </div>
          </div>
        </div>

        <div className={c.card}>
          <div className={c.head}>
            <span className={c.num}>3</span>
            <Typography variant="subtitle2">Kafka トピック</Typography>
            <span className={c.hint}>受信は、登録済みから選び、送信は、選ぶか、入力します</span>
          </div>
          {topics.error && (
            <div className={c.warn}>カタログからトピックを取得できません。送信トピックは、入力だけできます。</div>
          )}
          <div className={c.pair}>
            <div className={c.sub}>
              <div className={c.label}>受信トピック <span className={c.hint}>登録済みから選びます (複数可)</span></div>
              <select
                className={c.select}
                aria-label="receive_topic_add"
                value=""
                onChange={e => e.target.value && onChange({ ...v, receive_topics: [...rx, e.target.value] })}
              >
                <option value="">{topics.loading ? '読み込み中…' : '受信トピックを選ぶ…'}</option>
                <optgroup label="このクラスタのトピック">
                  {ownChoices.filter(x => !rx.includes(x.topic)).map(x => (
                    <option key={x.topic} value={x.topic}>
                      {optionLabel(x.topic, x.description)}
                    </option>
                  ))}
                </optgroup>
                {choices.some(x => x.dataProduct && !rx.includes(x.topic)) && (
                  <optgroup label="データプロダクト">
                    {choices.filter(x => x.dataProduct && !rx.includes(x.topic)).map(x => (
                      <option key={x.topic} value={x.topic}>
                        {optionLabel(x.topic, x.description)}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="他のクラスタから複製されたトピック">
                  {choices.filter(x => x.remote && !rx.includes(x.topic)).map(x => (
                    <option key={x.topic} value={x.topic}>
                      {x.topic} — {x.site}サイトのトピック
                    </option>
                  ))}
                </optgroup>
              </select>
              <div className={c.chips} style={{ marginTop: 8 }}>
                {rx.length === 0 && <span className={c.hint}>未選択</span>}
                {rx.map(t => (
                  <span key={t} className={`${c.chip} ${c.chipOk}`}>
                    {t}{' '}
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label={`remove ${t}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => onChange({ ...v, receive_topics: rx.filter(x => x !== t) })}
                      onKeyDown={e => e.key === 'Enter' && onChange({ ...v, receive_topics: rx.filter(x => x !== t) })}
                    >
                      ✕
                    </span>
                  </span>
                ))}
              </div>
            </div>
            <div className={c.arrow} aria-hidden="true">→</div>
            <div className={c.sub}>
              <div className={c.label}>送信トピック <span className={c.hint}>選ぶか、新しい名前を入力します</span></div>
              <TextField
                fullWidth
                variant="outlined"
                size="small"
                placeholder="例) orders-up"
                value={v.send_topic ?? ''}
                onChange={e => onChange({ ...v, send_topic: e.target.value, send_topic_new: isNewTopic(e.target.value, ownChoices) })}
                error={!!sendErr}
                helperText={
                  sendErr ??
                  (v.send_topic && v.send_topic.trim()
                    ? isNewTopic(v.send_topic, ownChoices)
                      ? '新しいトピックとして作成します'
                      : '登録済みのトピックを使います'
                    : '空欄なら、送信はしません')
                }
                InputProps={{ classes: { root: c.inputRoot, input: c.input } }}
                inputProps={{ 'aria-label': 'send_topic', list: 'coding-spec-send-topics' }}
              />
              <datalist id="coding-spec-send-topics">
                {ownChoices.map(x => (
                  <option key={x.topic} value={x.topic}>{x.description ?? ''}</option>
                ))}
              </datalist>
            </div>
          </div>
        </div>

        <div className={c.card}>
          <div className={c.head}>
            <span className={c.num}>4</span>
            <Typography variant="subtitle2">具体例を 1 つ</Typography>
            <span className={c.hint}>そのままテストになります</span>
          </div>
          <div className={c.triple}>
            <div className={c.sub}>
              <div className={c.label}>最初の状態</div>
              {field('example_given', '例) 会員 M1 の注文 O1。明細 2 件 (60.00 と 60.00)', 4)}
            </div>
            <div className={c.arrow} aria-hidden="true">›</div>
            <div className={c.sub}>
              <div className={c.label}>起きること</div>
              {field('example_when', '例) 2 件目の完了を受信する', 4)}
            </div>
            <div className={c.arrow} aria-hidden="true">›</div>
            <div className={c.sub}>
              <div className={c.label}>その結果</div>
              {field('example_then', '例) 12 ポイントを付与し、結果を 1 件出力する', 4)}
            </div>
          </div>
        </div>

        <div className={`${c.card} ${c.dashed}`}>
          <div className={c.head}>
            <span className={`${c.num} ${c.numOptional}`}>5</span>
            <Typography variant="subtitle2">補足 (任意。書くと、実装が安定します)</Typography>
          </div>
          <div className={c.label}>null・欠損・不正な入力のときは</div>
          {field('invalid_input_handling', '例) null の注文合計は付与なし。必須項目が欠けたイベントは捨てて記録だけ残す', 2)}
          <div className={c.label} style={{ marginTop: 8 }}>金額・数量の表現</div>
          {field('amount_representation', '例) BigDecimal、小数 2 桁。比較は compareTo', 1)}
          <div className={c.label} style={{ marginTop: 8 }}>追加の指示</div>
          {field('agent_instruction', '例) 既存の Kafka コンシューマーの書き方に合わせる', 2)}
        </div>
      </div>

      <div className={c.side}>
        <div className={c.card}>
          <div className={c.head}><Typography variant="subtitle2">入力の確認</Typography></div>
          <div className={c.bar}><div className={c.barFill} style={{ width: `${Math.round((done / total) * 100)}%` }} /></div>
          <div className={c.chips}>
            {checks(v).map(r => (
              <span key={r.label} className={`${c.chip} ${r.ok ? c.chipOk : ''}`}>
                {r.ok ? '入力済み' : '未入力'} {r.label}
              </span>
            ))}
          </div>
          <div role="list" aria-label="実装前の確認項目" style={{ marginTop: 8 }}>
            {checklist(v).map(it => (
              <div
                key={it.label}
                role="listitem"
                className={it.ok ? c.checkOk : c.checkNg}
              >
                <span aria-hidden="true" style={{ marginRight: 6 }}>{it.ok ? '☑' : '☐'}</span>
                <b>{it.label}</b>
                {it.ok ? null : <div style={{ marginLeft: 20, fontWeight: 400 }}>{it.hint}</div>}
              </div>
            ))}
          </div>
        </div>
        <div className={c.card}>
          <div className={c.head}><Typography variant="subtitle2">できあがる仕様 (specs/*.yaml)</Typography></div>
          <pre className={c.pre}>{buildPreview(v, feature)}</pre>
        </div>
      </div>
    </div>
  );
};

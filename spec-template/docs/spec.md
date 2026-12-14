# ${{ values.target_service }} の仕様

${{ values.functional_requirements[0] }}

> このリポジトリは、Developer Hub のウィザードで入力された仕様 (`specs/${{ values.spec_name }}.yaml`) から作成されました。
> Coding Agent が、その仕様を満たすよう実装します。実装の詳細は、「開発」のページと、コードを参照してください。

## 機能要件

{% for t in values.functional_requirements %}
- **FR-${{ loop.index }}** ${{ t }}
{% endfor %}

## 前提条件と事後条件

**前提条件** (処理を始めてよい状態)

${{ values.precondition }}

**前提条件を満たさないとき**: ${{ values.on_violation }}

**事後条件** (処理後に必ず成り立つ状態)

${{ values.postcondition }}
{% if values.invalid_input_handling or values.amount_representation %}

## 入力と金額の扱い

{% if values.invalid_input_handling %}
- **契約外の入力 (null・欠損など)**: ${{ values.invalid_input_handling }}
{% endif %}
{% if values.amount_representation %}
- **金額・数量の表現**: ${{ values.amount_representation }}
{% endif %}
{% endif %}
{% if (values.receive_topics and values.receive_topics | length) or values.send_topic %}

## Kafka トピック

{% if values.receive_topics and values.receive_topics | length %}
**受信**

{% for t in values.receive_topics %}
- `${{ t }}`
{% endfor %}
{% endif %}
{% if values.send_topic %}

**送信**

- `${{ values.send_topic }}`{% if values.send_topic_new %} (このウィザードが新規に作るトピック){% endif %}

{% endif %}
{% endif %}

## 具体例

- **最初の状態**: ${{ values.example_given }}
- **起きること**: ${{ values.example_when }}
- **その結果**: ${{ values.example_then }}

## 仕様ファイル

- [`specs/${{ values.spec_name }}.yaml`](${{ values.repo_url }}/blob/main/specs/${{ values.spec_name }}.yaml)

開発の手順は、[開発](index.md) のページを参照してください。

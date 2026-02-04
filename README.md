# mobsidian

Obsidian Vault にアクセスするための MCP (Model Context Protocol) サーバー

Claude Code や GitHub Copilot などの AI ツールから、Obsidian のノートをナレッジベースとして活用できます。

## 特徴

- **Obsidian 不要**: ファイルシステム直接アクセス方式のため、Obsidian が起動していなくても動作
- **シンプル**: 必要十分な12のツールを提供
- **高速**: インデックス不要、毎回スキャン方式

## インストール

### 1. リポジトリをクローン

```bash
git clone https://github.com/your-username/mobsidian.git
cd mobsidian
```

### 2. 依存関係をインストール

```bash
npm install
```

### 3. ビルド

```bash
npm run build
```

### 4. グローバルにリンク

```bash
npm link
```

これで `mobsidian` コマンドがグローバルに使用可能になります。

## 設定

### Claude Code での設定

`~/.claude/claude_code_mcp_settings.json` に以下を追加:

```json
{
  "mcpServers": {
    "mobsidian": {
      "command": "mobsidian",
      "env": {
        "VAULT_PATH": "/path/to/your/vault"
      }
    }
  }
}
```

### VS Code (GitHub Copilot) での設定

`.vscode/mcp.json` に以下を追加:

```json
{
  "servers": {
    "mobsidian": {
      "command": "mobsidian",
      "env": {
        "VAULT_PATH": "/path/to/your/vault"
      }
    }
  }
}
```

### 環境変数

| 変数 | 必須 | 説明 |
|------|------|------|
| `VAULT_PATH` | Yes | Obsidian Vault のパス |

## 利用可能なツール

| ツール | 説明 |
|--------|------|
| `search` | キーワード・タグ・フォルダ・frontmatterでノート検索 |
| `read_note` | ノート名またはパスで読み取り |
| `create_note` | 新しいノートを作成 |
| `update_note` | 既存のノートを更新 |
| `delete_note` | ノートを削除 |
| `move_note` | ノートの移動・リネーム |
| `get_links` | ノート内のリンク一覧を取得 |
| `get_backlinks` | 特定ノートへのバックリンクを取得 |
| `list_tags` | Vault内のタグ一覧 |
| `list_folders` | フォルダ構造を表示 |
| `get_note_info` | ノートのメタデータのみ取得 |
| `search_by_date` | 作成日・更新日で検索 |

## 使用例

Claude Code での使用例:

```
> Vaultのフォルダ構造を教えて
> "プロジェクト"タグがついたノートを検索して
> 新しいノートを作成して、タイトルは「会議メモ」
> 「設計書」というノートの内容を読んで
```

## 対応フォーマット

### Frontmatter (YAML)

```markdown
---
tags: [database, schema]
type: reference
created: 2024-01-01
---

# ノートタイトル

本文...
```

### リンク

- 内部リンク: `[[ノート名]]` または `[[ノート名|表示名]]`
- インラインタグ: `#tag`

## 開発

```bash
# 開発モード（ウォッチ）
npm run dev

# ビルド
npm run build

# Lint
npm run lint

# 型チェック
npm run typecheck
```

## 技術スタック

- TypeScript
- Node.js (>=18.0.0)
- MCP SDK (@modelcontextprotocol/sdk)

## ライセンス

MIT

# AGENTS.md

## 概要
複数端末（Androidスマホ/タブレット、iOS、PCブラウザ）でストップウォッチと複数タイマーをリアルタイム同期する Vite + React + TypeScript の PWA。

## 設計方針・制約
- **認証・ユーザー管理なし**: URLクエリ `?room=<uuid>` の Capability URL 方式を使う。
- **絶対時刻ベースで同期**: 毎秒のカウントを通信せず、`startedAt` / `endAt` / `accumulatedMs` / `remainingMs` / `status` だけを同期し、描画はローカルで計算する。
- **同期層の分離**: 同期実装は `src/hooks/useRoomSync.ts` に閉じ込め、後から Firestore や WebSocket へ差し替えられる構造を保つ。
- **PWA / 省電力**: 計測中のみ `Screen Wake Lock API` を要求する。不要な重厚ライブラリ（ルーター等）は追加しない。

## 現在の開発フェーズ
- ローカル検証として `BroadcastChannel` + `localStorage` で同一PC・2窓同期を確認している段階。
- 確認コマンド: `npx tsc --noEmit`, `npm run build`

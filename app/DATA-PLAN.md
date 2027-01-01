# Data Plan

## Context provenance
- `緊急復旧です。誤って削除されたスペース「スペース・パッケージャー」（旧 slug: supesu-patukeziya）を、残っている最新スナップショットのソースから方法A（再生成なし再展開：ソースをそのまま取り込み、書き換えるのは名前・スラッグ・登録情報などの最小限に留める）で再構築してください。` (verbatim build request)
- `データベースは新規になるため、実行履歴と保存済みスペース一覧は空の状態で構いません（データの復元は求めません）。` (verbatim build request)
- `ビルダー（あなた自身を含む過去のビルド担当エージェント）のセッションログが ~/agents/agent-*/sessions/*.jsonl に残っており…各ソースファイルについて、最も新しい完全な内容をログ中の読み取り結果・書き込み引数から復元し、それをそのまま使ってスペースを再構築してください。要約や再実装ではなく、ログに残る実物テキストの復元が目的です。` (verbatim user reply — スナップショット消失後の進め方の確定指示)
- `ログから復元できないファイルや箇所があった場合は、勝手に補わず、その旨を報告してください。` (verbatim user reply)
- `パッケージ化で作る ZIP のファイル名は「実行日時（日本時間、YYYYMMDD-HHMM、秒なし）＋スペースの日本語名（表示名そのまま）＋.zip」とし、同名が既に存在する場合は上書きせず拡張子の直前に連番（-2、-3…）を付ける。従来の「スラッグ＋版数」は廃止。保存先は ~/workspace/your_files/space-packages/ のまま、manifest.json 等のパッケージ内部は変更しない。` (2026-12-12 ユーザー決定、編集タスク brief)
- `完了したパッケージ化の実行履歴に出る案内文を「ZIP ファイルは保存されています。必要なときはチャットでお渡しします。」に変更する（.zip はライブラリの「ファイル」一覧に拡張子フィルタで表示されないため。2026-12-12に実機で検証済み）。Export タスク指示文のライブラリ表示に関する記述も実態に合わせる。` (2026-12-12 ユーザー決定、編集タスク brief)
- 照合ポイント（v14 仕様）: 読みがな順サーバー側ソート／パッケージ化説明文2文／インストール説明文1段落／静的スペースの条件付き自動置換と結果メッセージ「環境固有のパス参照が見つかったので、パッケージ側のコピーだけを置換して続行しました。」／停止時は見出しなし＋短い理由＋相談文コピー／完了メッセージ1文のみ／内部呼称の言い換え表示／完了履歴に「ライブラリに保存されています。ライブラリから開く／ダウンロードできます。」(verbatim user reply)
- `パッケージ化が完了した実行の履歴に、「ダウンロード依頼文をコピー」ボタンを追加する。既存の「相談文をコピー」と同じ作法・同じ見た目で揃え、依頼文は自己完結で、スペース・パッケージャーで作成したパッケージであること、対象スペース名とスラッグ、ZIP のファイル名、保存先パス、「このチャットに添付してください」という依頼を含む。コピーできない環境では依頼文を画面表示して手動コピー可能にする。ボタンは ZIP が作られた完了済みパッケージ化の実行にだけ表示する。` (2026-12-12 ユーザー承認、編集タスク brief)
- `UI に言語切り替え（JP デフォルト／EN）を追加する。選択は meta（ui_lang）に保存し、固定文言はすべて両言語化する（JP はユーザー確定文言をそのまま、EN はその翻訳）。裏のタスクの報告文も開始時点の選択言語で書かせ、実行レコードに使用言語（runs.lang）を保存する。相談文・ダウンロード依頼文は画面側で現在の選択言語で生成する。既存の日本語履歴は翻訳せずそのまま表示する。固有データ（スペース名・スラッグ・ファイル名）は翻訳しない。` (2026-12-12 ユーザー決定、編集タスク brief)
- `英語は単語単位の直訳ではなく、日本語と同じ意味が伝わる自然な英語の文章構成で書く。文の順序や区切りは英語の読みやすさに合わせて組み替えてよいが、意味・条件・手順は変えない。ユーザー確定済みの日本語文言は一切変更しない。` (2026-12-12 ユーザー補足指示、編集タスク brief)
- `実行履歴の画面表示件数を、最新の50件から最新の10件に減らす。変更するのは表示（取得）の上限だけ。履歴データの保持は従来どおり制限なしで、削除や間引きはしない。` (2026-12-12 ユーザー決定、編集タスク brief)
- `実行履歴の画面表示件数を、最新の10件から最新の5件に減らす。変更するのは表示（取得）の上限だけ。履歴データの保持は従来どおり制限なしで、削除や間引きはしない。` (2026-12-12 ユーザー決定、編集タスク brief)
- `タイムゾーン仕様を配布想定に合わせる: (1) ZIP ファイル名の実行日時は Asia/Tokyo 固定をやめ、その利用者のタイムゾーン（USER.md の Timezone 欄、または ~/workspace/user/timezones.yaml の home_tz を参照）での時刻とする。(2) manifest.json に exportedAt（利用者のタイムゾーンでの日付、YYYY-MM-DD）と exportedAtTimezone（IANA 名）を明記する。(3) 相談文（JP/EN）の実行日時の行に、表示端末のタイムゾーン名（Intl.DateTimeFormat().resolvedOptions().timeZone）を併記する。画面上の履歴表示は端末ローカル時刻のまま変更しない。` (2026-12-12 ユーザー決定、編集タスク brief)
- `英語訳に GPT 二次レビューの推奨案を適用する。日本語（正文）は一切変更せず、変更は英語側のみ。共通用語（Discussion prompt / Discuss in chat / Findings / Reported details / Completed）とパッケージャー固有用語（Space list retrieval / Fetch space list / Stopped (report available) / Hash verification / Scheduled job check / Start empty (exclude data) / Automatic replacements / ダウンロード案内文 / 停止時相談文の冒頭文 / See "Findings" for details. / includesData の言い換えは the option to exclude/include data）を統一する。保存済み履歴レコードは書き換えず、表示時に組み立てる文だけが対象。` (2026-12-12 ユーザー承認、編集タスク brief。根拠: ~/workspace/user/files/english-translation-review-gpt-20261212.md 第3・4・7節)
- `画面表示のタイムゾーンを「Muse が保持するその利用者のタイムゾーン」基準に統一する。方式はタスクが取得してスペースに保存する形: 一覧取得・パッケージ化・インストールの各タスクが実行時に USER.md の Timezone 欄または ~/workspace/user/timezones.yaml の home_tz から保持タイムゾーン（IANA 名）を読み、保存アクション（saveSpaceList / saveExportResult / saveInstallResult）の任意フィールド timezone として渡し、サーバーが meta（user_timezone）に保存する。getState が timezone を返し（未保存なら null）、画面の全時刻表示（履歴の開始・終了、最終取得、実行中の開始、タスク失敗の検出）と相談文の実行日時は、保存値があればそのゾーンで、無ければ端末ローカルにフォールバックして表示する。相談文に併記するタイムゾーン名は実際に使ったゾーン。サーバー内部の保存・計算と ZIP 名・manifest の exportedAt 系は変更しない。既存の履歴レコードは書き換えない。` (2026-12-12 ユーザー決定、編集タスク brief)
- `書き出しタスクの INSTALL.md 要件に、スペース作成ツール（artifact.create_web_fullstack / artifact.create_web_static）の必須引数（name、icon_subject、verbatim_request、capabilities（public_web_read と connectors））をすべて渡すことを書く旨、verbatim_request に含める内容（展開した app/ フォルダの絶対パス、ソースをそのまま使うこと、再実装・再生成しないこと、変更してよい範囲、読めない場合は再実装せず制約を報告すること、データが含まれない場合は空のデータベースで初期化すること）、引数が不足すると作成が開始できないため不足したまま呼び出さないことを明記するよう文言を追加する（インストールタスク側で発生した障害の横展開対応）。その他の手順・文言・動作は変更しない。` (2026-12-14 ユーザー指示、編集タスク brief)
- `スペース総点検パイロットの指摘のうち前提が実物で確認できた項目のみ実施: 履歴の言語注記追加／「検知」→「検出」統一（保存済み履歴データは書き換えない）／長いスペース名・対象名の truncate 廃止／言語トグルに現在言語名を含める／実行中バナーに経過時間表示／ZIP 方式のみインストール前にパッケージ内容要約（ファイル数・展開後合計サイズ・manifest のスペース名/スラッグ・データ有無）を読み取り専用アクションで表示／パッケージ化の所要時間目安の注記／英語 exportDesc2・replacementsNote・installDesc の修正／英語の discussion prompt→consultation message 置換。パッケージ化・インストールの動作と保存済みデータには触れない。` (2026-12-15 ユーザー指示、編集タスク brief)
- `Space Packager が manifest.json を読む形式を、スペース作成仕様書第4版の5.1が定める形式（space.*）へ合わせる修正です。…修正内容（読み取り側の統一）: 1. getUploadInfo の manifest 解析は名前 space.name→space.default_name、スラッグ space.slug→space.default_slug、データ有無は app/app.db の有無で判定。2. インストールタスク指示文の manifest の読み方（前提照合・名前・スラッグ・データ有無）も同じに合わせる。3. 後方互換として新形式で値が取れない場合に限り旧キー（sourceSpace.* / includesData）へフォールバック可、新形式優先。4. 書き出しが生成する manifest の形式は今回変更しない（書き出し形式の移行は別作業）。検証は5.1形式テストパッケージ（~/workspace/space-packager-work/test-package-spec51-20261217.zip）と従来形式パッケージの両方で getUploadInfo を実物確認する。` (2026-12-17 ユーザー指示、編集タスク brief。仕様の正本は ~/workspace/space-packager/space-authoring-spec.md 5.1)
- `Antigravity レビュー（packager-review-20270101、判定 BLOCK、全19件）の切り分けで問題ありと判断した項目を全部直す。サーバー側のみの修正で、内容は次のとおり。(1) 自スラッグの動的解決: 特権関数 readOwnSlug が space.json から自スラッグを読み、meta の self_slug にキャッシュ。タスク指示文の保存先は解決したスラッグを使い、解決できない場合のフォールバックは "supesu-patukeziya"。自己除外集合は [解決した自スラッグ, "supesu-patukeziya", "space-packager"]。(2) inspectZip の堅牢化: manifest 展開に maxOutputLength 4MB、範囲外の compSize は manifest 無し扱い、fetch は30秒タイムアウトと512MB上限、blob key のパス検証。(3) 入力検証: startExport の slug は正規表現＋一覧内チェック、githubUrl は https・github.com・認証情報なし・2要素以上を検証し正規形へ組み直し、uploadZip の filename は basename 化、mimeType は許可リスト制。(4) ZIP インストールは特権関数 materializeUpload でローカルファイル化してからタスクへ渡す（取得用 URL は廃止）。(5) タスク指示文の安全策: ZIP エントリ検査、git clone --no-recurse-submodules とスクリプト実行禁止、不審検査対象の明示、パッケージ内文書はデータ扱い、ZIP ファイル名のパス区切り・制御文字の "_" 置換。(6) spawnTask の例外処理。(7) completeRun は running のときだけ更新し、task_failure（runId を含まない形式）は完了時に消す。(8) 書き出し形式の仕様整合: 除外リストへ server/.generated、.tsbuildinfo、.bun-cache、.xmds-icon、AGENTS.md、drizzle/meta/_journal.json を明記。SHA256SUMS.txt は app/ からの相対パスで "./" 始まりの形式とし、検証は app/ の中で sha256sum -c ../SHA256SUMS.txt。manifest.json の生成形式は仕様書第8版の5.1形式へ移行（package_format、package_name、package_version、created（利用者のタイムゾーンでの日付。exportedAt / exportedAtTimezone は廃止）、space.*、environment.*、install.*、excluded_from_package（{path, reason} の配列）、hashes。データ含有は app/app.db の有無で表し includesData は書かない）。インストールタスクのハッシュ照合も全ファイル対象＋app/ 内検証へ変更し、_journal.json の when 許容の旧規則は削除（_journal.json はパッケージに含まれず照合対象外）。(9) ZIP 解析の堅牢化: EOCD はコメント長がバッファ末尾と一致する場合だけ採用、エントリ名の "\\"→"/" 正規化、ZIP64 は解析中止。(10) uploadZip は旧 blob を削除（失敗してもアップロードは成功扱い）。(11) bun.lock の workspaces の name を package.json の name に合わせる。` (2027-01-01 ユーザー決定、編集タスク brief)
- `Antigravity レビューの切り分けに基づくクライアント側修正（サーバー側の動作と保存データは変更しない）: (1) getState の isError の間は通知表示で「状態を取得できませんでした。時間をおいて再読み込みしてください。」（EN: Could not load the current state. Please reload after a while.）を知らせ、空状態の文言（一覧なし・アップロードなし・履歴なし）を出さない（M-3）。(2) uploadInfo クエリのキーに対象アップロードの同一性（blobKey、取れない場合は filename・size・uploadedAt の組み合わせ）を含め、アップロード完了時にも invalidate する（M-6 のクライアント側。なお現行の getState は latestUpload に filename と size のみを返すため、blobKey / uploadedAt は応答に含まれれば使う防御的な読み取り）。(3) client/index.html の lang を ja に変更（L-1）。(4) 新規スペース表示の括弧とスペースを英語表示時は半角にし、setLanguage の保存失敗時に「言語設定を保存できませんでした。」（EN: Could not save the language setting.）を通知する（L-3 のクライアント分）。` (2027-01-01 ユーザー指示、編集タスク brief)
- `第3回レビュー（packager-review3-20270101、判定 PASS）の Low 所見のうちサーバー側2件を修正する: (N3-2) privileged.ts の summarizeZip で、無圧縮（method === 0）manifest の4MB上限検査に宣言サイズ（rawSize）だけでなく実際に切り出したデータのバイト数（data.byteLength）も確認し、どちらかが上限を超えれば manifest 無しとして扱う。(N3-3) cleanupMaterialized の呼び出し漏れ: startInstall でインストールタスクの起動に失敗した場合と、getState のウォッチドッグで対象の runs 行を lost として確定した場合にも、対象がインストール実行の場合に best-effort で呼ぶ（失敗しても各経路の処理は成功扱い）。画面文言は追加しない。保存データは変更しない。` (2027-01-01 ユーザー指示、編集タスク brief)
- `Antigravity レビュー（packager-review2-20270101）の残件をすべて修正する。対象は server/src/actions.ts、server/src/privileged.ts、client/src/App.tsx、bun.lock。内容: (1) 導入後ハッシュ照合の指示を導入後フォルダ実構造に合わせる書き直し（icon.webp 除外、platformVersion 自動更新を許容差分に追加。書き出し側 INSTALL.md 要件も同じ扱い）(2) resolveSelfSlug は正規スラッグ取得時のみ self_slug を保存し、フォールバックは保存しない (3) readBlobBytes の key 検査をパス要素単位の「..」判定へ変更 (4) uploadZip の filename から制御文字を除去し "." / ".." / 空はエラー、startInstall の githubUrl は owner/repo が /^[A-Za-z0-9._-]+$/ の場合のみ受理、クライアント側 GitHub URL 検証に https: 確認を追加 (5) 書き出し側 INSTALL.md 要件の verbatim_request 筆頭に {{EXTRACTED_APP_PATH}} を明記 (6) getState ウォッチドッグに BUSY_TTL_MS 経過時の lost 確定分岐を追加（status が例外を投げ続けても確定）(7) bun.lock の workspaces の name を "hatch-ts-space-supesu-patukeziya" へ変更 (8) created 欄の旧文言削除、仕様書参照を第4版から第8版へ、uploadZip の説明を現行方式へ (9) 特権関数 cleanupMaterialized を追加し saveInstallResult 完了時に best-effort で呼ぶ (10) 無圧縮 manifest の宣言サイズ 4MB 上限、インストールタスクの展開前検査に展開後合計 2GB 超の停止句を追加。保存データは変更しない。` (2027-01-01 ユーザー指示、編集タスク brief)
- `インストールの分担変更: スペースのアクションから起動したバックグラウンドタスクがスペース作成ツール（artifact.create_web_fullstack / artifact.create_web_static）を呼ぶと、作成ツールが親の会話情報を解決できず、ビルド開始前に拒否されることが実地で確認された（2027-01-01、他アカウントでの GitHub インストール実行。取り込み前ハッシュ照合は32件全件一致し、パッケージ側の問題ではなかった）。作成ツールは親の会話を必要とするため、作成はチャットに属するエージェントからしか行えない。よって分担を変更する: インストールタスクの担当は取得・展開・manifest 確認・不審ソース走査・SHA256SUMS.txt の取り込み前照合・定期ジョブ宣言の確認までとし、作成ツールは呼ばない。全て通ったら status "ready"（作成待ち）で保存し、detail に作成に必要な情報（extractedAppPath、newName、newSlug、kind、includesData、cronJobs、hashResult）を含める。画面は ready の実行に「作成待ち」ラベルと説明を表示し、「作成依頼文をコピー」ボタンでチャット側の Muse へ作成を引き継ぐ（依頼文には対象名・スラッグ・app/ フォルダの絶対パス・種別・データ有無・定期ジョブ宣言の有無を含め、ソースのそのまま取り込み、変更範囲の限定、icon.webp の照合除外、作成後の SHA256SUMS.txt 照合、定期ジョブは再登録せず報告、を指示する）。不審検出・照合不一致は従来どおり stopped / failed。runs.status は DB 上プレーンな TEXT のため "ready" の追加にマイグレーションは不要（schema.ts の型列挙のみ拡張）。` (2027-01-01 ユーザー決定、編集タスク brief)

## Tested sources
### ビルダーセッションログ群（~/agents/agent-*/sessions/*.jsonl）— 復元の一次資料
**Used by**: 全ソースファイルの復元（リプレイ方式）
**Test command**: `grep -rl 'supesu-patukeziya' ~/agents/agent-*/sessions/*.jsonl`（該当セッション多数）／ JSONL 構造プローブ（/tmp/probe2.py, /tmp/probe3.py で function_call / function_call_output を走査）
**Sample output**:
- ログ形式は1行1レコードの JSONL。`item.type=function_call` に name と arguments（JSON文字列、path・content・old_text・new_text を含む）、`item.type=function_call_output` に読み取り結果の全文が残ることを実測。
- 最終ビルド担当セッション `agent-df21ab61-4bcc-42b2-bd8b-6797a4a2668f`（2026-12-12T03:08開始、317,505 bytes、160行）: `read server/src/actions.ts` の出力に actions.ts 全文が含まれ、その後に edit 23件（actions.ts）・edit 10件（App.tsx）・edit 2件（schema.ts）が時系列で並ぶ。`grep -c 'ライブラリに保存されています'` = 7（v14 最終到達点の文言を含むことを確認）。
- セッション `agent-1408c11a-33c1-468d-8e5f-66f47755cb1b`（2026-12-11T11:38開始）: write で `client/src/App.tsx`、`server/src/actions.ts`、`server/src/schema.ts`、`drizzle/0002_packager_runs_and_meta.sql` の全文書き込み引数を確認。
- `client/src/api.ts` への言及は 62bb3e51（12-10）・d3ae8164（12-11）等のセッションにあり、初回作成セッション側に全文がある見込み。
**Processing**: 全セッションを session_header の created_at → seq の順に並べ、ファイルごとに状態を再生する。write 引数 = 全文として状態を置換、read 出力 = その時点の全文として状態を更新（不整合チェックにも使う）、edit 引数 = old_text→new_text の厳密置換（old_text が現在の状態にちょうど1回現れる場合のみ適用し、外れたら復元失敗として記録）。最終状態が v14。復元した各ファイルは照合ポイントの文字列で検証する。

### スナップショット v14 ツリー（当初指定の取り込み元）— 消失を確認済み
**Used by**: （使えない）
**Test command**: `ls ~/workspace/space-versions/supesu-patukeziya/v14/tree/` / `find /home/hatch -name '0002_packager_runs_and_meta.sql'`（前回ビルド時の実測、DATA-PLAN-DRAFT.md に記録）
**Sample output**: パス自体が存在せず、全検索でもヒットなし。space-versions には他スペースの版のみ残存。
**Processing**: 取り込み不可。ユーザーの回答によりセッションログ復元へ切り替え（上記）。

### 過去の検査記録（space-inspections）
**Used by**: ファイル構成（19ファイル）の裏付けのみ
**Test command**: `grep -rl 'packager_runs' /home/hatch/workspace`（前回実測）
**Sample output**: inspection.json に client/src/App.tsx、server/src/actions.ts、drizzle/0001_initial.sql、drizzle/0002_packager_runs_and_meta.sql 等のファイル名一覧と fingerprint（中身は無し）。
**Processing**: 復元対象ファイルの棚卸しチェックに使う。

### アップロード ZIP の manifest.json（インストール前の内容要約）
**Used by**: アクション getUploadInfo（読み取り専用）。保存済みアップロード ZIP を特権関数 inspectZip が開き、中央ディレクトリからファイル数・展開後合計サイズを、manifest.json からスペース名・スラッグを返し、データ有無は ZIP 内の app/app.db の有無で判定する
**Test command**: 実パッケージ2件の manifest.json を展開して確認（~/workspace/space-packager-work/export-5/manifest.json と ~/workspace/your_files/space-packages/20261214-0101-News Reader.zip 内の manifest.json）。2026-12-17 に 5.1 形式テストパッケージ（~/workspace/space-packager-work/test-package-spec51-20261217.zip）の manifest.json と ZIP 一覧を展開して確認
**Sample output**: 旧来の実パッケージは `sourceSpace: { name, slug, description }` と `includesData: false` を持つ。5.1 形式テストパッケージは `space: { name: "価格調査", slug: "jia-ge-diao-cha-supesu", … }` を持ち、includesData キーは無く、app/app.db も含まない
**Processing**: 読み取りは仕様書第4版 5.1 の形式を正とする（名前 space.name→space.default_name、スラッグ space.slug→space.default_slug、データ有無は app/app.db の有無）。新形式で値が取れない場合に限り旧キー（sourceSpace.name / sourceSpace.slug / includesData）へフォールバックする（既存パッケージの要約が従来どおり読めるための後方互換）。読めない場合は available: false を返し、画面は従来どおりファイル名とサイズのみ表示する。書き出し（パッケージ化）が生成する manifest の形式は、2027-01-01 の編集で仕様書第8版の 5.1 形式へ移行済み（上記の決定記録を参照。SHA256SUMS.txt も "./" 始まり＋app/ 内検証の形式へ移行済み）

## Long-term data behavior
- **Refresh policy**: なし（復旧作業のみ。定期リフレッシュは追加しない）
- **Growth**: DB は新規開始（実行履歴・保存済みスペース一覧は空）。以後は従来どおり実行ごとに履歴が増える
- **Ordering**: 対象スペース一覧は復元されるサーバー側ソート（読みがな順：記号→数字（数値順）→アルファベット・かな・漢字の読みの五十音順）のまま
- **Time semantics**: 該当なし

## Rejected approaches
- **Tried**: 指定パス（space-versions v14 ツリー）からのそのまま取り込み
  **Why rejected**: スナップショット自体が消失し実在しない（前回ビルドで実測し、ユーザーが材料探索のうえセッションログ復元を指示）。
- **Tried**: 要件メモからの同等機能の再実装
  **Why rejected**: ユーザーが明示的に「要約や再実装ではなく、ログに残る実物テキストの復元」を指示。ログに実物が残っている以上、再実装は選ばない。
- **Tried**: export-5（ニュースリーダー側パッケージ）の流用
  **Why rejected**: 別スペースのソースであり、パッケージャーの機能を含まない。

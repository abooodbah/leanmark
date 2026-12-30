(function () {
  "use strict";

  // BEGIN interface strings
  // The interface in English, Simplified Chinese, Japanese and Russian. English is the
  // fallback for any key another table lacks. reader.html starts in English
  // and marks each string with data-i18n (text) or data-i18n-<attribute>. Keys stay
  // ASCII; {name} placeholders are filled by text(). tests/Test-Localization.mjs
  // runs this block on its own, so it uses nothing from the page.
  var interfaceStrings = (function () {
    var tables = {
      en: {
        "app.currentDocument": "Current document",
        "app.tagline": "Lightweight Markdown reader",
        "app.couldNotOpen": "Could not open this document",
        "toolbar.label": "Reader controls",
        "find.label": "Find in document",
        "find.placeholder": "Find",
        "find.pressEnter": "Enter",
        "copy.button": "Copy",
        "copy.copied": "Copied",
        "copy.documentTitle": "Copy the whole document (Ctrl+Shift+C)",
        "copy.documentKeys": "Copy the whole document ({keys})",
        "copy.documentMarkdownKeys": "Copy the whole document as Markdown ({keys})",
        "copy.section": "Copy this section",
        "copy.sectionMarkdown": "Copy this section as Markdown",
        "copy.sectionLabel": "Copy section: {text}",
        "copy.documentAsMarkdown": "Document copied as Markdown.",
        "copy.sectionAsMarkdown": "Section copied as Markdown.",
        "copy.documentAsText": "Document copied as text.",
        "copy.sectionAsText": "Section copied as text.",
        "code.copy": "Copy code",
        "code.copied": "Code copied.",
        "copy.failed": "LeanMark could not copy to the clipboard.",
        "settings.buttonLabel": "Settings and keyboard shortcuts",
        "settings.buttonTitle": "Settings and shortcuts (Ctrl+/)",
        "settings.buttonKeys": "Settings and shortcuts ({keys})",
        "settings.title": "Settings",
        "settings.close": "Close settings",
        "settings.theme": "Theme",
        "settings.textWidth": "Text width",
        "settings.language": "Language",
        "settings.shortcuts": "Keyboard shortcuts",
        "settings.updates": "Updates",
        "settings.updateCheck": "Check for a new version once a day",
        "settings.updateNote": "LeanMark asks GitHub (api.github.com) for the number of its latest release. GitHub sees your IP address. Off unless you turn it on.",
        "places.label": "Reading positions",
        "places.note": "LeanMark remembers where you stopped in each document, on this device only. It keeps no text from the documents.",
        "places.clear": "Forget all reading positions",
        "places.cleared": "LeanMark forgot all reading positions.",
        "settings.version": "LeanMark {version}",
        "update.label": "New version",
        "update.available": "Version {version} is available.",
        "update.open": "Open the release page",
        "update.commandLabel": "To update, run:",
        "update.commandNote": "The package manager may not have the new version yet.",
        "update.dismiss": "Dismiss",
        "language.system": "System",
        "theme.system": "System",
        "theme.light": "Light",
        "theme.dark": "Dark",
        "theme.dim": "Dim",
        "theme.dusk": "Dusk",
        "theme.systemShown": "System ({theme})",
        "theme.buttonLabel": "Theme: {theme}. Activate to change theme.",
        "theme.buttonTitle": "Theme: {theme} ({keys})",
        "width.narrow": "Narrow",
        "width.wide": "Wide",
        "width.full": "Full",
        "width.fullWindow": "Full window",
        "width.indicator": "Text width: {width}",
        "open.button": "Open",
        "open.markdownFile": "Open a Markdown file",
        "tabs.label": "Open documents",
        "tabs.close": "Close (Ctrl+W)",
        "tabs.closeName": "Close {name}",
        "progress.label": "Reading progress",
        "outline.label": "Document outline",
        "outline.title": "On this page",
        "state.emptyTitle": "Read Markdown without opening an editor.",
        "state.emptyMessage": "Open a local Markdown file to begin. Diagrams render privately on this computer.",
        "state.emptyMessageShort": "Open a local Markdown file to begin.",
        "state.errorTitle": "This document could not be opened.",
        "state.errorMessage": "Check the file and try again.",
        "doc.untitled": "Untitled",
        "doc.watching": "{size} · Watching for changes",
        "image.alt": "Image",
        "image.unavailable": "Image unavailable — {alt}",
        "image.remoteBlocked": "Remote image blocked — {alt}",
        "image.invalidPath": "Image path is invalid — {alt}",
        "figure.expand": "Expand",
        "figure.expandImage": "Expand image",
        "figure.expandDiagram": "Expand diagram",
        "table.scrollable": "Scrollable table",
        "diagram.label": "Mermaid diagram",
        "diagram.limitTitle": "Diagram limit reached",
        "diagram.limitDetail": "LeanMark renders at most 50 diagrams in one document.",
        "diagram.tooLargeTitle": "Diagram is too large",
        "diagram.tooLargeDetail": "The Mermaid source exceeds LeanMark's 100 KB diagram limit.",
        "diagram.failedTitle": "Diagram could not be rendered",
        "diagram.failedDetail": "Check the Mermaid syntax in this fenced code block.",
        "diagram.unavailableTitle": "Diagrams are unavailable",
        "diagram.unavailableDetail": "LeanMark could not load its local Mermaid renderer.",
        "viewer.diagram": "Diagram",
        "viewer.zoomOutTitle": "Zoom out (−)",
        "viewer.zoomInTitle": "Zoom in (+)",
        "viewer.fit": "Fit",
        "viewer.fitTitle": "Fit to window (0)",
        "viewer.actualTitle": "Actual size (1)",
        "viewer.stageLabel": "Use the arrow keys to pan, plus and minus to zoom, and Escape to close.",
        "viewer.fitted": "Fit to window",
        "viewer.actual": "Actual size",
        "zoom.label": "Zoom",
        "zoom.in": "Zoom in",
        "zoom.out": "Zoom out",
        "zoom.reset": "Reset",
        "zoom.level": "Zoom {level}",
        "close.label": "Close",
        "close.escTitle": "Close (Esc)",
        "group.reader": "Reader",
        "group.settings": "Settings panel",
        "group.tabs": "Tabs",
        "group.find": "Find box",
        "group.tabStrip": "Tab strip",
        "group.figure": "Expanded figure",
        "group.menu": "Menu",
        "shortcut.find": "Find in the document",
        "shortcut.nextMatch": "Next match",
        "shortcut.previousMatch": "Previous match",
        "shortcut.reload": "Reload the document",
        "shortcut.theme": "Change the theme",
        "shortcut.width": "Change the text width",
        "shortcut.copy": "Copy the whole document",
        "shortcut.settings": "Settings and shortcuts",
        "shortcut.closeSettings": "Close the settings panel",
        "shortcut.nextTab": "Next tab",
        "shortcut.previousTab": "Previous tab",
        "shortcut.closeTab": "Close the tab",
        "shortcut.tabByPosition": "Go to a tab by position",
        "shortcut.lastTab": "Go to the last tab",
        "shortcut.clearSearch": "Clear the search",
        "shortcut.firstTab": "First tab",
        "shortcut.finalTab": "Last tab",
        "shortcut.closeFigure": "Close the figure",
        "shortcut.fitWindow": "Fit to the window",
        "shortcut.pan": "Pan, faster with Shift",
        "shortcut.moveControls": "Move between its controls",
        "key.rightArrow": "Right arrow",
        "key.leftArrow": "Left arrow",
        "key.arrows": "Arrow keys",
        "key.tabNumbers": "Ctrl+1 to Ctrl+8"
      },
      "zh-CN": {
        "app.currentDocument": "当前文档",
        "app.tagline": "轻量的 Markdown 阅读器",
        "app.couldNotOpen": "无法打开此文档",
        "toolbar.label": "阅读器工具栏",
        "find.label": "在文档中查找",
        "find.placeholder": "查找",
        "find.pressEnter": "按 Enter",
        "copy.button": "复制",
        "copy.copied": "已复制",
        "copy.documentTitle": "复制整个文档 (Ctrl+Shift+C)",
        "copy.documentKeys": "复制整个文档 ({keys})",
        "copy.documentMarkdownKeys": "以 Markdown 格式复制整个文档 ({keys})",
        "copy.section": "复制此章节",
        "copy.sectionMarkdown": "以 Markdown 格式复制此章节",
        "copy.sectionLabel": "复制章节：{text}",
        "copy.documentAsMarkdown": "已将文档复制为 Markdown。",
        "copy.sectionAsMarkdown": "已将章节复制为 Markdown。",
        "copy.documentAsText": "已将文档复制为纯文本。",
        "copy.sectionAsText": "已将章节复制为纯文本。",
        "code.copy": "复制代码",
        "code.copied": "已复制代码。",
        "copy.failed": "LeanMark 无法复制到剪贴板。",
        "settings.buttonLabel": "设置和键盘快捷键",
        "settings.buttonTitle": "设置和快捷键 (Ctrl+/)",
        "settings.buttonKeys": "设置和快捷键 ({keys})",
        "settings.title": "设置",
        "settings.close": "关闭设置",
        "settings.theme": "主题",
        "settings.textWidth": "文本宽度",
        "settings.language": "语言",
        "settings.shortcuts": "键盘快捷键",
        "settings.updates": "更新",
        "settings.updateCheck": "每天检查一次是否有新版本",
        "settings.updateNote": "LeanMark 会向 GitHub（api.github.com）查询最新发布的版本号。GitHub 会看到你的 IP 地址。除非你打开此选项，否则不会检查。",
        "places.label": "阅读位置",
        "places.note": "LeanMark 会记住你在每个文档中读到的位置，只保存在这台设备上，不保存文档中的任何文字。",
        "places.clear": "清除所有阅读位置",
        "places.cleared": "LeanMark 已清除所有阅读位置。",
        "settings.version": "LeanMark {version}",
        "update.label": "新版本",
        "update.available": "版本 {version} 已发布。",
        "update.open": "打开发布页面",
        "update.commandLabel": "要更新，请运行：",
        "update.commandNote": "包管理器中可能还没有新版本。",
        "update.dismiss": "关闭",
        "language.system": "跟随系统",
        "theme.system": "跟随系统",
        "theme.light": "浅色",
        "theme.dark": "深色",
        "theme.dim": "暗淡",
        "theme.dusk": "暮色",
        "theme.systemShown": "跟随系统（{theme}）",
        "theme.buttonLabel": "主题：{theme}。按下可切换主题。",
        "theme.buttonTitle": "主题：{theme} ({keys})",
        "width.narrow": "窄",
        "width.wide": "宽",
        "width.full": "铺满",
        "width.fullWindow": "铺满窗口",
        "width.indicator": "文本宽度：{width}",
        "open.button": "打开",
        "open.markdownFile": "打开 Markdown 文件",
        "tabs.label": "已打开的文档",
        "tabs.close": "关闭 (Ctrl+W)",
        "tabs.closeName": "关闭 {name}",
        "progress.label": "阅读进度",
        "outline.label": "文档大纲",
        "outline.title": "本页内容",
        "state.emptyTitle": "无需打开编辑器即可阅读 Markdown。",
        "state.emptyMessage": "打开一个本地 Markdown 文件即可开始。图表只在这台电脑上渲染。",
        "state.emptyMessageShort": "打开一个本地 Markdown 文件即可开始。",
        "state.errorTitle": "无法打开此文档。",
        "state.errorMessage": "请检查文件后重试。",
        "doc.untitled": "未命名",
        "doc.watching": "{size} · 正在监视更改",
        "image.alt": "图片",
        "image.unavailable": "图片不可用：{alt}",
        "image.remoteBlocked": "已阻止远程图片：{alt}",
        "image.invalidPath": "图片路径无效：{alt}",
        "figure.expand": "展开",
        "figure.expandImage": "展开图片",
        "figure.expandDiagram": "展开图表",
        "table.scrollable": "可滚动的表格",
        "diagram.label": "Mermaid 图表",
        "diagram.limitTitle": "已达到图表数量上限",
        "diagram.limitDetail": "LeanMark 在一个文档中最多渲染 50 个图表。",
        "diagram.tooLargeTitle": "图表过大",
        "diagram.tooLargeDetail": "Mermaid 源代码超出了 LeanMark 的 100 KB 图表上限。",
        "diagram.failedTitle": "无法渲染图表",
        "diagram.failedDetail": "请检查此代码块中的 Mermaid 语法。",
        "diagram.unavailableTitle": "图表不可用",
        "diagram.unavailableDetail": "LeanMark 无法加载本地的 Mermaid 渲染器。",
        "viewer.diagram": "图表",
        "viewer.zoomOutTitle": "缩小 (−)",
        "viewer.zoomInTitle": "放大 (+)",
        "viewer.fit": "适应",
        "viewer.fitTitle": "适应窗口 (0)",
        "viewer.actualTitle": "实际大小 (1)",
        "viewer.stageLabel": "使用方向键平移，加号和减号缩放，Esc 键关闭。",
        "viewer.fitted": "适应窗口",
        "viewer.actual": "实际大小",
        "zoom.label": "缩放",
        "zoom.in": "放大",
        "zoom.out": "缩小",
        "zoom.reset": "重置",
        "zoom.level": "缩放 {level}",
        "close.label": "关闭",
        "close.escTitle": "关闭 (Esc)",
        "group.reader": "阅读器",
        "group.settings": "设置面板",
        "group.tabs": "标签页",
        "group.find": "查找框",
        "group.tabStrip": "标签栏",
        "group.figure": "放大查看",
        "group.menu": "菜单",
        "shortcut.find": "在文档中查找",
        "shortcut.nextMatch": "下一个匹配项",
        "shortcut.previousMatch": "上一个匹配项",
        "shortcut.reload": "重新加载文档",
        "shortcut.theme": "切换主题",
        "shortcut.width": "切换文本宽度",
        "shortcut.copy": "复制整个文档",
        "shortcut.settings": "设置和快捷键",
        "shortcut.closeSettings": "关闭设置面板",
        "shortcut.nextTab": "下一个标签页",
        "shortcut.previousTab": "上一个标签页",
        "shortcut.closeTab": "关闭标签页",
        "shortcut.tabByPosition": "按位置切换标签页",
        "shortcut.lastTab": "切换到最后一个标签页",
        "shortcut.clearSearch": "清除查找",
        "shortcut.firstTab": "第一个标签页",
        "shortcut.finalTab": "最后一个标签页",
        "shortcut.closeFigure": "关闭放大查看",
        "shortcut.fitWindow": "适应窗口",
        "shortcut.pan": "平移，按住 Shift 可加快",
        "shortcut.moveControls": "在各个控件之间移动",
        "key.rightArrow": "右方向键",
        "key.leftArrow": "左方向键",
        "key.arrows": "方向键",
        "key.tabNumbers": "Ctrl+1 至 Ctrl+8"
      },
      ja: {
        "app.currentDocument": "現在のドキュメント",
        "app.tagline": "軽量な Markdown リーダー",
        "app.couldNotOpen": "このドキュメントを開けませんでした",
        "toolbar.label": "リーダーの操作",
        "find.label": "ドキュメント内を検索",
        "find.placeholder": "検索",
        "find.pressEnter": "Enter で検索",
        "copy.button": "コピー",
        "copy.copied": "コピーしました",
        "copy.documentTitle": "ドキュメント全体をコピー (Ctrl+Shift+C)",
        "copy.documentKeys": "ドキュメント全体をコピー ({keys})",
        "copy.documentMarkdownKeys": "ドキュメント全体を Markdown としてコピー ({keys})",
        "copy.section": "このセクションをコピー",
        "copy.sectionMarkdown": "このセクションを Markdown としてコピー",
        "copy.sectionLabel": "セクションをコピー：{text}",
        "copy.documentAsMarkdown": "ドキュメントを Markdown としてコピーしました。",
        "copy.sectionAsMarkdown": "セクションを Markdown としてコピーしました。",
        "copy.documentAsText": "ドキュメントをテキストとしてコピーしました。",
        "copy.sectionAsText": "セクションをテキストとしてコピーしました。",
        "code.copy": "コードをコピー",
        "code.copied": "コードをコピーしました。",
        "copy.failed": "LeanMark はクリップボードにコピーできませんでした。",
        "settings.buttonLabel": "設定とキーボード ショートカット",
        "settings.buttonTitle": "設定とショートカット (Ctrl+/)",
        "settings.buttonKeys": "設定とショートカット ({keys})",
        "settings.title": "設定",
        "settings.close": "設定を閉じる",
        "settings.theme": "テーマ",
        "settings.textWidth": "テキスト幅",
        "settings.language": "言語",
        "settings.shortcuts": "キーボード ショートカット",
        "settings.updates": "更新",
        "settings.updateCheck": "新しいバージョンを 1 日に 1 回確認する",
        "settings.updateNote": "LeanMark は GitHub（api.github.com）に最新リリースのバージョン番号を問い合わせます。GitHub にはあなたの IP アドレスが伝わります。オンにしない限り確認しません。",
        "places.label": "読書位置",
        "places.note": "LeanMark はドキュメントごとに読みかけの位置を記憶します。保存先はこのデバイスだけで、ドキュメントの文章は保存しません。",
        "places.clear": "すべての読書位置を消去",
        "places.cleared": "LeanMark はすべての読書位置を消去しました。",
        "settings.version": "LeanMark {version}",
        "update.label": "新しいバージョン",
        "update.available": "バージョン {version} が公開されています。",
        "update.open": "リリース ページを開く",
        "update.commandLabel": "更新するには、次を実行します:",
        "update.commandNote": "パッケージ マネージャーにはまだ新しいバージョンがない場合があります。",
        "update.dismiss": "閉じる",
        "language.system": "システム",
        "theme.system": "システム",
        "theme.light": "ライト",
        "theme.dark": "ダーク",
        "theme.dim": "薄暗い",
        "theme.dusk": "夕暮れ",
        "theme.systemShown": "システム ({theme})",
        "theme.buttonLabel": "テーマ：{theme}。押すとテーマを切り替えます。",
        "theme.buttonTitle": "テーマ：{theme} ({keys})",
        "width.narrow": "狭い",
        "width.wide": "広い",
        "width.full": "全幅",
        "width.fullWindow": "ウィンドウ全体",
        "width.indicator": "テキスト幅：{width}",
        "open.button": "開く",
        "open.markdownFile": "Markdown ファイルを開く",
        "tabs.label": "開いているドキュメント",
        "tabs.close": "閉じる (Ctrl+W)",
        "tabs.closeName": "{name} を閉じる",
        "progress.label": "読書の進捗",
        "outline.label": "ドキュメントのアウトライン",
        "outline.title": "このページの内容",
        "state.emptyTitle": "エディターを開かずに Markdown を読めます。",
        "state.emptyMessage": "ローカルの Markdown ファイルを開いて始めましょう。図はこのコンピューター上だけで描画されます。",
        "state.emptyMessageShort": "ローカルの Markdown ファイルを開いて始めましょう。",
        "state.errorTitle": "このドキュメントを開けませんでした。",
        "state.errorMessage": "ファイルを確認して、もう一度お試しください。",
        "doc.untitled": "無題",
        "doc.watching": "{size} · 変更を監視中",
        "image.alt": "画像",
        "image.unavailable": "画像を表示できません：{alt}",
        "image.remoteBlocked": "外部の画像はブロックされました：{alt}",
        "image.invalidPath": "画像のパスが無効です：{alt}",
        "figure.expand": "拡大表示",
        "figure.expandImage": "画像を拡大",
        "figure.expandDiagram": "図を拡大",
        "table.scrollable": "スクロールできる表",
        "diagram.label": "Mermaid の図",
        "diagram.limitTitle": "図の上限に達しました",
        "diagram.limitDetail": "LeanMark が 1 つのドキュメントで描画できる図は 50 個までです。",
        "diagram.tooLargeTitle": "図が大きすぎます",
        "diagram.tooLargeDetail": "Mermaid のソースが LeanMark の図の上限 100 KB を超えています。",
        "diagram.failedTitle": "図を描画できませんでした",
        "diagram.failedDetail": "このコード ブロック内の Mermaid の構文を確認してください。",
        "diagram.unavailableTitle": "図を表示できません",
        "diagram.unavailableDetail": "LeanMark は内蔵の Mermaid レンダラーを読み込めませんでした。",
        "viewer.diagram": "図",
        "viewer.zoomOutTitle": "縮小 (−)",
        "viewer.zoomInTitle": "拡大 (+)",
        "viewer.fit": "全体表示",
        "viewer.fitTitle": "ウィンドウに合わせる (0)",
        "viewer.actualTitle": "実際のサイズ (1)",
        "viewer.stageLabel": "矢印キーで移動、プラスとマイナスで拡大と縮小、Esc で閉じます。",
        "viewer.fitted": "ウィンドウに合わせる",
        "viewer.actual": "実際のサイズ",
        "zoom.label": "ズーム",
        "zoom.in": "拡大",
        "zoom.out": "縮小",
        "zoom.reset": "リセット",
        "zoom.level": "ズーム {level}",
        "close.label": "閉じる",
        "close.escTitle": "閉じる (Esc)",
        "group.reader": "リーダー",
        "group.settings": "設定パネル",
        "group.tabs": "タブ",
        "group.find": "検索ボックス",
        "group.tabStrip": "タブ バー",
        "group.figure": "拡大表示",
        "group.menu": "メニュー",
        "shortcut.find": "ドキュメント内を検索",
        "shortcut.nextMatch": "次の一致",
        "shortcut.previousMatch": "前の一致",
        "shortcut.reload": "ドキュメントを再読み込み",
        "shortcut.theme": "テーマを切り替える",
        "shortcut.width": "テキスト幅を切り替える",
        "shortcut.copy": "ドキュメント全体をコピー",
        "shortcut.settings": "設定とショートカット",
        "shortcut.closeSettings": "設定パネルを閉じる",
        "shortcut.nextTab": "次のタブ",
        "shortcut.previousTab": "前のタブ",
        "shortcut.closeTab": "タブを閉じる",
        "shortcut.tabByPosition": "指定した位置のタブへ移動",
        "shortcut.lastTab": "最後のタブへ移動",
        "shortcut.clearSearch": "検索をクリア",
        "shortcut.firstTab": "最初のタブ",
        "shortcut.finalTab": "最後のタブ",
        "shortcut.closeFigure": "拡大表示を閉じる",
        "shortcut.fitWindow": "ウィンドウに合わせる",
        "shortcut.pan": "移動（Shift で速く）",
        "shortcut.moveControls": "操作ボタン間を移動",
        "key.rightArrow": "右矢印キー",
        "key.leftArrow": "左矢印キー",
        "key.arrows": "矢印キー",
        "key.tabNumbers": "Ctrl+1 から Ctrl+8"
      },
      ru: {
        "app.currentDocument": "Текущий документ",
        "app.tagline": "Лёгкая программа для чтения Markdown",
        "app.couldNotOpen": "Не удалось открыть этот документ",
        "toolbar.label": "Элементы управления просмотром",
        "find.label": "Поиск в документе",
        "find.placeholder": "Найти",
        "find.pressEnter": "Нажмите Enter",
        "copy.button": "Копировать",
        "copy.copied": "Скопировано",
        "copy.documentTitle": "Копировать весь документ (Ctrl+Shift+C)",
        "copy.documentKeys": "Копировать весь документ ({keys})",
        "copy.documentMarkdownKeys": "Копировать весь документ как Markdown ({keys})",
        "copy.section": "Копировать этот раздел",
        "copy.sectionMarkdown": "Копировать этот раздел как Markdown",
        "copy.sectionLabel": "Копировать раздел: {text}",
        "copy.documentAsMarkdown": "Документ скопирован как Markdown.",
        "copy.sectionAsMarkdown": "Раздел скопирован как Markdown.",
        "copy.documentAsText": "Документ скопирован как текст.",
        "copy.sectionAsText": "Раздел скопирован как текст.",
        "code.copy": "Копировать код",
        "code.copied": "Код скопирован.",
        "copy.failed": "LeanMark не смог скопировать в буфер обмена.",
        "settings.buttonLabel": "Настройки и сочетания клавиш",
        "settings.buttonTitle": "Настройки и сочетания клавиш (Ctrl+/)",
        "settings.buttonKeys": "Настройки и сочетания клавиш ({keys})",
        "settings.title": "Настройки",
        "settings.close": "Закрыть настройки",
        "settings.theme": "Тема",
        "settings.textWidth": "Ширина текста",
        "settings.language": "Язык",
        "settings.shortcuts": "Сочетания клавиш",
        "settings.updates": "Обновления",
        "settings.updateCheck": "Проверять наличие новой версии раз в день",
        "settings.updateNote": "LeanMark запрашивает у GitHub (api.github.com) номер последнего выпуска. GitHub видит ваш IP-адрес. По умолчанию выключено.",
        "places.label": "Места чтения",
        "places.note": "LeanMark запоминает, где вы остановились в каждом документе, только на этом устройстве. Текст документов он не сохраняет.",
        "places.clear": "Забыть все места чтения",
        "places.cleared": "LeanMark забыл все места чтения.",
        "settings.version": "LeanMark {version}",
        "update.label": "Новая версия",
        "update.available": "Доступна версия {version}.",
        "update.open": "Открыть страницу выпуска",
        "update.commandLabel": "Для обновления выполните:",
        "update.commandNote": "В менеджере пакетов новой версии может ещё не быть.",
        "update.dismiss": "Закрыть",
        "language.system": "Как в системе",
        "theme.system": "Системная",
        "theme.light": "Светлая",
        "theme.dark": "Тёмная",
        "theme.dim": "Приглушённая",
        "theme.dusk": "Сумерки",
        "theme.systemShown": "Системная ({theme})",
        "theme.buttonLabel": "Тема: {theme}. Нажмите, чтобы сменить тему.",
        "theme.buttonTitle": "Тема: {theme} ({keys})",
        "width.narrow": "Узкая",
        "width.wide": "Широкая",
        "width.full": "Во всю ширину",
        "width.fullWindow": "На всё окно",
        "width.indicator": "Ширина текста: {width}",
        "open.button": "Открыть",
        "open.markdownFile": "Открыть файл Markdown",
        "tabs.label": "Открытые документы",
        "tabs.close": "Закрыть (Ctrl+W)",
        "tabs.closeName": "Закрыть {name}",
        "progress.label": "Ход чтения",
        "outline.label": "Структура документа",
        "outline.title": "На этой странице",
        "state.emptyTitle": "Читайте Markdown без редактора.",
        "state.emptyMessage": "Откройте локальный файл Markdown, чтобы начать. Диаграммы строятся только на этом компьютере.",
        "state.emptyMessageShort": "Откройте локальный файл Markdown, чтобы начать.",
        "state.errorTitle": "Не удалось открыть этот документ.",
        "state.errorMessage": "Проверьте файл и повторите попытку.",
        "doc.untitled": "Без названия",
        "doc.watching": "{size} · Отслеживание изменений",
        "image.alt": "Изображение",
        "image.unavailable": "Изображение недоступно: {alt}",
        "image.remoteBlocked": "Внешнее изображение заблокировано: {alt}",
        "image.invalidPath": "Неверный путь к изображению: {alt}",
        "figure.expand": "Развернуть",
        "figure.expandImage": "Развернуть изображение",
        "figure.expandDiagram": "Развернуть диаграмму",
        "table.scrollable": "Прокручиваемая таблица",
        "diagram.label": "Диаграмма Mermaid",
        "diagram.limitTitle": "Достигнут предел числа диаграмм",
        "diagram.limitDetail": "LeanMark строит не более 50 диаграмм в одном документе.",
        "diagram.tooLargeTitle": "Диаграмма слишком велика",
        "diagram.tooLargeDetail": "Исходный код Mermaid больше допустимого в LeanMark размера диаграммы: 100 KB.",
        "diagram.failedTitle": "Не удалось построить диаграмму",
        "diagram.failedDetail": "Проверьте синтаксис Mermaid в этом блоке кода.",
        "diagram.unavailableTitle": "Диаграммы недоступны",
        "diagram.unavailableDetail": "LeanMark не смог загрузить встроенное средство построения диаграмм Mermaid.",
        "viewer.diagram": "Диаграмма",
        "viewer.zoomOutTitle": "Уменьшить (−)",
        "viewer.zoomInTitle": "Увеличить (+)",
        "viewer.fit": "Вписать",
        "viewer.fitTitle": "Вписать в окно (0)",
        "viewer.actualTitle": "Реальный размер (1)",
        "viewer.stageLabel": "Стрелки перемещают изображение, плюс и минус меняют масштаб, Esc закрывает.",
        "viewer.fitted": "Вписано в окно",
        "viewer.actual": "Реальный размер",
        "zoom.label": "Масштаб",
        "zoom.in": "Увеличить",
        "zoom.out": "Уменьшить",
        "zoom.reset": "Сбросить",
        "zoom.level": "Масштаб {level}",
        "close.label": "Закрыть",
        "close.escTitle": "Закрыть (Esc)",
        "group.reader": "Просмотр",
        "group.settings": "Панель настроек",
        "group.tabs": "Вкладки",
        "group.find": "Поле поиска",
        "group.tabStrip": "Полоса вкладок",
        "group.figure": "Развёрнутое изображение",
        "group.menu": "Меню",
        "shortcut.find": "Найти в документе",
        "shortcut.nextMatch": "Следующее совпадение",
        "shortcut.previousMatch": "Предыдущее совпадение",
        "shortcut.reload": "Перезагрузить документ",
        "shortcut.theme": "Сменить тему",
        "shortcut.width": "Изменить ширину текста",
        "shortcut.copy": "Копировать весь документ",
        "shortcut.settings": "Настройки и сочетания клавиш",
        "shortcut.closeSettings": "Закрыть панель настроек",
        "shortcut.nextTab": "Следующая вкладка",
        "shortcut.previousTab": "Предыдущая вкладка",
        "shortcut.closeTab": "Закрыть вкладку",
        "shortcut.tabByPosition": "Перейти на вкладку по номеру",
        "shortcut.lastTab": "Перейти на последнюю вкладку",
        "shortcut.clearSearch": "Очистить поиск",
        "shortcut.firstTab": "Первая вкладка",
        "shortcut.finalTab": "Последняя вкладка",
        "shortcut.closeFigure": "Закрыть изображение",
        "shortcut.fitWindow": "Вписать в окно",
        "shortcut.pan": "Перемещение, быстрее с Shift",
        "shortcut.moveControls": "Переход между элементами управления",
        "key.rightArrow": "Стрелка вправо",
        "key.leftArrow": "Стрелка влево",
        "key.arrows": "Стрелки",
        "key.tabNumbers": "от Ctrl+1 до Ctrl+8"
      }
    };

    // Status and error messages the hosts send in English, keyed by that
    // English. A message that starts with a key and a space is that sentence
    // followed by Windows' own error text, which Windows has already put in
    // the user's language.
    var hostMessages = {
      "zh-CN": {
        "LeanMark only reloads Markdown files.": "LeanMark 只会重新加载 Markdown 文件。",
        "LeanMark opens .md, .markdown, .mdown, and .mkd files.": "LeanMark 可以打开 .md、.markdown、.mdown 和 .mkd 文件。",
        "The file is still changing or cannot be read. Keeping the last complete view and trying again.": "文件仍在更改或无法读取。将保留上一次的完整内容并重试。",
        "Windows could not open the file picker.": "Windows 无法打开文件选择器。",
        "The file was moved or deleted. The last complete view is still shown.": "文件已被移动或删除。仍显示上一次的完整内容。",
        "Windows could not open that link.": "Windows 无法打开该链接。",
        "LeanMark could not remove the reading positions.": "LeanMark 无法删除阅读位置。",
        "That local link is not a valid UTF-8 path.": "该本地链接不是有效的 UTF-8 路径。",
        "Absolute local links are blocked for safety.": "为安全起见，已阻止绝对路径的本地链接。",
        "LeanMark opens local Markdown links only. Images still display inside the document.": "LeanMark 只打开指向本地 Markdown 文件的链接。图片仍会显示在文档中。",
        "That linked Markdown file could not be found.": "找不到链接的 Markdown 文件。",
        "Open a document before copying.": "请先打开文档再复制。",
        "The file was moved or deleted, so there is nothing to copy.": "文件已被移动或删除，没有可复制的内容。",
        "The file changed on disk, so LeanMark reloaded it. Copy again to get the current text.": "文件已在磁盘上更改，LeanMark 已重新加载。请再次复制以获取最新内容。",
        "Windows could not open the clipboard. Try again in a moment.": "Windows 无法打开剪贴板。请稍后重试。",
        "Windows could not describe the error.": "Windows 无法描述此错误。",
        "LeanMark could not find this file.": "LeanMark 找不到此文件。",
        "That path is a folder, not a Markdown file.": "该路径是文件夹，不是 Markdown 文件。",
        "LeanMark can only read regular Markdown files.": "LeanMark 只能读取普通的 Markdown 文件。",
        "LeanMark could not read this file.": "LeanMark 无法读取此文件。",
        "LeanMark could not measure this file.": "LeanMark 无法获取此文件的大小。",
        "LeanMark could not finish reading this file.": "LeanMark 未能读完此文件。",
        "This file is larger than LeanMark's 32 MB safety limit. Open it in an editor if you need to inspect the raw text.": "此文件超过了 LeanMark 的 32 MB 安全上限。如需查看原始文本，请在编辑器中打开。",
        "This file is not valid UTF-8. Convert it to UTF-8, then open it again.": "此文件不是有效的 UTF-8 编码。请将其转换为 UTF-8 后再打开。",
        "This file is not valid UTF-8.": "此文件不是有效的 UTF-8 编码。",
        "LeanMark could not parse this Markdown document.": "LeanMark 无法解析此 Markdown 文档。",
        "That section is no longer in the file.": "文件中已没有该章节。",
        "That heading has no text to locate it by.": "该标题没有可用于定位的文字。",
        "The end of that section could not be located.": "无法找到该章节的结尾。"
      },
      ja: {
        "LeanMark only reloads Markdown files.": "LeanMark が再読み込みするのは Markdown ファイルだけです。",
        "LeanMark opens .md, .markdown, .mdown, and .mkd files.": "LeanMark で開けるのは .md、.markdown、.mdown、.mkd ファイルです。",
        "The file is still changing or cannot be read. Keeping the last complete view and trying again.": "ファイルが変更中か、読み取れません。前回の完全な表示のまま、読み込みを再試行します。",
        "Windows could not open the file picker.": "Windows はファイルを選択する画面を開けませんでした。",
        "The file was moved or deleted. The last complete view is still shown.": "ファイルが移動または削除されました。前回の完全な表示を表示しています。",
        "Windows could not open that link.": "Windows はそのリンクを開けませんでした。",
        "LeanMark could not remove the reading positions.": "LeanMark は読書位置を消去できませんでした。",
        "That local link is not a valid UTF-8 path.": "そのローカル リンクは有効な UTF-8 のパスではありません。",
        "Absolute local links are blocked for safety.": "安全のため、絶対パスのローカル リンクはブロックされます。",
        "LeanMark opens local Markdown links only. Images still display inside the document.": "LeanMark が開くのはローカルの Markdown へのリンクだけです。画像はドキュメント内に引き続き表示されます。",
        "That linked Markdown file could not be found.": "リンク先の Markdown ファイルが見つかりませんでした。",
        "Open a document before copying.": "コピーする前にドキュメントを開いてください。",
        "The file was moved or deleted, so there is nothing to copy.": "ファイルが移動または削除されたため、コピーする内容がありません。",
        "The file changed on disk, so LeanMark reloaded it. Copy again to get the current text.": "ファイルがディスク上で変更されたため、LeanMark が再読み込みしました。最新のテキストを取得するには、もう一度コピーしてください。",
        "Windows could not open the clipboard. Try again in a moment.": "Windows はクリップボードを開けませんでした。しばらくしてからもう一度お試しください。",
        "Windows could not describe the error.": "Windows はエラーの内容を取得できませんでした。",
        "LeanMark could not find this file.": "LeanMark はこのファイルを見つけられませんでした。",
        "That path is a folder, not a Markdown file.": "そのパスはフォルダーで、Markdown ファイルではありません。",
        "LeanMark can only read regular Markdown files.": "LeanMark が読み取れるのは通常の Markdown ファイルだけです。",
        "LeanMark could not read this file.": "LeanMark はこのファイルを読み取れませんでした。",
        "LeanMark could not measure this file.": "LeanMark はこのファイルのサイズを取得できませんでした。",
        "LeanMark could not finish reading this file.": "LeanMark はこのファイルを最後まで読み取れませんでした。",
        "This file is larger than LeanMark's 32 MB safety limit. Open it in an editor if you need to inspect the raw text.": "このファイルは LeanMark の安全上限 32 MB を超えています。元のテキストを確認するには、エディターで開いてください。",
        "This file is not valid UTF-8. Convert it to UTF-8, then open it again.": "このファイルは有効な UTF-8 ではありません。UTF-8 に変換してから、もう一度開いてください。",
        "This file is not valid UTF-8.": "このファイルは有効な UTF-8 ではありません。",
        "LeanMark could not parse this Markdown document.": "LeanMark はこの Markdown ドキュメントを解析できませんでした。",
        "That section is no longer in the file.": "そのセクションはファイル内にもうありません。",
        "That heading has no text to locate it by.": "その見出しには、位置を特定するためのテキストがありません。",
        "The end of that section could not be located.": "そのセクションの終わりを特定できませんでした。"
      },
      ru: {
        "LeanMark only reloads Markdown files.": "LeanMark перезагружает только файлы Markdown.",
        "LeanMark opens .md, .markdown, .mdown, and .mkd files.": "LeanMark открывает файлы .md, .markdown, .mdown и .mkd.",
        "The file is still changing or cannot be read. Keeping the last complete view and trying again.": "Файл ещё изменяется или недоступен для чтения. Показана последняя полная версия, чтение будет повторено.",
        "Windows could not open the file picker.": "Windows не удалось открыть окно выбора файла.",
        "The file was moved or deleted. The last complete view is still shown.": "Файл перемещён или удалён. Показана последняя полная версия.",
        "Windows could not open that link.": "Windows не удалось открыть эту ссылку.",
        "LeanMark could not remove the reading positions.": "LeanMark не удалось удалить места чтения.",
        "That local link is not a valid UTF-8 path.": "Эта локальная ссылка не является корректным путём в кодировке UTF-8.",
        "Absolute local links are blocked for safety.": "Из соображений безопасности абсолютные локальные ссылки заблокированы.",
        "LeanMark opens local Markdown links only. Images still display inside the document.": "LeanMark открывает только ссылки на локальные файлы Markdown. Изображения по-прежнему отображаются в документе.",
        "That linked Markdown file could not be found.": "Файл Markdown, на который ведёт ссылка, не найден.",
        "Open a document before copying.": "Откройте документ, прежде чем копировать.",
        "The file was moved or deleted, so there is nothing to copy.": "Файл перемещён или удалён, копировать нечего.",
        "The file changed on disk, so LeanMark reloaded it. Copy again to get the current text.": "Файл изменился на диске, поэтому LeanMark перезагрузил его. Скопируйте ещё раз, чтобы получить актуальный текст.",
        "Windows could not open the clipboard. Try again in a moment.": "Windows не удалось открыть буфер обмена. Повторите попытку чуть позже.",
        "Windows could not describe the error.": "Windows не удалось описать ошибку.",
        "LeanMark could not find this file.": "LeanMark не нашёл этот файл.",
        "That path is a folder, not a Markdown file.": "Этот путь указывает на папку, а не на файл Markdown.",
        "LeanMark can only read regular Markdown files.": "LeanMark может читать только обычные файлы Markdown.",
        "LeanMark could not read this file.": "LeanMark не смог прочитать этот файл.",
        "LeanMark could not measure this file.": "LeanMark не смог определить размер этого файла.",
        "LeanMark could not finish reading this file.": "LeanMark не смог дочитать этот файл до конца.",
        "This file is larger than LeanMark's 32 MB safety limit. Open it in an editor if you need to inspect the raw text.": "Этот файл больше предела безопасности LeanMark в 32 MB. Чтобы посмотреть исходный текст, откройте его в редакторе.",
        "This file is not valid UTF-8. Convert it to UTF-8, then open it again.": "Этот файл не в кодировке UTF-8. Преобразуйте его в UTF-8 и откройте снова.",
        "This file is not valid UTF-8.": "Этот файл не в кодировке UTF-8.",
        "LeanMark could not parse this Markdown document.": "LeanMark не смог разобрать этот документ Markdown.",
        "That section is no longer in the file.": "Этого раздела в файле больше нет.",
        "That heading has no text to locate it by.": "У этого заголовка нет текста, по которому его можно найти.",
        "The end of that section could not be located.": "Не удалось найти конец этого раздела."
      }
    };

    var languages = ["en", "zh-CN", "ja", "ru"];

    function normalizeSetting(setting) {
      return languages.indexOf(setting) >= 0 ? setting : "system";
    }

    // The same rule as SystemInterfaceLanguage in src/core: Russian tags pick
    // Russian (other Cyrillic languages, such as Ukrainian, keep English),
    // Japanese tags pick Japanese, Simplified Chinese tags pick Chinese, and
    // Traditional Chinese keeps English for now.
    function systemLanguage(tag) {
      var lower = String(tag || "").split(/[.@]/)[0].replace(/_/g, "-").toLowerCase();
      if (lower === "ru" || lower.indexOf("ru-") === 0) {
        return "ru";
      }
      if (lower === "ja" || lower.indexOf("ja-") === 0) {
        return "ja";
      }
      if (lower !== "zh" && lower.indexOf("zh-") !== 0) {
        return "en";
      }
      var rest = "-" + lower.slice(2) + "-";
      if (rest.indexOf("-hant-") >= 0) {
        return "en";
      }
      if (rest.indexOf("-hans-") >= 0) {
        return "zh-CN";
      }
      if (/-(tw|hk|mo)-/.test(rest)) {
        return "en";
      }
      return "zh-CN";
    }

    function resolve(setting, systemTag) {
      var chosen = normalizeSetting(setting);
      return chosen === "system" ? systemLanguage(systemTag) : chosen;
    }

    function text(language, key, values) {
      var table = tables[language] || tables.en;
      var value = Object.prototype.hasOwnProperty.call(table, key)
        ? table[key]
        : Object.prototype.hasOwnProperty.call(tables.en, key) ? tables.en[key] : key;
      return values
        ? value.replace(/\{([a-zA-Z]+)\}/g, function (whole, name) {
          return Object.prototype.hasOwnProperty.call(values, name)
            ? String(values[name])
            : whole;
        })
        : value;
    }

    function hostText(language, message) {
      var table = hostMessages[language];
      message = String(message || "");
      if (!table) {
        return message;
      }
      if (Object.prototype.hasOwnProperty.call(table, message)) {
        return table[message];
      }
      for (var english in table) {
        if (Object.prototype.hasOwnProperty.call(table, english) &&
            message.indexOf(english + " ") === 0) {
          return table[english] + message.slice(english.length + 1);
        }
      }
      return message;
    }

    return {
      languages: languages,
      tables: tables,
      normalizeSetting: normalizeSetting,
      resolve: resolve,
      text: text,
      hostText: hostText
    };
  }());
  // END interface strings

  var webView2Bridge = window.chrome && window.chrome.webview;
  var webKitBridge = window.webkit &&
    window.webkit.messageHandlers &&
    window.webkit.messageHandlers.leanmark;
  var systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  var headingSelector = "h1, h2, h3, h4, h5, h6";
  var elements = {
    article: document.getElementById("article"),
    chrome: document.querySelector(".chrome"),
    codeCopy: document.getElementById("codeCopy"),
    codeCopyButton: document.querySelector("#codeCopy .copy-code"),
    codeCopyStatus: document.querySelector("#codeCopy .copy-code-status"),
    copyButton: document.getElementById("copyButton"),
    fileName: document.getElementById("fileName"),
    languageGroup: document.getElementById("languageGroup"),
    fileMeta: document.getElementById("fileMeta"),
    findCount: document.getElementById("findCount"),
    findInput: document.getElementById("findInput"),
    liveStatus: document.getElementById("liveStatus"),
    mainContent: document.getElementById("mainContent"),
    openButton: document.getElementById("openButton"),
    outline: document.getElementById("outline"),
    outlineList: document.getElementById("outlineList"),
    progress: document.getElementById("readingProgress"),
    readerPane: document.getElementById("readerPane"),
    settingsButton: document.getElementById("settingsButton"),
    settingsClose: document.getElementById("settingsClose"),
    settingsPanel: document.getElementById("settingsPanel"),
    settingsUpdateCheck: document.getElementById("settingsUpdateCheck"),
    placesGroup: document.getElementById("placesGroup"),
    clearPlaces: document.getElementById("clearPlaces"),
    settingsUpdates: document.getElementById("settingsUpdates"),
    settingsVersion: document.getElementById("settingsVersion"),
    settingsZoomIn: document.getElementById("settingsZoomIn"),
    settingsZoomOut: document.getElementById("settingsZoomOut"),
    settingsZoomReset: document.getElementById("settingsZoomReset"),
    settingsZoomValue: document.getElementById("settingsZoomValue"),
    shortcutList: document.getElementById("shortcutList"),
    stateMessage: document.getElementById("stateMessage"),
    stateOpenButton: document.getElementById("stateOpenButton"),
    statePane: document.getElementById("statePane"),
    stateTitle: document.getElementById("stateTitle"),
    status: document.getElementById("statusToast"),
    tabStrip: document.getElementById("tabStrip"),
    themeButton: document.getElementById("themeButton"),
    themeLabel: document.getElementById("themeLabel"),
    themeSwatch: document.getElementById("themeSwatch"),
    updateBar: document.getElementById("updateBar"),
    updateCommand: document.getElementById("updateCommand"),
    updateCommandText: document.getElementById("updateCommandText"),
    updateDismiss: document.getElementById("updateDismiss"),
    updateOpen: document.getElementById("updateOpen"),
    updateText: document.getElementById("updateText"),
    viewer: document.getElementById("figureViewer"),
    viewerCanvas: document.getElementById("viewerCanvas"),
    viewerLevel: document.getElementById("viewerLevel"),
    viewerStage: document.getElementById("viewerStage"),
    viewerTitle: document.getElementById("viewerTitle"),
    zoomIndicator: document.getElementById("zoomIndicator")
  };

  var currentPath = "";
  var currentTheme = "system";
  var currentWidth = "narrow";
  // The document zoom as a fraction. The host owns the level and saves it;
  // its web view stays at 100% so the toolbar and tabs keep their size.
  var zoomLevel = 1;
  var supportsCssZoom = !!(window.CSS && CSS.supports && CSS.supports("zoom", "2"));
  // Shortcuts a host handles itself, such as menu items on macOS.
  var hostShortcuts = [];
  var hostIsMac = false;
  var settingsReturnFocus = null;
  var searchRanges = [];
  var currentSearchIndex = -1;
  var toastTimer = 0;
  var mermaidLoader = null;
  var diagramGeneration = 0;
  // The Mermaid colours the diagrams on the page were drawn with, so a theme
  // change that keeps them (System to Light on a light system, or the same
  // theme again) leaves the diagrams alone.
  var drawnDiagramLook = "";
  // Relative images resolve against the folder host the native side names for
  // the document on screen. With no valid host they show as unavailable.
  var documentAssetBase = "";
  // Hosts that can read the file answer copy requests with the exact Markdown
  // source. Other hosts fall back to the rendered text.
  var hostCopiesSource = false;
  // Hosts that write the clipboard for the page's code copy buttons. The
  // hosts refuse longer text, so the page does not send it.
  var hostCopiesText = false;
  var copyTextLimit = 2000000;
  // The code block the one code copy button is on, the blocks under the
  // pointer and with keyboard focus, and the timer for its "Copied".
  var codeCopy = { pre: null, hover: null, focus: null, timer: 0 };
  var hostHasTabs = false;
  var tabs = [];
  var activeTabId = 0;
  var displayedTabId = 0;
  var focusTabAfterRender = false;
  var savedScroll = new Map();
  var copyRequests = new Map();
  var nextCopyRequest = 0;
  var renderedHeadingCount = 0;
  // The remembered reading position (docs/reading-positions.md): the key the
  // host gave this document, the last place it knows, whether the reader has
  // scrolled since, and, after opening at a place, the spot the page keeps
  // at the top until the reader takes over.
  var placeKey = "";
  var knownPlace = "";
  var placeMoved = false;
  var forgottenAt = null;
  var placeTimer = 0;
  var placeIndex = null;
  var heldPlace = null;
  var progressFrame = 0;
  var settleTimer = 0;
  // "On this page": one entry per h2 and h3, in document order. The entry
  // for the section being read carries aria-current="location".
  var outlineEntries = [];
  var currentOutlineIndex = -1;
  // After a click in the outline: { index, scrollY }, scrollY null until the
  // link's own jump has happened.
  var pinnedOutline = null;
  // Set when the outline column appears, so its current entry is shown.
  var outlineNeedsReveal = false;
  // compact, regular, or wide, from the width left for the zoomed document.
  var currentLayout = "";
  var searchTimer = 0;
  var zoomIndicatorTimer = 0;
  var wheelZoomDelta = 0;
  var wheelZoomTime = 0;
  // Zoom steps for an expanded figure, as fractions of its natural size. Page
  // zoom uses the hosts' own ladder; these reach further because a diagram is
  // often far larger or smaller than the window.
  var viewerLevels = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];
  var viewerPadding = 24;
  var viewerState = null;
  // The interface language, "en", "zh-CN", "ja" or "ru". The Windows host names it in the
  // page address so the first paint is already in it; other hosts leave it to
  // the browser's language. A host that saves a choice reports it with the
  // system language, which shows the Language group in the settings panel.
  var language = initialLanguage();
  var languageSetting = "system";
  var hostSystemLanguage = "";
  // The version and the optional update check (docs/update-check.md). The
  // host names its version, sends updateCheck only where the check exists
  // (not in a Microsoft Store install), and sends an update message only
  // when the check is on and found a newer release. The page makes no
  // request itself: it shows what the host found and posts the reader's
  // choices, naming a version and never an address.
  var hostVersion = "";
  var updateCheck = { available: false, enabled: false };
  var pendingUpdate = null;
  var VERSION_PATTERN = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;
  var pageShownPosted = false;
  // What the state pane and the file line show, kept so a language change can
  // write them again.
  var stateView = { kind: "empty", message: "", fileName: "" };
  var documentView = { fileName: "", sourceBytes: 0 };

  function initialLanguage() {
    var requested = "";
    try {
      requested = new URLSearchParams(window.location.search).get("lang") || "";
    } catch (_error) {
      requested = "";
    }
    return interfaceStrings.languages.indexOf(requested) >= 0
      ? requested
      : interfaceStrings.resolve("system", navigator.language);
  }

  function t(key, values) {
    return interfaceStrings.text(language, key, values);
  }

  function systemLanguageTag() {
    return hostSystemLanguage || navigator.language || "";
  }

  function post(message) {
    if (webView2Bridge) {
      webView2Bridge.postMessage(message);
    } else if (webKitBridge) {
      webKitBridge.postMessage(message);
    }
  }

  function selectDocumentAssetBase(candidate) {
    if (!candidate) {
      return "";
    }
    try {
      var parsed = new URL(candidate);
      // Windows maps each open folder to https://d<N>.doc.leanmark.invalid/;
      // the WebKit hosts use their confined leanmark-doc: scheme.
      if ((parsed.protocol === "https:" &&
           /^d[1-9][0-9]{0,9}\.doc\.leanmark\.invalid$/.test(parsed.hostname) &&
           parsed.href === "https://" + parsed.hostname + "/") ||
          (parsed.protocol === "leanmark-doc:" &&
           parsed.hostname === "document")) {
        return parsed.href;
      }
    } catch (_error) {
      // A host-provided base still passes through this fail-closed allowlist.
    }
    return "";
  }

  // The theme button's order. Dim and Dusk are the softer dark themes.
  var themeCycle = ["system", "light", "dark", "dim", "dusk"];

  function effectiveDarkTheme() {
    return currentTheme === "dark" ||
      (currentTheme === "system" && systemTheme.matches);
  }

  // Dim and Dusk draw diagrams with their own tokens, so a diagram's boxes
  // and labels are as soft as the page around it. Mermaid's base theme needs
  // plain hex colours, which these tokens are.
  function diagramTheme() {
    if (currentTheme !== "dim" && currentTheme !== "dusk") {
      return { theme: effectiveDarkTheme() ? "dark" : "neutral" };
    }
    var style = getComputedStyle(document.documentElement);
    var token = function (name) {
      return style.getPropertyValue(name).trim();
    };
    return {
      theme: "base",
      themeVariables: {
        darkMode: true,
        background: token("--canvas"),
        mainBkg: token("--surface-muted"),
        primaryColor: token("--surface-muted"),
        primaryTextColor: token("--text-primary"),
        primaryBorderColor: token("--text-disabled"),
        nodeBorder: token("--text-disabled"),
        secondaryColor: token("--surface"),
        tertiaryColor: token("--code-canvas"),
        lineColor: token("--text-secondary"),
        textColor: token("--text-primary"),
        titleColor: token("--text-primary"),
        clusterBkg: token("--surface"),
        clusterBorder: token("--border"),
        edgeLabelBackground: token("--canvas"),
        noteBkgColor: token("--surface"),
        noteTextColor: token("--text-primary"),
        noteBorderColor: token("--border")
      }
    };
  }

  // The theme whose colours are on screen: System shows Light or Dark.
  function shownTheme(theme) {
    return theme === "system" ? (systemTheme.matches ? "dark" : "light") : theme;
  }

  // "Dusk", or "System (Dark)" so the name never depends on colour alone.
  function themeDisplayName(theme) {
    return theme === "system"
      ? t("theme.systemShown", { theme: t("theme." + shownTheme(theme)) })
      : t("theme." + theme);
  }

  function applyTheme(theme, rerenderDiagrams) {
    currentTheme = themeCycle.indexOf(theme) > 0 ? theme : "system";
    if (currentTheme === "system") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", currentTheme);
    }
    // The dot has one fixed colour per theme (see .theme-swatch in the CSS).
    elements.themeLabel.textContent = t("theme." + currentTheme);
    elements.themeSwatch.dataset.swatch = currentTheme;
    var name = themeDisplayName(currentTheme);
    elements.themeButton.setAttribute(
      "aria-label", t("theme.buttonLabel", { theme: name }));
    elements.themeButton.title =
      t("theme.buttonTitle", { theme: name, keys: shortcutKeys("theme") });
    updateSettingsPanel();

    if (rerenderDiagrams && elements.article.querySelector(".diagram") &&
        JSON.stringify(diagramTheme()) !== drawnDiagramLook) {
      renderDiagrams();
    }
  }

  function cycleTheme() {
    chooseTheme(themeCycle[(themeCycle.indexOf(currentTheme) + 1) % themeCycle.length]);
  }

  function chooseTheme(theme) {
    applyTheme(theme, true);
    post("theme|" + currentTheme);
  }

  // Width of the reading column; the widths themselves are in reader.css.
  var widthCycle = ["narrow", "wide", "full"];

  function applyWidth(width) {
    var ratio = scrollRatio();
    currentWidth = widthCycle.indexOf(width) >= 0 ? width : "narrow";
    document.documentElement.dataset.width = currentWidth;
    updateLayout();
    scrollToRatio(ratio);
    updateSettingsPanel();
  }

  function chooseWidth(width) {
    applyWidth(width);
    post("width|" + currentWidth);
    showIndicator(t("width.indicator", { width: t("width." + currentWidth) }));
  }

  function cycleWidth() {
    chooseWidth(widthCycle[(widthCycle.indexOf(currentWidth) + 1) % widthCycle.length]);
  }

  // Zooms the document area only. CSS zoom keeps layout, find, the outline,
  // and anchors in step; engines without it get a scale transform.
  function applyZoom(percent) {
    var level = Number(percent) / 100;
    if (!Number.isFinite(level) || level < 0.25 || level > 5) {
      level = 1;
    }
    var ratio = scrollRatio();
    zoomLevel = level;
    var root = document.documentElement;
    root.style.setProperty("--reader-zoom", String(level));
    root.dataset.zoom = String(Math.round(level * 100));
    if (supportsCssZoom) {
      root.removeAttribute("data-zoom-fallback");
    } else {
      root.setAttribute("data-zoom-fallback", "");
    }
    updateLayout();
    scrollToRatio(ratio);
    updateSettingsPanel();
  }

  // The layout follows the width left for the document once it is zoomed and
  // the settings panel has taken its place, as the window width did when the
  // whole page was zoomed.
  function updateLayout() {
    var panelOpen = !!elements.settingsPanel && !elements.settingsPanel.hidden;
    var panelWidth = panelOpen ? elements.settingsPanel.getBoundingClientRect().width : 0;
    var available = (window.innerWidth - panelWidth) / zoomLevel;
    var layout = available >= 1180 ? "wide" : available <= 760 ? "compact" : "regular";
    var root = document.documentElement;
    // At 100% with the panel closed the window width decides, and the media
    // query in reader.css already gives the compact layout below 761 px. The
    // resize event comes after the browser has laid the page out at the new
    // size, so setting the attribute here for compact laid it out a second
    // time (0.6.0). Wide still needs the attribute: a media query for it
    // would restyle the whole page.
    if (zoomLevel === 1 && !panelOpen && layout !== "wide") {
      if (root.hasAttribute("data-layout")) {
        root.removeAttribute("data-layout");
      }
    } else if (root.dataset.layout !== layout) {
      root.dataset.layout = layout;
    }
    if (layout !== currentLayout) {
      currentLayout = layout;
      outlineNeedsReveal = layout === "wide";
    }
    // Headings move with the layout, so the current section may change.
    scheduleReadingProgress();
    keepCodeCopyPlaced();
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 1024) {
      return String(bytes || 0) + " B";
    }
    if (bytes < 1024 * 1024) {
      return (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0) + " KB";
    }
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  function scrollRatio() {
    var available = document.documentElement.scrollHeight - window.innerHeight;
    return available > 0 ? window.scrollY / available : 0;
  }

  function scrollToRatio(ratio) {
    var available = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.max(0, available * ratio));
  }

  // Background tabs keep no DOM. Only their reading position survives, so
  // returning to a tab lands where the reader left it.
  function rememberScroll() {
    if (displayedTabId && !elements.readerPane.hidden) {
      savedScroll.set(displayedTabId, scrollRatio());
    }
  }

  // Reading positions --------------------------------------------------------
  // A place is not a scroll offset: it names a section by its headings, a
  // block in it, an entry in the block and how far down that is, so it holds
  // in another window, text size or theme, and after the file was edited.
  // docs/reading-positions.md has the format and the rules.

  var placeUnits = "li, tr, p";
  var placePattern = /^v1;(0|[0-9a-f]{8});(\d{1,7});(\d{1,7});(\d{1,7});(\d{1,4});(0|[0-9a-f]{8});(\d{1,7})$/;
  var placeTextLimit = 200;
  // Looking for moved text reads at most this many entries.
  var placeSearchLimit = 20000;

  // FNV-1a over UTF-16 units, as eight hexadecimal digits.
  function textHash(text) {
    var hash = 0x811c9dc5;
    for (var index = 0; index < text.length; index += 1) {
      hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
    }
    return ("0000000" + (hash >>> 0).toString(16)).slice(-8);
  }

  // The start of the text a node had in the file. What the page draws or
  // writes there itself (typeset math, diagrams, messages) is left out, so the
  // answer is the same before and after, and in every language.
  function placeText(node) {
    // Plain text, alone or before a heading's own copy button, is most of a
    // document, and needs no walk through the node.
    var first = node.firstChild;
    if (first && first.nodeType === Node.TEXT_NODE && (!first.nextSibling ||
        (first.nextSibling === node.lastChild && node.lastChild.tagName === "BUTTON"))) {
      return first.data.slice(0, placeTextLimit).replace(/\s+/g, " ").trim();
    }
    var diagram = node.querySelector(".diagram");
    if (diagram) {
      return (diagram._leanmarkSource || "").slice(0, placeTextLimit);
    }
    var walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (item) {
        if (item.nodeType === Node.TEXT_NODE) {
          return NodeFilter.FILTER_ACCEPT;
        }
        return item.matches("x-equation, svg, button, .blocked-image")
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_SKIP;
      }
    });
    var text = "";
    while (text.length < placeTextLimit && walker.nextNode()) {
      text += walker.currentNode.data;
    }
    return text.slice(0, placeTextLimit).replace(/\s+/g, " ").trim();
  }

  // Short text says too little to be looked for.
  function placeTextHash(node) {
    var text = placeText(node);
    return text.length < 16 ? "0" : textHash(text);
  }

  // The document's blocks and its sections, one per top-level heading. A
  // section is named by its own heading and those above it, so the "Added" of
  // two releases differ; equal names are counted. Built when first needed.
  function placeSections() {
    if (placeIndex) {
      return placeIndex;
    }
    var blocks = Array.from(elements.article.children);
    var sections = [{ start: 0, name: "0", occurrence: 0 }];
    var above = [];
    var counts = new Map();
    blocks.forEach(function (block, index) {
      if (!/^H[1-6]$/.test(block.tagName)) {
        return;
      }
      above.length = Math.min(above.length, Number(block.tagName.charAt(1)) - 1);
      above[Number(block.tagName.charAt(1)) - 1] = placeText(block);
      var name = textHash(above.join("\n"));
      var occurrence = counts.get(name) || 0;
      counts.set(name, occurrence + 1);
      sections.push({ start: index, name: name, occurrence: occurrence });
    });
    sections.forEach(function (section, index) {
      section.end = index + 1 < sections.length ? sections[index + 1].start : blocks.length;
    });
    placeIndex = { blocks: blocks, sections: sections };
    return placeIndex;
  }

  // Reading starts below the toolbar.
  function placeLine() {
    return elements.chrome.getBoundingClientRect().bottom;
  }

  // What a box in the document has to be multiplied with to be in pixels of
  // the screen. Chrome before 128 gives the box of a zoomed
  // element in the element's own pixels, as offsetWidth is; then it is the
  // zoom. Newer engines give it as on screen.
  function placeScale() {
    if (zoomLevel === 1 || !supportsCssZoom || !elements.article.offsetWidth) {
      return 1;
    }
    var ratio = elements.article.getBoundingClientRect().width / elements.article.offsetWidth;
    return Math.abs(ratio - 1) < Math.abs(ratio - zoomLevel) ? zoomLevel : 1;
  }

  // The first of `count` items, in document order, for which `after` holds.
  function firstAfter(count, after) {
    var low = 0;
    var high = count;
    while (low < high) {
      var middle = (low + high) >> 1;
      if (after(middle)) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }
    return low;
  }

  function capturePlace() {
    if (window.scrollY <= 1) {
      return "";
    }
    var index = placeSections();
    // The line in the pixels of the boxes it is compared with.
    var line = placeLine() / placeScale();
    if (!index.blocks.length) {
      return "";
    }
    var block = Math.min(index.blocks.length - 1, firstAfter(index.blocks.length, function (at) {
      return index.blocks[at].getBoundingClientRect().bottom > line + 1;
    }));
    var section = index.sections[firstAfter(index.sections.length, function (at) {
      return index.sections[at].start > block;
    }) - 1];
    // Inside a list or table, the last entry that starts above the line, or
    // the next one when that has ended.
    var node = index.blocks[block];
    var units = node.querySelectorAll(placeUnits);
    var unit = firstAfter(units.length, function (at) {
      return units[at].getBoundingClientRect().top > line + 1;
    });
    if (unit > 0 && unit < units.length &&
        units[unit - 1].getBoundingClientRect().bottom <= line + 1) {
      unit += 1;
    }
    if (unit > 0) {
      node = units[unit - 1];
    }
    var box = node.getBoundingClientRect();
    var offset = box.height > 0
      ? Math.round(Math.max(0, Math.min(1, (line - box.top) / box.height)) * 1000)
      : 0;
    return ["v1", section.name, section.occurrence, block - section.start, unit, offset,
      placeTextHash(node), block].join(";");
  }

  // The entry with this text nearest to `wanted`, among blocks from..to-1.
  function findPlaceText(blocks, from, to, wanted, wantedUnit, hash) {
    var left = placeSearchLimit;
    for (var distance = 0; distance < to - from && left > 0; distance += 1) {
      var around = distance ? [wanted + distance, wanted - distance] : [wanted];
      for (var side = 0; side < around.length; side += 1) {
        var at = around[side];
        if (at < from || at >= to) {
          continue;
        }
        var units = [blocks[at]].concat(Array.from(blocks[at].querySelectorAll(placeUnits)));
        if (units[wantedUnit] && placeTextHash(units[wantedUnit]) === hash) {
          return units[wantedUnit];
        }
        for (var unit = 0; unit < units.length && left > 0; unit += 1) {
          left -= 1;
          if (placeTextHash(units[unit]) === hash) {
            return units[unit];
          }
        }
      }
    }
    return null;
  }

  // The saved block, when it still has its number, its section's name, its
  // number in that section and its text: a file that did not change, which is
  // most of them. It needs no list of all sections.
  function placeUnmoved(match, unit, hash) {
    var block = elements.article.children[Number(match[7])];
    if (!block) {
      return null;
    }
    var node = unit > 0 ? block.querySelectorAll(placeUnits)[unit - 1] : block;
    if (!node || placeTextHash(node) !== hash) {
      return null;
    }
    var above = [];
    var level = 7;
    var steps = 0;
    var start = -1;
    for (var item = block; item && level > 1; item = item.previousElementSibling) {
      if (/^H[1-6]$/.test(item.tagName) && Number(item.tagName.charAt(1)) < level) {
        level = Number(item.tagName.charAt(1));
        above[level - 1] = placeText(item);
        start = start < 0 ? steps : start;
      }
      steps += 1;
    }
    var name = start < 0 ? "0" : textHash(above.join("\n"));
    return name === match[1] && (start < 0 ? steps - 1 : start) === Number(match[3]) ? node : null;
  }

  // Finds a saved place in the document on screen, which may have been edited
  // since: the same text in the same section, else the same text anywhere
  // when the section is gone, else the same block of the section, else the
  // same block of the document. Null for a place that does not parse.
  function resolvePlace(place) {
    var match = typeof place === "string" && place.length <= 200 ? placePattern.exec(place) : null;
    if (!match || !elements.article.children.length) {
      return null;
    }
    var hash = match[6];
    var unit = Number(match[4]);
    var offset = Math.min(1, Number(match[5]) / 1000);
    var unmoved = placeUnmoved(match, unit, hash);
    if (unmoved) {
      return { node: unmoved, offset: offset };
    }
    var index = placeSections();
    var blocks = index.blocks;
    var sections = index.sections.filter(function (section) {
      return section.name === match[1];
    });
    var section = sections[Math.min(Number(match[2]), sections.length - 1)];
    var block = section
      ? Math.min(section.start + Number(match[3]), Math.max(section.start, section.end - 1))
      : Math.min(Number(match[7]), blocks.length - 1);
    var node = null;
    if (hash !== "0") {
      if (section) {
        node = findPlaceText(blocks, section.start, section.end, block, unit, hash);
        for (var other = 0; !node && other < sections.length; other += 1) {
          node = findPlaceText(blocks, sections[other].start, sections[other].end,
            sections[other].start + Number(match[3]), unit, hash);
        }
      } else {
        node = findPlaceText(blocks, 0, blocks.length, block, unit, hash);
      }
      if (node) {
        return { node: node, offset: offset };
      }
    }
    var units = blocks[block].querySelectorAll(placeUnits);
    node = unit > 0 && units.length ? units[Math.min(unit, units.length) - 1] : blocks[block];
    // Other text stands here now, so how far down it was means nothing.
    return { node: node, offset: hash === "0" ? offset : 0 };
  }

  // Fonts, images, diagrams and a resized window change what is above the
  // place, so it is put back until the reader scrolls, clicks or types.
  function holdPlace(target) {
    heldPlace = target;
    unpinEvents.forEach(function (type) {
      window.addEventListener(type, releasePlace, { capture: true, passive: true });
    });
    keepHeldPlace();
  }

  function keepHeldPlace() {
    if (!heldPlace) {
      return;
    }
    var box = heldPlace.node.getBoundingClientRect();
    var away = (box.top + box.height * heldPlace.offset) * placeScale() - placeLine();
    if (Math.abs(away) >= 1) {
      window.scrollBy(0, away);
    }
    heldPlace.scrollY = window.scrollY;
    heldPlace.height = elements.article.offsetHeight;
  }

  function releasePlace() {
    if (!heldPlace) {
      return;
    }
    heldPlace = null;
    unpinEvents.forEach(function (type) {
      window.removeEventListener(type, releasePlace, { capture: true, passive: true });
    });
  }

  // A scroll without wheel, touch, pointer or key, such as a dragged scroll
  // bar, also ends the hold. The browser's own correction for content that
  // grew above does not.
  function checkHeldPlace() {
    if (heldPlace && Math.abs(window.scrollY - heldPlace.scrollY) > 2) {
      if (elements.article.offsetHeight === heldPlace.height) {
        releasePlace();
        notePlaceMoved();
      } else {
        keepHeldPlace();
      }
    }
  }

  function notePlaceMoved() {
    if (!placeKey || heldPlace) {
      return;
    }
    // Layout moves the page a little by itself. After the places were
    // forgotten that is not a reason to save one again.
    if (forgottenAt !== null &&
        Math.abs(window.scrollY - forgottenAt) < window.innerHeight / 4) {
      return;
    }
    forgottenAt = null;
    placeMoved = true;
    window.clearTimeout(placeTimer);
    placeTimer = window.setTimeout(savePlace, 300);
  }

  // Tells the host the place once scrolling has stopped, or at once when the
  // document is about to go. The key goes with it: the host may already be at
  // another document.
  function savePlace() {
    window.clearTimeout(placeTimer);
    placeTimer = 0;
    if (!placeMoved || !placeKey || elements.readerPane.hidden) {
      return;
    }
    placeMoved = false;
    var place = capturePlace();
    if (place !== knownPlace) {
      knownPlace = place;
      post("place|" + placeKey + "|" + place);
    }
  }

  function clearPlaces() {
    window.clearTimeout(placeTimer);
    placeTimer = 0;
    placeMoved = false;
    knownPlace = "";
    forgottenAt = window.scrollY;
    post("places-clear");
  }

  function showReader() {
    elements.statePane.hidden = true;
    elements.readerPane.hidden = false;
    elements.copyButton.disabled = false;
    notePageShown();
  }

  // Once per page load, after the first document, error, or empty page has
  // been painted. The hosts start the optional update check only after it,
  // so the check never delays the first page.
  function notePageShown() {
    if (pageShownPosted) {
      return;
    }
    pageShownPosted = true;
    requestAnimationFrame(function () {
      window.setTimeout(function () {
        post("page-shown");
      }, 0);
    });
  }

  // kind is "empty", "emptyShort" (tests), or "error" with the host's message.
  function renderStateText() {
    var error = stateView.kind === "error";
    elements.stateTitle.textContent = t(error ? "state.errorTitle" : "state.emptyTitle");
    elements.stateMessage.textContent = error
      ? (stateView.message
        ? interfaceStrings.hostText(language, stateView.message)
        : t("state.errorMessage"))
      : t(stateView.kind === "emptyShort" ? "state.emptyMessageShort" : "state.emptyMessage");
    elements.fileName.textContent = stateView.fileName || "LeanMark";
    elements.fileMeta.textContent = stateView.fileName
      ? t("app.couldNotOpen")
      : t("app.tagline");
  }

  function showState(kind, message, fileName) {
    savePlace();
    releasePlace();
    placeKey = "";
    rememberScroll();
    closeViewer(false);
    clearSearch();
    currentPath = "";
    displayedTabId = 0;
    elements.readerPane.hidden = true;
    elements.statePane.hidden = false;
    elements.copyButton.disabled = true;
    stateView = { kind: kind, message: message || "", fileName: fileName || "" };
    renderStateText();
    elements.progress.style.width = "0";
    elements.progress.setAttribute("aria-valuenow", "0");
    document.documentElement.dataset.renderState = "ready";
    notePageShown();
  }

  function blockedImageText(note) {
    return t(note.key, { alt: note.alt || t("image.alt") });
  }

  function replaceImageWithMessage(image, key, alt) {
    var replacement = document.createElement("span");
    replacement.className = "blocked-image";
    replacement.setAttribute("role", "note");
    replacement._leanmarkNote = { key: key, alt: alt };
    replacement.textContent = blockedImageText(replacement._leanmarkNote);
    image.replaceWith(replacement);
  }

  var expandIcon = "M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10";

  // The frame holds a figure and its expand button side by side, so the button
  // stays in the corner when a wide diagram scrolls inside its figure. The
  // button shows once the figure has something to expand (data-expandable).
  function createFigureFrame(content, kind) {
    var frame = document.createElement(kind === "image" ? "span" : "div");
    frame.className = "figure-frame figure-frame-" + kind;
    content.replaceWith(frame);
    frame.appendChild(content);

    var button = document.createElement("button");
    button.type = "button";
    button.className = "expand-figure";
    button.title = t("figure.expand");
    button.setAttribute(
      "aria-label",
      t(kind === "image" ? "figure.expandImage" : "figure.expandDiagram")
    );
    var icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 16 16");
    icon.setAttribute("aria-hidden", "true");
    var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", expandIcon);
    icon.appendChild(path);
    button.appendChild(icon);
    frame.appendChild(button);
    return frame;
  }

  // Only an image that stands alone in its paragraph, optionally inside one
  // link, is treated as a figure. Inline images such as badges keep their
  // place in the line.
  function standaloneImageBlock(image) {
    var block = image;
    if (block.parentElement && block.parentElement.tagName === "A" &&
        block.parentElement.childNodes.length === 1) {
      block = block.parentElement;
    }
    var paragraph = block.parentElement;
    if (!paragraph || paragraph.tagName !== "P") {
      return null;
    }
    for (var node = paragraph.firstChild; node; node = node.nextSibling) {
      if (node !== block &&
          !(node.nodeType === Node.TEXT_NODE && !node.nodeValue.trim())) {
        return null;
      }
    }
    return block;
  }

  function makeImageExpandable(image) {
    var block = standaloneImageBlock(image);
    if (!block) {
      return;
    }
    var frame = createFigureFrame(block, "image");
    function ready() {
      // Icons and spacers are not worth a viewer.
      if (image.isConnected && image.naturalWidth >= 48 && image.naturalHeight >= 24) {
        frame.dataset.expandable = "";
      }
    }
    if (image.complete && image.naturalWidth) {
      ready();
    } else {
      image.addEventListener("load", ready, { once: true });
    }
  }

  function prepareImages() {
    elements.article.querySelectorAll("img").forEach(function (image) {
      var source = (image.getAttribute("src") || "").trim();
      var alt = image.getAttribute("alt") || "";
      if (!source) {
        replaceImageWithMessage(image, "image.unavailable", alt);
        return;
      }

      if (/^data:image\/(png|jpeg|gif|webp);base64,/i.test(source)) {
        makeImageExpandable(image);
        return;
      }
      if (/^[a-z][a-z0-9+.-]*:/i.test(source) || source.indexOf("//") === 0) {
        replaceImageWithMessage(image, "image.remoteBlocked", alt);
        return;
      }
      if (!documentAssetBase) {
        replaceImageWithMessage(image, "image.unavailable", alt);
        return;
      }

      try {
        var normalized = source.replace(/\\/g, "/");
        image.src = new URL(normalized, documentAssetBase).href;
        image.loading = "lazy";
        image.decoding = "async";
        image.addEventListener("error", function () {
          if (image.isConnected) {
            replaceImageWithMessage(image, "image.unavailable", alt);
          }
        }, { once: true });
        makeImageExpandable(image);
      } catch (_error) {
        replaceImageWithMessage(image, "image.invalidPath", alt);
      }
    });
  }

  function prepareLinks() {
    // Clicks are handled once on the article, not with a listener per link.
    elements.article.querySelectorAll("a[href]").forEach(function (link) {
      var href = (link.getAttribute("href") || "").trim();
      link.removeAttribute("target");
      link.removeAttribute("download");
      if (/^https?:/i.test(href)) {
        link.rel = "noopener noreferrer";
      }
    });
  }

  function linkTarget(event) {
    var link = event.target && event.target.closest
      ? event.target.closest("a[href]")
      : null;
    if (!link || !elements.article.contains(link)) {
      return "";
    }
    var href = (link.getAttribute("href") || "").trim();
    return href && href.charAt(0) !== "#" ? href : "";
  }

  function handleArticleClick(event) {
    var expand = event.target && event.target.closest
      ? event.target.closest(".expand-figure")
      : null;
    if (expand && elements.article.contains(expand)) {
      event.preventDefault();
      openViewer(expand.parentElement);
      return;
    }
    var copy = event.target && event.target.closest
      ? event.target.closest(".copy-section")
      : null;
    if (copy && elements.article.contains(copy)) {
      event.preventDefault();
      copySection(Number(copy.dataset.heading), copy);
      return;
    }
    var href = linkTarget(event);
    if (!href) {
      return;
    }
    event.preventDefault();
    var newTab = hostHasTabs && (event.ctrlKey || event.metaKey);
    post((newTab ? "open-link-tab|" : "open-link|") + href);
  }

  function handleArticleAuxClick(event) {
    var href = hostHasTabs && event.button === 1 ? linkTarget(event) : "";
    if (href) {
      event.preventDefault();
      post("open-link-tab|" + href);
    }
  }

  function wrapTables() {
    elements.article.querySelectorAll("table").forEach(function (table) {
      if (table.parentElement &&
          table.parentElement.classList.contains("table-scroll")) {
        return;
      }
      var wrapper = document.createElement("div");
      wrapper.className = "table-scroll";
      wrapper.setAttribute("role", "region");
      wrapper.setAttribute("aria-label", t("table.scrollable"));
      wrapper.tabIndex = 0;
      table.replaceWith(wrapper);
      wrapper.appendChild(table);
    });
  }

  // lastSuffix holds, per heading text, the suffix last tried for it. Every
  // id up to that one is taken, so the next copy starts there instead of at
  // -2 again: n copies of one heading cost n lookups, not n squared. The ids
  // are the same as before.
  function slugifyHeading(text, usedSlugs, lastSuffix) {
    var base = text
      .toLocaleLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "section";
    var slug = base;
    var suffix = lastSuffix.get(base) || 1;
    while (usedSlugs.has(slug)) {
      suffix += 1;
      slug = base + "-" + suffix;
    }
    lastSuffix.set(base, suffix);
    usedSlugs.add(slug);
    return slug;
  }

  // One pass over the headings gives each an id, builds the outline from the
  // second and third levels, and adds the copy buttons. The icon is drawn in
  // CSS, so a button adds no text: outline labels, anchors, and search all see
  // the heading unchanged.
  function prepareHeadings() {
    var usedSlugs = new Set();
    var lastSuffix = new Map();
    var headings = elements.article.querySelectorAll(headingSelector);
    var copyTitle = t(hostCopiesSource ? "copy.sectionMarkdown" : "copy.section");
    var outline = document.createDocumentFragment();
    outlineEntries = [];
    currentOutlineIndex = -1;
    releaseOutlinePin();
    renderedHeadingCount = headings.length;

    headings.forEach(function (heading, index) {
      var text = heading.textContent || "";
      heading.id = slugifyHeading(text, usedSlugs, lastSuffix);
      if (heading.tagName === "H2" || heading.tagName === "H3") {
        var item = document.createElement("li");
        var link = document.createElement("a");
        link.href = "#" + heading.id;
        link.dataset.level = heading.tagName.slice(1);
        link.dataset.index = String(outlineEntries.length);
        link.textContent = text;
        item.appendChild(link);
        outline.appendChild(item);
        outlineEntries.push({ link: link, heading: heading });
      }
      text = text.trim();
      if (text) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "copy-section";
        button.dataset.heading = String(index);
        button.title = copyTitle;
        button.setAttribute("aria-label", t("copy.sectionLabel", { text: text }));
        heading.appendChild(button);
      }
    });

    // The wide layout has side columns only for a document with an outline;
    // without one the text keeps the single column (reader.css).
    if (outlineEntries.length < 2) {
      outlineEntries = [];
      elements.outlineList.replaceChildren();
      elements.outline.hidden = true;
      elements.readerPane.removeAttribute("data-outline");
      return;
    }
    elements.outlineList.replaceChildren(outline);
    elements.outline.hidden = false;
    elements.readerPane.setAttribute("data-outline", "");
  }

  // GitHub callouts ("alerts"). The icons are GitHub's Octicons (MIT), drawn
  // from these constants; nothing from the document goes into markup.
  var calloutKinds = {
    note: { title: "Note", path: "M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" },
    tip: { title: "Tip", path: "M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z" },
    important: { title: "Important", path: "M0 1.75C0 .784.784 0 1.75 0h12.5C15.216 0 16 .784 16 1.75v9.5A1.75 1.75 0 0 1 14.25 13H8.06l-2.573 2.573A1.458 1.458 0 0 1 3 14.543V13H1.75A1.75 1.75 0 0 1 0 11.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25Zm7 2.25v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z" },
    warning: { title: "Warning", path: "M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z" },
    caution: { title: "Caution", path: "M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" }
  };

  // GitHub's rules: only a quote at the top level of the document, the
  // marker alone on its first line in any case, and something after it. MD4C
  // has already dropped trailing spaces, leaving a <br> after the marker for
  // two or more. The titles stay in English, as on GitHub.
  function prepareCallouts() {
    Array.from(elements.article.children).forEach(function (quote) {
      if (quote.tagName !== "BLOCKQUOTE") {
        return;
      }
      var first = quote.firstElementChild;
      var marker = first && first.tagName === "P" ? first.firstChild : null;
      if (!marker || marker.nodeType !== Node.TEXT_NODE) {
        return;
      }
      var match = /^\[!(note|tip|important|warning|caution)\](?:\n|$)/i
        .exec(marker.data);
      if (!match) {
        return;
      }
      var rest = marker.data.slice(match[0].length);
      var lineEnded = match[0].charAt(match[0].length - 1) === "\n";
      var next = marker.nextSibling;
      if (!lineEnded && next && next.nodeName !== "BR") {
        return;
      }
      var hasBody = rest.trim() !== "" ||
        (lineEnded ? next : next && next.nextSibling) || first.nextElementSibling;
      if (!hasBody) {
        return;
      }

      var kind = match[1].toLowerCase();
      if (!lineEnded && next) {
        next.remove();
        if (first.firstChild === marker && marker.nextSibling &&
            marker.nextSibling.nodeType === Node.TEXT_NODE) {
          rest += marker.nextSibling.data.replace(/^\n/, "");
          marker.nextSibling.remove();
        }
      }
      if (rest) {
        marker.data = rest;
      } else {
        marker.remove();
      }
      if (!first.textContent.trim() && !first.querySelector("*")) {
        first.remove();
      }

      var box = document.createElement("div");
      box.className = "markdown-alert markdown-alert-" + kind;
      var title = document.createElement("p");
      title.className = "markdown-alert-title";
      var svgNs = "http://www.w3.org/2000/svg";
      var icon = document.createElementNS(svgNs, "svg");
      icon.setAttribute("viewBox", "0 0 16 16");
      icon.setAttribute("width", "16");
      icon.setAttribute("height", "16");
      icon.setAttribute("aria-hidden", "true");
      var path = document.createElementNS(svgNs, "path");
      path.setAttribute("d", calloutKinds[kind].path);
      icon.appendChild(path);
      title.append(icon, calloutKinds[kind].title);
      box.appendChild(title);
      while (quote.firstChild) {
        box.appendChild(quote.firstChild);
      }
      quote.replaceWith(box);
    });
  }

  // Footnotes, as GitHub shows them. MD4C has no footnotes and leaves both
  // halves as text (third_party/md4c keeps "[^label]:" lines out of link
  // definitions for this). A paragraph whose lines start "[^label]:" holds
  // definitions; "[^label]" elsewhere is a reference when that label is
  // defined. Notes are numbered in the order they are first referenced, and
  // a definition nothing refers to is left out, as on GitHub. Only nodes
  // move; no document text is parsed as markup.
  var footnoteDefinitionStart = /(^|\n)\[\^([^\]\s]+)\]:[ \t]*/g;
  var footnoteReference = /\[\^([^\]\s]+)\]/g;

  function readFootnoteDefinitions(paragraph) {
    var first = paragraph.firstChild;
    if (!first || first.nodeType !== Node.TEXT_NODE ||
        !/^\[\^[^\]\s]+\]:/.test(first.data)) {
      return null;
    }
    var definitions = [];
    var current = null;
    Array.from(paragraph.childNodes).forEach(function (node) {
      if (node.nodeType !== Node.TEXT_NODE) {
        current.nodes.push(node);
        return;
      }
      var data = node.data;
      var last = 0;
      var match;
      footnoteDefinitionStart.lastIndex = 0;
      while ((match = footnoteDefinitionStart.exec(data))) {
        // A definition starts a line: the start of the paragraph, or after a
        // line break inside the text.
        if (match.index === 0 && !match[1] && node !== first) {
          continue;
        }
        if (current && match.index > last) {
          current.nodes.push(document.createTextNode(data.slice(last, match.index)));
        }
        current = { label: match[2].toLowerCase(), nodes: [] };
        definitions.push(current);
        last = match.index + match[0].length;
      }
      if (last < data.length) {
        current.nodes.push(document.createTextNode(data.slice(last)));
      }
    });
    return definitions;
  }

  function footnoteSkipped(node) {
    return !!node.parentElement.closest("pre, code, a, x-equation, svg");
  }

  function linkFootnoteReferences(root, definitions, notes) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var texts = [];
    for (var node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.data.indexOf("[^") >= 0 && !footnoteSkipped(node)) {
        texts.push(node);
      }
    }
    texts.forEach(function (text) {
      var data = text.data;
      var pieces = [];
      var last = 0;
      var match;
      footnoteReference.lastIndex = 0;
      while ((match = footnoteReference.exec(data))) {
        var label = match[1].toLowerCase();
        if (!definitions.has(label)) {
          continue;
        }
        var note = notes.get(label);
        if (!note) {
          note = { number: notes.size + 1, label: label, references: 0 };
          notes.set(label, note);
        }
        note.references += 1;
        var link = document.createElement("a");
        link.href = "#fn:" + note.number;
        link.id = "fnref:" + note.number +
          (note.references > 1 ? ":" + note.references : "");
        link.className = "footnote-ref";
        link.textContent = String(note.number);
        var sup = document.createElement("sup");
        sup.appendChild(link);
        pieces.push(data.slice(last, match.index), sup);
        last = match.index + match[0].length;
      }
      if (pieces.length) {
        pieces.push(data.slice(last));
        text.replaceWith.apply(text, pieces.filter(function (piece) {
          return piece !== "";
        }));
      }
    });
  }

  function prepareFootnotes() {
    var definitions = new Map();
    Array.from(elements.article.querySelectorAll("p")).forEach(function (paragraph) {
      if (paragraph.closest("li, table")) {
        return;
      }
      var found = readFootnoteDefinitions(paragraph);
      if (!found) {
        return;
      }
      found.forEach(function (definition) {
        // The first definition of a label wins.
        if (!definitions.has(definition.label)) {
          definitions.set(definition.label, definition.nodes);
        }
      });
      paragraph.remove();
    });
    if (!definitions.size) {
      return;
    }

    var notes = new Map();
    linkFootnoteReferences(elements.article, definitions, notes);
    if (!notes.size) {
      return;
    }
    var list = document.createElement("ol");
    // A note can refer to another note, which then joins the end of the list;
    // forEach also visits the notes added while it runs.
    var ordered = [];
    notes.forEach(function (note, label) {
      var body = document.createElement("p");
      definitions.get(label).forEach(function (node) {
        body.appendChild(node);
      });
      linkFootnoteReferences(body, definitions, notes);
      ordered.push({ note: note, body: body });
    });
    ordered.forEach(function (entry) {
      var item = document.createElement("li");
      item.id = "fn:" + entry.note.number;
      var body = entry.body;
      while (body.lastChild && body.lastChild.nodeType === Node.TEXT_NODE &&
             !body.lastChild.data.trim()) {
        body.lastChild.remove();
      }
      for (var reference = 1; reference <= entry.note.references; reference += 1) {
        var back = document.createElement("a");
        back.href = "#fnref:" + entry.note.number +
          (reference > 1 ? ":" + reference : "");
        back.className = "footnote-backref";
        back.setAttribute("aria-label", "Back to reference " + entry.note.number +
          (reference > 1 ? "-" + reference : ""));
        back.textContent = "↩";
        if (reference > 1) {
          var count = document.createElement("sup");
          count.textContent = String(reference);
          back.appendChild(count);
        }
        body.append(" ", back);
      }
      item.appendChild(body);
      list.appendChild(item);
    });
    var section = document.createElement("section");
    section.className = "footnotes";
    section.setAttribute("aria-label", "Footnotes");
    section.appendChild(list);
    elements.article.appendChild(section);
  }

  function prepareDiagrams() {
    var blocks = Array.from(
      elements.article.querySelectorAll("pre > code.language-mermaid")
    );
    blocks.forEach(function (code, index) {
      var pre = code.parentElement;
      var figure = document.createElement("figure");
      figure.className = "diagram";
      figure.setAttribute("aria-label", t("diagram.label"));
      if (index >= 50) {
        // No source is kept, so renderDiagrams leaves this message in place.
        renderDiagramError(figure, "diagram.limitTitle", "diagram.limitDetail");
      } else {
        figure._leanmarkSource = code.textContent || "";
      }
      pre.replaceWith(figure);
      createFigureFrame(figure, "diagram");
    });
  }

  function setExpandable(figure, expandable) {
    var frame = figure.parentElement;
    if (frame && frame.classList.contains("figure-frame")) {
      if (expandable) {
        frame.dataset.expandable = "";
      } else {
        frame.removeAttribute("data-expandable");
      }
    }
  }

  function loadMermaid() {
    if (window.mermaid) {
      return Promise.resolve(window.mermaid);
    }
    if (mermaidLoader) {
      return mermaidLoader;
    }

    mermaidLoader = new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = "/vendor/mermaid.min.js";
      script.addEventListener("load", function () {
        if (window.mermaid) {
          resolve(window.mermaid);
        } else {
          reject(new Error("Mermaid did not initialize."));
        }
      }, { once: true });
      script.addEventListener("error", function () {
        reject(new Error("The local Mermaid bundle could not be loaded."));
      }, { once: true });
      document.head.appendChild(script);
    });
    return mermaidLoader;
  }

  var katexLoader = null;

  // KaTeX is only fetched when the document has math, like Mermaid.
  function loadKatex() {
    if (window.katex) {
      return Promise.resolve(window.katex);
    }
    if (katexLoader) {
      return katexLoader;
    }
    katexLoader = new Promise(function (resolve, reject) {
      var style = document.createElement("link");
      style.rel = "stylesheet";
      style.href = "/vendor/katex/katex.min.css";
      document.head.appendChild(style);
      var script = document.createElement("script");
      script.src = "/vendor/katex/katex.min.js";
      script.addEventListener("load", function () {
        if (window.katex) {
          resolve(window.katex);
        } else {
          reject(new Error("KaTeX did not initialize."));
        }
      }, { once: true });
      script.addEventListener("error", function () {
        reject(new Error("The local KaTeX bundle could not be loaded."));
      }, { once: true });
      document.head.appendChild(script);
    });
    return katexLoader;
  }

  async function renderMath() {
    var equations = Array.from(elements.article.querySelectorAll("x-equation"));
    if (!equations.length) {
      return;
    }
    document.documentElement.dataset.mathState = "loading";
    try {
      var katex = await loadKatex();
      equations.forEach(function (equation) {
        var source = equation.textContent || "";
        // A formula KaTeX cannot read keeps its source, in the theme's
        // danger colour, and the rest of the page still renders.
        katex.render(source, equation, {
          displayMode: equation.getAttribute("type") === "display",
          throwOnError: false,
          errorColor: "var(--danger-500)",
          trust: false,
          maxExpand: 1000
        });
      });
      document.documentElement.dataset.mathState = "ready";
    } catch (error) {
      // The raw TeX stays readable when the bundle cannot load.
      document.documentElement.dataset.mathState = "failed";
    }
  }

  // Syntax colours for fenced code with a language tag. highlight.js loads
  // only when a document has such a block, like Mermaid and KaTeX, so a
  // document without code starts exactly as before.
  var highlightLoader = null;
  var highlightBlockLimit = 100000;
  var highlightTotalLimit = 2000000;

  function loadHighlighter() {
    if (window.hljs) {
      return Promise.resolve(window.hljs);
    }
    if (highlightLoader) {
      return highlightLoader;
    }
    highlightLoader = new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = "/vendor/highlight/highlight.min.js";
      script.addEventListener("load", function () {
        if (window.hljs) {
          resolve(window.hljs);
        } else {
          reject(new Error("highlight.js did not initialize."));
        }
      }, { once: true });
      script.addEventListener("error", function () {
        reject(new Error("The local highlight.js bundle could not be loaded."));
      }, { once: true });
      document.head.appendChild(script);
    });
    return highlightLoader;
  }

  // Plain text needs no colours, so it does not load highlight.js either.
  var plainLanguages = ["text", "txt", "plain", "plaintext"];

  function codeLanguage(code) {
    var match = /(?:^|\s)language-([^\s]+)/.exec(code.className);
    var language = match ? match[1] : "";
    return plainLanguages.indexOf(language.toLowerCase()) >= 0 ? "" : language;
  }

  // highlight.js escapes the code it is given. Its markup still only reaches
  // the page through an inert <template> and this check: nothing but <span>
  // elements with a class attribute, and exactly the original text.
  function applyHighlight(code, markup, text) {
    var template = document.createElement("template");
    template.innerHTML = markup;
    var elementsOk = Array.from(template.content.querySelectorAll("*"))
      .every(function (element) {
        return element.tagName === "SPAN" && element.attributes.length === 1 &&
          /^(?:hljs|language)-[\w-]+(?: [\w-]+)*$/.test(element.getAttribute("class") || "");
      });
    if (!elementsOk || template.content.textContent !== text) {
      return false;
    }
    code.replaceChildren(template.content);
    return true;
  }

  async function highlightCode() {
    var blocks = Array.from(elements.article.querySelectorAll("pre > code"))
      .filter(function (code) {
        return codeLanguage(code) !== "";
      });
    if (!blocks.length) {
      return;
    }
    document.documentElement.dataset.codeState = "loading";
    var hljs;
    try {
      hljs = await loadHighlighter();
    } catch (_error) {
      // The code stays readable, just without colours.
      document.documentElement.dataset.codeState = "failed";
      return;
    }
    // Blocks of a document replaced meanwhile are no longer in the page;
    // colouring them changes nothing on screen.
    var budget = highlightTotalLimit;
    blocks.forEach(function (code) {
      var language = codeLanguage(code);
      var text = code.textContent || "";
      if (!hljs.getLanguage(language) ||
          text.length > highlightBlockLimit || text.length > budget) {
        return;
      }
      budget -= text.length;
      try {
        var result = hljs.highlight(text, { language: language, ignoreIllegals: true });
        if (applyHighlight(code, result.value, text)) {
          code.classList.add("hljs");
        }
      } catch (_error) {
        // A block highlight.js cannot read stays plain.
      }
    });
    document.documentElement.dataset.codeState = "ready";
  }

  // One copy button for every code block. It shows over the block under the
  // pointer, or the block reached with Tab, copies that block's own text
  // (never the colour markup), and says "Copied" for a moment. The host
  // writes the clipboard, as for section copy; a host without copy-text
  // leaves it to the page's own clipboard path. A block gets only a tab stop:
  // an element on every block is what made long documents heavy.
  function prepareCodeBlocks() {
    elements.article.querySelectorAll("pre").forEach(function (pre) {
      if (pre.querySelector(":scope > code")) {
        pre.tabIndex = 0;
      }
    });
    // Let go of the last document's blocks, or they keep its page alive.
    codeCopy.pre = codeCopy.hover = codeCopy.focus = null;
    clearCodeCopied();
    updateCodeCopy();
    labelCodeButton(elements.codeCopyButton);
  }

  function codeBlockAt(node) {
    var pre = node && node.closest ? node.closest("pre") : null;
    return pre && pre.querySelector(":scope > code") ? pre : null;
  }

  // Focus from the keyboard shows the button; a click into the block to
  // select text does not keep it once the pointer leaves. An engine without
  // :focus-visible shows it for any focus.
  function focusedByKeyboard(element) {
    try {
      return element.matches(":focus-visible");
    } catch (_error) {
      return true;
    }
  }

  // The block the button serves: the one under the pointer, else the one with
  // keyboard focus. While the button has keyboard focus it stays where it is.
  function updateCodeCopy() {
    var host = elements.codeCopy;
    var button = elements.codeCopyButton;
    var target = document.activeElement === button && focusedByKeyboard(button)
      ? codeCopy.pre
      : codeCopy.hover || codeCopy.focus;
    if (!target) {
      host.removeAttribute("data-shown");
      host.setAttribute("aria-hidden", "true");
      return;
    }
    if (target !== codeCopy.pre) {
      clearCodeCopied();
      codeCopy.pre = target;
    }
    placeCodeCopy();
    host.setAttribute("data-shown", "");
    host.removeAttribute("aria-hidden");
  }

  // The holder takes the block's border box. Both are measured on screen and
  // the difference is turned back into the column's CSS pixels by the
  // button's own on-screen size, which covers CSS zoom and the scale fallback.
  function placeCodeCopy() {
    var host = elements.codeCopy;
    var button = elements.codeCopyButton;
    host.style.top = "0px";
    host.style.left = "0px";
    var origin = host.getBoundingClientRect();
    var block = codeCopy.pre.getBoundingClientRect();
    var scale = button.getBoundingClientRect().width / button.offsetWidth;
    host.style.top = (block.top - origin.top) / scale + "px";
    host.style.left = (block.left - origin.left) / scale + "px";
    host.style.width = block.width / scale + "px";
  }

  // Zoom, the window, the settings panel, or late images and diagrams can
  // move the block under the button.
  function keepCodeCopyPlaced() {
    if (codeCopy.pre) {
      placeCodeCopy();
    }
  }

  function handleCodePointerOver(event) {
    var pre = codeBlockAt(event.target);
    if (pre !== codeCopy.hover) {
      codeCopy.hover = pre;
      updateCodeCopy();
    }
  }

  // Moving within the block or onto the button keeps it; anywhere else
  // hides it.
  function handleCodePointerOut(event) {
    var to = event.relatedTarget;
    if (to && (elements.codeCopy.contains(to) || codeBlockAt(to) === codeCopy.hover)) {
      return;
    }
    codeCopy.hover = null;
    updateCodeCopy();
  }

  function handleCodeFocusIn(event) {
    var pre = codeBlockAt(event.target);
    codeCopy.focus = pre && focusedByKeyboard(pre) ? pre : null;
    updateCodeCopy();
  }

  function handleCodeFocusOut(event) {
    if (event.relatedTarget === elements.codeCopyButton) {
      return;
    }
    codeCopy.focus = null;
    updateCodeCopy();
  }

  // The button is not next to its block in the page, so Tab is steered: from
  // the block to the button, and from the button on as if from the block.
  function handleCodeTab(event) {
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey ||
        !codeCopy.pre) {
      return;
    }
    if (event.currentTarget === elements.codeCopyButton) {
      if (event.shiftKey) {
        event.preventDefault();
      }
      // Without preventDefault the browser's own Tab then moves on from
      // the block.
      codeCopy.pre.focus();
    } else if (!event.shiftKey && codeCopy.focus === codeCopy.pre) {
      event.preventDefault();
      elements.codeCopyButton.focus();
    }
  }

  function labelCodeButton(button) {
    button.title = t("code.copy");
    button.setAttribute("aria-label", t("code.copy"));
  }

  function clearCodeCopied() {
    window.clearTimeout(codeCopy.timer);
    elements.codeCopyButton.removeAttribute("data-copied");
    elements.codeCopyStatus.textContent = "";
  }

  // The visible "Copied" sits beside the button, outside it, so the button
  // keeps one accessible name and the status is read once by the live region.
  // A copy that ends after the button moved to another block marks nothing.
  function confirmCodeCopy(pre) {
    announce(t("code.copied"));
    if (pre !== codeCopy.pre) {
      return;
    }
    clearCodeCopied();
    elements.codeCopyButton.dataset.copied = "true";
    elements.codeCopyStatus.textContent = t("copy.copied");
    codeCopy.timer = window.setTimeout(clearCodeCopied, 1500);
  }

  function copyCode() {
    var pre = codeCopy.pre;
    if (!pre) {
      return;
    }
    var code = pre.querySelector(":scope > code");
    // MD4C ends every block with a newline; the copy is the code without it,
    // as on GitHub.
    var text = (code.textContent || "").replace(/\n$/, "");
    if (text.length > copyTextLimit) {
      showStatus(t("copy.failed"), "error");
      return;
    }
    if (hostCopiesText) {
      nextCopyRequest += 1;
      copyRequests.set(nextCopyRequest, { pre: pre, code: true });
      post("copy-text|" + nextCopyRequest + "|" + text);
      return;
    }
    writeClipboardText(text).then(function () {
      confirmCodeCopy(pre);
    }, function () {
      showStatus(t("copy.failed"), "error");
    });
  }

  // The keys stay on the figure so a language change can write it again.
  function renderDiagramError(figure, titleKey, detailKey) {
    setExpandable(figure, false);
    figure.className = "diagram diagram-error";
    figure.replaceChildren();
    figure._leanmarkError = [titleKey, detailKey];
    var heading = document.createElement("strong");
    heading.textContent = t(titleKey);
    var message = document.createElement("span");
    message.textContent = t(detailKey);
    figure.append(heading, message);
  }

  function placeDiagram(figure, rendered) {
    if (rendered.error) {
      renderDiagramError(figure, rendered.error + "Title", rendered.error + "Detail");
      return;
    }
    figure.className = "diagram";
    figure._leanmarkError = null;
    figure.innerHTML = rendered.svg;
    var svg = figure.querySelector("svg");
    if (svg) {
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", t("diagram.label"));
      svg.removeAttribute("height");
      setExpandable(figure, true);
    }
    if (typeof rendered.bindFunctions === "function") {
      rendered.bindFunctions(figure);
    }
  }

  async function renderDiagrams() {
    var figures = Array.from(elements.article.querySelectorAll(".diagram"))
      .filter(function (figure) {
        return typeof figure._leanmarkSource === "string";
      });
    var generation = ++diagramGeneration;
    closeViewer(false);
    if (!figures.length) {
      document.documentElement.dataset.renderState = "ready";
      return;
    }

    document.documentElement.dataset.renderState = "diagrams";
    try {
      var mermaid = await loadMermaid();
      if (generation !== diagramGeneration) {
        return;
      }
      var diagramLook = diagramTheme();
      drawnDiagramLook = JSON.stringify(diagramLook);
      var diagramConfig = {
        startOnLoad: false,
        securityLevel: "strict",
        suppressErrorRendering: true,
        theme: diagramLook.theme,
        fontFamily: "IBM Plex Sans, Segoe UI, sans-serif"
      };
      if (diagramLook.themeVariables) {
        diagramConfig.themeVariables = diagramLook.themeVariables;
      }
      mermaid.initialize(diagramConfig);

      // Mermaid measures its labels as it draws, and each measurement lays the
      // page out again if anything changed since the last. So it draws in an
      // area of its own that nothing else depends on, and the finished
      // diagrams go into the document together, not each before the next is
      // measured. The browser paints nothing between them either way.
      var workspace = document.createElement("div");
      workspace.className = "diagram-workspace";
      document.body.appendChild(workspace);
      var drawn = [];
      try {
        for (var index = 0; index < figures.length; index += 1) {
          var source = figures[index]._leanmarkSource;
          if (source.length > 100000) {
            drawn.push({ error: "diagram.tooLarge" });
            continue;
          }
          try {
            drawn.push(await mermaid.render(
              "leanmark-diagram-" + generation + "-" + index,
              source,
              workspace
            ));
          } catch (_diagramError) {
            drawn.push({ error: "diagram.failed" });
          }
          if (generation !== diagramGeneration) {
            return;
          }
        }
      } finally {
        workspace.remove();
      }
      figures.forEach(function (figure, index) {
        placeDiagram(figure, drawn[index]);
      });
    } catch (_loadError) {
      figures.forEach(function (figure) {
        renderDiagramError(figure, "diagram.unavailableTitle", "diagram.unavailableDetail");
      });
    }
    if (generation === diagramGeneration) {
      document.documentElement.dataset.renderState = "ready";
    }
  }

  function renderDocument(data) {
    var tabId = Number(data.tabId) || 0;
    var sameDocument = !!currentPath && currentPath === data.path &&
      tabId === displayedTabId;
    var keepPosition = sameDocument;
    var ratio = sameDocument ? scrollRatio() : 0;
    if (tabId !== displayedTabId) {
      rememberScroll();
      if (savedScroll.has(tabId)) {
        ratio = savedScroll.get(tabId);
        savedScroll.delete(tabId);
        keepPosition = true;
      }
    }
    // A followed link replaces the document in the same tab: it starts at the
    // place the host remembers for it, or at the top. A reload that comes
    // before the reader moved starts at the remembered place again.
    savePlace();
    var place = keepPosition && !(sameDocument && heldPlace) ? "" : data.place;
    releasePlace();
    placeIndex = null;
    placeMoved = false;
    forgottenAt = null;
    placeKey = typeof data.placeKey === "string" && /^[0-9a-f]{16}$/.test(data.placeKey)
      ? data.placeKey
      : "";
    if (!sameDocument) {
      knownPlace = typeof data.place === "string" ? data.place : "";
    }

    closeViewer(false);
    clearSearch();
    diagramGeneration += 1;
    drawnDiagramLook = "";
    displayedTabId = tabId;
    currentPath = data.path || "";
    documentAssetBase = selectDocumentAssetBase(data.documentBaseUrl);
    applyTheme(data.theme || currentTheme, false);
    documentView = { fileName: data.fileName || "", sourceBytes: data.sourceBytes };
    renderDocumentLine();
    elements.fileName.title = data.path || "";
    elements.article.innerHTML = data.html || "";

    prepareImages();
    prepareLinks();
    wrapTables();
    prepareCallouts();
    prepareFootnotes();
    prepareHeadings();
    prepareDiagrams();
    prepareCodeBlocks();
    renderMath();
    highlightCode();
    showReader();
    document.documentElement.dataset.renderState =
      data.hasMermaid ? "diagrams" : "ready";

    requestAnimationFrame(function () {
      var target = place ? resolvePlace(place) : null;
      if (target) {
        holdPlace(target);
      } else if (keepPosition) {
        scrollToRatio(ratio);
      } else {
        window.scrollTo(0, 0);
      }
      updateReadingMarks();
    });

    if (data.hasMermaid) {
      renderDiagrams().then(function () {
        if (heldPlace) {
          keepHeldPlace();
        } else if (keepPosition && !place) {
          scrollToRatio(ratio);
        }
        updateReadingMarks();
      });
    }
  }

  // Rendered-text copy for hosts that cannot read the source file. It follows
  // the same rule as the native copy: the heading through the next heading of
  // the same or a higher level.
  function renderedSectionText(index) {
    if (index < 0) {
      return elements.article.innerText.trim();
    }
    var heading = elements.article.querySelectorAll(headingSelector)[index];
    if (!heading) {
      return "";
    }
    var level = Number(heading.tagName.charAt(1));
    var parts = [heading.innerText];
    for (var node = heading.nextElementSibling; node; node = node.nextElementSibling) {
      if (/^H[1-6]$/.test(node.tagName) && Number(node.tagName.charAt(1)) <= level) {
        break;
      }
      parts.push(node.innerText);
    }
    return parts.join("\n\n").trim();
  }

  function copyWithCommand(text) {
    var copied = false;
    function fill(event) {
      event.clipboardData.setData("text/plain", text);
      event.preventDefault();
      copied = true;
    }
    document.addEventListener("copy", fill);
    try {
      document.execCommand("copy");
    } finally {
      document.removeEventListener("copy", fill);
    }
    return copied ? Promise.resolve() : Promise.reject(new Error("Copy failed."));
  }

  function writeClipboardText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () {
        return copyWithCommand(text);
      });
    }
    return copyWithCommand(text);
  }

  function announce(message) {
    elements.liveStatus.textContent = "";
    window.setTimeout(function () {
      elements.liveStatus.textContent = message;
    }, 30);
  }

  function confirmCopy(button, index) {
    var what = index < 0 ? "copy.document" : "copy.section";
    announce(t(what + (hostCopiesSource ? "AsMarkdown" : "AsText")));
    if (!button || !button.isConnected) {
      return;
    }
    button.dataset.copied = "true";
    if (button === elements.copyButton) {
      button.textContent = t("copy.copied");
    }
    window.setTimeout(function () {
      button.removeAttribute("data-copied");
      if (button === elements.copyButton) {
        button.textContent = t("copy.button");
      }
    }, 1500);
  }

  function copySection(index, button) {
    if (elements.readerPane.hidden || !Number.isInteger(index)) {
      return;
    }
    if (hostCopiesSource) {
      nextCopyRequest += 1;
      copyRequests.set(nextCopyRequest, { button: button, index: index });
      post("copy-source|" + nextCopyRequest + "|" + displayedTabId + "|" +
        index + "|" + renderedHeadingCount);
      return;
    }
    writeClipboardText(renderedSectionText(index)).then(function () {
      confirmCopy(button, index);
    }, function () {
      showStatus(t("copy.failed"), "error");
    });
  }

  function tabLabel(tab, duplicateNames) {
    if (!duplicateNames.has(tab.name.toLocaleLowerCase())) {
      return tab.name;
    }
    // Several README.md tabs are told apart by their folder name.
    var parts = tab.path.split(/[\\/]/).filter(Boolean);
    return parts.length > 1 ? tab.name + " · " + parts[parts.length - 2] : tab.name;
  }

  function renderTabs() {
    var visible = tabs.length > 1;
    elements.tabStrip.hidden = !visible;
    if (visible) {
      document.documentElement.setAttribute("data-tabs", "");
    } else {
      document.documentElement.removeAttribute("data-tabs");
    }

    var seen = new Set();
    var duplicates = new Set();
    tabs.forEach(function (tab) {
      var key = tab.name.toLocaleLowerCase();
      if (seen.has(key)) {
        duplicates.add(key);
      }
      seen.add(key);
    });

    var fragment = document.createDocumentFragment();
    tabs.forEach(function (tab) {
      var selected = tab.id === activeTabId;
      var item = document.createElement("div");
      item.className = "tab";
      item.setAttribute("role", "tab");
      item.setAttribute("aria-selected", selected ? "true" : "false");
      item.setAttribute("aria-controls", "readerPane");
      item.tabIndex = selected ? 0 : -1;
      item.dataset.tabId = String(tab.id);
      item.title = tab.path;
      var label = document.createElement("span");
      label.className = "tab-label";
      label.textContent = tabLabel(tab, duplicates);
      var close = document.createElement("button");
      close.type = "button";
      close.className = "tab-close";
      close.tabIndex = -1;
      close.title = t("tabs.close");
      close.setAttribute("aria-label", t("tabs.closeName", { name: tab.name }));
      item.append(label, close);
      fragment.appendChild(item);
    });
    elements.tabStrip.replaceChildren(fragment);

    var current = elements.tabStrip.querySelector('[aria-selected="true"]');
    if (visible && current) {
      current.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (focusTabAfterRender) {
        current.focus();
      }
    }
    focusTabAfterRender = false;
  }

  function receiveTabs(data) {
    var nextActive = Number(data.active) || 0;
    if (nextActive !== activeTabId) {
      rememberScroll();
    }
    tabs = (Array.isArray(data.tabs) ? data.tabs.slice(0, 1000) : [])
      .map(function (tab) {
        return {
          id: Number(tab && tab.id) || 0,
          name: String((tab && tab.name) || "Untitled"),
          path: String((tab && tab.path) || "")
        };
      })
      .filter(function (tab) {
        return tab.id > 0;
      });
    activeTabId = nextActive;
    var openIds = new Set(tabs.map(function (tab) { return tab.id; }));
    savedScroll.forEach(function (_ratio, id) {
      if (!openIds.has(id)) {
        savedScroll.delete(id);
      }
    });
    renderTabs();
  }

  function tabIdFrom(target) {
    var tab = target && target.closest ? target.closest(".tab") : null;
    return tab ? Number(tab.dataset.tabId) || 0 : 0;
  }

  function selectTab(id, moveFocus) {
    if (!id || id === activeTabId) {
      return;
    }
    focusTabAfterRender = !!moveFocus;
    post("tab-activate|" + id);
  }

  function closeTab(id) {
    if (id) {
      post("tab-close|" + id);
    }
  }

  function cycleTab(direction) {
    if (tabs.length < 2) {
      return;
    }
    var index = tabs.findIndex(function (tab) {
      return tab.id === activeTabId;
    });
    var next = (Math.max(0, index) + direction + tabs.length) % tabs.length;
    selectTab(tabs[next].id, false);
  }

  // Text inside the article takes the search colours of the article itself.
  // An engine that does not say so gets a rule for each element. The rule is
  // not in reader.css: even switched off, the browser would try it on every
  // element of every document.
  function setHighlightRules() {
    if (!window.Highlight || !window.CSS || !CSS.highlights) {
      return;
    }
    // Not in the reader pane: that is still hidden, and hidden text reports
    // no inherited highlight.
    var article = document.createElement("div");
    article.className = "article";
    var probe = document.createElement("span");
    article.appendChild(probe);
    document.body.appendChild(article);
    var pseudo = "::highlight(leanmark-find)";
    var own = window.getComputedStyle(article, pseudo).backgroundColor;
    var inherited = window.getComputedStyle(probe, pseudo).backgroundColor;
    var plain = window.getComputedStyle(article).backgroundColor;
    article.remove();
    if (own && own !== plain && inherited === own) {
      return;
    }
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(
      ".article *::highlight(leanmark-find)" +
      "{background:var(--find);color:var(--find-text)}" +
      ".article *::highlight(leanmark-find-current)" +
      "{background:var(--find-current);color:var(--find-text)}");
    document.adoptedStyleSheets = document.adoptedStyleSheets.concat(sheet);
  }

  function clearSearch() {
    if (window.CSS && CSS.highlights) {
      CSS.highlights.delete("leanmark-find");
      CSS.highlights.delete("leanmark-find-current");
    }
    searchRanges = [];
    currentSearchIndex = -1;
    elements.findCount.textContent = "";
  }

  function updateSearch() {
    clearSearch();
    var query = elements.findInput.value.trim().toLocaleLowerCase();
    if (!query || elements.readerPane.hidden) {
      return;
    }
    if (!window.Highlight || !CSS.highlights) {
      elements.findCount.textContent = t("find.pressEnter");
      return;
    }

    // toLocaleLowerCase is many times slower than toLowerCase in WebKit, and
    // JavaScript gives them different results only in Turkish, Azerbaijani and
    // Lithuanian, whose special letters are these three.
    var special = "I\u0130\u00cc";
    var localeCase = special.toLocaleLowerCase() !== special.toLowerCase();
    var walker = document.createTreeWalker(elements.article, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode()) && searchRanges.length < 2000) {
      var haystack = localeCase
        ? node.nodeValue.toLocaleLowerCase()
        : node.nodeValue.toLowerCase();
      // Only text that holds a match needs its place in the page checked.
      if (haystack.indexOf(query) === -1 ||
          node.parentElement.closest("svg, script, style, .diagram, .katex-mathml")) {
        continue;
      }
      var start = 0;
      while ((start = haystack.indexOf(query, start)) !== -1 &&
             searchRanges.length < 2000) {
        var range = new Range();
        range.setStart(node, start);
        range.setEnd(node, start + query.length);
        searchRanges.push(range);
        start += Math.max(1, query.length);
      }
    }

    var allMatches = new Highlight();
    searchRanges.forEach(function (range) {
      allMatches.add(range);
    });
    CSS.highlights.set("leanmark-find", allMatches);
    if (searchRanges.length) {
      selectSearchResult(0);
    } else {
      elements.findCount.textContent = "0";
    }
  }

  function selectSearchResult(index) {
    if (!searchRanges.length) {
      return;
    }
    currentSearchIndex =
      (index + searchRanges.length) % searchRanges.length;
    var range = searchRanges[currentSearchIndex];
    var current = new Highlight();
    current.add(range);
    CSS.highlights.set("leanmark-find-current", current);
    elements.findCount.textContent =
      String(currentSearchIndex + 1) + "/" + String(searchRanges.length);
    var target = range.startContainer.parentElement;
    if (target) {
      target.scrollIntoView({ block: "center" });
    }
  }

  function moveSearch(direction) {
    if (searchTimer) {
      window.clearTimeout(searchTimer);
      searchTimer = 0;
      updateSearch();
      // The new search already selected its first match.
      if (searchRanges.length && direction > 0) {
        return;
      }
    }
    if (!elements.findInput.value.trim()) {
      elements.findInput.focus();
      return;
    }
    if (!searchRanges.length) {
      if (!window.Highlight || !CSS.highlights) {
        window.find(
          elements.findInput.value,
          false,
          direction < 0,
          true,
          false,
          false,
          false
        );
      }
      return;
    }
    selectSearchResult(currentSearchIndex + direction);
  }

  function showStatus(message, tone) {
    window.clearTimeout(toastTimer);
    elements.status.textContent = message;
    elements.status.dataset.tone = tone || "info";
    elements.status.hidden = false;
    toastTimer = window.setTimeout(function () {
      elements.status.hidden = true;
    }, tone === "warning" || tone === "error" ? 8000 : 5000);
  }

  function readingPercent() {
    var available = document.documentElement.scrollHeight - window.innerHeight;
    return available <= 0
      ? 100
      : Math.max(0, Math.min(100, window.scrollY / available * 100));
  }

  function showReadingProgress(percent) {
    elements.progress.style.width = percent.toFixed(2) + "%";
    elements.progress.setAttribute("aria-valuenow", String(Math.round(percent)));
  }

  // The progress line and the outline's current entry. The progress is read
  // before either is written: written first, it made the browser lay the page
  // out again for the outline.
  function updateReadingMarks() {
    var percent = readingPercent();
    updateOutlineCurrent();
    showReadingProgress(percent);
  }

  // The current section, as in LeanDoc's outline: the last heading at or
  // above the reading line, a quarter of the way down the page below the
  // toolbar (at least 48 px), or the first entry at the top of the page.
  // Headings are in document order, so a binary search finds it.
  function updateOutlineCurrent() {
    if (!outlineEntries.length || elements.readerPane.hidden) {
      return;
    }
    if (pinnedOutline) {
      if (pinnedOutline.scrollY === null ||
          Math.abs(window.scrollY - pinnedOutline.scrollY) <= window.innerHeight / 2) {
        return;
      }
      releaseOutlinePin();
    }
    var toolbar = elements.chrome.getBoundingClientRect().bottom;
    var line = toolbar + Math.max(48, (window.innerHeight - toolbar) * 0.25);
    var low = 0;
    var high = outlineEntries.length - 1;
    var found = 0;
    while (low <= high) {
      var middle = (low + high) >> 1;
      if (outlineEntries[middle].heading.getBoundingClientRect().top <= line) {
        found = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    setOutlineCurrent(window.scrollY <= 1 ? 0 : found);
  }

  function setOutlineCurrent(index) {
    var entry = outlineEntries[index];
    if (index !== currentOutlineIndex) {
      var previous = outlineEntries[currentOutlineIndex];
      if (previous) {
        previous.link.removeAttribute("aria-current");
      }
      currentOutlineIndex = index;
      if (entry) {
        entry.link.setAttribute("aria-current", "location");
        keepOutlineEntryInView(entry.link);
      }
    } else if (entry && outlineNeedsReveal) {
      keepOutlineEntryInView(entry.link);
    }
    outlineNeedsReveal = false;
  }

  // An outline taller than its column scrolls on its own. When the current
  // entry is outside its visible part, scroll it a third of the way down;
  // otherwise leave the outline where the reader put it. Rectangles are on
  // screen, scrollTop is in the outline's own pixels, and the two differ by
  // the document zoom, so the outline's own size converts between them.
  function keepOutlineEntryInView(link) {
    var outline = elements.outline;
    if (outline.hidden || outline.scrollHeight <= outline.clientHeight) {
      return;
    }
    var box = outline.getBoundingClientRect();
    var scale = box.height / outline.clientHeight || 1;
    var rect = link.getBoundingClientRect();
    var top = (rect.top - box.top) / scale;
    var bottom = (rect.bottom - box.top) / scale;
    if (top < 0 || bottom > outline.clientHeight) {
      outline.scrollTop = Math.max(0, outline.scrollTop + top - outline.clientHeight / 3);
    }
  }

  // A clicked entry stays current, even when its heading is too near the end
  // to reach the reading line, until the page moves more than half a window
  // or the reader uses the wheel, touch, a pointer, or a key.
  var unpinEvents = ["wheel", "touchstart", "pointerdown", "keydown"];

  function pinOutline(index) {
    releaseOutlinePin();
    setOutlineCurrent(index);
    pinnedOutline = { index: index, scrollY: null };
    unpinEvents.forEach(function (type) {
      window.addEventListener(type, releaseOutlinePin, { capture: true, passive: true });
    });
    // The link's jump to its heading runs after this click handler.
    requestAnimationFrame(function () {
      if (pinnedOutline && pinnedOutline.scrollY === null) {
        pinnedOutline.scrollY = window.scrollY;
      }
    });
  }

  function releaseOutlinePin() {
    if (!pinnedOutline) {
      return;
    }
    pinnedOutline = null;
    unpinEvents.forEach(function (type) {
      window.removeEventListener(type, releaseOutlinePin, { capture: true, passive: true });
    });
    scheduleReadingProgress();
  }

  function showIndicator(text) {
    window.clearTimeout(zoomIndicatorTimer);
    elements.zoomIndicator.textContent = text;
    elements.zoomIndicator.hidden = false;
    announce(text);
    zoomIndicatorTimer = window.setTimeout(function () {
      elements.zoomIndicator.hidden = true;
    }, 1200);
  }

  function showZoomLevel(percent) {
    if (!Number.isFinite(percent) || percent <= 0) {
      return;
    }
    showIndicator(t("zoom.level", { level: String(Math.round(percent)) + "%" }));
  }

  function zoomPage(action) {
    post("zoom|" + action);
  }

  // Ctrl+wheel and trackpad pinch in the viewer arrive as many small wheel
  // events. Collect them so one notch or a short pinch moves one zoom step.
  // The page itself has no wheel listener: a blocking one would make every
  // scroll wait for the main thread.
  function wheelZoomDirection(event) {
    var now = event.timeStamp || Date.now();
    if (now - wheelZoomTime > 300) {
      wheelZoomDelta = 0;
    }
    wheelZoomTime = now;
    var scale = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1;
    wheelZoomDelta += event.deltaY * scale;
    if (Math.abs(wheelZoomDelta) < 50) {
      return 0;
    }
    var direction = wheelZoomDelta < 0 ? 1 : -1;
    wheelZoomDelta = 0;
    return direction;
  }

  function figureNaturalSize(content) {
    var rect = content.getBoundingClientRect();
    var width = 0;
    var height = 0;
    if (content.tagName === "IMG") {
      width = content.naturalWidth;
      height = content.naturalHeight;
    } else if (content.viewBox && content.viewBox.baseVal) {
      width = content.viewBox.baseVal.width;
      height = content.viewBox.baseVal.height;
    }
    if (!(width > 0 && height > 0)) {
      width = rect.width;
      height = rect.height;
    }
    return { width: Math.max(1, width), height: Math.max(1, height), rect: rect };
  }

  function viewerFitScale() {
    var state = viewerState;
    // offsetWidth and offsetHeight include any scrollbars, which a zoomed
    // figure shows and a fitted one does not.
    var availableWidth = elements.viewerStage.offsetWidth - viewerPadding * 2;
    var availableHeight = elements.viewerStage.offsetHeight - viewerPadding * 2;
    var fit = Math.min(
      availableWidth / state.width,
      availableHeight / state.height
    );
    // Vector figures stay sharp when enlarged; photos and screenshots are not
    // blown up past their own pixels unless the reader zooms in on purpose.
    fit = Math.min(fit, state.vector ? 4 : 1);
    return Math.max(viewerLevels[0], fit);
  }

  function setViewerScale(scale, mode, focusX, focusY) {
    var state = viewerState;
    if (!state) {
      return;
    }
    var stage = elements.viewerStage;
    scale = Math.min(viewerLevels[viewerLevels.length - 1],
      Math.max(viewerLevels[0], scale));
    if (focusX === undefined) {
      focusX = stage.clientWidth / 2;
      focusY = stage.clientHeight / 2;
    }
    // Keep the point under the pointer (or the middle of the view) in place.
    var canvas = elements.viewerCanvas;
    var pointX = (stage.scrollLeft + focusX - canvas.offsetLeft - viewerPadding) /
      state.scale;
    var pointY = (stage.scrollTop + focusY - canvas.offsetTop - viewerPadding) /
      state.scale;

    state.scale = scale;
    state.mode = mode;
    // The canvas is a plain block sized here, and the figure fills it, so the
    // scrollable area never depends on how an engine sizes an outer <svg>.
    canvas.style.width = state.width * scale + viewerPadding * 2 + "px";
    canvas.style.height = state.height * scale + viewerPadding * 2 + "px";
    stage.scrollLeft = pointX * scale + canvas.offsetLeft + viewerPadding - focusX;
    stage.scrollTop = pointY * scale + canvas.offsetTop + viewerPadding - focusY;

    elements.viewerLevel.textContent = String(Math.round(scale * 100)) + "%";
    elements.viewer.dataset.mode = mode;
  }

  function stepViewerZoom(direction, focusX, focusY) {
    var state = viewerState;
    if (!state) {
      return;
    }
    var next = state.scale;
    if (direction > 0) {
      next = viewerLevels.find(function (level) {
        return level > state.scale + 0.001;
      }) || viewerLevels[viewerLevels.length - 1];
    } else {
      for (var index = viewerLevels.length - 1; index >= 0; index -= 1) {
        if (viewerLevels[index] < state.scale - 0.001) {
          next = viewerLevels[index];
          break;
        }
      }
    }
    setViewerScale(next, "zoom", focusX, focusY);
    announce(t("zoom.level", { level: elements.viewerLevel.textContent }));
  }

  function viewerAction(action, focusX, focusY) {
    if (action === "in") {
      stepViewerZoom(1, focusX, focusY);
    } else if (action === "out") {
      stepViewerZoom(-1, focusX, focusY);
    } else if (action === "fit" || action === "reset") {
      setViewerScale(viewerFitScale(), "fit");
      announce(t("viewer.fitted"));
    } else if (action === "actual") {
      setViewerScale(1, "actual", focusX, focusY);
      announce(t("viewer.actual"));
    } else if (action === "close") {
      closeViewer(true);
    }
  }

  // The figure itself moves into the viewer and back, rather than a copy: a
  // large diagram is not duplicated, and Mermaid's ids and styles stay unique.
  function openViewer(frame) {
    var content = frame.querySelector(".diagram > svg") ||
      frame.querySelector("img");
    if (!content || viewerState) {
      return;
    }
    var size = figureNaturalSize(content);
    var placeholder = document.createElement("span");
    placeholder.className = "viewer-placeholder";
    placeholder.style.width = size.rect.width + "px";
    placeholder.style.height = size.rect.height + "px";
    var isImage = content.tagName === "IMG";

    viewerState = {
      content: content,
      placeholder: placeholder,
      returnFocus: frame.querySelector(".expand-figure"),
      savedStyle: content.getAttribute("style"),
      width: size.width,
      height: size.height,
      vector: !isImage || /\.svg(?:[?#]|$)/i.test(content.getAttribute("src") || ""),
      scale: 1,
      mode: "fit",
      drag: null
    };
    content.replaceWith(placeholder);
    elements.viewerCanvas.style.padding = viewerPadding + "px";
    elements.viewerCanvas.appendChild(content);
    // The figure fills the canvas that setViewerScale sizes. The saved style
    // attribute is put back on close.
    content.style.maxWidth = "none";
    content.style.maxHeight = "none";
    content.style.width = "100%";
    content.style.height = "100%";
    content.style.margin = "0";
    elements.viewerTitle.textContent = isImage
      ? (content.getAttribute("alt") || t("image.alt"))
      : t("viewer.diagram");
    elements.viewer.hidden = false;
    setViewerScale(viewerFitScale(), "fit");
    elements.viewerStage.focus({ preventScroll: true });
  }

  function closeViewer(restoreFocus) {
    var state = viewerState;
    if (!state) {
      return;
    }
    viewerState = null;
    elements.viewerCanvas.style.width = "";
    elements.viewerCanvas.style.height = "";
    var content = state.content;
    if (state.savedStyle === null) {
      content.removeAttribute("style");
    } else {
      content.setAttribute("style", state.savedStyle);
    }
    if (state.placeholder.isConnected) {
      state.placeholder.replaceWith(content);
    } else {
      content.remove();
    }
    elements.viewer.hidden = true;
    if (restoreFocus && state.returnFocus && state.returnFocus.isConnected) {
      state.returnFocus.focus({ preventScroll: true });
    }
  }

  function viewerFocusables() {
    return Array.from(elements.viewer.querySelectorAll("button"))
      .concat([elements.viewerStage]);
  }

  function panViewer(event) {
    var pan = event.shiftKey ? 240 : 60;
    if (event.key === "ArrowLeft") {
      elements.viewerStage.scrollLeft -= pan;
    } else if (event.key === "ArrowRight") {
      elements.viewerStage.scrollLeft += pan;
    } else if (event.key === "ArrowUp") {
      elements.viewerStage.scrollTop -= pan;
    } else {
      elements.viewerStage.scrollTop += pan;
    }
  }

  function handleViewerKey(event) {
    var handled = true;
    var shortcut = findShortcut(viewerShortcuts, event);
    if (shortcut) {
      shortcut.run(event);
    } else if ((event.key === "Enter" || event.key === " ") &&
               document.activeElement && document.activeElement.tagName === "BUTTON") {
      handled = false;
    } else {
      // Reader shortcuts such as find or tab switching wait until the viewer
      // is closed; letting them act behind a modal view would be confusing.
      handled = event.ctrlKey || event.metaKey || event.key === "F3";
    }
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function stagePoint(event) {
    var rect = elements.viewerStage.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  elements.viewer.addEventListener("click", function (event) {
    var button = event.target.closest ? event.target.closest("[data-action]") : null;
    if (button) {
      viewerAction(button.dataset.action);
    }
  });
  // The stage contains its own scrolling (overscroll-behavior); a wheel over
  // the toolbar must not scroll the hidden page either. This listener exists
  // only on the viewer, so it never delays scrolling the page itself.
  elements.viewer.addEventListener("wheel", function (event) {
    if (!elements.viewerStage.contains(event.target)) {
      event.preventDefault();
    }
  }, { passive: false });
  elements.viewerStage.addEventListener("wheel", function (event) {
    if (!viewerState || !(event.ctrlKey || event.metaKey)) {
      return;
    }
    event.preventDefault();
    var direction = wheelZoomDirection(event);
    if (direction) {
      var point = stagePoint(event);
      stepViewerZoom(direction, point.x, point.y);
    }
  }, { passive: false });
  elements.viewerStage.addEventListener("pointerdown", function (event) {
    if (!viewerState || event.button !== 0) {
      return;
    }
    viewerState.drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      onBackdrop: event.target === elements.viewerStage ||
        event.target === elements.viewerCanvas
    };
    elements.viewerStage.setPointerCapture(event.pointerId);
  });
  elements.viewerStage.addEventListener("pointermove", function (event) {
    var drag = viewerState && viewerState.drag;
    if (!drag || drag.id !== event.pointerId) {
      return;
    }
    var dx = event.clientX - drag.x;
    var dy = event.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) {
      return;
    }
    drag.moved = true;
    elements.viewer.setAttribute("data-dragging", "");
    elements.viewerStage.scrollLeft -= dx;
    elements.viewerStage.scrollTop -= dy;
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  function endViewerDrag(event) {
    var drag = viewerState && viewerState.drag;
    if (!drag || drag.id !== event.pointerId) {
      return;
    }
    viewerState.drag = null;
    elements.viewer.removeAttribute("data-dragging");
    // A plain click on the dark backdrop closes the viewer, like a lightbox.
    if (event.type === "pointerup" && !drag.moved && drag.onBackdrop) {
      closeViewer(true);
    }
  }
  // An expanded figure has left the document, so put it back before printing.
  window.addEventListener("beforeprint", function () {
    closeViewer(false);
  });
  elements.viewerStage.addEventListener("pointerup", endViewerDrag);
  elements.viewerStage.addEventListener("pointercancel", endViewerDrag);
  elements.viewerStage.addEventListener("dblclick", function (event) {
    if (!viewerState || event.target === elements.viewerStage) {
      return;
    }
    var point = stagePoint(event);
    viewerAction(viewerState.mode === "fit" ? "actual" : "fit", point.x, point.y);
  });

  function handleNativeMessage(event) {
    var data = event.data || {};
    if (data.type === "document") {
      renderDocument(data);
    } else if (data.type === "tabs") {
      receiveTabs(data);
    } else if (data.type === "copied") {
      var request = copyRequests.get(Number(data.requestId));
      copyRequests.delete(Number(data.requestId));
      if (request && data.ok === true) {
        if (request.code) {
          confirmCodeCopy(request.pre);
        } else {
          confirmCopy(request.button, request.index);
        }
      }
    } else if (data.type === "host") {
      // A host that saves a language reports it; the page may already show it
      // from its address, and then nothing is translated again.
      if (typeof data.language === "string") {
        languageSetting = interfaceStrings.normalizeSetting(data.language);
        hostSystemLanguage = typeof data.systemLanguage === "string"
          ? data.systemLanguage.slice(0, 40)
          : "";
        elements.languageGroup.hidden = false;
        applyLanguage(interfaceStrings.resolve(languageSetting, systemLanguageTag()));
      }
      hostCopiesSource = data.copySource === true;
      hostCopiesText = data.copyText === true;
      hostVersion = typeof data.version === "string" ? data.version.slice(0, 20) : "";
      renderVersion();
      receiveUpdateCheck(data);
      elements.placesGroup.hidden = data.places !== true;
      hostHasTabs = data.tabs === true;
      hostIsMac = data.platform === "macos";
      hostShortcuts = (Array.isArray(data.shortcuts) ? data.shortcuts.slice(0, 100) : [])
        .filter(function (entry) {
          return entry && typeof entry.keys === "string" && typeof entry.label === "string" &&
            entry.keys.length <= 40 && entry.label.length <= 80;
        })
        .map(function (entry) {
          return { keys: entry.keys, label: entry.label };
        });
      updateHostTitles();
      // The saved zoom and width arrive before the first document, so it is
      // laid out once at its final size.
      if (data.zoom !== undefined) {
        applyZoom(data.zoom);
      }
      if (data.width !== undefined) {
        applyWidth(String(data.width));
      }
      applyTheme(currentTheme, false);
    } else if (data.type === "empty") {
      applyTheme(data.theme || "system", false);
      showState("empty", "", "");
    } else if (data.type === "error") {
      applyTheme(data.theme || currentTheme, false);
      showState("error", data.message || "", data.fileName || "");
    } else if (data.type === "update") {
      receiveUpdate(data);
    } else if (data.type === "updateCheck") {
      // A host with several windows tells each one when the choice changes.
      receiveUpdateCheck({ updateCheck: data });
    } else if (data.type === "placesCleared") {
      showStatus(t("places.cleared"), "info");
    } else if (data.type === "status") {
      showStatus(interfaceStrings.hostText(language, data.message || ""), data.tone || "info");
    } else if (data.type === "theme") {
      applyTheme(data.value || "system", true);
    } else if (data.type === "zoom") {
      applyZoom(Number(data.percent));
      showZoomLevel(Number(data.percent));
    } else if (data.type === "width") {
      applyWidth(String(data.value || ""));
    } else if (data.type === "command") {
      // Native menu commands (macOS View menu).
      if (data.name === "settings") {
        openSettings(false);
      } else if (data.name === "width") {
        cycleWidth();
      }
    } else if (data.type === "zoom-command") {
      // A native menu command (macOS View menu) zooms whatever is in front.
      var action = data.action === "in" || data.action === "out"
        ? data.action
        : "reset";
      if (viewerState) {
        viewerAction(action);
      } else {
        zoomPage(action);
      }
    }
  }

  elements.openButton.addEventListener("click", function () {
    post("open-file");
  });
  elements.stateOpenButton.addEventListener("click", function () {
    post("open-file");
  });
  elements.copyButton.addEventListener("click", function () {
    copySection(-1, elements.copyButton);
  });
  elements.themeButton.addEventListener("click", cycleTheme);
  elements.settingsButton.addEventListener("click", function () {
    if (elements.settingsPanel.hidden) {
      openSettings(true);
    } else {
      closeSettings(true);
    }
  });
  elements.settingsClose.addEventListener("click", function () {
    closeSettings(true);
  });
  elements.settingsPanel.addEventListener("change", function (event) {
    var input = event.target;
    if (input.name === "settings-theme") {
      chooseTheme(input.value);
    } else if (input.name === "settings-width") {
      chooseWidth(input.value);
    } else if (input.name === "settings-language") {
      chooseLanguage(input.value);
    } else if (input === elements.settingsUpdateCheck) {
      chooseUpdateCheck(input.checked);
    }
  });
  // The host opens the release page it builds from the version it found;
  // the page names only the version.
  elements.updateOpen.addEventListener("click", function () {
    if (pendingUpdate) {
      post("open-release|" + pendingUpdate.version);
    }
  });
  elements.updateDismiss.addEventListener("click", dismissUpdate);
  if (window.ResizeObserver) {
    new ResizeObserver(syncChromeHeight).observe(elements.chrome);
  }
  elements.settingsZoomIn.addEventListener("click", function () {
    zoomPage("in");
  });
  elements.settingsZoomOut.addEventListener("click", function () {
    zoomPage("out");
  });
  elements.settingsZoomReset.addEventListener("click", function () {
    zoomPage("reset");
  });
  elements.article.addEventListener("click", handleArticleClick);
  // The link itself still jumps to its heading.
  elements.outlineList.addEventListener("click", function (event) {
    var link = event.target && event.target.closest
      ? event.target.closest("a[data-index]")
      : null;
    var entry = link ? outlineEntries[Number(link.dataset.index)] : null;
    if (entry && entry.link === link) {
      pinOutline(Number(link.dataset.index));
    }
  });
  elements.article.addEventListener("auxclick", handleArticleAuxClick);
  elements.tabStrip.addEventListener("click", function (event) {
    var id = tabIdFrom(event.target);
    if (!id) {
      return;
    }
    if (event.target.closest(".tab-close")) {
      closeTab(id);
    } else {
      selectTab(id, false);
    }
  });
  elements.tabStrip.addEventListener("mousedown", function (event) {
    if (event.button === 1) {
      event.preventDefault();
    }
  });
  elements.tabStrip.addEventListener("auxclick", function (event) {
    var id = event.button === 1 ? tabIdFrom(event.target) : 0;
    if (id) {
      event.preventDefault();
      closeTab(id);
    }
  });
  elements.tabStrip.addEventListener("keydown", function (event) {
    var id = tabIdFrom(event.target);
    var index = tabs.findIndex(function (tab) {
      return tab.id === id;
    });
    if (index < 0) {
      return;
    }
    var shortcut = findShortcut(tabStripShortcuts, event);
    if (shortcut) {
      event.preventDefault();
      shortcut.run(event, id, index);
    }
  });
  // Each search walks the whole article, so wait for a pause in typing.
  // Enter and F3 run a pending search at once.
  elements.findInput.addEventListener("input", function () {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(function () {
      searchTimer = 0;
      updateSearch();
    }, 120);
  });
  elements.findInput.addEventListener("keydown", function (event) {
    var shortcut = findShortcut(findShortcuts, event);
    if (shortcut) {
      event.preventDefault();
      shortcut.run(event);
    }
  });

  // Keyboard shortcuts. Each table is what its key handler acts on and what
  // the settings panel lists, so the list cannot drift from the keys. keys is
  // the label in Windows and Linux terms; macOS shows Cmd for Ctrl.
  function isControl(event) {
    return event.ctrlKey || event.metaKey;
  }

  function keyName(event) {
    // Chromium sends keydown without a key for autofill; ignore those.
    return typeof event.key === "string" ? event.key.toLocaleLowerCase() : "";
  }

  function plainControl(letter) {
    return function (event) {
      return isControl(event) && !event.altKey && keyName(event) === letter;
    };
  }

  function isZoomInKey(event) {
    return event.key === "+" || event.key === "=" || event.key === "Add";
  }

  function isZoomOutKey(event) {
    return event.key === "-" || event.key === "_" || event.key === "Subtract";
  }

  function tabsAvailable() {
    return hostHasTabs;
  }

  var readerShortcuts = [
    { id: "open", group: "group.reader", keys: "Ctrl+O", label: "open.markdownFile",
      match: plainControl("o"), run: function () { post("open-file"); } },
    { id: "find", group: "group.reader", keys: "Ctrl+F", label: "shortcut.find",
      match: plainControl("f"),
      run: function () {
        elements.findInput.focus();
        elements.findInput.select();
      } },
    { id: "find-next", group: "group.reader", keys: "F3", label: "shortcut.nextMatch",
      match: function (event) { return event.key === "F3" && !event.shiftKey; },
      run: function () { moveSearch(1); } },
    { id: "find-previous", group: "group.reader", keys: "Shift+F3", label: "shortcut.previousMatch",
      match: function (event) { return event.key === "F3" && event.shiftKey; },
      run: function () { moveSearch(-1); } },
    { id: "reload", group: "group.reader", keys: "Ctrl+R", label: "shortcut.reload",
      match: plainControl("r"), run: function () { post("reload"); } },
    { id: "theme", group: "group.reader", keys: "Ctrl+Shift+T", label: "shortcut.theme",
      match: function (event) {
        return isControl(event) && event.shiftKey && keyName(event) === "t";
      },
      run: cycleTheme },
    { id: "width", group: "group.reader", keys: "Ctrl+Shift+L",
      label: "shortcut.width",
      match: function (event) {
        return isControl(event) && event.shiftKey && !event.altKey && keyName(event) === "l";
      },
      run: cycleWidth },
    { id: "copy", group: "group.reader", keys: "Ctrl+Shift+C",
      label: "shortcut.copy",
      match: function (event) {
        return isControl(event) && event.shiftKey && keyName(event) === "c";
      },
      run: function () { copySection(-1, elements.copyButton); } },
    { id: "zoom-in", group: "group.reader", keys: "Ctrl++", label: "zoom.in",
      match: function (event) { return isControl(event) && !event.altKey && isZoomInKey(event); },
      run: function () { zoomPage("in"); } },
    { id: "zoom-out", group: "group.reader", keys: "Ctrl+-", label: "zoom.out",
      match: function (event) { return isControl(event) && !event.altKey && isZoomOutKey(event); },
      run: function () { zoomPage("out"); } },
    { id: "zoom-reset", group: "group.reader", keys: "Ctrl+0", label: "viewer.actual",
      match: function (event) { return isControl(event) && !event.altKey && event.key === "0"; },
      run: function () { zoomPage("reset"); } },
    { id: "settings", group: "group.reader", keys: "Ctrl+/", label: "shortcut.settings",
      match: function (event) { return isControl(event) && !event.altKey && event.key === "/"; },
      run: function () { openSettings(false); } },
    { id: "settings-help", group: "group.reader", keys: "F1", label: "shortcut.settings",
      match: function (event) { return event.key === "F1" && !isControl(event) && !event.altKey; },
      run: function () { openSettings(false); } },
    { id: "settings-close", group: "group.settings", keys: "Esc",
      label: "shortcut.closeSettings",
      match: function (event) {
        return event.key === "Escape" && !elements.settingsPanel.hidden;
      },
      run: function () { closeSettings(true); } },
    { id: "tab-next", group: "group.tabs", keys: "Ctrl+Tab", label: "shortcut.nextTab",
      available: tabsAvailable,
      match: function (event) {
        return isControl(event) && !event.shiftKey && event.key === "Tab" && tabs.length > 1;
      },
      run: function () { cycleTab(1); } },
    { id: "tab-previous", group: "group.tabs", keys: "Ctrl+Shift+Tab", label: "shortcut.previousTab",
      available: tabsAvailable,
      match: function (event) {
        return isControl(event) && event.shiftKey && event.key === "Tab" && tabs.length > 1;
      },
      run: function () { cycleTab(-1); } },
    { id: "tab-page-down", group: "group.tabs", keys: "Ctrl+Page Down", label: "shortcut.nextTab",
      available: tabsAvailable,
      match: function (event) {
        return isControl(event) && event.key === "PageDown" && tabs.length > 1;
      },
      run: function () { cycleTab(1); } },
    { id: "tab-page-up", group: "group.tabs", keys: "Ctrl+Page Up", label: "shortcut.previousTab",
      available: tabsAvailable,
      match: function (event) {
        return isControl(event) && event.key === "PageUp" && tabs.length > 1;
      },
      run: function () { cycleTab(-1); } },
    { id: "tab-close", group: "group.tabs", keys: "Ctrl+W", label: "shortcut.closeTab",
      available: tabsAvailable,
      match: function (event) {
        return isControl(event) && !event.shiftKey && !event.altKey &&
          keyName(event) === "w" && activeTabId;
      },
      run: function () { closeTab(activeTabId); } },
    { id: "tab-number", group: "group.tabs", keys: "Ctrl+1 to Ctrl+8",
      label: "shortcut.tabByPosition", available: tabsAvailable,
      match: function (event) {
        return isControl(event) && !event.shiftKey && !event.altKey &&
          /^[1-8]$/.test(event.key) && tabs.length > 1;
      },
      run: function (event) {
        var target = tabs[Number(event.key) - 1];
        if (target) {
          selectTab(target.id, false);
        }
      } },
    { id: "tab-last", group: "group.tabs", keys: "Ctrl+9", label: "shortcut.lastTab",
      available: tabsAvailable,
      match: function (event) {
        return isControl(event) && !event.shiftKey && !event.altKey &&
          event.key === "9" && tabs.length > 1;
      },
      run: function () { selectTab(tabs[tabs.length - 1].id, false); } }
  ];

  var findShortcuts = [
    { group: "group.find", keys: "Enter", label: "shortcut.nextMatch",
      match: function (event) { return event.key === "Enter" && !event.shiftKey; },
      run: function () { moveSearch(1); } },
    { group: "group.find", keys: "Shift+Enter", label: "shortcut.previousMatch",
      match: function (event) { return event.key === "Enter" && event.shiftKey; },
      run: function () { moveSearch(-1); } },
    { group: "group.find", keys: "Esc", label: "shortcut.clearSearch",
      match: function (event) { return event.key === "Escape"; },
      run: function () {
        elements.findInput.value = "";
        clearSearch();
        elements.article.focus();
      } }
  ];

  var tabStripShortcuts = [
    { group: "group.tabStrip", keys: "Right arrow", label: "shortcut.nextTab", available: tabsAvailable,
      match: function (event) { return event.key === "ArrowRight"; },
      run: function (_event, _id, index) { selectTab(tabs[(index + 1) % tabs.length].id, true); } },
    { group: "group.tabStrip", keys: "Left arrow", label: "shortcut.previousTab", available: tabsAvailable,
      match: function (event) { return event.key === "ArrowLeft"; },
      run: function (_event, _id, index) {
        selectTab(tabs[(index - 1 + tabs.length) % tabs.length].id, true);
      } },
    { group: "group.tabStrip", keys: "Home", label: "shortcut.firstTab", available: tabsAvailable,
      match: function (event) { return event.key === "Home"; },
      run: function () { selectTab(tabs[0].id, true); } },
    { group: "group.tabStrip", keys: "End", label: "shortcut.finalTab", available: tabsAvailable,
      match: function (event) { return event.key === "End"; },
      run: function () { selectTab(tabs[tabs.length - 1].id, true); } },
    { group: "group.tabStrip", keys: "Delete", label: "shortcut.closeTab", available: tabsAvailable,
      match: function (event) { return event.key === "Delete"; },
      run: function (_event, id) { closeTab(id); } }
  ];

  var viewerShortcuts = [
    { group: "group.figure", keys: "Esc", label: "shortcut.closeFigure",
      match: function (event) { return event.key === "Escape"; },
      run: function () { closeViewer(true); } },
    { group: "group.figure", keys: "+", label: "zoom.in", match: isZoomInKey,
      run: function () { viewerAction("in"); } },
    { group: "group.figure", keys: "-", label: "zoom.out", match: isZoomOutKey,
      run: function () { viewerAction("out"); } },
    { group: "group.figure", keys: "0", label: "shortcut.fitWindow",
      match: function (event) { return event.key === "0"; },
      run: function () { viewerAction("fit"); } },
    { group: "group.figure", keys: "1", label: "viewer.actual",
      match: function (event) { return event.key === "1" && !isControl(event); },
      run: function () { viewerAction("actual"); } },
    { group: "group.figure", keys: "Arrow keys", label: "shortcut.pan",
      match: function (event) {
        return /^Arrow(Left|Right|Up|Down)$/.test(event.key);
      },
      run: panViewer },
    { group: "group.figure", keys: "Tab", label: "shortcut.moveControls",
      match: function (event) { return event.key === "Tab"; },
      run: function (event) {
        // Keep focus inside the dialog.
        var focusables = viewerFocusables();
        var index = focusables.indexOf(document.activeElement);
        var next = (index + (event.shiftKey ? -1 : 1) + focusables.length) %
          focusables.length;
        focusables[next].focus();
      } }
  ];

  function findShortcut(table, event) {
    for (var index = 0; index < table.length; index += 1) {
      if (table[index].match(event)) {
        return table[index];
      }
    }
    return null;
  }

  // Keys named in words are translated; the rest are printed on the keys.
  var keyNames = {
    "Right arrow": "key.rightArrow",
    "Left arrow": "key.leftArrow",
    "Arrow keys": "key.arrows",
    "Ctrl+1 to Ctrl+8": "key.tabNumbers"
  };

  function formatKeys(keys) {
    var text = keyNames[keys] ? t(keyNames[keys]) : keys;
    return hostIsMac ? text.replace(/\bCtrl\+/g, "Cmd+") : text;
  }

  function shortcutKeys(id) {
    var entry = readerShortcuts.find(function (shortcut) {
      return shortcut.id === id;
    });
    return entry ? formatKeys(entry.keys) : "";
  }

  // Every shortcut this window acts on, in the order the panel shows them.
  // Shortcuts the host adds, such as macOS menu items, follow, without the
  // ones the page already lists.
  function listedShortcuts() {
    var listed = [];
    [readerShortcuts, findShortcuts, tabStripShortcuts, viewerShortcuts]
      .forEach(function (table) {
        table.forEach(function (entry) {
          if (!entry.available || entry.available()) {
            listed.push({
              group: t(entry.group),
              keys: formatKeys(entry.keys),
              label: t(entry.label)
            });
          }
        });
      });
    var seen = new Set(listed.map(function (entry) { return entry.keys; }));
    hostShortcuts.forEach(function (entry) {
      if (!seen.has(entry.keys)) {
        seen.add(entry.keys);
        listed.push({ group: t("group.menu"), keys: entry.keys, label: entry.label });
      }
    });
    return listed;
  }

  function renderShortcutList() {
    var fragment = document.createDocumentFragment();
    var currentGroup = "";
    var list = null;
    listedShortcuts().forEach(function (entry) {
      if (entry.group !== currentGroup) {
        currentGroup = entry.group;
        var heading = document.createElement("h4");
        heading.textContent = entry.group;
        list = document.createElement("dl");
        fragment.appendChild(heading);
        fragment.appendChild(list);
      }
      var row = document.createElement("div");
      row.className = "shortcut-row";
      var keys = document.createElement("dt");
      var kbd = document.createElement("kbd");
      kbd.textContent = entry.keys;
      keys.appendChild(kbd);
      var label = document.createElement("dd");
      label.textContent = entry.label;
      row.appendChild(keys);
      row.appendChild(label);
      list.appendChild(row);
    });
    elements.shortcutList.replaceChildren(fragment);
  }

  // The settings panel sits beside the document, below the toolbar. It is
  // not modal: the reader keeps working, and Esc returns focus.
  function updateSettingsPanel() {
    if (!elements.settingsPanel) {
      return;
    }
    elements.settingsPanel.querySelectorAll('input[name="settings-theme"]')
      .forEach(function (input) {
        input.checked = input.value === currentTheme;
      });
    elements.settingsPanel.querySelectorAll('input[name="settings-width"]')
      .forEach(function (input) {
        input.checked = input.value === currentWidth;
      });
    elements.settingsPanel.querySelectorAll('input[name="settings-language"]')
      .forEach(function (input) {
        input.checked = input.value === languageSetting;
      });
    elements.settingsZoomValue.textContent = Math.round(zoomLevel * 100) + "%";
  }

  function updateHostTitles() {
    elements.copyButton.title = t(
      hostCopiesSource ? "copy.documentMarkdownKeys" : "copy.documentKeys",
      { keys: shortcutKeys("copy") });
    elements.settingsButton.title =
      t("settings.buttonKeys", { keys: shortcutKeys("settings") });
  }

  function renderDocumentLine() {
    elements.fileName.textContent = documentView.fileName || t("doc.untitled");
    elements.fileMeta.textContent =
      t("doc.watching", { size: formatBytes(documentView.sourceBytes) });
  }

  function chooseLanguage(setting) {
    languageSetting = interfaceStrings.normalizeSetting(setting);
    applyLanguage(interfaceStrings.resolve(languageSetting, systemLanguageTag()));
    post("language|" + languageSetting);
  }

  function receiveUpdateCheck(data) {
    var check = data.updateCheck && typeof data.updateCheck === "object"
      ? data.updateCheck
      : null;
    updateCheck.available = !!check && check.available === true;
    updateCheck.enabled = updateCheck.available && check.enabled === true;
    elements.settingsUpdates.hidden = !updateCheck.available;
    elements.settingsUpdateCheck.checked = updateCheck.enabled;
    if (!updateCheck.enabled && pendingUpdate) {
      pendingUpdate = null;
      renderUpdate();
    }
  }

  function renderVersion() {
    var shown = VERSION_PATTERN.test(hostVersion);
    elements.settingsVersion.hidden = !shown;
    elements.settingsVersion.textContent = shown
      ? t("settings.version", { version: hostVersion })
      : "";
  }

  function receiveUpdate(data) {
    var version = typeof data.version === "string" ? data.version : "";
    // An empty version takes the line away, as when another window of the
    // same host dismissed it.
    if (version === "" && pendingUpdate) {
      pendingUpdate = null;
      renderUpdate();
      return;
    }
    if (!VERSION_PATTERN.test(version) || !updateCheck.enabled) {
      return;
    }
    var command = typeof data.command === "string" && data.command.length <= 80
      ? data.command
      : "";
    var announceIt = !pendingUpdate || pendingUpdate.version !== version;
    pendingUpdate = { version: version, command: command };
    renderUpdate();
    if (announceIt) {
      announce(t("update.available", { version: version }));
    }
  }

  function renderUpdate() {
    elements.updateBar.hidden = !pendingUpdate;
    if (pendingUpdate) {
      elements.updateText.textContent = t("update.available", { version: pendingUpdate.version });
      elements.updateCommand.hidden = !pendingUpdate.command;
      elements.updateCommandText.textContent = pendingUpdate.command;
      elements.updateOpen.hidden = !!pendingUpdate.command;
    }
    syncChromeHeight();
  }

  // The header is taller while the update line is shown, and the line can
  // wrap in a narrow window. The settings panel, the outline, and heading
  // anchors sit below the header through --chrome-height, so it follows the
  // header's measured height then; otherwise reader.css sets it.
  function syncChromeHeight() {
    var root = document.documentElement;
    if (elements.updateBar.hidden) {
      root.style.removeProperty("--chrome-height");
    } else {
      root.style.setProperty("--chrome-height",
        Math.ceil(elements.chrome.getBoundingClientRect().height) + "px");
    }
  }

  function dismissUpdate() {
    if (!pendingUpdate) {
      return;
    }
    var hadFocus = elements.updateBar.contains(document.activeElement);
    post("dismiss-update|" + pendingUpdate.version);
    pendingUpdate = null;
    renderUpdate();
    if (hadFocus) {
      elements.settingsButton.focus({ preventScroll: true });
    }
  }

  function chooseUpdateCheck(enabled) {
    if (!updateCheck.available) {
      return;
    }
    updateCheck.enabled = enabled;
    post("update-check|" + (enabled ? "on" : "off"));
    // Turned off, the check shows nothing, not even a line it found earlier.
    if (!enabled && pendingUpdate) {
      pendingUpdate = null;
      renderUpdate();
    }
  }

  function applyLanguage(next) {
    next = interfaceStrings.languages.indexOf(next) >= 0 ? next : "en";
    if (next !== language) {
      language = next;
      translatePage();
    }
    updateSettingsPanel();
  }

  // Writes every string on the page in the current language. It runs only
  // when the language is not the English reader.html starts with, or changes.
  function translatePage() {
    document.documentElement.lang = language;
    document.querySelectorAll("[data-i18n]").forEach(function (node) {
      node.textContent = t(node.getAttribute("data-i18n"));
    });
    ["title", "aria-label", "placeholder"].forEach(function (name) {
      document.querySelectorAll("[data-i18n-" + name + "]").forEach(function (node) {
        node.setAttribute(name, t(node.getAttribute("data-i18n-" + name)));
      });
    });
    updateHostTitles();
    applyTheme(currentTheme, false);
    if (elements.readerPane.hidden) {
      renderStateText();
    } else {
      renderDocumentLine();
      relabelDocument();
    }
    if (tabs.length) {
      renderTabs();
    }
    if (!elements.settingsPanel.hidden) {
      renderShortcutList();
    }
    renderVersion();
    renderUpdate();
  }

  // The labels the page added to the document on screen.
  function relabelDocument() {
    var article = elements.article;
    var copyTitle = t(hostCopiesSource ? "copy.sectionMarkdown" : "copy.section");
    article.querySelectorAll(".copy-section").forEach(function (button) {
      button.title = copyTitle;
      button.setAttribute("aria-label", t("copy.sectionLabel", {
        text: (button.parentElement.textContent || "").trim()
      }));
    });
    labelCodeButton(elements.codeCopyButton);
    article.querySelectorAll(".expand-figure").forEach(function (button) {
      var image = button.parentElement.classList.contains("figure-frame-image");
      button.title = t("figure.expand");
      button.setAttribute("aria-label",
        t(image ? "figure.expandImage" : "figure.expandDiagram"));
    });
    article.querySelectorAll(".table-scroll").forEach(function (wrapper) {
      wrapper.setAttribute("aria-label", t("table.scrollable"));
    });
    article.querySelectorAll(".blocked-image").forEach(function (note) {
      if (note._leanmarkNote) {
        note.textContent = blockedImageText(note._leanmarkNote);
      }
    });
    article.querySelectorAll("figure.diagram").forEach(function (figure) {
      figure.setAttribute("aria-label", t("diagram.label"));
      var svg = figure.querySelector("svg[role=img]");
      if (svg) {
        svg.setAttribute("aria-label", t("diagram.label"));
      }
      if (figure._leanmarkError) {
        figure.querySelector("strong").textContent = t(figure._leanmarkError[0]);
        figure.querySelector("span").textContent = t(figure._leanmarkError[1]);
      }
    });
  }

  function openSettings(fromButton) {
    if (elements.settingsPanel.hidden) {
      settingsReturnFocus = fromButton ? elements.settingsButton : document.activeElement;
      renderShortcutList();
      elements.settingsPanel.hidden = false;
      document.documentElement.setAttribute("data-settings-open", "");
      elements.settingsButton.setAttribute("aria-expanded", "true");
      updateSettingsPanel();
      updateLayout();
    }
    var checked = elements.settingsPanel.querySelector('input[name="settings-theme"]:checked');
    (checked || elements.settingsClose).focus({ preventScroll: true });
  }

  function closeSettings(restoreFocus) {
    if (elements.settingsPanel.hidden) {
      return;
    }
    elements.settingsPanel.hidden = true;
    document.documentElement.removeAttribute("data-settings-open");
    elements.settingsButton.setAttribute("aria-expanded", "false");
    updateLayout();
    var target = settingsReturnFocus && settingsReturnFocus.isConnected &&
      settingsReturnFocus !== document.body
      ? settingsReturnFocus
      : elements.settingsButton;
    settingsReturnFocus = null;
    if (restoreFocus) {
      target.focus({ preventScroll: true });
    }
  }

  document.addEventListener("keydown", function (event) {
    if (viewerState) {
      handleViewerKey(event);
      return;
    }
    // A key a focused control already acted on, such as Esc in the find box.
    if (event.defaultPrevented) {
      return;
    }
    var shortcut = findShortcut(readerShortcuts, event);
    if (shortcut) {
      event.preventDefault();
      shortcut.run(event);
    }
  });


  // Reading scrollHeight and heading positions forces layout, so measure at
  // most once per frame rather than once per scroll event.
  function scheduleReadingProgress() {
    if (!progressFrame) {
      progressFrame = requestAnimationFrame(function () {
        progressFrame = 0;
        checkHeldPlace();
        updateReadingMarks();
      });
    }
  }

  // Once more when scrolling stops: layout that settles just after a long
  // jump moves headings without another scroll event.
  function handleScroll() {
    scheduleReadingProgress();
    notePlaceMoved();
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(function () {
      settleTimer = 0;
      scheduleReadingProgress();
    }, 120);
  }

  window.addEventListener("scroll", handleScroll, { passive: true });
  // Images and diagrams that finish later change the document's height and
  // move the headings without a scroll event.
  if (window.ResizeObserver) {
    new ResizeObserver(function () {
      keepHeldPlace();
      scheduleReadingProgress();
      keepCodeCopyPlaced();
    }).observe(elements.article);
  }
  elements.article.addEventListener("mouseover", handleCodePointerOver);
  elements.article.addEventListener("mouseout", handleCodePointerOut);
  elements.codeCopy.addEventListener("mouseout", handleCodePointerOut);
  elements.article.addEventListener("focusin", handleCodeFocusIn);
  elements.article.addEventListener("focusout", handleCodeFocusOut);
  elements.codeCopyButton.addEventListener("focusout", handleCodeFocusOut);
  elements.article.addEventListener("keydown", handleCodeTab);
  elements.codeCopyButton.addEventListener("keydown", handleCodeTab);
  elements.codeCopyButton.addEventListener("click", copyCode);
  elements.clearPlaces.addEventListener("click", clearPlaces);
  // The last place before the page goes; a host that ends at once has the one
  // from the last pause.
  window.addEventListener("pagehide", savePlace);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      savePlace();
    }
  });
  window.addEventListener("resize", function () {
    updateLayout();
    keepHeldPlace();
    scheduleReadingProgress();
    if (viewerState && viewerState.mode === "fit") {
      setViewerScale(viewerFitScale(), "fit");
    }
  });
  systemTheme.addEventListener("change", function () {
    if (currentTheme === "system") {
      applyTheme("system", true);
    }
  });

  if (webView2Bridge) {
    webView2Bridge.addEventListener("message", handleNativeMessage);
  }
  // On Windows, files dropped on the window reach the page, not the host, and
  // the page cannot read their paths. WebView2 passes the File objects to the
  // host, which reads the paths and opens the files in tabs. The WebKit hosts
  // take file drops natively before the page sees them.
  if (webView2Bridge && webView2Bridge.postMessageWithAdditionalObjects) {
    var acceptFileDrag = function (event) {
      var types = event.dataTransfer ? event.dataTransfer.types : [];
      if (Array.prototype.indexOf.call(types, "Files") < 0) {
        return false;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      return true;
    };
    window.addEventListener("dragenter", acceptFileDrag);
    window.addEventListener("dragover", acceptFileDrag);
    window.addEventListener("drop", function (event) {
      if (acceptFileDrag(event) && event.dataTransfer.files.length > 0) {
        webView2Bridge.postMessageWithAdditionalObjects(
          "open-dropped", event.dataTransfer.files);
      }
    });
  }
  window.LeanMarkHost = Object.freeze({
    receive: function (data) {
      handleNativeMessage({ data: data || {} });
    }
  });
  window.LeanMarkTest = Object.freeze({
    renderDocument: renderDocument,
    applyTheme: function (theme) {
      applyTheme(theme, true);
    },
    showEmpty: function () {
      showState("emptyShort", "", "");
    },
    sectionText: renderedSectionText,
    shortcuts: listedShortcuts,
    openViewer: function (index) {
      var frames = elements.article.querySelectorAll(".figure-frame[data-expandable]");
      if (frames[index || 0]) {
        openViewer(frames[index || 0]);
      }
      return !!viewerState;
    },
    viewerState: function () {
      return viewerState
        ? { scale: viewerState.scale, mode: viewerState.mode }
        : null;
    }
  });

  if (language !== "en") {
    translatePage();
  }
  applyZoom(100);
  applyWidth("narrow");
  applyTheme("system", false);
  setHighlightRules();
  showReadingProgress(readingPercent());
  post("ready");
}());

// Checks the interface translations without a browser: both string tables
// have the same keys and placeholders, the Chinese table has no English left
// in it apart from product and key names, a missing key falls back to
// English, the language follows the system unless the reader picked one,
// every visible string in reader.html and every message the Windows host
// sends has a translation, and the host's own dialog strings come in sets.
//
//   node tests/Test-Localization.mjs

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

let failures = 0;
function check(condition, message) {
  if (condition) {
    console.log("PASS " + message);
  } else {
    failures += 1;
    console.error("FAIL " + message);
  }
}

// Names that stay in Latin letters in the Chinese interface: the product,
// the formats and runtimes it names, units, and the names printed on keys.
const LATIN_NAMES = [
  "LeanMark", "api.github.com", "GitHub", "IP", "Mermaid", "Markdown", "WebView2", "Microsoft Edge", "Windows",
  "UTF-8", "KB", "MB", "Ctrl", "Shift", "Cmd", "Esc", "Enter", "Tab", "Home",
  "End", "Delete", "Page Up", "Page Down", "F1", "F3",
  ".md", ".markdown", ".mdown", ".mkd",
];

function leftoverEnglish(text) {
  let rest = String(text).replace(/\{[a-zA-Z]+\}/g, " ");
  // Longest names first, so "Page Down" goes before "Page" could match.
  [...LATIN_NAMES].sort((a, b) => b.length - a.length).forEach((name) => {
    rest = rest.split(name).join(" ");
  });
  const words = rest.match(/[A-Za-z]{2,}/g);
  return words ? words.join(", ") : "";
}

const hasChinese = (text) => /[一-鿿]/.test(text);
// Japanese labels can be kanji only (設定, 言語), so a string passes with kana
// or kanji; the table as a whole must still be mostly kana, which Chinese
// never has.
const hasJapanese = (text) => /[\u3040-\u30ff一-鿿]/.test(text);
const hasKana = (text) => /[\u3040-\u30ff]/.test(text);
const hasCyrillic = (text) => /[\u0400-\u04ff]/.test(text);
const placeholders = (text) =>
  (String(text).match(/\{[a-zA-Z]+\}/g) || []).sort().join(" ");

// The tables live in reader.js between two marker comments, so the page
// needs no extra file and this test can run them on their own.
const readerSource = read("assets/reader.js");
const begin = readerSource.indexOf("// BEGIN interface strings");
const end = readerSource.indexOf("// END interface strings");
check(begin >= 0 && end > begin,
  "reader.js keeps the interface strings between BEGIN and END markers");
if (begin < 0 || end <= begin) {
  console.error(failures + " localization check(s) failed.");
  process.exit(1);
}
const block = readerSource.slice(begin, end);
const strings = vm.runInNewContext(
  "(function () {\n" + block + "\nreturn interfaceStrings;\n}())", {});

const english = strings.tables.en;
const chinese = strings.tables["zh-CN"];
check(english && chinese && Object.keys(english).length > 50,
  "there is an English and a Simplified Chinese table (" +
  (english ? Object.keys(english).length : 0) + " English strings)");

// 1. The same keys in both tables, with the same placeholders.
const missingInChinese = Object.keys(english).filter((key) => !(key in chinese));
const extraInChinese = Object.keys(chinese).filter((key) => !(key in english));
check(missingInChinese.length === 0,
  "every English key has a Chinese string" +
  (missingInChinese.length ? " (missing: " + missingInChinese.join(", ") + ")" : ""));
check(extraInChinese.length === 0,
  "the Chinese table has no key English lacks" +
  (extraInChinese.length ? " (extra: " + extraInChinese.join(", ") + ")" : ""));
const placeholderDrift = Object.keys(english).filter((key) =>
  key in chinese && placeholders(english[key]) !== placeholders(chinese[key]));
check(placeholderDrift.length === 0,
  "each Chinese string keeps the placeholders of its English one" +
  (placeholderDrift.length ? " (" + placeholderDrift.join(", ") + ")" : ""));

// Strings that are only the product name and a placeholder, such as the
// version line "LeanMark 0.9.0" in Settings, read the same in every
// language. They are checked below instead.
const SAME_TEXT_KEYS = new Set(["settings.version"]);

// 2. No English left in the Chinese table.
const untranslated = Object.keys(chinese).filter((key) => !SAME_TEXT_KEYS.has(key) && (
  leftoverEnglish(chinese[key]) !== "" || !hasChinese(chinese[key]) ||
  chinese[key] === english[key]));
check(untranslated.length === 0,
  "no Chinese string is left in English, apart from product and key names" +
  (untranslated.length
    ? " (" + untranslated.map((key) => key + ": " + chinese[key]).join("; ") + ")"
    : ""));

// 2b. The Japanese table: the same keys and placeholders, nothing left in
// English, and Japanese rather than Chinese text.
const japanese = strings.tables.ja;
check(!!japanese, "there is a Japanese table");
const missingInJapanese = Object.keys(english).filter((key) => !japanese || !(key in japanese));
const extraInJapanese = japanese ? Object.keys(japanese).filter((key) => !(key in english)) : [];
check(missingInJapanese.length === 0 && extraInJapanese.length === 0,
  "the Japanese table has exactly the English keys" +
  (missingInJapanese.length ? " (missing: " + missingInJapanese.join(", ") + ")" : "") +
  (extraInJapanese.length ? " (extra: " + extraInJapanese.join(", ") + ")" : ""));
const japaneseDrift = Object.keys(english).filter((key) =>
  japanese && key in japanese && placeholders(english[key]) !== placeholders(japanese[key]));
check(japaneseDrift.length === 0,
  "each Japanese string keeps the placeholders of its English one" +
  (japaneseDrift.length ? " (" + japaneseDrift.join(", ") + ")" : ""));
const untranslatedJapanese = japanese ? Object.keys(japanese).filter((key) => !SAME_TEXT_KEYS.has(key) && (
  leftoverEnglish(japanese[key]) !== "" || !hasJapanese(japanese[key]) ||
  japanese[key] === english[key])) : ["(no table)"];
check(untranslatedJapanese.length === 0,
  "no Japanese string is left in English, apart from product and key names" +
  (untranslatedJapanese.length
    ? " (" + untranslatedJapanese.map((key) => key + ": " + (japanese || {})[key]).join("; ") + ")"
    : ""));
const kanaShare = japanese
  ? Object.values(japanese).filter(hasKana).length / Object.keys(japanese).length : 0;
check(kanaShare > 0.6,
  "the Japanese table is written in Japanese, not Chinese (" +
  Math.round(kanaShare * 100) + "% of strings have kana)");
check(strings.text("ja", anyKeyFor()) === (japanese || {})[anyKeyFor()],
  "a key gives the Japanese string when Japanese is chosen");

// 2d. The Russian table: the same keys and placeholders, every string in
// Cyrillic, nothing left in English, and no Chinese or Japanese in it. The
// app counts nothing in words, so no string needs a plural form: the find
// count is "2/9" and a size is "12 KB".
const russian = strings.tables.ru;
check(!!russian, "there is a Russian table");
const missingInRussian = Object.keys(english).filter((key) => !russian || !(key in russian));
const extraInRussian = russian ? Object.keys(russian).filter((key) => !(key in english)) : [];
check(missingInRussian.length === 0 && extraInRussian.length === 0,
  "the Russian table has exactly the English keys" +
  (missingInRussian.length ? " (missing: " + missingInRussian.join(", ") + ")" : "") +
  (extraInRussian.length ? " (extra: " + extraInRussian.join(", ") + ")" : ""));
const russianDrift = Object.keys(english).filter((key) =>
  russian && key in russian && placeholders(english[key]) !== placeholders(russian[key]));
check(russianDrift.length === 0,
  "each Russian string keeps the placeholders of its English one" +
  (russianDrift.length ? " (" + russianDrift.join(", ") + ")" : ""));
const emptyRussian = russian ? Object.keys(russian).filter((key) => String(russian[key]).trim() === "") : ["(no table)"];
check(emptyRussian.length === 0, "no Russian string is empty" +
  (emptyRussian.length ? " (" + emptyRussian.join(", ") + ")" : ""));
const untranslatedRussian = russian ? Object.keys(russian).filter((key) => !SAME_TEXT_KEYS.has(key) && (
  leftoverEnglish(russian[key]) !== "" || !hasCyrillic(russian[key]) ||
  russian[key] === english[key])) : ["(no table)"];
check(untranslatedRussian.length === 0,
  "every Russian string has Cyrillic and no English, apart from product and key names" +
  (untranslatedRussian.length
    ? " (" + untranslatedRussian.map((key) => key + ": " + (russian || {})[key]).join("; ") + ")"
    : ""));
const foreignInRussian = russian
  ? Object.keys(russian).filter((key) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(russian[key])) : [];
check(foreignInRussian.length === 0, "no Russian string has Chinese or Japanese characters" +
  (foreignInRussian.length ? " (" + foreignInRussian.join(", ") + ")" : ""));
const otherCyrillic = ["zh-CN", "ja"].filter((name) =>
  Object.values(strings.tables[name]).some(hasCyrillic));
check(otherCyrillic.length === 0, "the Chinese and Japanese tables have no Cyrillic");
check(Object.values(english).every((text) => !/\{(count|n|number)\}/.test(text)),
  "no English string counts things, so Russian needs no plural forms");
check(russian && russian["key.tabNumbers"] === "от Ctrl+1 до Ctrl+8",
  "the tab range is a phrase, not a bare Ctrl+1 – Ctrl+8");
check(russian && strings.text("ru", "update.available", { version: "0.13.0" }) ===
  "Доступна версия 0.13.0." && strings.text("ru", "settings.version", { version: "0.13.0" }) ===
  "LeanMark 0.13.0" && strings.text("ru", "doc.watching", { size: "12 KB" }).indexOf("12 KB") === 0,
  "Russian strings fill in the version and the size");
check(strings.text("ru", anyKeyFor()) === (russian || {})[anyKeyFor()],
  "a key gives the Russian string when Russian is chosen");

// 2c. The version line and the optional update check (docs/update-check.md):
// the same wording as LeanDoc's, in all three languages. The version line
// is the product name and the version only, the same in every language.
const sameTextDrift = [...SAME_TEXT_KEYS].filter((key) =>
  !(key in english) || chinese[key] !== english[key] || (japanese || {})[key] !== english[key] ||
  (russian || {})[key] !== english[key] ||
  leftoverEnglish(english[key]) !== "");
check(sameTextDrift.length === 0,
  "the version line is the product name and the version in every language" +
  (sameTextDrift.length ? " (" + sameTextDrift.join(", ") + ")" : ""));
const UPDATE_WORDING = {
  "settings.updates": ["Updates", "更新", "更新", "Обновления"],
  "settings.updateCheck": ["Check for a new version once a day", "每天检查一次是否有新版本",
    "新しいバージョンを 1 日に 1 回確認する",
    "Проверять наличие новой версии раз в день"],
  "settings.updateNote": [
    "LeanMark asks GitHub (api.github.com) for the number of its latest release. GitHub sees your IP address. Off unless you turn it on.",
    "LeanMark 会向 GitHub（api.github.com）查询最新发布的版本号。GitHub 会看到你的 IP 地址。除非你打开此选项，否则不会检查。",
    "LeanMark は GitHub（api.github.com）に最新リリースのバージョン番号を問い合わせます。GitHub にはあなたの IP アドレスが伝わります。オンにしない限り確認しません。",
    "LeanMark запрашивает у GitHub (api.github.com) номер последнего выпуска. GitHub видит ваш IP-адрес. По умолчанию выключено."],
  "settings.version": ["LeanMark {version}", "LeanMark {version}", "LeanMark {version}", "LeanMark {version}"],
  "update.label": ["New version", "新版本", "新しいバージョン", "Новая версия"],
  "update.available": ["Version {version} is available.", "版本 {version} 已发布。",
    "バージョン {version} が公開されています。", "Доступна версия {version}."],
  "update.open": ["Open the release page", "打开发布页面", "リリース ページを開く",
    "Открыть страницу выпуска"],
  "update.commandLabel": ["To update, run:", "要更新，请运行：", "更新するには、次を実行します:", "Для обновления выполните:"],
  "update.commandNote": ["The package manager may not have the new version yet.",
    "包管理器中可能还没有新版本。",
    "パッケージ マネージャーにはまだ新しいバージョンがない場合があります。",
    "В менеджере пакетов новой версии может ещё не быть."],
  "update.dismiss": ["Dismiss", "关闭", "閉じる", "Закрыть"],
};
const wordingDrift = Object.keys(UPDATE_WORDING).filter((key) => {
  const [en, zh, ja, ru] = UPDATE_WORDING[key];
  return english[key] !== en || chinese[key] !== zh || (japanese || {})[key] !== ja ||
    (russian || {})[key] !== ru;
});
check(wordingDrift.length === 0,
  "the update check's strings have the agreed wording in English, Chinese, Japanese and Russian" +
  (wordingDrift.length ? " (" + wordingDrift.join(", ") + ")" : ""));
check(strings.text("ja", "update.available", { version: "0.10.0" }) ===
  "バージョン 0.10.0 が公開されています。" &&
  strings.text("zh-CN", "settings.version", { version: "0.9.0" }) === "LeanMark 0.9.0",
  "the update line and the version line fill in the version");

function anyKeyFor() {
  return Object.keys(english).find((key) => placeholders(english[key]) === "");
}

// 3. Lookup: placeholders filled, a missing key falls back to English, and
// an unknown language uses English.
const anyKey = Object.keys(english).find((key) => placeholders(english[key]) === "");
check(strings.text("en", anyKey) === english[anyKey] &&
  strings.text("zh-CN", anyKey) === chinese[anyKey],
  "a key gives the string of the chosen language");
const savedChinese = chinese[anyKey];
delete chinese[anyKey];
check(strings.text("zh-CN", anyKey) === english[anyKey],
  "a key missing from the Chinese table falls back to English");
chinese[anyKey] = savedChinese;
check(strings.text("fr", anyKey) === english[anyKey],
  "an unknown language falls back to English");
check(strings.text("zh-CN", "no.such.key") === "no.such.key",
  "a key in neither table shows the key rather than nothing");
const withValue = Object.keys(english).find((key) => placeholders(english[key]) !== "");
const filled = strings.text("zh-CN", withValue, { percent: 125, name: "README.md",
  keys: "Ctrl+/", theme: "X", width: "X", size: "1 KB", text: "Setup", alt: "logo",
  level: "100%" });
check(filled.indexOf("{") < 0 && hasChinese(filled),
  "placeholders are filled in (" + withValue + ": " + filled + ")");

// 4. Which language: System follows the system, a choice overrides it.
const resolve = strings.resolve;
["zh-CN", "zh-cn", "zh", "zh-SG", "zh-Hans", "zh-Hans-CN", "zh-Hans-HK",
  "zh_CN.UTF-8", "zh_CN"].forEach((tag) => {
  check(resolve("system", tag) === "zh-CN",
    "a " + tag + " system language picks Simplified Chinese");
});
["en-US", "en", "", "de-DE", "jax", "jv-ID", "zh-TW", "zh-HK", "zh-MO", "zh-Hant",
  "zh-Hant-TW", "zh_TW.UTF-8", "zhx"].forEach((tag) => {
  check(resolve("system", tag) === "en",
    "a '" + tag + "' system language picks English");
});
check(resolve("en", "zh-CN") === "en", "choosing English overrides a Chinese system");
check(resolve("zh-CN", "en-US") === "zh-CN",
  "choosing Simplified Chinese overrides an English system");
["ja", "ja-JP", "JA-jp", "ja_JP.UTF-8", "ja_JP"].forEach((tag) => {
  check(resolve("system", tag) === "ja",
    "a " + tag + " system language picks Japanese");
});
check(resolve("ja", "en-US") === "ja" && resolve("en", "ja-JP") === "en",
  "choosing Japanese or English overrides the system");
check(strings.languages.indexOf("ja") >= 0, "Japanese is one of the interface languages");
["ru", "ru-RU", "RU-ru", "ru_RU.UTF-8", "ru_RU", "ru-UA", "ru-Cyrl-RU"].forEach((tag) => {
  check(resolve("system", tag) === "ru",
    "a " + tag + " system language picks Russian");
});
["uk-UA", "uk", "be-BY", "bg-BG", "kk-KZ", "rus", "ruz", "ru x", "run"].forEach((tag) => {
  check(resolve("system", tag) === "en",
    "a '" + tag + "' system language is not Russian and picks English");
});
check(resolve("ru", "en-US") === "ru" && resolve("en", "ru-RU") === "en" &&
  resolve("ru", "ja-JP") === "ru" && resolve("ja", "ru-RU") === "ja",
  "choosing Russian or another language overrides the system");
check(strings.languages.join() === "en,zh-CN,ja,ru" && strings.normalizeSetting("ru") === "ru" &&
  strings.normalizeSetting("RU") === "system",
  "Russian is the fourth interface language, saved as ru");
check(resolve("fr", "zh-CN") === "zh-CN" && resolve(undefined, "en-US") === "en",
  "an unknown or missing setting follows the system");

// 5. Every visible string in reader.html is marked for translation, and its
// English table entry is the text the page starts with.
const html = read("assets/reader.html");
const body = html.slice(html.indexOf("<body"));
const withoutSvg = body.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<!--[\s\S]*?-->/g, "");
const SAME_IN_EVERY_LANGUAGE = new Set(["LeanMark", "LM", "100%", "1:1", "English", "简体中文", "日本語", "Русский"]);
const collapse = (text) => text.replace(/\s+/g, " ").trim();
const tagPattern = /<([a-z0-9]+)((?:\s+[a-z0-9-]+(?:="[^"]*")?)*)\s*(\/?)>|<\/([a-z0-9]+)>|([^<]+)/gi;
const stack = [];
const unmarkedText = [];
const textDrift = [];
const unmarkedAttributes = [];
let match;
while ((match = tagPattern.exec(withoutSvg))) {
  if (match[1]) {
    const attributes = {};
    (match[2].match(/[a-z0-9-]+(?:="[^"]*")?/gi) || []).forEach((pair) => {
      const equals = pair.indexOf("=");
      attributes[equals < 0 ? pair : pair.slice(0, equals)] =
        equals < 0 ? "" : pair.slice(equals + 2, -1);
    });
    ["title", "aria-label", "placeholder"].forEach((name) => {
      if (attributes[name] === undefined) {
        return;
      }
      const key = attributes["data-i18n-" + name];
      if (!key) {
        unmarkedAttributes.push(name + '="' + attributes[name] + '"');
      } else if (english[key] !== attributes[name]) {
        textDrift.push(key + ' (' + name + ' "' + attributes[name] + '" vs "' + english[key] + '")');
      }
    });
    const voidTag = /^(input|meta|link|br|img)$/i.test(match[1]) || match[3] === "/";
    if (!voidTag) {
      stack.push(attributes);
    }
  } else if (match[4]) {
    stack.pop();
  } else if (match[5]) {
    const text = collapse(match[5]);
    if (!text || SAME_IN_EVERY_LANGUAGE.has(text)) {
      continue;
    }
    const parent = stack[stack.length - 1] || {};
    if (!parent["data-i18n"]) {
      unmarkedText.push(text);
    } else if (english[parent["data-i18n"]] !== text) {
      textDrift.push(parent["data-i18n"] + ' ("' + text + '" vs "' +
        english[parent["data-i18n"]] + '")');
    }
  }
}
check(unmarkedText.length === 0,
  "every visible text in reader.html has a data-i18n key" +
  (unmarkedText.length ? " (" + unmarkedText.join("; ") + ")" : ""));
check(unmarkedAttributes.length === 0,
  "every title, aria-label, and placeholder in reader.html has a data-i18n key" +
  (unmarkedAttributes.length ? " (" + unmarkedAttributes.join("; ") + ")" : ""));
check(textDrift.length === 0,
  "each English table entry matches the text reader.html starts with" +
  (textDrift.length ? " (" + textDrift.join("; ") + ")" : ""));
const htmlKeys = [...body.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)].map((m) => m[1]);
const unknownKeys = htmlKeys.filter((key) => !(key in english));
check(htmlKeys.length > 30 && unknownKeys.length === 0,
  "every data-i18n key in reader.html is in the tables" +
  (unknownKeys.length ? " (" + unknownKeys.join(", ") + ")" : ""));

// 6. Messages the Windows host sends in English have a translation. They are
// matched whole, or as a sentence followed by Windows' own error text.
function literals(source, pattern) {
  const found = [];
  for (const call of source.matchAll(pattern)) {
    const parts = [...call[1].matchAll(/L?"((?:[^"\\]|\\.)*)"/g)]
      .map((part) => part[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\"));
    if (parts.length) {
      found.push(parts.join(""));
    }
  }
  return found;
}
const literalRun = '((?:\\s*L?"(?:[^"\\\\]|\\\\.)*")+)';
const app = read("src/App.cpp");
const hostMessages = [
  ...literals(app, new RegExp("SendStatus\\(" + literalRun, "g")),
  ...literals(app, new RegExp("SendError\\(\\s*tab,\\s*" + literalRun, "g")),
  ...literals(read("src/Markdown.cpp"), new RegExp("error\\s*=" + literalRun, "g")),
  ...literals(read("src/Markdown.cpp"), new RegExp("\\?\\s*" + literalRun, "g")),
  ...literals(read("src/core/MarkdownCore.cpp"), new RegExp("error\\s*=" + literalRun, "g")),
];
check(hostMessages.length >= 25,
  "found the host's status and error messages (" + hostMessages.length + ")");
const WINDOWS_DETAIL = "Access is denied.";
const untranslatedHost = hostMessages.filter((message) => {
  const sample = message.endsWith(" ") ? message + WINDOWS_DETAIL : message;
  const translated = strings.hostText("zh-CN", sample);
  const own = message.endsWith(" ") ? translated.slice(0, -WINDOWS_DETAIL.length) : translated;
  return translated === sample || !hasChinese(own) || leftoverEnglish(own) !== "" ||
    (message.endsWith(" ") && !translated.endsWith(WINDOWS_DETAIL));
});
check(untranslatedHost.length === 0,
  "every message the Windows host sends has a Chinese translation" +
  (untranslatedHost.length ? " (" + untranslatedHost.join("; ") + ")" : ""));
const untranslatedJapaneseHost = hostMessages.filter((message) => {
  const sample = message.endsWith(" ") ? message + WINDOWS_DETAIL : message;
  const translated = strings.hostText("ja", sample);
  const own = message.endsWith(" ") ? translated.slice(0, -WINDOWS_DETAIL.length) : translated;
  return translated === sample || !hasKana(own) || leftoverEnglish(own) !== "" ||
    (message.endsWith(" ") && !translated.endsWith(WINDOWS_DETAIL));
});
check(untranslatedJapaneseHost.length === 0,
  "every message the Windows host sends has a Japanese translation" +
  (untranslatedJapaneseHost.length ? " (" + untranslatedJapaneseHost.join("; ") + ")" : ""));
const untranslatedRussianHost = hostMessages.filter((message) => {
  const sample = message.endsWith(" ") ? message + WINDOWS_DETAIL : message;
  const translated = strings.hostText("ru", sample);
  const own = message.endsWith(" ") ? translated.slice(0, -WINDOWS_DETAIL.length) : translated;
  return translated === sample || !hasCyrillic(own) || leftoverEnglish(own) !== "" ||
    (message.endsWith(" ") && !translated.endsWith(WINDOWS_DETAIL));
});
check(untranslatedRussianHost.length === 0,
  "every message the Windows host sends has a Russian translation" +
  (untranslatedRussianHost.length ? " (" + untranslatedRussianHost.join("; ") + ")" : ""));
check(hostMessages.every((message) => strings.hostText("en", message) === message),
  "host messages are shown unchanged in English");
check(strings.hostText("zh-CN", "A message from a newer host.") === "A message from a newer host.",
  "a host message without a translation is shown as it came");

// 7. The host's own strings (start-up errors, the file dialog) come in
// English, Chinese, Japanese and Russian, and no dialog takes a bare English
// literal.
const nativePairs = [...app.matchAll(new RegExp(
  "constexpr NativeText k[A-Za-z0-9]+\\s*=\\s*\\{" + literalRun + "\\s*," + literalRun +
  "\\s*," + literalRun + "\\s*," + literalRun + "\\s*\\}",
  "g"))].map((pair) => [1, 2, 3, 4].map((index) =>
  literals(pair[index], new RegExp(literalRun, "g")).join("")));
check(nativePairs.length >= 7,
  "the Windows host has English, Chinese, Japanese and Russian strings for its own text (" +
  nativePairs.length + ")");
const badPairs = nativePairs.filter(([en, zh, ja, ru]) =>
  !en || !hasChinese(zh) || leftoverEnglish(zh) !== "" ||
  !hasKana(ja) || leftoverEnglish(ja) !== "" ||
  !hasCyrillic(ru) || leftoverEnglish(ru) !== "");
check(badPairs.length === 0,
  "each native Chinese, Japanese and Russian string is translated" +
  (badPairs.length ? " (" + badPairs.map((pair) => pair.join(" / ")).join("; ") + ")" : ""));
const bareDialogText = [
  ...app.matchAll(/MessageBoxW\(([^;]*?)\);/g)].filter((call) => /L"/.test(call[1]));
check(bareDialogText.length === 0 && !/SetTitle\(L"/.test(app) &&
  !/\{L"Markdown files"/.test(app),
  "message boxes and the file dialog take their text from the native table");
const textBody = (app.match(
  /LeanMarkApp::Text\(const NativeText& text\) const \{([\s\S]*?)\r?\n\}/) || [])[1] || "";
check(/"ru"\) == 0\)\s*\{\s*return text\.russian;/.test(textBody) &&
  /"ja"\) == 0\)\s*\{\s*return text\.japanese;/.test(textBody) &&
  /"zh-CN"\) == 0 \? text\.chinese : text\.english;/.test(textBody),
  "the Windows host picks the Russian, Japanese and Chinese native strings by interface language");

if (failures) {
  console.error(failures + " localization check(s) failed.");
  process.exit(1);
}
console.log("LeanMark localization checks passed.");

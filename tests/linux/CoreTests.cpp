#include "core/MarkdownCore.h"
#include "core/Places.h"
#include "core/UpdateCheck.h"

#include <chrono>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <limits>
#include <optional>
#include <string>
#include <vector>

namespace {

class TemporaryDirectory final {
public:
    TemporaryDirectory() {
        const auto unique = std::chrono::steady_clock::now()
                                .time_since_epoch()
                                .count();
        path = std::filesystem::temp_directory_path() /
               ("leanmark-core-tests-" + std::to_string(unique));
        std::filesystem::create_directories(path);
    }

    ~TemporaryDirectory() {
        std::error_code ignored;
        std::filesystem::remove_all(path, ignored);
    }

    std::filesystem::path path;
};

int failures = 0;

void Expect(bool condition, const char* message) {
    if (!condition) {
        ++failures;
        std::cerr << "FAIL: " << message << '\n';
    }
}

void WriteFile(
    const std::filesystem::path& path,
    const std::string& contents) {
    std::ofstream output(path, std::ios::binary);
    output.write(contents.data(), static_cast<std::streamsize>(contents.size()));
}

void TestRenderer() {
    const auto rendered = leanmark::core::RenderMarkdownUtf8(
        "# Portable\n\n- [x] GFM\n\n```mermaid\ngraph LR\nA-->B\n```\n");
    Expect(rendered.ok, "valid UTF-8 Markdown should render");
    Expect(
        rendered.html.find("<h1>Portable</h1>") != std::string::npos,
        "heading output should be present");
    Expect(rendered.hasMermaid, "Mermaid fences should be detected");

    const auto rawHtml = leanmark::core::RenderMarkdownUtf8(
        "# Safe\n\n<script>globalThis.leanmarkSentinel = true</script>\n");
    Expect(rawHtml.ok, "raw HTML fixture should still parse");
    Expect(
        rawHtml.html.find("<script") == std::string::npos &&
            rawHtml.html.find("</script") == std::string::npos,
        "raw HTML tags must be omitted by MD_FLAG_NOHTML");

    const auto bom = leanmark::core::RenderMarkdownUtf8(
        std::string("\xEF\xBB\xBF") + "# BOM\n");
    Expect(
        bom.ok && bom.html.find("<h1>BOM</h1>") != std::string::npos,
        "an optional UTF-8 BOM should be accepted");

    const auto math = leanmark::core::RenderMarkdownUtf8(
        "Inline $x^2$ here.\n\n$$\\frac{a}{b}$$\n\n"
        "From $5 to $10.\n\nA `$y$` code span.\n");
    Expect(
        math.html.find("<x-equation>x^2</x-equation>") != std::string::npos,
        "$...$ should become an inline equation");
    Expect(
        math.html.find("<x-equation type=\"display\">\\frac{a}{b}</x-equation>") !=
            std::string::npos,
        "$$...$$ should become a display equation");
    Expect(
        math.html.find("From $5 to $10.") != std::string::npos,
        "prices with a space after the opening $ should stay text");
    Expect(
        math.html.find("<code>$y$</code>") != std::string::npos,
        "a $ inside a code span should stay code");
    std::size_t equations = 0;
    for (auto at = math.html.find("<x-equation"); at != std::string::npos;
         at = math.html.find("<x-equation", at + 1)) {
        ++equations;
    }
    Expect(equations == 2, "only the two marked formulas should become equations");

    Expect(
        leanmark::core::LazyAssetPaths().size() == 23,
        "the lazy assets are KaTeX's script, stylesheet and 20 woff2 fonts, "
        "and highlight.js");
    Expect(
        leanmark::core::LazyAssetContentType(
            "vendor/highlight/highlight.min.js") != nullptr &&
            std::string(leanmark::core::LazyAssetContentType(
                "vendor/highlight/highlight.min.js")) ==
                "application/javascript" &&
            leanmark::core::LazyAssetContentType(
                "vendor/highlight/highlight.js") == nullptr,
        "only the listed highlight.js file should be served");
    Expect(
        std::string(leanmark::core::LazyAssetContentType(
            "vendor/katex/katex.min.js")) == "application/javascript" &&
            std::string(leanmark::core::LazyAssetContentType(
                "vendor/katex/katex.min.css")) == "text/css" &&
            std::string(leanmark::core::LazyAssetContentType(
                "vendor/katex/fonts/KaTeX_Main-Regular.woff2")) == "font/woff2",
        "KaTeX files should be served with their content types");
    Expect(
        leanmark::core::LazyAssetContentType("vendor/katex/../reader.js") ==
                nullptr &&
            leanmark::core::LazyAssetContentType("vendor/katex/katex.js") ==
                nullptr &&
            leanmark::core::LazyAssetContentType(
                "vendor/katex/fonts/KaTeX_Main-Regular.ttf") == nullptr,
        "only the listed KaTeX files should be served");

    const std::string malformed("\xF0\x28\x8C\x28", 4);
    const auto invalid = leanmark::core::RenderMarkdownUtf8(malformed);
    Expect(!invalid.ok, "malformed UTF-8 must fail closed");
    Expect(
        invalid.error.find("not valid UTF-8") != std::string::npos,
        "malformed UTF-8 should have an actionable error");
}

std::string Section(const std::string& markdown, long long index) {
    const auto section = leanmark::core::ExtractSection(markdown, index);
    return section.ok ? section.markdown : "<error: " + section.error + ">";
}

std::size_t CountRenderedHeadings(const std::string& html) {
    std::size_t count = 0;
    for (std::size_t at = html.find("<h"); at != std::string::npos;
         at = html.find("<h", at + 2)) {
        const char level = at + 2 < html.size() ? html[at + 2] : '\0';
        if (level >= '1' && level <= '6') {
            ++count;
        }
    }
    return count;
}

void TestSections() {
    const std::string nested =
        "# A\n\nintro\n\n## B\n\nb text\n\n### C\n\nc\n\n## D\n\nd\n\n# E\n";
    const auto headings = leanmark::core::FindHeadings(nested);
    Expect(headings.size() == 5, "every ATX heading should be found");
    Expect(
        headings.size() == 5 && headings[0].level == 1 &&
            headings[1].level == 2 && headings[2].level == 3 &&
            headings[3].level == 2 && headings[4].level == 1,
        "heading levels should come from the parser");
    Expect(
        Section(nested, 1) == "## B\n\nb text\n\n### C\n\nc",
        "a section should own its subsections and stop at a sibling");
    Expect(
        Section(nested, 2) == "### C\n\nc",
        "a deeper section should stop at the next shallower heading");
    Expect(
        Section(nested, 0) == "# A\n\nintro\n\n## B\n\nb text\n\n### C\n\nc"
                              "\n\n## D\n\nd",
        "a top-level section should run to the next top-level heading");
    Expect(Section(nested, 4) == "# E", "the last section should end at EOF");
    Expect(
        Section(nested, -1) == nested.substr(0, nested.size() - 1),
        "a negative index should copy the whole document, trimmed");
    const auto outOfRange = leanmark::core::ExtractSection(nested, 5);
    Expect(
        !outOfRange.ok && outOfRange.headingCount == 5,
        "an index past the last heading must fail and report the count");

    const std::string fenced =
        "# Code\n\n```sh\n# not a heading\n```\n\n# Next\n";
    Expect(
        leanmark::core::FindHeadings(fenced).size() == 2,
        "a hash inside a fenced block is not a heading");
    Expect(
        Section(fenced, 0) == "# Code\n\n```sh\n# not a heading\n```",
        "a section should carry its fenced block intact");

    const std::string setext =
        "Title\n=====\n\nbody\n\nSub\n---\n\nmore\n";
    const auto setextHeadings = leanmark::core::FindHeadings(setext);
    Expect(
        setextHeadings.size() == 2 && setextHeadings[0].level == 1 &&
            setextHeadings[1].level == 2,
        "setext headings should be found with their levels");
    Expect(
        Section(setext, 1) == "Sub\n---\n\nmore",
        "a setext section should start on its text line");
    Expect(
        Section("Line one\nline two\n===\n\nx\n", 0) ==
            "Line one\nline two\n===\n\nx",
        "a multi-line setext heading should start on its first line");

    Expect(
        Section("> # Quoted\n> text\n\n# Next\n", 0) == "> # Quoted\n> text",
        "a heading in a block quote should keep its quote marker");
    Expect(
        Section("- # Listed\n  text\n\n# Next\n", 0) == "- # Listed\n  text",
        "a heading in a list item should keep its list marker");
    Expect(
        Section("   # Indented\n\nx\n", 0) == "   # Indented\n\nx",
        "an indented ATX heading should keep its indentation");
    Expect(
        Section("# `code` first\n\nx\n", 0) == "# `code` first\n\nx",
        "a heading that opens with a code span should be located");
    Expect(
        Section("## **Bold** first\n\nx\n", 0) == "## **Bold** first\n\nx",
        "a heading that opens with emphasis should be located");
    Expect(
        Section("# &amp; entity\n\nx\n", 0) == "# &amp; entity\n\nx",
        "a heading that opens with an entity should be located");

    const std::string empty = "#\n\ntext\n\n# B\n";
    const auto emptyHeadings = leanmark::core::FindHeadings(empty);
    Expect(
        emptyHeadings.size() == 2 &&
            emptyHeadings[0].lineStart == std::string_view::npos,
        "an empty heading should be counted but left unlocated");
    Expect(
        !leanmark::core::ExtractSection(empty, 0).ok,
        "an unlocated heading must fail rather than guess");
    Expect(Section(empty, 1) == "# B", "later headings should still work");
    Expect(
        !leanmark::core::ExtractSection("x\n\n#\n", 0).ok,
        "an unlocated final heading must fail rather than throw");
    Expect(
        !leanmark::core::ExtractSection("# A\n\ntext\n\n#\n", 0).ok,
        "a section whose end cannot be located must fail");

    // MD4C reports a NUL byte as static replacement text that lives outside the
    // input buffer, so the scanner has to skip it and anchor on the next text.
    const std::string nul("# \0x\n\ny\n", 8);
    Expect(
        Section(nul, 0) == std::string("# \0x\n\ny", 7),
        "a heading that opens with a NUL byte should still be located");

    Expect(
        Section("# A\r\n\r\ntext\r\n\r\n## B\r\nb\r\n", 1) == "## B\r\nb",
        "CRLF files should split on the same boundaries");
    const std::string bom = std::string("\xEF\xBB\xBF") + "# A\n\n## B\nx\n";
    Expect(
        Section(bom, 0) == "# A\n\n## B\nx",
        "the BOM should never reach the clipboard");
    Expect(
        leanmark::core::ExtractSection(bom, 0).headingCount == 2,
        "the heading count should ignore the BOM");
    Expect(
        !leanmark::core::ExtractSection(std::string("\xF0\x28\x8C\x28", 4), -1)
             .ok,
        "malformed UTF-8 must not be copied");

    const std::string mixed =
        "# One\n\n> ## Two\n\n- ### Three\n\n```\n# fence\n```\n\n"
        "Four\n----\n\n<h1>raw</h1>\n\n    # indented code\n\n###### Six\n\n"
        "<div>\n# Only a heading when raw HTML is off\n</div>\n";
    const auto rendered = leanmark::core::RenderMarkdownUtf8(mixed);
    Expect(
        rendered.ok &&
            CountRenderedHeadings(rendered.html) ==
                leanmark::core::FindHeadings(mixed).size(),
        "heading i in the source must be heading i in the rendered page");
}

bool Contains(const std::string& text, const std::string& part) {
    return text.find(part) != std::string::npos;
}

// A leading YAML block shows as a table of its keys and values, as GitHub
// shows it, and never as a rule plus a setext heading. md4c alone renders
// "---\ntitle: x\n---" as <hr> then <h2>, which also shifted every section
// index by one.
void TestFrontMatter() {
    namespace core = leanmark::core;
    const std::string flat =
        "---\ntitle: Release plan\nauthor: \"Sam <sam@example.com>\"\n"
        "tags: [docs, plan]\nsummary: 'It''s short' # a comment\n---\n"
        "# Plan\n\nBody.\n\n## Steps\n\nOne.\n";
    const auto table = core::RenderMarkdownUtf8(flat);
    Expect(table.ok, "a document with front matter should render");
    Expect(
        table.html.rfind(
            "<table class=\"front-matter\"><thead><tr><th>title</th>"
            "<th>author</th><th>tags</th><th>summary</th></tr></thead>"
            "<tbody><tr><td>Release plan</td>"
            "<td>Sam &lt;sam@example.com&gt;</td><td>[docs, plan]</td>"
            "<td>It's short</td></tr></tbody></table>\n",
            0) == 0,
        "flat front matter should open the page as an escaped table of keys "
        "and values, with quotes and comments removed");
    Expect(!Contains(table.html, "<hr"),
           "front matter should not render as a horizontal rule");
    Expect(CountRenderedHeadings(table.html) == 2 &&
               Contains(table.html, "<h1>Plan</h1>"),
           "front matter should not become a heading");

    const auto headings = core::FindHeadings(flat);
    Expect(headings.size() == 2 && headings[0].level == 1 &&
               headings[0].lineStart == flat.find("# Plan"),
           "heading offsets should point into the whole file, past the "
           "front matter");
    Expect(Section(flat, 0) == "# Plan\n\nBody.\n\n## Steps\n\nOne.",
           "section copy should find the first heading after front matter");
    Expect(Section(flat, 1) == "## Steps\n\nOne.",
           "section copy should find a later heading after front matter");
    Expect(core::ExtractSection(flat, 0).headingCount == 2,
           "the heading count should match the rendered page");
    Expect(Section(flat, -1) == flat.substr(0, flat.size() - 1),
           "whole-document copy should keep the front matter");

    const std::string nested =
        "---\r\ntitle: x\r\nauthors:\r\n  - Sam\r\n  - <Lee>\r\n---\r\n"
        "Text\r\n";
    const auto code = core::RenderMarkdownUtf8(nested);
    Expect(code.html.rfind(
               "<pre class=\"front-matter\"><code class=\"language-yaml\">"
               "title: x\nauthors:\n  - Sam\n  - &lt;Lee&gt;\n</code></pre>\n"
               "<p>Text</p>\n",
               0) == 0,
           "nested front matter should show as an escaped YAML code block");

    const auto bom = core::RenderMarkdownUtf8("\xEF\xBB\xBF---\nk: v\n---\n");
    Expect(bom.html == "<table class=\"front-matter\"><thead><tr><th>k</th>"
                       "</tr></thead><tbody><tr><td>v</td></tr></tbody></table>\n",
           "front matter after a byte order mark should still be found");

    const auto empty = core::RenderMarkdownUtf8("---\n---\nText\n");
    Expect(empty.html == "<p>Text</p>\n", "empty front matter shows nothing");

    const auto unclosed = core::RenderMarkdownUtf8("---\ntitle: x\n\nText\n");
    Expect(unclosed.html.rfind("<hr>\n<p>title: x</p>", 0) == 0,
           "a block that is never closed is ordinary Markdown");
    const auto later = core::RenderMarkdownUtf8("Intro\n\n---\nk: v\n---\n");
    Expect(!Contains(later.html, "front-matter"),
           "only a block on the first line is front matter");
    const auto spaced = core::RenderMarkdownUtf8(" ---\nk: v\n---\n");
    Expect(!Contains(spaced.html, "front-matter"),
           "the opening line must be exactly three dashes");
    const auto trailing = core::RenderMarkdownUtf8("---  \nk: v\n---\t\nText\n");
    Expect(Contains(trailing.html, "front-matter") &&
               Contains(trailing.html, "<p>Text</p>"),
           "spaces after the dashes are allowed");
    const auto block = core::RenderMarkdownUtf8("---\nnote: |\n  line\n---\n");
    Expect(Contains(block.html, "language-yaml"),
           "a block scalar shows as YAML code");
    const auto mapping = core::RenderMarkdownUtf8("---\nfirst\n---\n");
    Expect(Contains(mapping.html, "language-yaml"),
           "a line that is not key: value shows as YAML code");
    const auto comment = core::RenderMarkdownUtf8(
        "---\n# about\nurl: https://example.com/a#b # home\n---\n");
    Expect(Contains(comment.html, "<td>https://example.com/a#b</td>"),
           "a comment line and a trailing comment are left out, a # inside a "
           "value is kept");
    for (const char* yaml : {"---\nempty:\n---\n", "---\n- a: b\n---\n",
                             "---\n\"a b\": c\n---\n", "---\nk: &x v\n---\n",
                             "---\nk: \"open\n---\n"}) {
        Expect(Contains(core::RenderMarkdownUtf8(yaml).html, "language-yaml"),
               "an empty value, a list, a quoted key, an anchor, or an unclosed "
               "quote shows as YAML code");
    }
}

// md4c has no footnotes. The page draws them (reader.js); the parser only has
// to leave "[^label]: text" lines alone. Without the md4c change a one-word
// or URL footnote became a link reference definition: the definition
// vanished and every [^label] turned into a link.
void TestFootnoteDefinitionsStayText() {
    const auto rendered = leanmark::core::RenderMarkdownUtf8(
        "Ref[^1] and[^2].\n\n[^1]: Source\n\n[^2]: https://example.com\n");
    Expect(Contains(rendered.html, "<p>Ref[^1] and[^2].</p>"),
           "footnote references should stay as text for the page");
    Expect(Contains(rendered.html, "<p>[^1]: Source</p>"),
           "a one-word footnote should stay in the page");
    Expect(Contains(rendered.html, "<p>[^2]: <a href=\"https://example.com\">"),
           "a URL footnote should stay in the page");
    const auto links = leanmark::core::RenderMarkdownUtf8(
        "[docs][ref]\n\n[ref]: https://example.com\n");
    Expect(Contains(links.html, "<a href=\"https://example.com\">docs</a>"),
           "ordinary link reference definitions still work");
}

void TestJsonEscaping() {
    const std::string input =
        std::string("\"\\\n\t") + std::string("\xE2\x80\xA8", 3);
    Expect(
        leanmark::core::EscapeJsonString(input) ==
            "\\\"\\\\\\n\\t\\u2028",
        "JSON escaping should cover quotes, slashes, controls, and U+2028");
    Expect(
        leanmark::core::EscapeJsonString(
            std::string("a\x01" "b\r\b\f", 6) +
            std::string("\xE2\x80\xA9", 3) + "tail") ==
            "a\\u0001b\\r\\b\\f\\u2029tail",
        "JSON escaping should keep the text between escapes intact");
    std::string appended = "{\"k\":\"";
    leanmark::core::AppendJsonString(appended, "x\"y");
    Expect(
        appended == "{\"k\":\"x\\\"y",
        "AppendJsonString should extend the existing buffer");
}

// The byte-at-a-time escaper the word-at-a-time one must agree with.
std::string ReferenceEscape(const std::string& value) {
    static constexpr char kHex[] = "0123456789abcdef";
    std::string output;
    for (std::size_t index = 0; index < value.size(); ++index) {
        const auto character = static_cast<unsigned char>(value[index]);
        if (character == '"') {
            output += "\\\"";
        } else if (character == '\\') {
            output += "\\\\";
        } else if (character == '\b') {
            output += "\\b";
        } else if (character == '\f') {
            output += "\\f";
        } else if (character == '\n') {
            output += "\\n";
        } else if (character == '\r') {
            output += "\\r";
        } else if (character == '\t') {
            output += "\\t";
        } else if (character < 0x20) {
            output += "\\u00";
            output += kHex[character >> 4];
            output += kHex[character & 0xF];
        } else if (character == 0xE2 && index + 2 < value.size() &&
                   static_cast<unsigned char>(value[index + 1]) == 0x80 &&
                   (static_cast<unsigned char>(value[index + 2]) == 0xA8 ||
                    static_cast<unsigned char>(value[index + 2]) == 0xA9)) {
            output += static_cast<unsigned char>(value[index + 2]) == 0xA8
                          ? "\\u2028"
                          : "\\u2029";
            index += 2;
        } else {
            output += static_cast<char>(character);
        }
    }
    return output;
}

void TestWordAtATimeScans() {
    // Every special sequence at every offset around two 8-byte words, so the
    // fast paths are checked where a word starts, ends, and straddles one.
    const std::string specials[] = {
        "\"", "\\", "\n", std::string("\x01", 1), std::string("\x1F", 1),
        "\xE2\x80\xA8", "\xE2\x80\xA9", "\xE2\x82\xAC", "\xC3\xA9", "\x7F"};
    bool escapesAgree = true;
    bool validAccepted = true;
    for (const std::string& special : specials) {
        for (std::size_t offset = 0; offset < 20; ++offset) {
            const std::string text =
                std::string(offset, 'a') + special + std::string(19, 'b');
            escapesAgree = escapesAgree &&
                           leanmark::core::EscapeJsonString(text) == ReferenceEscape(text);
            validAccepted = validAccepted &&
                            leanmark::core::RenderMarkdownUtf8(text).ok;
        }
    }
    Expect(escapesAgree, "word-at-a-time JSON escaping must match the reference");
    Expect(validAccepted, "valid UTF-8 after long ASCII runs must be accepted");

    const std::string invalid[] = {
        std::string("\x80", 1), std::string("\xC3", 1), std::string("\xC0\xAF", 2),
        std::string("\xED\xA0\x80", 3), std::string("\xF5\x80\x80\x80", 4),
        std::string("\xE2\x82", 2)};
    bool invalidRejected = true;
    for (const std::string& bad : invalid) {
        for (std::size_t offset = 0; offset < 20; ++offset) {
            const std::string text =
                std::string(offset, 'a') + bad + std::string(offset % 3 == 0 ? 0 : 11, 'b');
            invalidRejected = invalidRejected &&
                              !leanmark::core::RenderMarkdownUtf8(text).ok;
        }
    }
    Expect(invalidRejected, "malformed UTF-8 after long ASCII runs must be rejected");

    const std::string large(300000, 'x');
    const auto rendered = leanmark::core::RenderMarkdownUtf8(large);
    Expect(
        rendered.ok && rendered.html.capacity() <=
                           rendered.html.size() + rendered.html.size() / 4 + 65536,
        "rendered HTML should not keep a much larger buffer than it needs");
}

void TestZoomLevels() {
    using leanmark::core::NormalizeZoom;
    using leanmark::core::StepZoom;
    Expect(StepZoom(1.0, 1) == 1.1 && StepZoom(1.0, -1) == 0.9,
           "zoom should step to the neighbouring level");
    Expect(StepZoom(1.25, 1) == 1.5 && StepZoom(0.67, -1) == 0.5,
           "zoom should move through the shared ladder");
    Expect(StepZoom(3.0, 1) == 3.0 && StepZoom(0.5, -1) == 0.5,
           "zoom should stay at the ends of the range");
    Expect(StepZoom(1.3, 1) == 1.5 && StepZoom(1.3, -1) == 1.25,
           "a zoom between levels should step to the next level");
    Expect(StepZoom(2.0, 0) == 1.0, "a zero direction should reset");
    Expect(NormalizeZoom(1.2) == 1.25 && NormalizeZoom(0.66) == 0.67,
           "a stored zoom should snap to the nearest level");
    Expect(NormalizeZoom(9.0) == 1.0 && NormalizeZoom(0.0) == 1.0 &&
               NormalizeZoom(std::numeric_limits<double>::quiet_NaN()) == 1.0,
           "a corrupt stored zoom should give the default");
}

bool SameColor(
    leanmark::core::ThemeColor color,
    unsigned red,
    unsigned green,
    unsigned blue) {
    return color.red == red && color.green == green && color.blue == blue;
}

void TestThemes() {
    using leanmark::core::IsDarkTheme;
    using leanmark::core::NextTheme;
    using leanmark::core::ParseTheme;
    using leanmark::core::Theme;
    using leanmark::core::ThemeCanvas;
    using leanmark::core::ThemeName;

    Expect(ParseTheme("light") == Theme::Light &&
               ParseTheme("dark") == Theme::Dark &&
               ParseTheme("dim") == Theme::Dim &&
               ParseTheme("dusk") == Theme::Dusk &&
               ParseTheme("system") == Theme::System,
           "every theme name should parse to its theme");
    Expect(ParseTheme("DIM") == Theme::Dim && ParseTheme("Dusk") == Theme::Dusk,
           "stored theme names should parse without regard to case");
    Expect(ParseTheme("") == Theme::System &&
               ParseTheme("neon") == Theme::System &&
               ParseTheme("dim ") == Theme::System &&
               ParseTheme("dimmer") == Theme::System &&
               ParseTheme(std::string_view("dim\0", 4)) == Theme::System,
           "an unknown stored theme should fall back to the system theme");
    for (const Theme theme :
         {Theme::System, Theme::Light, Theme::Dark, Theme::Dim, Theme::Dusk}) {
        Expect(ParseTheme(ThemeName(theme)) == theme,
               "a saved theme name should load back as the same theme");
    }
    Expect(std::string(ThemeName(Theme::Dim)) == "dim" &&
               std::string(ThemeName(Theme::Dusk)) == "dusk",
           "the softer themes should be saved as dim and dusk");

    Expect(NextTheme(Theme::System) == Theme::Light &&
               NextTheme(Theme::Light) == Theme::Dark &&
               NextTheme(Theme::Dark) == Theme::Dim &&
               NextTheme(Theme::Dim) == Theme::Dusk &&
               NextTheme(Theme::Dusk) == Theme::System,
           "cycling should visit every theme and return to the system theme");

    Expect(IsDarkTheme(Theme::Dim, false) && IsDarkTheme(Theme::Dusk, false),
           "the softer themes should give a dark title bar on a light system");
    Expect(IsDarkTheme(Theme::Dark, false) && !IsDarkTheme(Theme::Light, true),
           "dark and light should ignore the system setting");
    Expect(IsDarkTheme(Theme::System, true) && !IsDarkTheme(Theme::System, false),
           "the system theme should follow the system setting");

    // The window shows these before the page paints, so they must match the
    // reader's --canvas token for each theme.
    Expect(SameColor(ThemeCanvas(Theme::Light, true), 0xfa, 0xf9, 0xf7),
           "the light canvas should be #faf9f7");
    Expect(SameColor(ThemeCanvas(Theme::Dark, false), 0x0e, 0x0d, 0x0b),
           "the dark canvas should be #0e0d0b");
    Expect(SameColor(ThemeCanvas(Theme::Dim, false), 0x1e, 0x20, 0x23),
           "the dim canvas should be #1e2023");
    Expect(SameColor(ThemeCanvas(Theme::Dusk, false), 0x22, 0x1e, 0x19),
           "the dusk canvas should be #221e19");
    Expect(SameColor(ThemeCanvas(Theme::System, true), 0x0e, 0x0d, 0x0b) &&
               SameColor(ThemeCanvas(Theme::System, false), 0xfa, 0xf9, 0xf7),
           "the system canvas should follow the system setting");
}

// Text width (issue #6 follow-up): Narrow is the 0.5.0 column and the default.
void TestTextWidths() {
    using leanmark::core::kDefaultTextWidth;
    using leanmark::core::NextTextWidth;
    using leanmark::core::ParseTextWidth;
    using leanmark::core::TextWidth;
    using leanmark::core::TextWidthName;

    Expect(kDefaultTextWidth == TextWidth::Narrow,
           "the default text width should be Narrow, the 0.5.0 column");
    Expect(ParseTextWidth("narrow") == TextWidth::Narrow &&
               ParseTextWidth("wide") == TextWidth::Wide &&
               ParseTextWidth("full") == TextWidth::Full,
           "each saved width name should parse to its width");
    Expect(ParseTextWidth("WIDE") == TextWidth::Wide &&
               ParseTextWidth("Full") == TextWidth::Full,
           "width names should parse without regard to ASCII case");
    // A settings file from 0.5.0 has no width; a later version may save a
    // name this one does not know. Both read as Narrow.
    Expect(ParseTextWidth("") == TextWidth::Narrow &&
               ParseTextWidth("huge") == TextWidth::Narrow &&
               ParseTextWidth("wide ") == TextWidth::Narrow &&
               ParseTextWidth("fuller") == TextWidth::Narrow &&
               ParseTextWidth(std::string_view("full\0", 5)) == TextWidth::Narrow,
           "an unknown or missing width should fall back to Narrow");
    Expect(std::string(TextWidthName(TextWidth::Narrow)) == "narrow" &&
               std::string(TextWidthName(TextWidth::Wide)) == "wide" &&
               std::string(TextWidthName(TextWidth::Full)) == "full",
           "width names are what every host saves and the page reads");
    for (const TextWidth width :
         {TextWidth::Narrow, TextWidth::Wide, TextWidth::Full}) {
        Expect(ParseTextWidth(TextWidthName(width)) == width,
               "a saved width name should read back as the same width");
    }
    Expect(NextTextWidth(TextWidth::Narrow) == TextWidth::Wide &&
               NextTextWidth(TextWidth::Wide) == TextWidth::Full &&
               NextTextWidth(TextWidth::Full) == TextWidth::Narrow,
           "the width shortcut should cycle Narrow, Wide, Full, then Narrow");
}

void TestFilesAndPaths() {
    TemporaryDirectory temporary;
    const auto notes = temporary.path / "notes";
    const auto outside = temporary.path / "outside";
    std::filesystem::create_directories(notes / "assets");
    std::filesystem::create_directories(outside);

    const auto markdownPath = notes / "example.MARKDOWN";
    WriteFile(markdownPath, "# File\n");
    const auto rendered = leanmark::core::RenderMarkdownFile(markdownPath);
    Expect(rendered.ok, "a regular Markdown file should render");
    Expect(
        rendered.sourceBytes == 7,
        "the portable file adapter should report the bytes actually read");
    Expect(
        leanmark::core::IsSupportedMarkdownPath(markdownPath),
        "supported Markdown extensions should be case-insensitive");
    Expect(
        !leanmark::core::IsSupportedMarkdownPath(notes / "example.html"),
        "non-Markdown extensions should be rejected");

    const auto localImage = notes / "assets" / "local.svg";
    const auto outsideImage = outside / "outside.svg";
    WriteFile(localImage, "<svg xmlns=\"http://www.w3.org/2000/svg\"/>");
    WriteFile(outsideImage, "<svg xmlns=\"http://www.w3.org/2000/svg\"/>");
    Expect(
        leanmark::core::IsPathWithin(notes, localImage),
        "a canonical child should remain inside its document root");
    Expect(
        !leanmark::core::IsPathWithin(notes, outsideImage),
        "a sibling path must not pass document-root containment");

    std::error_code symlinkError;
    const auto escapingLink = notes / "assets" / "escape.svg";
    std::filesystem::create_symlink(outsideImage, escapingLink, symlinkError);
    if (!symlinkError) {
        Expect(
            !leanmark::core::IsPathWithin(notes, escapingLink),
            "a symlink escaping the document root must be rejected");
    }

    const auto oversized = notes / "oversized.md";
    {
        std::ofstream output(oversized, std::ios::binary);
        output.seekp(
            static_cast<std::streamoff>(
                leanmark::core::kMaximumDocumentBytes));
        output.put('x');
    }
    const auto tooLarge = leanmark::core::RenderMarkdownFile(oversized);
    Expect(!tooLarge.ok, "a file above 32 MiB must be rejected");
    Expect(
        tooLarge.error.find("32 MB safety limit") != std::string::npos,
        "the file-size error should name the safety limit");
}

}  // namespace

void TestInterfaceLanguages() {
    using leanmark::core::LanguageSetting;
    using leanmark::core::LanguageSettingName;
    using leanmark::core::ParseLanguageSetting;
    using leanmark::core::ResolveInterfaceLanguage;
    using leanmark::core::SystemInterfaceLanguage;

    Expect(ParseLanguageSetting("system") == LanguageSetting::System &&
               ParseLanguageSetting("en") == LanguageSetting::English &&
               ParseLanguageSetting("zh-CN") == LanguageSetting::ChineseSimplified &&
               ParseLanguageSetting("ja") == LanguageSetting::Japanese &&
               ParseLanguageSetting("ru") == LanguageSetting::Russian,
           "each saved language name should parse to its setting");
    Expect(ParseLanguageSetting("ZH-cn") == LanguageSetting::ChineseSimplified &&
               ParseLanguageSetting("EN") == LanguageSetting::English &&
               ParseLanguageSetting("JA") == LanguageSetting::Japanese &&
               ParseLanguageSetting("RU") == LanguageSetting::Russian,
           "language names should parse without regard to ASCII case");
    // Settings from 0.7.1 have no language; a later version may save one this
    // version does not have. Both follow the system.
    Expect(ParseLanguageSetting("") == LanguageSetting::System &&
               ParseLanguageSetting("fr") == LanguageSetting::System &&
               ParseLanguageSetting("zh") == LanguageSetting::System &&
               ParseLanguageSetting("en ") == LanguageSetting::System,
           "an unknown or missing language should follow the system");
    for (const LanguageSetting setting :
         {LanguageSetting::System, LanguageSetting::English,
          LanguageSetting::ChineseSimplified, LanguageSetting::Japanese,
          LanguageSetting::Russian}) {
        Expect(ParseLanguageSetting(LanguageSettingName(setting)) == setting,
               "a saved language name should read back as the same setting");
    }

    // Windows reports zh-CN; Linux reports zh_CN.UTF-8; script tags are
    // possible on both. Traditional Chinese keeps English until it has its
    // own table.
    for (const char* tag :
         {"zh-CN", "zh-cn", "zh", "zh-SG", "zh-Hans", "zh-Hans-CN",
          "zh-Hans-HK", "zh_CN.UTF-8", "zh_CN", "zh_SG.GB2312"}) {
        Expect(std::string(SystemInterfaceLanguage(tag)) == "zh-CN",
               "a Simplified Chinese system language should pick Chinese");
    }
    for (const char* tag :
         {"ja", "ja-JP", "JA-jp", "ja_JP.UTF-8", "ja_JP", "ja_JP.eucJP"}) {
        Expect(std::string(SystemInterfaceLanguage(tag)) == "ja",
               "a Japanese system language should pick Japanese");
    }
    for (const char* tag :
         {"ru", "ru-RU", "RU-ru", "ru_RU.UTF-8", "ru_RU", "ru-UA", "ru-Cyrl-RU"}) {
        Expect(std::string(SystemInterfaceLanguage(tag)) == "ru",
               "a Russian system language should pick Russian");
    }
    for (const char* tag :
         {"uk-UA", "uk", "be-BY", "bg-BG", "kk-KZ", "rus", "ruz", "run"}) {
        Expect(std::string(SystemInterfaceLanguage(tag)) == "en",
               "Ukrainian, Belarusian and other Cyrillic languages should pick English");
    }
    for (const char* tag :
         {"en-US", "en", "", "de-DE", "jax", "jv-ID", "zh-TW", "zh-HK", "zh-MO",
          "zh-Hant", "zh-Hant-TW", "zh_TW.UTF-8", "zhx", "C", "POSIX"}) {
        Expect(std::string(SystemInterfaceLanguage(tag)) == "en",
               "any other system language should pick English");
    }

    Expect(std::string(ResolveInterfaceLanguage(LanguageSetting::System, "zh-CN")) == "zh-CN" &&
               std::string(ResolveInterfaceLanguage(LanguageSetting::System, "en-US")) == "en",
           "the System setting should follow the system language");
    Expect(std::string(ResolveInterfaceLanguage(LanguageSetting::System, "ja-JP")) == "ja" &&
               std::string(ResolveInterfaceLanguage(LanguageSetting::Japanese, "en-US")) == "ja" &&
               std::string(ResolveInterfaceLanguage(LanguageSetting::English, "ja-JP")) == "en",
           "Japanese should follow the system or a choice like the other languages");
    Expect(std::string(ResolveInterfaceLanguage(LanguageSetting::System, "ru-RU")) == "ru" &&
               std::string(ResolveInterfaceLanguage(LanguageSetting::Russian, "en-US")) == "ru" &&
               std::string(ResolveInterfaceLanguage(LanguageSetting::English, "ru-RU")) == "en" &&
               std::string(ResolveInterfaceLanguage(LanguageSetting::Japanese, "ru-RU")) == "ja",
           "Russian should follow the system or a choice like the other languages");
    Expect(std::string(ResolveInterfaceLanguage(LanguageSetting::English, "zh-CN")) == "en" &&
               std::string(ResolveInterfaceLanguage(
                   LanguageSetting::ChineseSimplified, "en-US")) == "zh-CN",
           "a chosen language should override the system language");
}

// The optional update check (src/core/UpdateCheck.h, docs/update-check.md).
// The same cases as LeanDoc's host logic tests, with LeanMark's names, plus
// the Windows version resource, the late answer after the user turned the
// check off, and where a test hook keeps the check's values.
void TestUpdateCheck() {
    namespace up = leanmark::update;
    const auto version = [](const char* text) { return up::ParseVersion(text); };
    const auto same = [](const std::optional<up::Version>& value, unsigned major,
                         unsigned minor, unsigned patch) {
        return value && value->major == major && value->minor == minor &&
               value->patch == patch;
    };
    Expect(same(version("0.9.0"), 0, 9, 0), "a plain version parses");
    Expect(same(version("v0.10.2"), 0, 10, 2), "a tag with a v parses");
    Expect(same(version("12345.0.99999"), 12345, 0, 99999), "five digits per part");
    for (const char* bad : {"", "v", "0.9", "0.9.0.1", "0.9.0-beta.1", "0.09.0", "123456.0.0",
                            " 0.9.0", "0.9.0 ", "0..9", "0.9.x", "vv0.9.0", "+0.9.0",
                            "0.9.0\n"}) {
        Expect(!version(bad), "not a version: a pre-release, a leading zero, or junk");
    }
    const up::Version current{0, 9, 0};
    Expect(up::IsNewer({0, 10, 0}, current), "0.10.0 is newer than 0.9.0 (numbers, not text)");
    Expect(up::IsNewer({1, 0, 0}, {0, 99, 99}), "a major version wins");
    Expect(up::IsNewer({0, 9, 1}, current), "a patch is newer");
    Expect(!up::IsNewer({0, 9, 0}, current), "the same version is not newer");
    Expect(!up::IsNewer({0, 8, 12}, current), "an older version is not newer");
    Expect(up::ReleaseUrl({0, 10, 2}) ==
               "https://github.com/abooodbah/leanmark/releases/tag/v0.10.2",
           "the release page is built from the numbers");
    Expect(std::string(up::kUrl) ==
                   std::string("https://") + up::kHost + up::kPath &&
               std::string(up::kUrl) ==
                   "https://api.github.com/repos/abooodbah/leanmark/releases/latest" &&
               std::string(up::kUserAgent) == "LeanMark-update-check",
           "the one request goes to LeanMark's latest release with a fixed User-Agent");

    const auto release = [](const std::string& tag, const char* draft, const char* prerelease) {
        return "{\"url\":\"https://evil.invalid/\",\"html_url\":\"https://evil.invalid/x\","
               "\"id\":123456789,\"tag_name\":\"" + tag + "\",\"draft\":" + draft +
               ",\"prerelease\":" + prerelease +
               ",\"author\":{\"login\":\"a\",\"id\":1.5e3},"
               "\"assets\":[{\"name\":\"a.zip\",\"size\":3,\"uploader\":{\"id\":-2}}],"
               "\"body\":\"Notes \\u00e9\\ud83d\\ude00\"}";
    };
    Expect(same(up::NewerRelease(release("v0.10.0", "false", "false"), current), 0, 10, 0),
           "a newer release is found");
    Expect(!up::NewerRelease(release("v0.9.0", "false", "false"), current),
           "the same release is not");
    Expect(!up::NewerRelease(release("v0.8.0", "false", "false"), current),
           "an older release is not");
    Expect(!up::NewerRelease(release("v0.10.0", "true", "false"), current), "a draft is ignored");
    Expect(!up::NewerRelease(release("v0.10.0", "false", "true"), current),
           "a pre-release is ignored");
    Expect(!up::NewerRelease(release("v0.10.0-rc.1", "false", "false"), current),
           "a pre-release tag is ignored");
    Expect(!up::NewerRelease(release("https://evil.invalid/v9.0.0", "false", "false"), current),
           "a tag that is not a version is ignored");
    Expect(!up::NewerRelease("{\"tag_name\":\"v2.3.0\"}", current),
           "an answer without draft and prerelease is ignored");
    for (const char* bad : {"", "null", "[]", "{", "<html>rate limited</html>",
                            "{\"message\":\"API rate limit exceeded\"}",
                            "{\"tag_name\":1,\"draft\":false,\"prerelease\":false}",
                            "{\"tag_name\":\"v0.10.0\",\"draft\":false,\"prerelease\":false",
                            "{\"tag_name\":\"v0.10.0\",\"draft\":false,\"prerelease\":false} x",
                            "{\"tag_name\":\"v0.10.0\",\"draft\":\"false\",\"prerelease\":false}",
                            "{\"tag_name\":\"v0.10.0\",\"draft\":false,\"prerelease\":false,\"n\":01}",
                            "{\"tag_name\":\"v0.10.0\",\"draft\":false,\"prerelease\":false,\"s\":\"\\x\"}"}) {
        Expect(!up::NewerRelease(bad, current), "bad JSON or an error answer shows nothing");
    }
    std::string deep = "{\"tag_name\":\"v0.10.0\",\"draft\":false,\"prerelease\":false,\"x\":";
    deep += std::string(40, '[') + std::string(40, ']') + "}";
    Expect(!up::NewerRelease(deep, current), "nesting deeper than 16 levels is refused");
    Expect(!up::NewerRelease(std::string(up::kMaximumResponseBytes + 1, ' '), current),
           "an answer over the size limit is not read");
    std::string padded = release("v0.10.0", "false", "false");
    Expect(same(up::NewerRelease(padded, current), 0, 10, 0),
           "a newer release within the size limit is found");
    padded += std::string(up::kMaximumResponseBytes + 1 - padded.size(), ' ');
    Expect(!up::NewerRelease(padded, current),
           "a newer release in an answer over the size limit is dropped");

    // The notice: only while the check is on, for a found version that is
    // not dismissed. A check turned off in flight keeps nothing, so nothing
    // is found then.
    Expect(up::ShowsNotice(true, up::Version{0, 10, 0}, ""),
           "a found version shows while the check is on");
    Expect(!up::ShowsNotice(false, up::Version{0, 10, 0}, ""),
           "nothing shows once the check is off");
    Expect(!up::ShowsNotice(true, std::nullopt, ""), "nothing found, nothing shown");
    Expect(!up::ShowsNotice(true, up::Version{0, 10, 0}, "0.10.0"),
           "a dismissed version is not shown");
    Expect(up::ShowsNotice(true, up::Version{0, 10, 1}, "0.10.0"),
           "a later version than the dismissed one shows");
    // An answer is kept only while the check is on and was not turned off
    // since its request started, even if it was turned on again meanwhile.
    Expect(up::KeepsAnswer(true, 3, 3), "an answer to the current check is kept");
    Expect(!up::KeepsAnswer(false, 3, 3), "an answer after the check was turned off is dropped");
    Expect(!up::KeepsAnswer(true, 3, 4),
           "an answer after the check was turned off and on again is dropped");

    // At most one request a day, with the clock injected.
    const std::int64_t day = up::kIntervalSeconds;
    const std::int64_t start = 1764547200;  // 2025-12-01 00:00 UTC
    Expect(up::CheckIsDue(start, 0), "never checked: due");
    Expect(!up::CheckIsDue(start + 1, start), "a second later: not due");
    Expect(!up::CheckIsDue(start + day - 1, start), "a second short of a day: not due");
    Expect(up::CheckIsDue(start + day, start), "a day later: due");
    Expect(!up::CheckIsDue(start - 60, start), "a clock set back a minute: not due");
    Expect(up::CheckIsDue(start - day, start), "a clock set back a day: due again");
    int requests = 0;
    std::int64_t last = 0;
    for (std::int64_t now = start; now < start + 3 * day; now += 3600) {
        if (up::CheckIsDue(now, last)) {
            ++requests;
            last = now;
        }
    }
    Expect(requests == 3, "hourly launches over three days make three requests");

    // The Windows version line comes from LeanMark.exe's own VERSIONINFO.
    std::vector<unsigned char> resource(40 + 13 * 4 + 8, 0);
    const auto put = [&resource](std::size_t offset, std::uint32_t value) {
        for (int shift = 0; shift < 32; shift += 8) {
            resource[offset++] = static_cast<unsigned char>(value >> shift);
        }
    };
    put(0, 0x00340000u | static_cast<std::uint32_t>(resource.size()));  // wLength, wValueLength
    put(40, 0xFEEF04BDu);
    put(48, (1u << 16) | 2u);   // file version 1.2.3.4, which is not used
    put(52, (3u << 16) | 4u);
    put(56, (0u << 16) | 10u);  // product version 0.10.7.0
    put(60, (7u << 16) | 0u);
    Expect(same(up::VersionFromResource(resource.data(), resource.size()), 0, 10, 7),
           "the version line reads the product version of the version resource");
    Expect(!up::VersionFromResource(resource.data(), 60),
           "a version resource cut short gives no version");
    resource[40] = 0;
    Expect(!up::VersionFromResource(resource.data(), resource.size()),
           "a resource without the fixed-info signature gives no version");
    Expect(!up::VersionFromResource(nullptr, 0), "no resource gives no version");

    // Where the Windows copy came from.
    using up::InstallSource;
    up::WindowsInstall install;
    install.executable = "C:\\Users\\Ana\\AppData\\Local\\Programs\\LeanMark\\LeanMark.exe";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Unknown,
           "install.ps1 is not a package manager");
    install.packaged = true;
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Store,
           "a package identity is the Store");
    Expect(!up::CheckAvailable(InstallSource::Store), "the Store install has no update check");
    Expect(up::CheckAvailable(InstallSource::Unknown) && up::CheckAvailable(InstallSource::Winget) &&
               up::CheckAvailable(InstallSource::Scoop) &&
               up::CheckAvailable(InstallSource::Chocolatey),
           "every other install has one");
    Expect(up::IsPackagedResult(0) && up::IsPackagedResult(122),
           "a package full name means packaged");
    Expect(!up::IsPackagedResult(15700) && !up::IsPackagedResult(87),
           "APPMODEL_ERROR_NO_PACKAGE, or an error, means unpackaged");
    install.packaged = false;
    install.localAppData = "C:\\Users\\Ana\\AppData\\Local";
    install.programFiles = "C:\\Program Files";
    install.executable = "C:\\Users\\Ana\\AppData\\Local\\Microsoft\\WinGet\\Packages\\"
                         "abooodbah.LeanMark_Microsoft.Winget.Source_8wekyb3d8bbwe\\"
                         "LeanMark-v0.9.0-windows-x64\\LeanMark.exe";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Winget, "winget's package folder");
    install.executable = "C:\\Program Files\\WinGet\\Packages\\"
                         "abooodbah.LeanMark_Microsoft.Winget.Source_8wekyb3d8bbwe\\LeanMark.exe";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Winget,
           "winget's machine-wide package folder");
    install.executable = "D:\\Copies\\WinGet\\Packages\\"
                         "abooodbah.LeanMark_Microsoft.Winget.Source_8wekyb3d8bbwe\\LeanMark.exe";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Unknown,
           "winget's folder name copied elsewhere is not winget");
    install.executable = "C:\\Users\\Ana\\Desktop\\Microsoft\\WinGet\\Packages\\"
                         "abooodbah.LeanMark_Microsoft.Winget.Source_8wekyb3d8bbwe\\LeanMark.exe";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Unknown,
           "winget's folder only counts under LOCALAPPDATA or ProgramFiles");
    install.localAppData.clear();
    install.programFiles.clear();
    install.executable = "C:\\Program Files\\WinGet\\Packages\\"
                         "abooodbah.LeanMark_Microsoft.Winget.Source_8wekyb3d8bbwe\\LeanMark.exe";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Unknown,
           "without the folders from the environment, winget is not certain");
    install.executable = "C:\\Users\\Ana\\AppData\\Local\\Microsoft\\WinGet\\Packages\\"
                         "abooodbah.LeanDoc_Microsoft.Winget.Source_8wekyb3d8bbwe\\LeanMark.exe";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Unknown,
           "another package's winget folder is not LeanMark's");
    Expect(std::string(up::UpgradeCommand(InstallSource::Winget)) ==
               "winget upgrade abooodbah.LeanMark",
           "winget's command");
    install.executable = "C:/ProgramData/chocolatey/lib/leanmark/tools/LeanMark/LeanMark.exe";
    install.chocolateyRoot = "C:\\ProgramData\\chocolatey";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Unknown,
           "Chocolatey's folder without its package file is not certain");
    install.chocolateyPackageFile = true;
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Chocolatey,
           "Chocolatey's lib folder");
    Expect(std::string(up::UpgradeCommand(InstallSource::Chocolatey)) ==
               "choco upgrade leanmark -y",
           "Chocolatey's command");
    install = {};
    install.executable = "C:\\Users\\Ana\\scoop\\apps\\leanmark\\current\\LeanMark.exe";
    install.scoopRoot = "C:\\Users\\Ana\\scoop\\";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Unknown,
           "Scoop's folder without its manifest is not certain");
    install.scoopManifestFile = true;
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Scoop, "Scoop's apps folder");
    install.executable = "D:\\Tools\\scoop\\apps\\leanmark\\0.9.0\\LeanMark.exe";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Unknown,
           "another Scoop root is not ours");
    install.scoopGlobalRoot = "D:\\Tools\\scoop";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::ScoopGlobal,
           "Scoop's global root");
    Expect(std::string(up::UpgradeCommand(InstallSource::ScoopGlobal)) ==
               "scoop update leanmark --global",
           "a global Scoop install updates with --global");
    install.executable = "D:\\Tools\\scoop\\apps\\leandoc\\0.9.0\\LeanMark.exe";
    Expect(up::ClassifyWindowsInstall(install) == InstallSource::Unknown,
           "another app's Scoop folder is not LeanMark's");
    Expect(std::string(up::UpgradeCommand(InstallSource::Scoop)) == "scoop update leanmark",
           "Scoop's command");
    Expect(std::string(up::UpgradeCommand(InstallSource::Unknown)).empty() &&
               std::string(up::UpgradeCommand(InstallSource::Store)).empty(),
           "no command when unsure");
    Expect(up::UpdateMessageJson({0, 10, 0}, InstallSource::Unknown) ==
               "{\"type\":\"update\",\"version\":\"0.10.0\"}",
           "the update message without a command");
    Expect(up::UpdateMessageJson({0, 10, 0}, InstallSource::Scoop) ==
               "{\"type\":\"update\",\"version\":\"0.10.0\",\"command\":\"scoop update leanmark\"}",
           "the update message with a command");

    // Test hooks: only a local address, a clock in whole seconds, and a
    // store of the test's own.
    const auto endpoint = up::ParseTestUrlFlag("--update-check-url=http://127.0.0.1:8123/latest");
    Expect(endpoint && endpoint->port == 8123 && endpoint->path == "/latest",
           "a local test address");
    for (const char* bad :
         {"--update-check-url=https://api.github.com/x", "--update-check-url=http://127.0.0.1/x",
          "--update-check-url=http://127.0.0.1:0/x", "--update-check-url=http://127.0.0.1:70000/x",
          "--update-check-url=http://127.0.0.1:80", "--update-check-url=http://localhost:80/x",
          "--update-check-url=http://127.0.0.1:80/a b",
          "--update-check-url=http://127.0.0.10:80/x"}) {
        Expect(!up::ParseTestUrlFlag(bad), "a test address other than 127.0.0.1 is refused");
    }
    Expect(up::ParseTestNowFlag("--update-check-now=1764547200") ==
               std::optional<std::int64_t>(1764547200),
           "an injected clock");
    Expect(!up::ParseTestNowFlag("--update-check-now=") &&
               !up::ParseTestNowFlag("--update-check-now=-1") &&
               !up::ParseTestNowFlag("--update-check-now=1e9"),
           "a clock that is not whole seconds is refused");

    // Test mode: a smoke test or any test hook. The update values never come
    // from or go to the user's settings then, and a check runs only against a
    // test address, never in a smoke test.
    using up::UpdateValues;
    const auto rules = [](bool smoke, bool hook, bool address, bool store) {
        return up::RulesForLaunch(smoke, hook, address, store);
    };
    Expect(rules(false, false, false, false).mayCheck &&
               rules(false, false, false, false).values == UpdateValues::UserSettings,
           "a normal launch may check and uses the user's settings");
    Expect(!rules(true, false, false, false).mayCheck, "a smoke test never checks");
    Expect(!rules(true, true, true, true).mayCheck,
           "a smoke test never checks, even with a test address");
    Expect(rules(true, false, false, false).values == UpdateValues::Memory,
           "a smoke test never uses the user's settings");
    Expect(!rules(false, true, false, false).mayCheck,
           "a test hook (DevTools port, test script) without a test address does not check");
    Expect(rules(false, true, false, false).values == UpdateValues::Memory,
           "a test hook keeps the update values in memory");
    Expect(!rules(false, true, false, true).mayCheck &&
               rules(false, true, false, true).values == UpdateValues::TestStore,
           "a test store alone does not check, and holds the values");
    Expect(rules(false, true, true, false).mayCheck &&
               rules(false, true, true, false).values == UpdateValues::Memory,
           "a test address checks, with the values in memory");
    Expect(rules(false, true, true, true).mayCheck &&
               rules(false, true, true, true).values == UpdateValues::TestStore,
           "a test address with a test store");
    Expect(rules(false, false, true, false).values != UpdateValues::UserSettings &&
               rules(false, false, false, true).values != UpdateValues::UserSettings,
           "the update check's own hooks are test mode too");

    // --update-check-store: a name on Windows and macOS, an absolute path on
    // Linux.
    using up::TestStoreKind;
    Expect(up::ParseTestStoreFlag("--update-check-store=s02.run_1-A", TestStoreKind::Name) ==
               std::optional<std::string>("s02.run_1-A"),
           "a test store name");
    Expect(up::ParseTestStoreFlag("--update-check-store=" + std::string(64, 'a'),
                                  TestStoreKind::Name)
                   .has_value() &&
               !up::ParseTestStoreFlag("--update-check-store=" + std::string(65, 'a'),
                                       TestStoreKind::Name),
           "a test store name has 1 to 64 characters");
    for (const char* bad : {"--update-check-store=", "--update-check-store=a\\b",
                            "--update-check-store=a/b", "--update-check-store=a b",
                            "--update-check-store=..", "--update-check-store=\xc3\xa9"}) {
        Expect(!up::ParseTestStoreFlag(bad, TestStoreKind::Name),
               "a test store name with other characters is refused");
    }
    Expect(!up::ParseTestStoreFlag("--update-check-store=io.github.abooodbah.LeanMark",
                                   TestStoreKind::Name, "io.github.abooodbah.leanmark"),
           "the app's own defaults are never a test store");
    Expect(up::ParseTestStoreFlag("--update-check-store=/tmp/x/store.ini", TestStoreKind::Path) ==
               std::optional<std::string>("/tmp/x/store.ini"),
           "a test store path");
    Expect(!up::ParseTestStoreFlag("--update-check-store=store.ini", TestStoreKind::Path) &&
               !up::ParseTestStoreFlag("--update-check-store=", TestStoreKind::Path),
           "a test store path must be absolute");
}

// The remembered places (docs/reading-positions.md).
void TestPlaces() {
    namespace core = leanmark::core;
    const std::string key = core::PlaceKey("/home/reader/notes/plan.md");
    const std::string other = core::PlaceKey("/home/reader/notes/other.md");
    const std::string place = "v1;0a1b2c3d;1;4;2;350;deadbeef;57";
    const std::string later = "v1;0;0;9;0;0;0;9";

    Expect(core::IsPlaceKey(key) && key.size() == 16, "a key is 16 hexadecimal digits");
    Expect(key == core::PlaceKey("/home/reader/notes/plan.md") && key != other,
        "a key depends on the path and nothing else");
    Expect(core::PlaceKey("") == "cbf29ce484222325" &&
            core::PlaceKey("a") == "af63dc4c8601ec8c",
        "keys stay the same from one version to the next");
    for (const char* bad : {"", "0123", "0123456789ABCDEF", "0123456789abcdeg",
                            "0123456789abcdef0"}) {
        Expect(!core::IsPlaceKey(bad), "a malformed key should be refused");
    }

    Expect(core::IsPlace(place) && core::IsPlace(later), "a place should be accepted");
    for (const char* bad :
         {"", "v2;0;0;0;0;0;0;0", "v1;0;0;0;0;0;0", "v1;0;0;0;0;0;0;0;0",
          "v1;0A1b2c3d;0;0;0;0;0;0", "v1;0a1b;0;0;0;0;0;0", "v1;0;-1;0;0;0;0;0",
          "v1;0;0;01;0;0;0;0", "v1;0;0;0;0;1001;0;0", "v1;0;1000001;0;0;0;0;0",
          "v1;0;0;0;0;0;0;", "v1;0;0;0;0;0;0;0\n", "v1;0;0;0; 0;0;0;0"}) {
        Expect(!core::IsPlace(bad), "a malformed place should be refused");
    }

    std::string messageKey;
    std::string messagePlace;
    Expect(core::ParsePlaceMessage(key + "|" + place, messageKey, messagePlace) &&
            messageKey == key && messagePlace == place,
        "a page's place message should be read");
    Expect(core::ParsePlaceMessage(key + "|", messageKey, messagePlace) &&
            messageKey == key && messagePlace.empty(),
        "an empty place, the top of a file, should be read");
    for (const std::string& bad : {std::string(), key, "|" + place, key + "|x",
                                   key + "|" + place + "|", "../x|" + place}) {
        Expect(!core::ParsePlaceMessage(bad, messageKey, messagePlace),
            "a malformed place message should be refused");
    }

    core::PlaceStore store;
    Expect(store.Set(key, place, 100) && store.Get(key) == place, "a place is kept");
    Expect(store.Get(other).empty(), "another file has no place");
    Expect(!store.Set("x", place, 1) && !store.Set(key, "x", 1) && store.Get(key) == place,
        "a malformed key or place changes nothing");
    Expect(store.Set(key, later, 101) && store.Size() == 1 && store.Get(key) == later,
        "a new place replaces the file's old one");
    Expect(store.Serialize() == key + "\t" + later + "\t101\n",
        "a line holds the key, the place and the time");
    Expect(store.Set(key, "", 102) && store.Size() == 0,
        "the top of a file needs no line");

    // A file from another version, cut short, or edited by hand.
    store.Load("garbage\n" + key + "\t" + place + "\t5\n" + other + "\tbad\t5\n" + other +
               "\t" + place + "\tsoon\n\n" + key + "\t" + later + "\t6\n" + other + "\t" + place);
    Expect(store.Size() == 1 && store.Get(key) == later,
        "damaged lines are dropped and the last line for a file wins");
    store.Load(std::string(core::kMaximumPlacesFileBytes * 2, '\0'));
    Expect(store.Size() == 0, "a file of zeros reads as no places");

    store.Clear();
    for (std::size_t index = 0; index < core::kMaximumPlaces + 5; ++index) {
        store.Set(core::PlaceKey(std::to_string(index)), place, index);
    }
    Expect(store.Size() == core::kMaximumPlaces && store.Get(core::PlaceKey("4")).empty() &&
            !store.Get(core::PlaceKey("5")).empty(),
        "the oldest places are dropped first");
    store.Set(core::PlaceKey("5"), later, 5000);
    store.Set(core::PlaceKey("new"), later, 5001);
    Expect(!store.Get(core::PlaceKey("5")).empty() && store.Get(core::PlaceKey("6")).empty(),
        "a file read again counts as new");
    Expect(store.Serialize().size() <= core::kMaximumPlacesFileBytes,
        "a full store fits the file limit");

    Expect(core::PlacesFile(false, "test.txt", "user.txt") == "user.txt" &&
            core::PlacesFile(false, "", "user.txt") == "user.txt" &&
            core::PlacesFile(true, "", "user.txt").empty() &&
            core::PlacesFile(true, "test.txt", "user.txt") == "test.txt" &&
            core::PlacesFile(true, "user", "user.txt") == "user.txt",
        "only a normal launch uses the user's places");

    TemporaryDirectory temporary;
    const auto file = temporary.path / "state" / "places.txt";
    Expect(core::ReadPlace(file, key).empty(), "a missing store has no places");
    Expect(core::SavePlace(file, key, place, 1) && core::ReadPlace(file, key) == place,
        "a place is saved, with its folder");
    // Another window, in a process of its own, saves between two saves here.
    Expect(core::SavePlace(file, other, later, 2) && core::ReadPlace(file, key) == place &&
            core::ReadPlace(file, other) == later,
        "a save keeps the other files' places");
    std::size_t entries = 0;
    for (const auto& entry : std::filesystem::directory_iterator(file.parent_path())) {
        (void)entry;
        ++entries;
    }
    Expect(entries == 1, "a save leaves no temporary file");
    WriteFile(file, std::string("\xff\xfe\0garbage", 10));
    Expect(core::ReadPlace(file, key).empty() && core::SavePlace(file, key, place, 3) &&
            core::ReadPlace(file, key) == place,
        "a damaged store is replaced by the next save");
    Expect(core::ForgetPlaces(file) && !std::filesystem::exists(file) &&
            core::ReadPlace(file, key).empty() && core::ForgetPlaces(file),
        "forgetting removes the store, and forgetting nothing works");
    std::filesystem::create_directories(file);
    Expect(core::ReadPlace(file, key).empty() && !core::SavePlace(file, key, place, 4),
        "a store that cannot be written fails quietly");
}

int main() {
    TestPlaces();
    TestUpdateCheck();
    TestRenderer();
    TestSections();
    TestFrontMatter();
    TestFootnoteDefinitionsStayText();
    TestJsonEscaping();
    TestWordAtATimeScans();
    TestZoomLevels();
    TestThemes();
    TestTextWidths();
    TestInterfaceLanguages();
    TestFilesAndPaths();
    if (failures != 0) {
        std::cerr << failures << " portable core assertion(s) failed.\n";
        return 1;
    }
    std::cout << "LeanMark portable core tests passed.\n";
    return 0;
}

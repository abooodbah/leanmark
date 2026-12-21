#include "MarkdownCore.h"

#include <algorithm>
#include <iterator>
#include <cmath>
#include <cstring>
#include <fstream>
#include <limits>
#include <utility>

#include "md4c-html.h"

namespace leanmark::core {
namespace {

// Shared by the renderer and the heading scanner. If the two passes parsed with
// different flags, heading i in the source would stop being heading i on screen.
constexpr unsigned kParserFlags =
    MD_DIALECT_GITHUB | MD_FLAG_NOHTML | MD_FLAG_LATEXMATHSPANS;

void AppendRenderedHtml(const MD_CHAR* text, MD_SIZE size, void* userData) {
    auto* output = static_cast<std::string*>(userData);
    output->append(text, size);
}

bool HasUtf8Bom(std::string_view bytes) {
    return bytes.size() >= 3 &&
           static_cast<unsigned char>(bytes[0]) == 0xEF &&
           static_cast<unsigned char>(bytes[1]) == 0xBB &&
           static_cast<unsigned char>(bytes[2]) == 0xBF;
}

bool IsContinuationByte(unsigned char value) {
    return (value & 0xC0) == 0x80;
}

constexpr std::uint64_t kHighBits = 0x8080808080808080ull;
constexpr std::uint64_t kLowBits = 0x0101010101010101ull;

std::uint64_t LoadWord(const char* bytes) {
    std::uint64_t word = 0;
    std::memcpy(&word, bytes, sizeof(word));
    return word;
}

bool IsValidUtf8(std::string_view value) {
    std::size_t index = 0;
    while (index < value.size()) {
        // Markdown is mostly ASCII, so skip eight ASCII bytes at a time before
        // decoding anything by hand.
        while (index + sizeof(std::uint64_t) <= value.size() &&
               (LoadWord(value.data() + index) & kHighBits) == 0) {
            index += sizeof(std::uint64_t);
        }
        if (index >= value.size()) {
            break;
        }
        const auto first = static_cast<unsigned char>(value[index]);
        if (first <= 0x7F) {
            ++index;
            continue;
        }

        std::size_t length = 0;
        std::uint32_t codePoint = 0;
        std::uint32_t minimum = 0;
        if (first >= 0xC2 && first <= 0xDF) {
            length = 2;
            codePoint = first & 0x1F;
            minimum = 0x80;
        } else if (first >= 0xE0 && first <= 0xEF) {
            length = 3;
            codePoint = first & 0x0F;
            minimum = 0x800;
        } else if (first >= 0xF0 && first <= 0xF4) {
            length = 4;
            codePoint = first & 0x07;
            minimum = 0x10000;
        } else {
            return false;
        }

        if (index + length > value.size()) {
            return false;
        }
        for (std::size_t offset = 1; offset < length; ++offset) {
            const auto continuation =
                static_cast<unsigned char>(value[index + offset]);
            if (!IsContinuationByte(continuation)) {
                return false;
            }
            codePoint = (codePoint << 6) | (continuation & 0x3F);
        }

        if (codePoint < minimum || codePoint > 0x10FFFF ||
            (codePoint >= 0xD800 && codePoint <= 0xDFFF)) {
            return false;
        }
        index += length;
    }
    return true;
}

std::filesystem::path CanonicalPath(
    const std::filesystem::path& requestedPath) {
    std::error_code error;
    auto absolute = std::filesystem::absolute(requestedPath, error);
    if (error) {
        absolute = requestedPath;
        error.clear();
    }

    const auto canonical = std::filesystem::weakly_canonical(absolute, error);
    return error ? absolute.lexically_normal() : canonical;
}

std::string LowercaseAscii(std::string value) {
    std::transform(value.begin(), value.end(), value.begin(), [](char character) {
        const auto byte = static_cast<unsigned char>(character);
        return byte >= 'A' && byte <= 'Z'
                   ? static_cast<char>(byte - 'A' + 'a')
                   : character;
    });
    return value;
}

struct HeadingScan {
    const MD_CHAR* base = nullptr;
    std::size_t size = 0;
    std::vector<MarkdownHeading> headings;
    bool inHeading = false;
    bool located = false;
};

int ScanEnterBlock(MD_BLOCKTYPE type, void* detail, void* userData) {
    if (type == MD_BLOCK_H) {
        auto* scan = static_cast<HeadingScan*>(userData);
        MarkdownHeading heading;
        heading.level = static_cast<const MD_BLOCK_H_DETAIL*>(detail)->level;
        scan->headings.push_back(heading);
        scan->inHeading = true;
        scan->located = false;
    }
    return 0;
}

int ScanLeaveBlock(MD_BLOCKTYPE type, void*, void* userData) {
    if (type == MD_BLOCK_H) {
        static_cast<HeadingScan*>(userData)->inHeading = false;
    }
    return 0;
}

int ScanSpan(MD_SPANTYPE, void*, void*) {
    return 0;
}

// MD4C hands ordinary text, entities, and code spans to this callback as
// pointers into the input buffer. Only replacement text (spaces, line breaks,
// the NUL substitute) comes from static strings outside it. The first in-buffer
// pointer inside a heading therefore sits on that heading's source line.
int ScanText(MD_TEXTTYPE, const MD_CHAR* text, MD_SIZE, void* userData) {
    auto* scan = static_cast<HeadingScan*>(userData);
    if (!scan->inHeading || scan->located) {
        return 0;
    }
    const auto address = reinterpret_cast<std::uintptr_t>(text);
    const auto begin = reinterpret_cast<std::uintptr_t>(scan->base);
    if (address < begin || address >= begin + scan->size) {
        return 0;
    }
    auto offset = static_cast<std::size_t>(address - begin);
    while (offset > 0 && scan->base[offset - 1] != '\n') {
        --offset;
    }
    scan->headings.back().lineStart = offset;
    scan->located = true;
    return 0;
}

std::string_view WithoutBom(std::string_view bytes) {
    if (HasUtf8Bom(bytes)) {
        bytes.remove_prefix(3);
    }
    return bytes;
}

std::string_view TrimTrailingWhitespace(std::string_view value) {
    while (!value.empty() &&
           (value.back() == '\n' || value.back() == '\r' ||
            value.back() == ' ' || value.back() == '\t')) {
        value.remove_suffix(1);
    }
    return value;
}

// A YAML block at the very top of a file, between two "---" lines, as static
// site generators and GitHub read it. The body starts on the line after the
// closing "---". Without a closing line the file has no front matter.
struct FrontMatter {
    bool found = false;
    std::string_view yaml;
    std::size_t bodyOffset = 0;
};

bool IsFrontMatterDelimiter(std::string_view line) {
    while (!line.empty() &&
           (line.back() == '\r' || line.back() == ' ' || line.back() == '\t')) {
        line.remove_suffix(1);
    }
    return line == "---";
}

FrontMatter FindFrontMatter(std::string_view markdown) {
    FrontMatter result;
    const auto lineEnd = [markdown](std::size_t from) {
        const auto end = markdown.find('\n', from);
        return end == std::string_view::npos ? markdown.size() : end;
    };
    const auto firstEnd = lineEnd(0);
    if (!IsFrontMatterDelimiter(markdown.substr(0, firstEnd))) {
        return result;
    }
    const auto yamlStart = firstEnd + 1;
    for (auto lineStart = yamlStart; lineStart < markdown.size();) {
        const auto end = lineEnd(lineStart);
        if (IsFrontMatterDelimiter(
                markdown.substr(lineStart, end - lineStart))) {
            result.found = true;
            result.yaml = markdown.substr(yamlStart, lineStart - yamlStart);
            result.bodyOffset = end == markdown.size() ? end : end + 1;
            return result;
        }
        lineStart = end + 1;
    }
    return result;
}

void AppendEscapedHtml(std::string& output, std::string_view text) {
    for (const char character : text) {
        switch (character) {
            case '&': output += "&amp;"; break;
            case '<': output += "&lt;"; break;
            case '>': output += "&gt;"; break;
            case '"': output += "&quot;"; break;
            default: output += character; break;
        }
    }
}

std::string_view TrimSpaces(std::string_view value) {
    while (!value.empty() && (value.front() == ' ' || value.front() == '\t')) {
        value.remove_prefix(1);
    }
    while (!value.empty() && (value.back() == ' ' || value.back() == '\t' ||
                              value.back() == '\r')) {
        value.remove_suffix(1);
    }
    return value;
}

// Reads one "key: value" line of flat YAML. Returns false for anything this
// small reader does not take on (nesting, lists, block text, anchors, tags,
// quoted keys); the caller then shows the whole block as YAML code.
bool ReadFlatYamlLine(
    std::string_view line, std::string& key, std::string& value) {
    if (line.empty() || line.front() == ' ' || line.front() == '\t' ||
        line.front() == '-' || line.front() == '"' || line.front() == '\'' ||
        line.front() == '?') {
        return false;
    }
    std::size_t colon = std::string_view::npos;
    for (std::size_t at = line.find(':'); at != std::string_view::npos;
         at = line.find(':', at + 1)) {
        if (at + 1 == line.size() || line[at + 1] == ' ' ||
            line[at + 1] == '\t') {
            colon = at;
            break;
        }
    }
    if (colon == std::string_view::npos) {
        return false;
    }
    key = std::string(TrimSpaces(line.substr(0, colon)));
    auto rest = TrimSpaces(line.substr(colon + 1));
    if (key.empty() || rest.empty()) {
        return false;
    }
    const char first = rest.front();
    if (first == '|' || first == '>' || first == '&' || first == '*' ||
        first == '!') {
        return false;
    }
    if (first == '"' || first == '\'') {
        value.clear();
        std::size_t at = 1;
        bool closed = false;
        for (; at < rest.size(); ++at) {
            if (rest[at] == first) {
                if (first == '\'' && at + 1 < rest.size() && rest[at + 1] == '\'') {
                    value += '\'';
                    ++at;
                    continue;
                }
                closed = true;
                break;
            }
            value += rest[at];
        }
        const auto after = closed ? TrimSpaces(rest.substr(at + 1))
                                  : std::string_view("x");
        return after.empty() || after.front() == '#';
    }
    // A plain value ends at a comment.
    for (std::size_t at = 1; at < rest.size(); ++at) {
        if (rest[at] == '#' && (rest[at - 1] == ' ' || rest[at - 1] == '\t')) {
            rest = TrimSpaces(rest.substr(0, at));
            break;
        }
    }
    value = std::string(rest);
    return true;
}

// GitHub shows flat front matter as a one-row table, keys as the header. A
// block this reader cannot lay out as a table shows as YAML code instead, so
// nothing in it is lost or reinterpreted.
std::string RenderFrontMatter(std::string_view yaml) {
    std::vector<std::pair<std::string, std::string>> fields;
    bool flat = true;
    for (std::size_t start = 0; start < yaml.size() && flat;) {
        auto end = yaml.find('\n', start);
        if (end == std::string_view::npos) {
            end = yaml.size();
        }
        const auto line = yaml.substr(start, end - start);
        start = end + 1;
        const auto trimmed = TrimSpaces(line);
        if (trimmed.empty() || trimmed.front() == '#') {
            continue;
        }
        std::string key;
        std::string value;
        if (ReadFlatYamlLine(line, key, value)) {
            fields.emplace_back(std::move(key), std::move(value));
        } else {
            flat = false;
        }
    }

    std::string html;
    if (flat) {
        if (fields.empty()) {
            return html;
        }
        html += "<table class=\"front-matter\"><thead><tr>";
        for (const auto& field : fields) {
            html += "<th>";
            AppendEscapedHtml(html, field.first);
            html += "</th>";
        }
        html += "</tr></thead><tbody><tr>";
        for (const auto& field : fields) {
            html += "<td>";
            AppendEscapedHtml(html, field.second);
            html += "</td>";
        }
        html += "</tr></tbody></table>\n";
        return html;
    }

    html += "<pre class=\"front-matter\"><code class=\"language-yaml\">";
    for (const char character : yaml) {
        if (character != '\r') {
            AppendEscapedHtml(html, std::string_view(&character, 1));
        }
    }
    html += "</code></pre>\n";
    return html;
}

}  // namespace

RenderResult RenderMarkdownUtf8(std::string_view markdown) {
    RenderResult result;
    markdown = WithoutBom(markdown);

    if (!IsValidUtf8(markdown)) {
        result.error =
            "This file is not valid UTF-8. Convert it to UTF-8, then open it "
            "again.";
        return result;
    }
    if (markdown.size() > std::numeric_limits<MD_SIZE>::max()) {
        result.error = "LeanMark could not parse this Markdown document.";
        return result;
    }

    // Rendered HTML runs a little larger than its source. Reserving for that up
    // front avoids growing by doubling, which left a large document's HTML in
    // a buffer nearly twice its size that the WebKit hosts keep.
    // Front matter is drawn here and the parser only sees the body; the
    // heading scan below skips it the same way.
    const auto frontMatter = FindFrontMatter(markdown);
    if (frontMatter.found) {
        result.html = RenderFrontMatter(frontMatter.yaml);
        markdown.remove_prefix(frontMatter.bodyOffset);
    }
    result.html.reserve(
        result.html.size() + markdown.size() + markdown.size() / 2 + 4096);
    const int renderStatus = md_html(
        markdown.data(),
        static_cast<MD_SIZE>(markdown.size()),
        AppendRenderedHtml,
        &result.html,
        kParserFlags,
        MD_HTML_FLAG_SKIP_UTF8_BOM);
    if (renderStatus != 0) {
        result.error = "LeanMark could not parse this Markdown document.";
        result.html.clear();
        return result;
    }

    if (result.html.capacity() - result.html.size() > result.html.size() / 4 + 65536) {
        result.html.shrink_to_fit();
    }

    result.hasMermaid =
        result.html.find("language-mermaid") != std::string::npos;
    result.ok = true;
    return result;
}

bool ReadDocumentFile(
    const std::filesystem::path& path,
    std::string& bytes,
    std::string& error) {
    bytes.clear();
    std::error_code code;
    const auto status = std::filesystem::status(path, code);
    if (code || !std::filesystem::exists(status)) {
        error = "LeanMark could not find this file.";
        return false;
    }
    if (std::filesystem::is_directory(status)) {
        error = "That path is a folder, not a Markdown file.";
        return false;
    }
    if (!std::filesystem::is_regular_file(status)) {
        error = "LeanMark can only read regular Markdown files.";
        return false;
    }

    const auto fileSize = std::filesystem::file_size(path, code);
    if (code) {
        error = "LeanMark could not measure this file.";
        return false;
    }
    if (static_cast<std::uint64_t>(fileSize) > kMaximumDocumentBytes) {
        error =
            "This file is larger than LeanMark's 32 MB safety limit. Open it "
            "in an editor if you need to inspect the raw text.";
        return false;
    }

    std::ifstream input(path, std::ios::binary);
    if (!input) {
        error = "LeanMark could not read this file.";
        return false;
    }

    bytes.resize(static_cast<std::size_t>(fileSize));
    if (!bytes.empty()) {
        input.read(bytes.data(), static_cast<std::streamsize>(bytes.size()));
        const auto bytesRead = input.gcount();
        if (bytesRead < 0 || (input.bad() && bytesRead == 0)) {
            bytes.clear();
            error = "LeanMark could not finish reading this file.";
            return false;
        }
        bytes.resize(static_cast<std::size_t>(bytesRead));
    }
    return true;
}

FileRenderResult RenderMarkdownFile(
    const std::filesystem::path& requestedPath) {
    FileRenderResult result;
    result.path = CanonicalPath(requestedPath);
    result.directory = result.path.parent_path();

    std::string markdown;
    if (!ReadDocumentFile(result.path, markdown, result.error)) {
        return result;
    }
    result.sourceBytes = static_cast<std::uint64_t>(markdown.size());

    auto rendered = RenderMarkdownUtf8(markdown);
    result.ok = rendered.ok;
    result.error = std::move(rendered.error);
    result.html = std::move(rendered.html);
    result.hasMermaid = rendered.hasMermaid;
    return result;
}

bool IsSupportedMarkdownPath(const std::filesystem::path& path) {
    const std::string extension = LowercaseAscii(path.extension().string());
    return extension == ".md" || extension == ".markdown" ||
           extension == ".mdown" || extension == ".mkd";
}

const std::vector<std::string_view>& LazyAssetPaths() {
    // KaTeX 0.19.1: its script, its stylesheet, and the woff2 fonts the
    // stylesheet lists first; then highlight.js 11.12.0 with its common
    // languages. scripts/stage-runtime-assets.mjs copies them.
    static const std::vector<std::string_view> paths = {
        "vendor/katex/katex.min.js",
        "vendor/katex/katex.min.css",
        "vendor/katex/fonts/KaTeX_AMS-Regular.woff2",
        "vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2",
        "vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2",
        "vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2",
        "vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2",
        "vendor/katex/fonts/KaTeX_Main-Bold.woff2",
        "vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2",
        "vendor/katex/fonts/KaTeX_Main-Italic.woff2",
        "vendor/katex/fonts/KaTeX_Main-Regular.woff2",
        "vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2",
        "vendor/katex/fonts/KaTeX_Math-Italic.woff2",
        "vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2",
        "vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2",
        "vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2",
        "vendor/katex/fonts/KaTeX_Script-Regular.woff2",
        "vendor/katex/fonts/KaTeX_Size1-Regular.woff2",
        "vendor/katex/fonts/KaTeX_Size2-Regular.woff2",
        "vendor/katex/fonts/KaTeX_Size3-Regular.woff2",
        "vendor/katex/fonts/KaTeX_Size4-Regular.woff2",
        "vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2",
        "vendor/highlight/highlight.min.js",
    };
    return paths;
}

const char* LazyAssetContentType(std::string_view relativePath) {
    const auto& paths = LazyAssetPaths();
    if (std::find(paths.begin(), paths.end(), relativePath) == paths.end()) {
        return nullptr;
    }
    const auto endsWith = [relativePath](std::string_view suffix) {
        return relativePath.size() >= suffix.size() &&
               relativePath.substr(relativePath.size() - suffix.size()) ==
                   suffix;
    };
    if (endsWith(".js")) {
        return "application/javascript";
    }
    if (endsWith(".css")) {
        return "text/css";
    }
    return "font/woff2";
}

std::vector<MarkdownHeading> FindHeadings(std::string_view markdown) {
    if (markdown.size() > std::numeric_limits<MD_SIZE>::max()) {
        return {};
    }
    const auto frontMatter = FindFrontMatter(markdown);
    const std::size_t bodyOffset = frontMatter.found ? frontMatter.bodyOffset : 0;
    const auto body = markdown.substr(bodyOffset);
    HeadingScan scan;
    scan.base = body.data();
    scan.size = body.size();

    MD_PARSER parser = {};
    parser.abi_version = 0;
    parser.flags = kParserFlags;
    parser.enter_block = ScanEnterBlock;
    parser.leave_block = ScanLeaveBlock;
    parser.enter_span = ScanSpan;
    parser.leave_span = ScanSpan;
    parser.text = ScanText;
    if (md_parse(body.data(), static_cast<MD_SIZE>(body.size()),
                 &parser, &scan) != 0) {
        return {};
    }
    // Offsets count from the start of the file, front matter included.
    for (auto& heading : scan.headings) {
        if (heading.lineStart != std::string_view::npos) {
            heading.lineStart += bodyOffset;
        }
    }
    return std::move(scan.headings);
}

SectionResult ExtractSection(std::string_view markdown, long long headingIndex) {
    SectionResult result;
    markdown = WithoutBom(markdown);
    if (!IsValidUtf8(markdown)) {
        result.error = "This file is not valid UTF-8.";
        return result;
    }

    if (headingIndex < 0) {
        // The whole document needs no heading positions, so skip the parse.
        result.markdown = std::string(TrimTrailingWhitespace(markdown));
        result.ok = true;
        return result;
    }
    const auto headings = FindHeadings(markdown);
    result.headingCount = headings.size();
    if (static_cast<unsigned long long>(headingIndex) >= headings.size()) {
        result.error = "That section is no longer in the file.";
        return result;
    }

    const auto index = static_cast<std::size_t>(headingIndex);
    const MarkdownHeading& heading = headings[index];
    if (heading.lineStart == std::string_view::npos) {
        result.error = "That heading has no text to locate it by.";
        return result;
    }

    // A section owns its subsections, so it runs until the next heading of the
    // same or a higher level rather than simply the next heading.
    std::size_t end = markdown.size();
    for (std::size_t next = index + 1; next < headings.size(); ++next) {
        if (headings[next].level <= heading.level) {
            if (headings[next].lineStart == std::string_view::npos) {
                result.error = "The end of that section could not be located.";
                return result;
            }
            end = headings[next].lineStart;
            break;
        }
    }

    result.markdown = std::string(TrimTrailingWhitespace(
        markdown.substr(heading.lineStart, end - heading.lineStart)));
    result.ok = true;
    return result;
}

double StepZoom(double current, int direction) {
    constexpr double kTolerance = 0.001;
    if (direction == 0 || !std::isfinite(current)) {
        return kDefaultZoom;
    }
    if (direction > 0) {
        for (const double level : kZoomLevels) {
            if (level > current + kTolerance) {
                return level;
            }
        }
        return std::end(kZoomLevels)[-1];
    }
    for (auto level = std::rbegin(kZoomLevels); level != std::rend(kZoomLevels);
         ++level) {
        if (*level < current - kTolerance) {
            return *level;
        }
    }
    return kZoomLevels[0];
}

double NormalizeZoom(double value) {
    if (!std::isfinite(value) || value < kZoomLevels[0] - 0.01 ||
        value > std::end(kZoomLevels)[-1] + 0.01) {
        return kDefaultZoom;
    }
    double nearest = kDefaultZoom;
    for (const double level : kZoomLevels) {
        if (std::fabs(level - value) < std::fabs(nearest - value)) {
            nearest = level;
        }
    }
    return nearest;
}

namespace {

// True when name equals the lowercase ASCII candidate, ignoring ASCII case.
bool EqualsLowercaseName(std::string_view name, std::string_view candidate) {
    return name.size() == candidate.size() &&
           std::equal(name.begin(), name.end(), candidate.begin(),
                      [](char left, char right) {
                          const char lower =
                              left >= 'A' && left <= 'Z'
                                  ? static_cast<char>(left - 'A' + 'a')
                                  : left;
                          return lower == right;
                      });
}

}  // namespace

Theme ParseTheme(std::string_view name) {
    constexpr Theme kThemes[] = {
        Theme::System, Theme::Light, Theme::Dark, Theme::Dim, Theme::Dusk};
    for (const Theme theme : kThemes) {
        if (EqualsLowercaseName(name, ThemeName(theme))) {
            return theme;
        }
    }
    return Theme::System;
}

const char* ThemeName(Theme theme) {
    switch (theme) {
        case Theme::Light:
            return "light";
        case Theme::Dark:
            return "dark";
        case Theme::Dim:
            return "dim";
        case Theme::Dusk:
            return "dusk";
        default:
            return "system";
    }
}

Theme NextTheme(Theme theme) {
    switch (theme) {
        case Theme::System:
            return Theme::Light;
        case Theme::Light:
            return Theme::Dark;
        case Theme::Dark:
            return Theme::Dim;
        case Theme::Dim:
            return Theme::Dusk;
        default:
            return Theme::System;
    }
}

TextWidth ParseTextWidth(std::string_view name) {
    constexpr TextWidth kWidths[] = {
        TextWidth::Narrow, TextWidth::Wide, TextWidth::Full};
    for (const TextWidth width : kWidths) {
        if (EqualsLowercaseName(name, TextWidthName(width))) {
            return width;
        }
    }
    return kDefaultTextWidth;
}

const char* TextWidthName(TextWidth width) {
    switch (width) {
        case TextWidth::Wide:
            return "wide";
        case TextWidth::Full:
            return "full";
        default:
            return "narrow";
    }
}

TextWidth NextTextWidth(TextWidth width) {
    switch (width) {
        case TextWidth::Narrow:
            return TextWidth::Wide;
        case TextWidth::Wide:
            return TextWidth::Full;
        default:
            return TextWidth::Narrow;
    }
}

namespace {

bool EqualsIgnoringAsciiCase(std::string_view left, std::string_view right) {
    const auto lower = [](char value) {
        return value >= 'A' && value <= 'Z' ? static_cast<char>(value - 'A' + 'a')
                                            : value;
    };
    return left.size() == right.size() &&
           std::equal(left.begin(), left.end(), right.begin(),
                      [&lower](char a, char b) { return lower(a) == lower(b); });
}

}  // namespace

LanguageSetting ParseLanguageSetting(std::string_view name) {
    constexpr LanguageSetting kSettings[] = {
        LanguageSetting::System, LanguageSetting::English,
        LanguageSetting::ChineseSimplified, LanguageSetting::Japanese,
        LanguageSetting::Russian};
    for (const LanguageSetting setting : kSettings) {
        if (EqualsIgnoringAsciiCase(name, LanguageSettingName(setting))) {
            return setting;
        }
    }
    return LanguageSetting::System;
}

const char* LanguageSettingName(LanguageSetting setting) {
    switch (setting) {
        case LanguageSetting::English:
            return "en";
        case LanguageSetting::ChineseSimplified:
            return "zh-CN";
        case LanguageSetting::Japanese:
            return "ja";
        case LanguageSetting::Russian:
            return "ru";
        default:
            return "system";
    }
}

const char* SystemInterfaceLanguage(std::string_view tag) {
    // zh_CN.UTF-8 and zh_CN@euro carry an encoding or modifier after the tag.
    const std::size_t extra = tag.find_first_of(".@");
    if (extra != std::string_view::npos) {
        tag = tag.substr(0, extra);
    }
    std::string lower;
    lower.reserve(tag.size());
    for (const char value : tag) {
        lower.push_back(value == '_' ? '-'
                        : value >= 'A' && value <= 'Z'
                            ? static_cast<char>(value - 'A' + 'a')
                            : value);
    }
    if (lower == "ru" || lower.rfind("ru-", 0) == 0) {
        return "ru";
    }
    if (lower == "ja" || lower.rfind("ja-", 0) == 0) {
        return "ja";
    }
    if (lower != "zh" && lower.rfind("zh-", 0) != 0) {
        return "en";
    }
    // Subtags after "zh", for example {"hans", "cn"}.
    const std::string rest = "-" + lower.substr(2) + "-";
    if (rest.find("-hant-") != std::string::npos) {
        return "en";
    }
    if (rest.find("-hans-") != std::string::npos) {
        return "zh-CN";
    }
    if (rest.find("-tw-") != std::string::npos ||
        rest.find("-hk-") != std::string::npos ||
        rest.find("-mo-") != std::string::npos) {
        return "en";
    }
    return "zh-CN";
}

const char* ResolveInterfaceLanguage(
    LanguageSetting setting, std::string_view systemTag) {
    switch (setting) {
        case LanguageSetting::English:
            return "en";
        case LanguageSetting::ChineseSimplified:
            return "zh-CN";
        case LanguageSetting::Japanese:
            return "ja";
        case LanguageSetting::Russian:
            return "ru";
        default:
            return SystemInterfaceLanguage(systemTag);
    }
}

bool IsDarkTheme(Theme theme, bool systemDark) {
    switch (theme) {
        case Theme::Light:
            return false;
        case Theme::System:
            return systemDark;
        default:
            return true;
    }
}

ThemeColor ThemeCanvas(Theme theme, bool systemDark) {
    if (theme == Theme::System) {
        theme = systemDark ? Theme::Dark : Theme::Light;
    }
    switch (theme) {
        case Theme::Dark:
            return {0x0e, 0x0d, 0x0b};
        case Theme::Dim:
            return {0x1e, 0x20, 0x23};
        case Theme::Dusk:
            return {0x22, 0x1e, 0x19};
        default:
        case Theme::Light:
            return {0xfa, 0xf9, 0xf7};
    }
}

bool IsPathWithin(
    const std::filesystem::path& root,
    const std::filesystem::path& candidate) {
    std::error_code rootError;
    std::error_code candidateError;
    const auto canonicalRoot = std::filesystem::canonical(root, rootError);
    const auto canonicalCandidate =
        std::filesystem::canonical(candidate, candidateError);
    if (rootError || candidateError) {
        return false;
    }

    auto rootPart = canonicalRoot.begin();
    auto candidatePart = canonicalCandidate.begin();
    for (; rootPart != canonicalRoot.end(); ++rootPart, ++candidatePart) {
        if (candidatePart == canonicalCandidate.end() ||
            *rootPart != *candidatePart) {
            return false;
        }
    }
    return true;
}

namespace {

// True when any byte of word equals byte.
constexpr bool HasByte(std::uint64_t word, unsigned char byte) {
    const std::uint64_t matches = word ^ (kLowBits * byte);
    return ((matches - kLowBits) & ~matches & kHighBits) != 0;
}

// True when any byte of word may need a JSON escape: a control character, a
// quote, a backslash, or the 0xE2 lead byte of U+2028 and U+2029.
constexpr bool MayNeedEscape(std::uint64_t word) {
    return ((word - kLowBits * 0x20) & ~word & kHighBits) != 0 ||
           HasByte(word, '"') || HasByte(word, '\\') || HasByte(word, 0xE2);
}

}  // namespace

void AppendJsonString(std::string& output, std::string_view value) {
    static constexpr char kHex[] = "0123456789abcdef";
    // Characters that need no escaping are copied a run at a time rather than
    // one push_back each; rendered HTML is almost entirely such runs. Eight
    // bytes are tested at once to find the end of a run.
    std::size_t runStart = 0;
    for (std::size_t index = 0; index < value.size(); ++index) {
        while (index + sizeof(std::uint64_t) <= value.size() &&
               !MayNeedEscape(LoadWord(value.data() + index))) {
            index += sizeof(std::uint64_t);
        }
        if (index >= value.size()) {
            break;
        }
        const auto character = static_cast<unsigned char>(value[index]);
        char control[] = "\\u0000";
        const char* replacement = nullptr;
        std::size_t consumed = 1;
        switch (character) {
            case '"':
                replacement = "\\\"";
                break;
            case '\\':
                replacement = "\\\\";
                break;
            case '\b':
                replacement = "\\b";
                break;
            case '\f':
                replacement = "\\f";
                break;
            case '\n':
                replacement = "\\n";
                break;
            case '\r':
                replacement = "\\r";
                break;
            case '\t':
                replacement = "\\t";
                break;
            default:
                if (character < 0x20) {
                    control[4] = kHex[(character >> 4) & 0xF];
                    control[5] = kHex[character & 0xF];
                    replacement = control;
                } else if (
                    character == 0xE2 && index + 2 < value.size() &&
                    static_cast<unsigned char>(value[index + 1]) == 0x80 &&
                    (static_cast<unsigned char>(value[index + 2]) == 0xA8 ||
                     static_cast<unsigned char>(value[index + 2]) == 0xA9)) {
                    replacement =
                        static_cast<unsigned char>(value[index + 2]) == 0xA8
                            ? "\\u2028"
                            : "\\u2029";
                    consumed = 3;
                }
                break;
        }
        if (replacement == nullptr) {
            continue;
        }
        output.append(value.data() + runStart, index - runStart);
        output += replacement;
        index += consumed - 1;
        runStart = index + 1;
    }
    output.append(value.data() + runStart, value.size() - runStart);
}

std::string EscapeJsonString(std::string_view value) {
    std::string output;
    output.reserve(value.size() + 16);
    AppendJsonString(output, value);
    return output;
}

}  // namespace leanmark::core

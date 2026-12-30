// Writes the part of a native host's document message that comes from the
// file: its HTML, size and whether it has diagrams. tests/Measure-ReaderOpen.mjs
// reads the result, so the page is timed with what the hosts really send.
//
// Usage: RenderMessage <document.md>

#include "core/MarkdownCore.h"

#include <iostream>
#include <string>

int main(int argc, char** argv) {
    if (argc != 2) {
        std::cerr << "Usage: RenderMessage <document.md>\n";
        return 2;
    }
    const auto result = leanmark::core::RenderMarkdownFile(argv[1]);
    if (!result.ok) {
        std::cerr << result.error << '\n';
        return 1;
    }
    std::string message = "{\"sourceBytes\":" + std::to_string(result.sourceBytes);
    message += ",\"hasMermaid\":";
    message += result.hasMermaid ? "true" : "false";
    message += ",\"html\":\"";
    leanmark::core::AppendJsonString(message, result.html);
    message += "\"}";
    std::cout.write(message.data(), static_cast<std::streamsize>(message.size()));
    return std::cout ? 0 : 1;
}

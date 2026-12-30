#pragma once

// The remembered reading positions (docs/reading-positions.md): one line per
// file with its key, its place and the time it was saved. The key is a hash
// of the file's identity and the place holds numbers and hashes, so the store
// names no file and holds nothing from one. The rules and the file handling
// are here for every host, and the core tests check them.

#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <string>
#include <string_view>
#include <vector>

namespace leanmark::core {

constexpr std::size_t kMaximumPlaces = 1000;
constexpr std::size_t kMaximumPlacesFileBytes = 256 * 1024;

// The key of a file: 16 lowercase hexadecimal digits, the 64-bit FNV-1a hash
// of its identity in UTF-8. The desktop hosts pass the file's full path.
std::string PlaceKey(std::string_view identity);
bool IsPlaceKey(std::string_view key);

// A place, as assets/reader.js writes and reads it:
//   v1;<section>;<occurrence>;<block>;<unit>;<offset>;<text>;<document block>
// <section> and <text> are 8 hexadecimal digits or 0, <offset> is at most
// 1,000 and the other numbers at most 1,000,000.
bool IsPlace(std::string_view place);

// "<key>|<place>", the page's message after its "place|" prefix. The place is
// empty at the top of the file. False, with nothing written, when either part
// does not follow the rules.
bool ParsePlaceMessage(std::string_view message, std::string& key, std::string& place);

class PlaceStore final {
public:
    // Reads the file's text. Lines that do not follow the rules are dropped,
    // a later line for the same file wins, and only the newest
    // kMaximumPlaces are kept. Text past kMaximumPlacesFileBytes is ignored.
    void Load(std::string_view text);

    // The file's text: one "<key>\t<place>\t<seconds>\n" line per file,
    // oldest first.
    std::string Serialize() const;

    // Empty when the file has no place.
    std::string Get(std::string_view key) const;

    // Saves a place at a time in seconds; an empty one removes the file's
    // line. False, with nothing changed, for a key or place that does not
    // follow the rules.
    bool Set(std::string_view key, std::string_view place, std::uint64_t seconds);

    void Clear() { entries_.clear(); }
    std::size_t Size() const { return entries_.size(); }

private:
    struct Entry {
        std::string key;
        std::string place;
        std::uint64_t seconds = 0;
    };
    std::vector<Entry> entries_;  // oldest first
};

// Where a launch keeps the places: the user's own file, or, in test mode, the
// file LEANMARK_TEST_PLACES names ("user" is the user's own). Empty, which is
// no store at all, in a test launch that names none, so a test never reads or
// writes the user's places. A normal launch ignores the variable.
std::filesystem::path PlacesFile(
    bool testMode, const std::filesystem::path& testValue,
    const std::filesystem::path& userFile);

// The store's file. A missing, damaged or unreadable one reads as no places.
// A save reads the file again first, so windows in other processes keep their
// places, and replaces it by renaming a finished temporary file over it.
std::string ReadPlace(const std::filesystem::path& file, std::string_view key);
bool SavePlace(
    const std::filesystem::path& file, std::string_view key,
    std::string_view place, std::uint64_t seconds);
// Removes the store. True when it is gone, also when there was none.
bool ForgetPlaces(const std::filesystem::path& file);

}  // namespace leanmark::core

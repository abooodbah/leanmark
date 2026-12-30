#include "Places.h"

#include <algorithm>
#include <cstdio>
#include <memory>
#include <random>
#include <system_error>

namespace leanmark::core {
namespace {

constexpr std::uint32_t kMaximumNumber = 1000000;
constexpr std::uint32_t kMaximumOffset = 1000;
constexpr std::size_t kPlaceFields = 8;

bool IsHexadecimal(std::string_view text, std::size_t digits) {
    return text.size() == digits &&
           std::all_of(text.begin(), text.end(), [](char character) {
               return (character >= '0' && character <= '9') ||
                      (character >= 'a' && character <= 'f');
           });
}

bool IsHash(std::string_view text) {
    return text == "0" || IsHexadecimal(text, 8);
}

// A decimal number with no sign, no leading zero (except 0 itself) and at
// most `maximum`.
bool IsNumber(std::string_view digits, std::uint32_t maximum) {
    if (digits.empty() || digits.size() > 7 || (digits.size() > 1 && digits[0] == '0')) {
        return false;
    }
    std::uint32_t value = 0;
    for (const char digit : digits) {
        if (digit < '0' || digit > '9') {
            return false;
        }
        value = value * 10 + static_cast<std::uint32_t>(digit - '0');
    }
    return value <= maximum;
}

bool ParseSeconds(std::string_view digits, std::uint64_t& value) {
    if (digits.empty() || digits.size() > 12) {
        return false;
    }
    value = 0;
    for (const char digit : digits) {
        if (digit < '0' || digit > '9') {
            return false;
        }
        value = value * 10 + static_cast<std::uint64_t>(digit - '0');
    }
    return true;
}

// Takes the text before the next separator from the front of `text`.
std::string_view TakeField(std::string_view& text, char separator) {
    const std::size_t end = text.find(separator);
    const std::string_view field = text.substr(0, end);
    text = end == std::string_view::npos ? std::string_view() : text.substr(end + 1);
    return field;
}

struct CloseFile {
    void operator()(std::FILE* file) const { std::fclose(file); }
};
using File = std::unique_ptr<std::FILE, CloseFile>;

// The C file functions, which link in less code than file streams.
File OpenFile(const std::filesystem::path& path, bool write) {
#ifdef _WIN32
    std::FILE* file = nullptr;
    return File(_wfopen_s(&file, path.c_str(), write ? L"wb" : L"rb") == 0 ? file : nullptr);
#else
    return File(std::fopen(path.c_str(), write ? "wb" : "rb"));
#endif
}

std::string ReadStore(const std::filesystem::path& file) {
    const File input = OpenFile(file, false);
    if (!input) {
        return {};
    }
    std::string text(kMaximumPlacesFileBytes, '\0');
    text.resize(std::fread(text.data(), 1, text.size(), input.get()));
    return text;
}

// A name of this save's own, so two processes never write one file.
std::filesystem::path TemporaryPath(const std::filesystem::path& file) {
    static constexpr char kDigits[] = "0123456789abcdef";
    std::random_device random;
    std::string suffix = ".";
    for (int index = 0; index < 2; ++index) {
        for (unsigned value = random(), digit = 0; digit < 8; ++digit, value >>= 4) {
            suffix += kDigits[value & 0xF];
        }
    }
    auto path = file;
    path += suffix + ".new";
    return path;
}

}  // namespace

std::string PlaceKey(std::string_view identity) {
    std::uint64_t hash = 0xcbf29ce484222325ull;
    for (const char character : identity) {
        hash ^= static_cast<unsigned char>(character);
        hash *= 0x100000001b3ull;
    }
    std::string key(16, '0');
    for (std::size_t index = key.size(); index-- > 0; hash >>= 4) {
        key[index] = "0123456789abcdef"[hash & 0xF];
    }
    return key;
}

bool IsPlaceKey(std::string_view key) {
    return IsHexadecimal(key, 16);
}

bool IsPlace(std::string_view place) {
    if (std::count(place.begin(), place.end(), ';') !=
        static_cast<std::ptrdiff_t>(kPlaceFields - 1)) {
        return false;
    }
    if (TakeField(place, ';') != "v1" || !IsHash(TakeField(place, ';'))) {
        return false;
    }
    for (int field = 0; field < 3; ++field) {
        if (!IsNumber(TakeField(place, ';'), kMaximumNumber)) {
            return false;
        }
    }
    return IsNumber(TakeField(place, ';'), kMaximumOffset) &&
           IsHash(TakeField(place, ';')) && IsNumber(place, kMaximumNumber);
}

bool ParsePlaceMessage(std::string_view message, std::string& key, std::string& place) {
    const std::size_t bar = message.find('|');
    if (bar == std::string_view::npos) {
        return false;
    }
    const auto messageKey = message.substr(0, bar);
    const auto messagePlace = message.substr(bar + 1);
    if (!IsPlaceKey(messageKey) || (!messagePlace.empty() && !IsPlace(messagePlace))) {
        return false;
    }
    key = messageKey;
    place = messagePlace;
    return true;
}

void PlaceStore::Load(std::string_view text) {
    entries_.clear();
    text = text.substr(0, kMaximumPlacesFileBytes);
    while (!text.empty()) {
        // A last line without its end was cut short.
        if (text.find('\n') == std::string_view::npos) {
            break;
        }
        auto line = TakeField(text, '\n');
        const auto key = TakeField(line, '\t');
        const auto place = TakeField(line, '\t');
        std::uint64_t seconds = 0;
        if (!place.empty() && ParseSeconds(line, seconds)) {
            Set(key, place, seconds);
        }
    }
}

std::string PlaceStore::Serialize() const {
    std::string text;
    for (const Entry& entry : entries_) {
        text += entry.key;
        text += '\t';
        text += entry.place;
        text += '\t';
        text += std::to_string(entry.seconds);
        text += '\n';
    }
    return text;
}

std::string PlaceStore::Get(std::string_view key) const {
    for (const Entry& entry : entries_) {
        if (entry.key == key) {
            return entry.place;
        }
    }
    return {};
}

bool PlaceStore::Set(std::string_view key, std::string_view place, std::uint64_t seconds) {
    if (!IsPlaceKey(key) || (!place.empty() && !IsPlace(place))) {
        return false;
    }
    entries_.erase(
        std::remove_if(entries_.begin(), entries_.end(),
                       [key](const Entry& entry) { return entry.key == key; }),
        entries_.end());
    if (!place.empty()) {
        // In the order they were saved: a clock set back changes nothing.
        entries_.push_back({std::string(key), std::string(place), seconds});
    }
    if (entries_.size() > kMaximumPlaces) {
        entries_.erase(entries_.begin());
    }
    return true;
}

std::filesystem::path PlacesFile(
    bool testMode, const std::filesystem::path& testValue,
    const std::filesystem::path& userFile) {
    return !testMode || testValue == "user" ? userFile : testValue;
}

std::string ReadPlace(const std::filesystem::path& file, std::string_view key) {
    // Every open asks this, so it only looks for the file's own lines.
    const std::string text = ReadStore(file);
    PlaceStore store;
    if (IsPlaceKey(key)) {
        for (std::size_t at = text.find(key); at != std::string::npos;
             at = text.find(key, at + key.size())) {
            const std::size_t end = text.find('\n', at);
            if ((at == 0 || text[at - 1] == '\n') && end != std::string::npos) {
                PlaceStore line;
                line.Load(std::string_view(text).substr(at, end + 1 - at));
                if (line.Size() != 0) {
                    store = std::move(line);
                }
            }
        }
    }
    return store.Get(key);
}

bool SavePlace(
    const std::filesystem::path& file, std::string_view key,
    std::string_view place, std::uint64_t seconds) {
    PlaceStore store;
    store.Load(ReadStore(file));
    if (!store.Set(key, place, seconds)) {
        return false;
    }

    std::error_code error;
    if (std::filesystem::create_directories(file.parent_path(), error)) {
        std::filesystem::permissions(
            file.parent_path(), std::filesystem::perms::owner_all, error);
    }
    const auto temporary = TemporaryPath(file);
    bool written = false;
    {
        File output = OpenFile(temporary, true);
        if (output) {
            std::filesystem::permissions(
                temporary,
                std::filesystem::perms::owner_read | std::filesystem::perms::owner_write,
                error);
            const std::string text = store.Serialize();
            written = std::fwrite(text.data(), 1, text.size(), output.get()) == text.size();
            // Closing writes what is still held back, and can fail too.
            written = std::fclose(output.release()) == 0 && written;
        }
    }
    error.clear();
    if (written) {
        std::filesystem::rename(temporary, file, error);
    }
    if (!written || error) {
        std::error_code ignored;
        std::filesystem::remove(temporary, ignored);
        return false;
    }
    return true;
}

bool ForgetPlaces(const std::filesystem::path& file) {
    std::error_code error;
    // A save that was killed half way can leave its temporary file.
    std::vector<std::filesystem::path> leftovers;
    for (std::filesystem::directory_iterator item(file.parent_path(), error), end;
         !error && item != end; item.increment(error)) {
        const auto extension = item->path().extension();
        if (extension == ".new" &&
            item->path().stem().stem() == file.filename()) {
            leftovers.push_back(item->path());
        }
    }
    for (const auto& leftover : leftovers) {
        std::filesystem::remove(leftover, error);
    }
    error.clear();
    std::filesystem::remove(file, error);
    return !error;
}

}  // namespace leanmark::core

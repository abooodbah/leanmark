cmake_minimum_required(VERSION 3.22)

if(CMAKE_HOST_APPLE)
  if(NOT DEFINED CMAKE_OSX_DEPLOYMENT_TARGET OR
     CMAKE_OSX_DEPLOYMENT_TARGET STREQUAL "")
    set(CMAKE_OSX_DEPLOYMENT_TARGET "12.0" CACHE STRING
        "Oldest supported macOS release" FORCE)
  endif()
endif()

file(READ "${CMAKE_CURRENT_SOURCE_DIR}/package.json" LEANMARK_PACKAGE_JSON)
string(JSON LEANMARK_MANIFEST_VERSION GET "${LEANMARK_PACKAGE_JSON}" version)

project(
  LeanMark
  VERSION "${LEANMARK_MANIFEST_VERSION}"
  DESCRIPTION "A focused offline Markdown and Mermaid reader"
  HOMEPAGE_URL "https://abooodbah.github.io/leanmark/"
  LANGUAGES C CXX)

include(CTest)
include(GNUInstallDirs)

add_library(leanmark_core STATIC
  src/core/MarkdownCore.cpp
  src/core/Places.cpp
  third_party/md4c/entity.c
  third_party/md4c/md4c.c
  third_party/md4c/md4c-html.c)
target_compile_features(leanmark_core PUBLIC cxx_std_17)
target_include_directories(leanmark_core
  PUBLIC
    "${CMAKE_CURRENT_SOURCE_DIR}/src"
  PRIVATE
    "${CMAKE_CURRENT_SOURCE_DIR}/third_party/md4c")

if(MSVC)
  target_compile_options(leanmark_core PRIVATE /W4 /permissive-)
else()
  target_compile_options(leanmark_core PRIVATE -Wall -Wextra -Wpedantic)
endif()

if(APPLE)
  add_subdirectory(macos)
endif()

if(CMAKE_SYSTEM_NAME STREQUAL "Linux")
  find_package(PkgConfig REQUIRED)
  pkg_check_modules(GTK4 REQUIRED IMPORTED_TARGET "gtk4>=4.10")
  pkg_check_modules(WEBKITGTK REQUIRED IMPORTED_TARGET "webkitgtk-6.0>=2.44")
  # The optional update check's HTTP client: libsoup 3, which WebKitGTK
  # already loads, so linking it adds no library to a launch.
  pkg_check_modules(SOUP REQUIRED IMPORTED_TARGET "libsoup-3.0")
  find_program(LEANMARK_NODE_EXECUTABLE NAMES node nodejs REQUIRED)

  set(LEANMARK_RUNTIME_ROOT "${CMAKE_CURRENT_BINARY_DIR}/runtime")
  set(LEANMARK_RUNTIME_ASSETS "${LEANMARK_RUNTIME_ROOT}/assets")
  set(LEANMARK_RUNTIME_STAMP "${LEANMARK_RUNTIME_ROOT}/assets.stamp")
  set(LEANMARK_ASSET_INPUTS
    assets/reader.html
    assets/reader.css
    assets/reader.js
    package.json
    package-lock.json
    scripts/stage-runtime-assets.mjs)
  list(TRANSFORM LEANMARK_ASSET_INPUTS
    PREPEND "${CMAKE_CURRENT_SOURCE_DIR}/")

  add_custom_command(
    OUTPUT "${LEANMARK_RUNTIME_STAMP}"
    COMMAND "${CMAKE_COMMAND}" -E remove_directory "${LEANMARK_RUNTIME_ASSETS}"
    COMMAND "${LEANMARK_NODE_EXECUTABLE}"
            "${CMAKE_CURRENT_SOURCE_DIR}/scripts/stage-runtime-assets.mjs"
            "${LEANMARK_RUNTIME_ASSETS}"
    COMMAND "${CMAKE_COMMAND}" -E touch "${LEANMARK_RUNTIME_STAMP}"
    DEPENDS ${LEANMARK_ASSET_INPUTS}
    WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}"
    COMMENT "Staging LeanMark's pinned offline reader assets"
    VERBATIM)
  add_custom_target(leanmark_runtime_assets ALL
    DEPENDS "${LEANMARK_RUNTIME_STAMP}")

  add_executable(leanmark
    src/linux/main.cpp
    src/linux/LinuxApp.cpp)
  add_dependencies(leanmark leanmark_runtime_assets)
  target_compile_features(leanmark PRIVATE cxx_std_17)
  target_compile_options(leanmark PRIVATE -Wall -Wextra -Wpedantic)
  target_compile_definitions(leanmark PRIVATE
    "LEANMARK_INSTALL_ASSETS_DIR=\"${CMAKE_INSTALL_FULL_DATADIR}/leanmark/assets\""
    "LEANMARK_VERSION=\"${PROJECT_VERSION}\"")
  target_link_libraries(leanmark PRIVATE
    leanmark_core
    PkgConfig::GTK4
    PkgConfig::WEBKITGTK
    PkgConfig::SOUP)

  configure_file(
    packaging/linux/io.github.abooodbah.leanmark.metainfo.xml.in
    "${CMAKE_CURRENT_BINARY_DIR}/io.github.abooodbah.leanmark.metainfo.xml"
    @ONLY)

  install(TARGETS leanmark RUNTIME DESTINATION "${CMAKE_INSTALL_BINDIR}")
  install(DIRECTORY "${LEANMARK_RUNTIME_ASSETS}/"
    DESTINATION "${CMAKE_INSTALL_DATADIR}/leanmark/assets")
  install(FILES packaging/linux/io.github.abooodbah.leanmark.desktop
    DESTINATION "${CMAKE_INSTALL_DATADIR}/applications")
  install(FILES
    "${CMAKE_CURRENT_BINARY_DIR}/io.github.abooodbah.leanmark.metainfo.xml"
    DESTINATION "${CMAKE_INSTALL_DATADIR}/metainfo")
  install(FILES site/assets/leanmark-icon.png
    DESTINATION
      "${CMAKE_INSTALL_DATADIR}/icons/hicolor/256x256/apps"
    RENAME io.github.abooodbah.leanmark.png)
  install(FILES README.md LICENSE THIRD_PARTY_NOTICES.md
    DESTINATION "${CMAKE_INSTALL_DOCDIR}")

  if(BUILD_TESTING)
    add_executable(leanmark_core_tests tests/linux/CoreTests.cpp)
    target_compile_features(leanmark_core_tests PRIVATE cxx_std_17)
    target_link_libraries(leanmark_core_tests PRIVATE leanmark_core)
    add_test(NAME leanmark-core COMMAND leanmark_core_tests)

    add_test(
      NAME leanmark-linux-source-policy
      COMMAND "${LEANMARK_NODE_EXECUTABLE}"
              "${CMAKE_CURRENT_SOURCE_DIR}/tests/linux/Test-LinuxSource.mjs")

    add_test(
      NAME leanmark-localization
      COMMAND "${LEANMARK_NODE_EXECUTABLE}"
              "${CMAKE_CURRENT_SOURCE_DIR}/tests/Test-Localization.mjs")

    option(
      LEANMARK_ENABLE_GUI_TESTS
      "Run the real GTK/WebKit reader smoke test under Xvfb"
      OFF)
    if(LEANMARK_ENABLE_GUI_TESTS)
      find_program(LEANMARK_XVFB_RUN_EXECUTABLE NAMES xvfb-run REQUIRED)
      add_test(
        NAME leanmark-linux-host
        COMMAND "${LEANMARK_XVFB_RUN_EXECUTABLE}" -a
                "$<TARGET_FILE:leanmark>" --smoke-test
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/fixtures/simple.md")
      set_tests_properties(leanmark-linux-host PROPERTIES
        ENVIRONMENT
          "LEANMARK_ASSETS_DIR=${LEANMARK_RUNTIME_ASSETS};WEBKIT_DISABLE_COMPOSITING_MODE=1"
        TIMEOUT 30)

      # Diagrams and a local image: the smoke probe also expands a figure.
      add_test(
        NAME leanmark-linux-host-figures
        COMMAND "${LEANMARK_XVFB_RUN_EXECUTABLE}" -a
                "$<TARGET_FILE:leanmark>" --smoke-test
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/fixtures/showcase.md")
      set_tests_properties(leanmark-linux-host-figures PROPERTIES
        ENVIRONMENT
          "LEANMARK_ASSETS_DIR=${LEANMARK_RUNTIME_ASSETS};WEBKIT_DISABLE_COMPOSITING_MODE=1"
        TIMEOUT 45)

      # Code colours: the smoke probe checks that highlight.js loads through the
      # app scheme and colours the tagged blocks.
      add_test(
        NAME leanmark-linux-host-code
        COMMAND "${LEANMARK_XVFB_RUN_EXECUTABLE}" -a
                "$<TARGET_FILE:leanmark>" --smoke-test
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/fixtures/code.md")
      set_tests_properties(leanmark-linux-host-code PROPERTIES
        ENVIRONMENT
          "LEANMARK_ASSETS_DIR=${LEANMARK_RUNTIME_ASSETS};WEBKIT_DISABLE_COMPOSITING_MODE=1"
        TIMEOUT 30)

      # Math: the smoke probe checks that KaTeX loads through the app scheme
      # and typesets every formula.
      add_test(
        NAME leanmark-linux-host-math
        COMMAND "${LEANMARK_XVFB_RUN_EXECUTABLE}" -a
                "$<TARGET_FILE:leanmark>" --smoke-test
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/fixtures/math.md")
      set_tests_properties(leanmark-linux-host-math PROPERTIES
        ENVIRONMENT
          "LEANMARK_ASSETS_DIR=${LEANMARK_RUNTIME_ASSETS};WEBKIT_DISABLE_COMPOSITING_MODE=1"
        TIMEOUT 45)

      # Enough sections for the outline to scroll: the smoke probe checks the
      # current-section highlight and that it stays in view.
      add_test(
        NAME leanmark-linux-host-outline
        COMMAND "${LEANMARK_XVFB_RUN_EXECUTABLE}" -a
                "$<TARGET_FILE:leanmark>" --smoke-test
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/fixtures/long-outline.md")
      set_tests_properties(leanmark-linux-host-outline PROPERTIES
        ENVIRONMENT
          "LEANMARK_ASSETS_DIR=${LEANMARK_RUNTIME_ASSETS};WEBKIT_DISABLE_COMPOSITING_MODE=1"
        TIMEOUT 45)

      # `leanmark FILE` from a script returns at once and the reader keeps
      # running in a session of its own.
      add_test(
        NAME leanmark-linux-command
        COMMAND "${LEANMARK_XVFB_RUN_EXECUTABLE}" -a bash
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/linux/Test-LinuxCommand.sh"
                "$<TARGET_FILE:leanmark>"
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/fixtures/simple.md")
      set_tests_properties(leanmark-linux-command PROPERTIES
        ENVIRONMENT
          "LEANMARK_ASSETS_DIR=${LEANMARK_RUNTIME_ASSETS};WEBKIT_DISABLE_COMPOSITING_MODE=1"
        TIMEOUT 45)

      # Width, zoom, and theme are saved and restored, a 0.5.0 file without a
      # width reads as Narrow, and the web view itself stays at 100%.
      add_test(
        NAME leanmark-linux-settings
        COMMAND "${LEANMARK_XVFB_RUN_EXECUTABLE}" -a bash
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/linux/Test-LinuxSettings.sh"
                "$<TARGET_FILE:leanmark>"
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/fixtures/simple.md")
      set_tests_properties(leanmark-linux-settings PROPERTIES
        ENVIRONMENT
          "LEANMARK_ASSETS_DIR=${LEANMARK_RUNTIME_ASSETS};WEBKIT_DISABLE_COMPOSITING_MODE=1"
        TIMEOUT 90)

      # The optional update check on the real host against a fake server on
      # 127.0.0.1, with the clock injected and a test store, so it never
      # contacts GitHub or touches the user's settings (docs/update-check.md).
      find_program(LEANMARK_PYTHON_EXECUTABLE NAMES python3 REQUIRED)
      add_test(
        NAME leanmark-linux-update-check
        COMMAND "${LEANMARK_XVFB_RUN_EXECUTABLE}" -a
                "${LEANMARK_PYTHON_EXECUTABLE}"
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/linux/linux_update_check.py"
                "$<TARGET_FILE:leanmark>" "${LEANMARK_RUNTIME_ASSETS}")
      set_tests_properties(leanmark-linux-update-check PROPERTIES
        ENVIRONMENT "WEBKIT_DISABLE_COMPOSITING_MODE=1"
        TIMEOUT 300)

      # The remembered reading positions on the real host, with a store of the
      # test's own (docs/reading-positions.md).
      add_test(
        NAME leanmark-linux-places
        COMMAND "${LEANMARK_XVFB_RUN_EXECUTABLE}" -a
                "${LEANMARK_PYTHON_EXECUTABLE}"
                "${CMAKE_CURRENT_SOURCE_DIR}/tests/places_check.py"
                "$<TARGET_FILE:leanmark>" "${LEANMARK_RUNTIME_ASSETS}")
      set_tests_properties(leanmark-linux-places PROPERTIES
        ENVIRONMENT "WEBKIT_DISABLE_COMPOSITING_MODE=1"
        TIMEOUT 240)

      find_program(LEANMARK_BROWSER_EXECUTABLE
        NAMES google-chrome google-chrome-stable chromium chromium-browser
              microsoft-edge)
      if(LEANMARK_BROWSER_EXECUTABLE)
        add_test(
          NAME leanmark-reader-browser
          COMMAND "${LEANMARK_NODE_EXECUTABLE}"
                  "${CMAKE_CURRENT_SOURCE_DIR}/tests/Invoke-ReaderBrowserSmoke.mjs"
                  --assets "${LEANMARK_RUNTIME_ASSETS}"
                  --browser "${LEANMARK_BROWSER_EXECUTABLE}")
        set_tests_properties(leanmark-reader-browser PROPERTIES TIMEOUT 240)
        add_test(
          NAME leanmark-reader-browser-reduced-motion
          COMMAND "${LEANMARK_NODE_EXECUTABLE}"
                  "${CMAKE_CURRENT_SOURCE_DIR}/tests/Invoke-ReaderBrowserSmoke.mjs"
                  --assets "${LEANMARK_RUNTIME_ASSETS}"
                  --browser "${LEANMARK_BROWSER_EXECUTABLE}"
                  --reduced-motion)
        set_tests_properties(leanmark-reader-browser-reduced-motion
          PROPERTIES TIMEOUT 240)
      else()
        message(STATUS "No Chrome or Chromium found; skipping reader browser test")
      endif()
    endif()
  endif()

  if(CMAKE_SYSTEM_PROCESSOR MATCHES "^(x86_64|amd64|AMD64)$")
    set(LEANMARK_RELEASE_ARCHITECTURE "x86_64")
    set(CPACK_DEBIAN_PACKAGE_ARCHITECTURE "amd64")
  else()
    set(LEANMARK_RELEASE_ARCHITECTURE "${CMAKE_SYSTEM_PROCESSOR}")
  endif()

  set(CPACK_GENERATOR "DEB")
  set(CPACK_PACKAGE_NAME "LeanMark")
  set(CPACK_PACKAGE_VENDOR "LeanMark contributors")
  set(CPACK_PACKAGE_CONTACT "https://github.com/abooodbah/leanmark/issues")
  set(CPACK_PACKAGE_DESCRIPTION_SUMMARY "${PROJECT_DESCRIPTION}")
  set(CPACK_PACKAGE_HOMEPAGE_URL "${PROJECT_HOMEPAGE_URL}")
  set(CPACK_PACKAGE_VERSION "${PROJECT_VERSION}")
  set(CPACK_PACKAGE_FILE_NAME
    "LeanMark-v${PROJECT_VERSION}-linux-${LEANMARK_RELEASE_ARCHITECTURE}")
  set(CPACK_RESOURCE_FILE_LICENSE "${CMAKE_CURRENT_SOURCE_DIR}/LICENSE")
  set(CPACK_STRIP_FILES TRUE)
  set(CPACK_DEBIAN_PACKAGE_MAINTAINER "LeanMark contributors")
  set(CPACK_DEBIAN_PACKAGE_NAME "leanmark")
  set(CPACK_DEBIAN_PACKAGE_SECTION "utils")
  set(CPACK_DEBIAN_PACKAGE_PRIORITY "optional")
  set(CPACK_DEBIAN_PACKAGE_HOMEPAGE
    "https://abooodbah.github.io/leanmark/")
  # A fifth smaller than gzip, the CPack default, and every dpkg reads it.
  set(CPACK_DEBIAN_COMPRESSION_TYPE "xz")
  set(CPACK_DEBIAN_PACKAGE_SHLIBDEPS ON)
  set(CPACK_DEBIAN_FILE_NAME "${CPACK_PACKAGE_FILE_NAME}.deb")
  set(CPACK_INCLUDE_TOPLEVEL_DIRECTORY TRUE)
  include(CPack)
endif()

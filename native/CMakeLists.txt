cmake_minimum_required(VERSION 3.20)
project(FocusPulseNative LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)

find_package(Qt6 REQUIRED COMPONENTS Core Gui Widgets Svg)

add_executable(focuspulse-native
    src/main.cpp
    src/spectra_worker.cpp
    src/spectra_worker.hpp
    src/main_window.cpp
    src/main_window.hpp
    src/widgets.hpp
)

target_include_directories(focuspulse-native PRIVATE src)

target_link_libraries(focuspulse-native PRIVATE
    Qt6::Core
    Qt6::Gui
    Qt6::Widgets
    Qt6::Svg
    dl
    pthread
)

target_compile_options(focuspulse-native PRIVATE -Wall -Wextra -O2)

# Help locate bundled assets and SmartSpectra native library relative to build/repo
target_compile_definitions(focuspulse-native PRIVATE
    FOCUSPULSE_REPO_DIR="${CMAKE_SOURCE_DIR}/.."
)

#pragma once
// Exact C ABI mirror of @smartspectra/node-sdk 3.5.0 smartspectra_capi.h
// (verified directly against js/ffi.js and exported libsmartspectra_capi.so symbols).

#include <cstddef>
#include <cstdint>
#include <dlfcn.h>
#include <string>
#include <vector>

extern "C" {

struct smartspectra_session_s;
using smartspectra_session_t = struct smartspectra_session_s;

struct smartspectra_camera_list_s;
using smartspectra_camera_list_t = struct smartspectra_camera_list_s;

struct smartspectra_camera_info_t {
    const char* id;
    const char* name;
    int facing;
    int lens_type;
};

struct smartspectra_error_t {
    int code;
    char message[512];
    int retryable;
};

struct smartspectra_config_t {
    const char* api_key;
    const int32_t* requested_metrics;
    int requested_metrics_len;
    int enable_accumulated_output;
    int log_level;
    uint32_t struct_size;
    int disable_telemetry;
    int reserved0;
};

struct smartspectra_camera_capture_options_t {
    int width;
    int height;
    int fps;
    int frame_transform;
};

using smartspectra_on_status_fn = void (*)(uintptr_t handle, int status);
using smartspectra_on_validation_fn = void (*)(uintptr_t handle, int code, const char* hint, int64_t timestamp_us);
using smartspectra_on_metrics_fn = void (*)(uintptr_t handle, const uint8_t* proto_bytes, int proto_len, int64_t timestamp_us);
using smartspectra_on_error_fn = void (*)(uintptr_t handle, int code, const char* message, int retryable);
using smartspectra_on_frame_fn = void (*)(uintptr_t handle, int sent, int64_t timestamp_us);
using smartspectra_on_accumulated_metrics_fn = void (*)(uintptr_t handle, const uint8_t* proto_bytes, int proto_len, int64_t timestamp_us);
using smartspectra_on_insight_fn = void (*)(uintptr_t handle, const uint8_t* proto_bytes, int proto_len, int32_t request_id);
using smartspectra_on_video_output_fn = void (*)(uintptr_t handle, const uint8_t* data, int width, int height,
                                                 int stride_bytes, int pixel_format, int64_t timestamp_us);

struct smartspectra_callbacks_t {
    smartspectra_on_status_fn on_status;
    smartspectra_on_validation_fn on_validation;
    smartspectra_on_metrics_fn on_metrics;
    smartspectra_on_error_fn on_error;
    smartspectra_on_frame_fn on_frame;
    smartspectra_on_accumulated_metrics_fn on_accumulated_metrics;
    smartspectra_on_insight_fn on_insight;
    smartspectra_on_video_output_fn on_video_output;
};

} // extern "C"

namespace fp {

struct SmartSpectraApi {
    void* handle = nullptr;
    std::string libDir;
    std::string loadError;

    int (*available_cameras)(smartspectra_camera_list_t**, smartspectra_error_t*) = nullptr;
    size_t (*camera_list_size)(const smartspectra_camera_list_t*) = nullptr;
    const smartspectra_camera_info_t* (*camera_list_get)(const smartspectra_camera_list_t*, size_t) = nullptr;
    void (*camera_list_free)(smartspectra_camera_list_t*) = nullptr;

    smartspectra_session_t* (*session_create)(const smartspectra_config_t*, uintptr_t,
                                              const smartspectra_callbacks_t*, smartspectra_error_t*) = nullptr;
    int (*session_start_selected_camera)(smartspectra_session_t*, int, const char*,
                                         const smartspectra_camera_capture_options_t*, smartspectra_error_t*) = nullptr;
    int (*session_start_custom)(smartspectra_session_t*, int, smartspectra_error_t*) = nullptr;
    int (*session_send_frame)(smartspectra_session_t*, const uint8_t*, size_t, int, int, int, int, int64_t,
                              smartspectra_error_t*) = nullptr;
    void (*session_stop)(smartspectra_session_t*) = nullptr;
    int (*session_get_status)(smartspectra_session_t*) = nullptr;
    void (*session_destroy)(smartspectra_session_t*) = nullptr;

    bool isLoaded() const { return handle != nullptr && session_create != nullptr; }

    bool load(const std::vector<std::string>& searchDirs) {
        if (isLoaded()) return true;
        for (const auto& dir : searchDirs) {
            std::string full = dir + "/libsmartspectra_capi.so";
            handle = dlopen(full.c_str(), RTLD_NOW | RTLD_LOCAL);
            if (!handle) {
                loadError = dlerror() ? dlerror() : "dlopen failed";
                continue;
            }
            auto sym = [this](const char* name) -> void* { return dlsym(handle, name); };
            available_cameras = reinterpret_cast<decltype(available_cameras)>(sym("smartspectra_available_cameras"));
            camera_list_size = reinterpret_cast<decltype(camera_list_size)>(sym("smartspectra_camera_list_size"));
            camera_list_get = reinterpret_cast<decltype(camera_list_get)>(sym("smartspectra_camera_list_get"));
            camera_list_free = reinterpret_cast<decltype(camera_list_free)>(sym("smartspectra_camera_list_free"));
            session_create = reinterpret_cast<decltype(session_create)>(sym("smartspectra_session_create"));
            session_start_selected_camera = reinterpret_cast<decltype(session_start_selected_camera)>(sym("smartspectra_session_start_selected_camera"));
            session_start_custom = reinterpret_cast<decltype(session_start_custom)>(sym("smartspectra_session_start_custom"));
            session_send_frame = reinterpret_cast<decltype(session_send_frame)>(sym("smartspectra_session_send_frame"));
            session_stop = reinterpret_cast<decltype(session_stop)>(sym("smartspectra_session_stop"));
            session_get_status = reinterpret_cast<decltype(session_get_status)>(sym("smartspectra_session_get_status"));
            session_destroy = reinterpret_cast<decltype(session_destroy)>(sym("smartspectra_session_destroy"));

            if (session_create && session_start_selected_camera && session_start_custom &&
                session_send_frame && session_stop && session_destroy && available_cameras) {
                libDir = dir;
                loadError.clear();
                return true;
            }
            dlclose(handle);
            handle = nullptr;
            loadError = "Missing required symbols in libsmartspectra_capi.so";
        }
        return false;
    }
};

} // namespace fp

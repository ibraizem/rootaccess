set(TARGET whisper)

add_library(${TARGET} SHARED
    whisper.cpp
)

target_include_directories(${TARGET}
    PRIVATE
        ${CMAKE_CURRENT_SOURCE_DIR}
        ${CMAKE_SOURCE_DIR}/ggml/include
    PUBLIC
        ${CMAKE_CURRENT_SOURCE_DIR}
)

target_link_libraries(${TARGET}
    PRIVATE
        ggml
        ggml-base
        ggml-cpu
)

set_target_properties(${TARGET} PROPERTIES
    C_VISIBILITY_PRESET hidden
    CXX_VISIBILITY_PRESET hidden
    VISIBILITY_INLINES_HIDDEN ON
    PUBLIC_HEADER "whisper.h"
)

target_compile_definitions(${TARGET} PRIVATE
    WHISPER_SHARED
    WHISPER_BUILD
    WHISPER_VERSION="1.8.6"
)

install(TARGETS ${TARGET}
    LIBRARY DESTINATION ${CMAKE_INSTALL_LIBDIR}
    PUBLIC_HEADER DESTINATION ${CMAKE_INSTALL_INCLUDEDIR}
)

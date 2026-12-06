cmake_minimum_required(VERSION 3.22.1)
project(linguaflow_native LANGUAGES CXX)

add_library(linguaflow_native SHARED
    linguaflow_jni.cpp
)

find_library(log-lib log)

target_link_libraries(linguaflow_native
    ${log-lib}
)

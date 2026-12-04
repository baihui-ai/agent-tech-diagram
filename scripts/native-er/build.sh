#!/bin/sh
set -eu
: "${WASI_SDK_PATH:?Set WASI_SDK_PATH to the installed WASI SDK 34 directory}"
src=$(CDPATH='' cd -- "$(dirname "$0")" && pwd)
sysroot="$WASI_SDK_PATH/share/wasi-sysroot"
"$WASI_SDK_PATH/bin/clang++" --target=wasm32-wasip1 --sysroot="$sysroot" \
  -fno-exceptions -isystem "$sysroot/include/wasm32-wasip1/noeh/c++/v1" \
  -L"$sysroot/lib/wasm32-wasip1/noeh" -std=c++17 -O3 -DNDEBUG \
  -Wl,--strip-all -DLILY_ER_PORTS "$src/../native-dense/paths.cpp" -o "$src/ports.wasm"

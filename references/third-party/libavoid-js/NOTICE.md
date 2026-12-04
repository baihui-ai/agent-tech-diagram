# libavoid-js distribution materials

This renderer pins the unmodified npm package `libavoid-js@0.5.0-beta.8`, licensed `LGPL-2.1-or-later`. It remains a separate, replaceable Node/WASM dependency imported by package name. No third-party WASM or wrapper source has been modified.

Pinned upstream: [libavoid-js commit 679e4837](https://github.com/Aksem/libavoid-js/tree/679e4837b0fe8c3a9b9049481866b8b8d054d100). The package's corresponding [LICENSE](https://github.com/Aksem/libavoid-js/blob/679e4837b0fe8c3a9b9049481866b8b8d054d100/LICENSE) is retained verbatim in the npm package and copied beside this notice. Its build script selects Adaptagrams v1.0.9; the exact source archive is pinned to commit `4e6a54e11b9c5b8c6dc0226b404e29bb21eb20f7`.

`third-party-sources/source-manifest.json` identifies the two included corresponding-source archives, hashes and upstream URLs. They include the wrapper/interface/build scripts and the selected C++ libavoid source. The WASM included in the pinned wrapper source archive was byte-checked against the installed npm WASM: both SHA256 `d4ec423db7a38fa75ec4f415aa22d9f5db161a254cfa576077b75551da75ea38`.

Keep the library's notices, license text and corresponding source distribution available with a released bundle, and preserve the ability to replace/rebuild that separate dependency. Other dependencies retain their own shipped licenses (`z3-solver`, `async-mutex`, `tslib`).

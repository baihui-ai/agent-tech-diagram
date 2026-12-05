# Bundled Open-Source Fonts (SIL OFL 1.1)

This directory ships a ready-to-use, cross-platform **Latin + Simplified Chinese** font pair so `agent-tech-diagram` produces **100% consistent SVG layout metrics and PNG rasterization** across macOS, Linux, Windows, Docker, and CI — with zero browser or OS font dependencies:

- **`JetBrainsMono-Regular.ttf` / `JetBrainsMono-Bold.ttf`** (`JetBrains Mono`, SIL OFL 1.1 — see [`OFL-JetBrainsMono.txt`](OFL-JetBrainsMono.txt)): crisp monospace Latin, digits, types, protocols, and diagram symbols.
- **`NotoSansSC-Regular.otf` / `NotoSansSC-Bold.otf`** (`Noto Sans CJK SC` subset covering all 6,763 GB2312 Chinese characters + CJK punctuation & technical symbols, 8,326 codepoints total, SIL OFL 1.1 with no Reserved Font Name — see [`OFL-NotoSansCJK.txt`](OFL-NotoSansCJK.txt)).

## Overriding with Custom Fonts

Set `AGENT_TECH_DIAGRAM_FONT=/path/to/font1.ttf,/path/to/font2.ttf` (comma-separated) or place your own `.ttf` / `.otf` / `.ttc` files here to override font loading order.

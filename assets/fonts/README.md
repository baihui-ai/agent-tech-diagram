# Bundled Fonts (Optional, Auto-Loaded)

Place any `.ttf`, `.otf`, or `.ttc` font file in this directory (for example, an open-source CJK sans-serif font such as **Noto Sans SC**, **HarmonyOS Sans**, **MiSans**, or **LXGW WenKai**) to make `agent-tech-diagram` produce **100% pixel-identical SVG metrics and PNG exports** across macOS, Linux, Windows, Docker, and CI — with zero browser or OS font dependencies.

Resolution priority:
1. `AGENT_TECH_DIAGRAM_FONT` environment variable (comma-separated file paths)
2. Any `.ttf` / `.otf` / `.ttc` files in `assets/fonts/` (sorted alphabetically)
3. Automatic OS system font detection (PingFang / Hiragino / Microsoft YaHei / Noto Sans CJK / WenQuanYi)
4. Built-in conservative proportional fallback metrics

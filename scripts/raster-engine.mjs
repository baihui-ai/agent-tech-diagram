import {Resvg} from '@resvg/resvg-js';
import {resolveFontFiles} from './font-metrics.mjs';

/** Browser-free SVG -> PNG rasterization via @resvg/resvg-js (Rust) using bundled or system fonts. */
export function renderSvgToPngBuffer(svg, {width, scale = 1, background = 'transparent'} = {}) {
  const {files, latinFamily, bundledFamilies} = resolveFontFiles();
  const baseFamily = bundledFamilies.length ? bundledFamilies[0] : latinFamily;
  const fitTo = width !== undefined
    ? {mode: 'width', value: Math.round(width * scale)}
    : scale !== 1
      ? {mode: 'zoom', value: scale}
      : {mode: 'original'};

  const opts = {
    fitTo,
    font: {
      fontFiles: files,
      loadSystemFonts: files.length === 0,
      defaultFontFamily: baseFamily,
      sansSerifFamily: baseFamily,
    },
    ...(background === 'white' ? {background: '#ffffff'} : {}),
  };

  const resvg = new Resvg(svg, opts);
  const rendered = resvg.render();
  const png = rendered.asPng();
  return {
    buffer: png,
    width: rendered.width,
    height: rendered.height,
  };
}

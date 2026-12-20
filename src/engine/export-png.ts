import { getTerminalWorldPosition, GRID_SIZE } from './components';
import type { CircuitState } from './types';

export interface ExportBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes a tight world-space bounding box around all circuit components and terminals,
 * including generous margins for labels, node voltage badges, and the title stamp.
 */
export function computeCircuitExportBounds(
  circuit: CircuitState,
  padding = 90
): ExportBounds | null {
  if (!circuit.components.length) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const comp of circuit.components) {
    minX = Math.min(minX, comp.x - 56);
    maxX = Math.max(maxX, comp.x + 56);
    minY = Math.min(minY, comp.y - 56);
    maxY = Math.max(maxY, comp.y + 56);

    const posSamples = [
      getTerminalWorldPosition(comp, 'pos'),
      getTerminalWorldPosition(comp, 'neg'),
      getTerminalWorldPosition(comp, 'a'),
      getTerminalWorldPosition(comp, 'b'),
      getTerminalWorldPosition(comp, 'k'),
      getTerminalWorldPosition(comp, 'gnd'),
    ];
    for (const pt of posSamples) {
      minX = Math.min(minX, pt.x - 24);
      maxX = Math.max(maxX, pt.x + 24);
      minY = Math.min(minY, pt.y - 24);
      maxY = Math.max(maxY, pt.y + 24);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;

  const x = Math.floor((minX - padding) / GRID_SIZE) * GRID_SIZE;
  const y = Math.floor((minY - padding) / GRID_SIZE) * GRID_SIZE;
  const width = Math.max(420, Math.ceil((maxX - minX + padding * 2) / GRID_SIZE) * GRID_SIZE);
  const height = Math.max(300, Math.ceil((maxY - minY + padding * 2 + 28) / GRID_SIZE) * GRID_SIZE);

  return { x, y, width, height };
}

/**
 * Generates a clean, filesystem-safe PNG filename preserving Arabic and English characters.
 */
export function buildExportPngFilename(projectName: string): string {
  const cleaned = projectName
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return `${cleaned || 'electro-lab-circuit'}.png`;
}

/**
 * Copies computed visual styles onto cloned SVG elements so standalone SVG-to-Canvas
 * rendering matches the live Tailwind-styled workbench identically.
 */
function inlineSvgStyles(source: Element, clone: Element): void {
  const srcStyle = window.getComputedStyle(source);
  const tag = source.tagName.toLowerCase();
  const target = clone as SVGElement;

  if (tag === 'text' || tag === 'tspan') {
    if (srcStyle.fill && srcStyle.fill !== 'none') target.style.fill = srcStyle.fill;
    if (srcStyle.fontFamily) target.style.fontFamily = srcStyle.fontFamily;
    if (srcStyle.fontSize) target.style.fontSize = srcStyle.fontSize;
    if (srcStyle.fontWeight) target.style.fontWeight = srcStyle.fontWeight;
    if (srcStyle.opacity && srcStyle.opacity !== '1') target.style.opacity = srcStyle.opacity;
  } else if (tag === 'path' || tag === 'line' || tag === 'rect' || tag === 'circle' || tag === 'polygon' || tag === 'polyline' || tag === 'ellipse') {
    const attrFill = clone.getAttribute('fill');
    const attrStroke = clone.getAttribute('stroke');
    if ((!attrFill || attrFill === 'currentColor') && srcStyle.fill) {
      target.style.fill = srcStyle.fill;
    }
    if ((!attrStroke || attrStroke === 'currentColor') && srcStyle.stroke && srcStyle.stroke !== 'none') {
      target.style.stroke = srcStyle.stroke;
    }
    if (srcStyle.strokeWidth && !clone.getAttribute('stroke-width')) {
      target.style.strokeWidth = srcStyle.strokeWidth;
    }
  }

  const srcChildren = source.children;
  const cloneChildren = clone.children;
  const count = Math.min(srcChildren.length, cloneChildren.length);
  for (let i = 0; i < count; i++) {
    inlineSvgStyles(srcChildren[i], cloneChildren[i]);
  }
}

/**
 * Renders the active circuit SVG schematic into a crisp 2x Retina PNG blob
 * framed tightly around the whole circuit regardless of current zoom or pan.
 */
export async function renderCircuitSvgToPngBlob(
  svgEl: SVGSVGElement,
  circuit: CircuitState,
  projectName: string,
  scale = 2
): Promise<Blob> {
  const bounds = computeCircuitExportBounds(circuit);
  if (!bounds) {
    throw new Error('EMPTY_CIRCUIT');
  }

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  inlineSvgStyles(svgEl, clone);

  // Set explicit namespaces and tight world-space viewBox
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(bounds.width));
  clone.setAttribute('height', String(bounds.height));
  clone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
  clone.removeAttribute('class');
  clone.style.background = '#080d18';

  // Replace viewport-relative background rects/patterns with deterministic world-space blueprint grid
  const bgRects = Array.from(clone.children).filter((el) => el.tagName.toLowerCase() === 'rect');
  for (const r of bgRects) r.remove();

  const defs = clone.querySelector('defs');
  const exportGridId = 'exportMajorGrid';
  const exportMinorId = 'exportMinorGrid';
  if (defs) {
    defs.querySelector('#minorGrid')?.remove();
    defs.querySelector('#majorGrid')?.remove();
  }
  const activeDefs = defs ?? document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  if (!defs) clone.insertBefore(activeDefs, clone.firstChild);

  const minorPat = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
  minorPat.setAttribute('id', exportMinorId);
  minorPat.setAttribute('width', String(GRID_SIZE));
  minorPat.setAttribute('height', String(GRID_SIZE));
  minorPat.setAttribute('patternUnits', 'userSpaceOnUse');
  const minorDot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  minorDot.setAttribute('cx', '0.75');
  minorDot.setAttribute('cy', '0.75');
  minorDot.setAttribute('r', '0.9');
  minorDot.setAttribute('fill', '#1b2b48');
  minorPat.appendChild(minorDot);
  activeDefs.appendChild(minorPat);

  const majorPat = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
  majorPat.setAttribute('id', exportGridId);
  majorPat.setAttribute('width', String(GRID_SIZE * 5));
  majorPat.setAttribute('height', String(GRID_SIZE * 5));
  majorPat.setAttribute('patternUnits', 'userSpaceOnUse');
  const majorPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  majorPath.setAttribute('d', `M ${GRID_SIZE * 5} 0 L 0 0 0 ${GRID_SIZE * 5}`);
  majorPath.setAttribute('fill', 'none');
  majorPath.setAttribute('stroke', '#122038');
  majorPath.setAttribute('stroke-width', '1');
  majorPat.appendChild(majorPath);
  activeDefs.appendChild(majorPat);

  // Add dark navy blueprint background + grid across the exact export viewBox
  const makeBgRect = (fill: string) => {
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', String(bounds.x));
    rect.setAttribute('y', String(bounds.y));
    rect.setAttribute('width', String(bounds.width));
    rect.setAttribute('height', String(bounds.height));
    rect.setAttribute('fill', fill);
    return rect;
  };
  const worldGroup = clone.querySelector('[data-export-world="true"]') as SVGGElement | null;
  if (worldGroup) {
    worldGroup.setAttribute('transform', 'translate(0, 0) scale(1)');
    clone.insertBefore(makeBgRect('#080d18'), worldGroup);
    clone.insertBefore(makeBgRect(`url(#${exportGridId})`), worldGroup);
    clone.insertBefore(makeBgRect(`url(#${exportMinorId})`), worldGroup);
  } else {
    clone.insertBefore(makeBgRect('#080d18'), activeDefs.nextSibling);
  }

  // Add subtle brand stamp in bottom-right corner
  const stamp = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  stamp.setAttribute('x', String(bounds.x + bounds.width - 16));
  stamp.setAttribute('y', String(bounds.y + bounds.height - 12));
  stamp.setAttribute('text-anchor', 'end');
  stamp.setAttribute('fill', '#64748b');
  stamp.setAttribute('font-size', '11');
  stamp.setAttribute('font-family', 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace');
  stamp.textContent = `ELECTRO LAB · ${projectName.trim() || 'Circuit'}`;
  clone.appendChild(stamp);

  // Serialize SVG safely
  const serializer = new XMLSerializer();
  const svgMarkup = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = 'sync';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('SVG_RENDER_FAILED'));
      image.src = svgUrl;
    });

    const pixelRatio = Math.max(1, Math.min(3, scale));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bounds.width * pixelRatio);
    canvas.height = Math.round(bounds.height * pixelRatio);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

    ctx.fillStyle = '#080d18';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!pngBlob) throw new Error('PNG_ENCODE_FAILED');
    return pngBlob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

/**
 * Triggers a direct client-side download of the current circuit schematic as a PNG image.
 */
export async function downloadCircuitAsPng(
  svgEl: SVGSVGElement,
  circuit: CircuitState,
  projectName: string,
  scale = 2
): Promise<string> {
  const blob = await renderCircuitSvgToPngBlob(svgEl, circuit, projectName, scale);
  const filename = buildExportPngFilename(projectName);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

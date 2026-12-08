// Building DOM node by node. YouTube enforces Trusted Types, so innerHTML is
// not available to a script in the page world.

const SVG = 'http://www.w3.org/2000/svg';

/**
 * h('button.chip', { type: 'button', onclick }, 'Speeds')
 * Properties starting with "on" are listeners; `dataset` and `style` are
 * merged; everything else is set as an attribute (false and null are skipped).
 */
export function h(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split('.');
  const element = document.createElement(tag || 'div');
  if (classes.length) element.className = classes.join(' ');
  assign(element, props);
  element.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
  return element;
}

/** The same for SVG: s('path', { d: '…' }). */
export function s(tag, props = {}, ...children) {
  const element = document.createElementNS(SVG, tag);
  assign(element, props);
  element.append(...children.flat().filter(Boolean));
  return element;
}

function assign(element, props) {
  for (const [name, value] of Object.entries(props)) {
    if (value === false || value === null || value === undefined) continue;
    if (name.startsWith('on') && typeof value === 'function') element.addEventListener(name.slice(2), value);
    else if (name === 'dataset') Object.assign(element.dataset, value);
    else if (name === 'style' && typeof value === 'object') Object.assign(element.style, value);
    else element.setAttribute(name, value === true ? '' : value);
  }
}

/** A 24 × 24 icon from path data, drawn in the current text colour. */
export function icon(paths, { size = 24, viewBox = '0 0 24 24' } = {}) {
  return s('svg', { viewBox, width: size, height: size, fill: 'currentColor', 'aria-hidden': 'true', focusable: 'false' },
    [].concat(paths).map(d => (typeof d === 'string' ? s('path', { d }) : d)));
}

/** Add a stylesheet to the document once, by id. */
export function addStyle(id, css) {
  if (document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = css;
  (document.head || document.documentElement).append(style);
}

// The drawings only this tool uses, on the same 24-unit grid as app/taller/ui/icons.js.
const NS = 'http://www.w3.org/2000/svg', PATHS = {
  move: 'M12 3.500v17M3.500 12h17M9.500 6 12 3.500 14.500 6M9.500 18l2.500 2.500 2.500-2.500M6 9.500 3.500 12 6 14.500M18 9.500l2.500 2.500-2.500 2.500',
  cover: 'M4 5h16M4 19h9M3.500 9.500h17v5h-17z', find: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.300 15.300 20.500 20.500', prev: 'M6 15l6-6 6 6', next: 'M6 9l6 6 6-6',
  camera: 'M4 7.500h3.500L9 5h6l1.500 2.500H20V19H4zM12 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z', redo: 'M16 5l4 4-4 4M20 9h-9a6 6 0 0 0 0 12h4', check: 'M5 12.500l4.500 4.500L19 7.500',
};
const make = (name, attrs) => { const el = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
export function mark(name) { const svg = make('svg', { viewBox: '0 0 24 24', class: 'i', 'aria-hidden': 'true' }), d = PATHS[name]; svg.append(make('path', { d })); if (name === 'cover') svg.lastChild.classList.add('x-tinta'); return svg; }

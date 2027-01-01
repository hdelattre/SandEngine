// Small hand-drawn line icons, sharing a 24-unit grid.
const paths = {
  life:"M10 3h4v4h-4z M17 10h4v4h-4z M3 17h4v4H3z M10 17h4v4h-4z M17 17h4v4h-4z",
  mute:"M3 9h4l5-5v16l-5-5H3z M16 9l6 6 M16 15l6-6",
  speaker:"M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14",
  world:"M3 6.5 12 2l9 4.5-9 4.6z M3 12l9 4.5 9-4.5 M3 17l9 4.5 9-4.5",
  down:"m7 10 5 5 5-5",
  right:"m10 7 5 5-5 5",
  undo:"M9 5 3 11l6 6 M4 11h10a6 6 0 0 1 6 6v2",
  redo:"m15 5 6 6-6 6 M20 11H10a6 6 0 0 0-6 6v2",
  pause:"M8 5v14 M16 5v14",
  play:"M6 4 20 12 6 20Z",
  step:"M5 5 15 12 5 19z M19 5v14",
  history:"M3 5v5h5 M3.5 10a9 9 0 1 1 1 7 M12 7v5l3.5 2",
  reset:"M4 5v6h6 M4 10a8.5 8.5 0 1 1 1 7",
  trash:"M3.5 6h17 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7",
  download:"M12 3v12 M7 10l5 5 5-5 M4 15v5h16v-5",
  open:"M3 18V5a1 1 0 0 1 1-1h5l3 3h7v3 M3 20l3-9h16l-3 9z",
  settings:"M9 4 10 2h4l1 2 2 1 2.5-.2 2 3.5-1.5 2v3.4l1.5 2-2 3.5L17 19l-2 1-1 2h-4l-1-2-2-1-2.5.2-2-3.5 1.5-2v-3.4l-1.5-2 2-3.5L7 5z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0",
  fullscreen:"M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
  paint:"m9 12 9.4-9.4a2.1 2.1 0 0 1 3 3L12 15 M9 12c-4-1-5 2-5 5 0 1-.6 2.5-2 3 8 2 12-1 10-5Z",
  erase:"m3 13 10-10q1-1 2 0l6 6q1 1 0 2l-9 9H8l-5-5q-1-1 0-2 M8 8l8 8 M12 20h9",
  line:"M6 18 18 6 M7 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M21 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  rect:"M4 4h16v16H4z",
  circle:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  fill:"m3 12 8-8 8 8-8 8z M3 12h16 M6 2l6 6 M20 15q-4 6 0 6t0-6",
  pick:"m14 5 2-2a3 3 0 0 1 5 4l-3 3 M11 4l9 9 M13 7 4 16v2l-2 3 4-1h2l9-9",
  copy:"M4 6V3h3 M10 3h3 M16 3h3v3 M4 9v3 M4 15v3h3 M10 10h11v11H10z",
  stamp:"M5 18v-3q0-2 3-2h1q2-1 0-5a3.8 3.8 0 1 1 6 0q-2 4 0 5h1q3 0 3 2v3z M4 21h16",
  wind:"M3 8h9a3 3 0 1 0-3-3 M3 12h16a2.5 2.5 0 1 0-2.5-2.5 M3 16h10a3 3 0 1 1-3 3",
  heat:"M9 13V5a3 3 0 0 1 6 0v8a5 5 0 1 1-6 0 M12 9v9 M18 5h2 M18 9h2",
  hand:"M5 12V7a2 2 0 0 1 4 0v4-7a2 2 0 0 1 4 0v7-6a2 2 0 0 1 4 0v7-4a2 2 0 0 1 4 0v6q0 8-8 8h-1q-4 0-6-3l-4-6q-1-3 3-1l3 3",
  inspect:"M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0 M15.5 15.5 21 21 M8 10.5h5 M10.5 8v5",
  search:"M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0 M15.5 15.5 21 21",
  view:"M2 12Q12-3 22 12 12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  sun:"M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5",
  close:"M6 6l12 12 M6 18 18 6",
  grid:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  plus:"M5 12h14 M12 5v14",
  minus:"M5 12h14",
  help:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9 9a3 3 0 1 1 5 2l-2 2v1 M12 17v.3",
  mirror:"M12 3v18 M8 5v14H2z M16 5v14h6z",
  image:"M3 4h18v16H3z M3 16l5-5 5 5 4-4 4 4 M16 8h.1",
  more:"M5 12h.1 M12 12h.1 M19 12h.1",
  check:"m4 12 5 5L20 6",
  stats:"M4 19v-5 M10 19V9 M16 19V5 M22 19V2",
  star:"m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"
};

export function icon(name) {
  const weight = name === "pause" || name === "more" ? 3.6 : 1.8;
  const fill = ["play","step"].includes(name) ? "currentColor" : "none";
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
export function initIcons() {
  for (const el of document.querySelectorAll("[data-icon]")) {
    el.insertAdjacentHTML("afterbegin",icon(el.dataset.icon));
    if (el.title && !el.getAttribute("aria-label")) el.setAttribute("aria-label",el.title);
  }
}

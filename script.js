// Masthead artwork. Use ?art=wireframe to compare the isometric version.
(function () {
  const plot = document.querySelector('.plotter');
  if (!plot) return;

  function draw(points, opacity) {
    const line = document.createElementNS(plot.namespaceURI, 'polyline');
    line.setAttribute('points', points.join(' '));
    line.setAttribute('opacity', opacity.toFixed(2));
    plot.appendChild(line);
  }

  if (new URLSearchParams(location.search).get('art') === 'wireframe') {
    // Project stacked square frames with edges at 30 degrees.
    const slope = 1 / Math.sqrt(3);
    function stack(x, y, radius, height, layers) {
      const rise = radius * slope;
      const corners = [[x - radius, y], [x, y - rise], [x + radius, y], [x, y + rise]];
      for (let i = 0; i <= layers; i++) {
        const frame = corners.map(([u, v]) => [u, v - height * i / layers]);
        draw([...frame, frame[0]], i === 0 || i === layers ? 1 : .44);
      }
      corners.forEach(([u, v], i) => draw([[u, v], [u, v - height]], i === 1 ? .3 : 1));
    }

    // Connect the three modules along the same axes as the frames.
    const base = 106;
    for (const direction of [-1, 1]) {
      const x = offset => 180 + direction * offset;
      for (const y of [base, base - 6, base - 12]) {
        draw([[x(42), y], [x(62), y - 20 * slope], [x(81), y - slope]], .62);
      }
      stack(x(108), base - slope, 27, 38, 3);
      draw([[x(135), base - slope], [x(172), base - 38 * slope]], .45);
    }
    stack(180, base, 42, 62, 7);
    return;
  }

  // Offset each slice of the wave to create overlapping folds.
  const slices = 40;
  for (let i = 0; i <= slices; i++) {
    const depth = i / slices;
    const points = [];
    for (let x = 1; x < 360; x += 2) {
      const u = x / 360;
      const envelope = Math.sin(Math.PI * u);
      const phase = 3.6 * Math.PI * u - 2.8 * depth;
      const wave = 43 * Math.sin(phase) + 10 * Math.sin(2 * phase + depth);
      const y = 58 + 46 * depth + envelope * wave;
      points.push(x + ',' + y.toFixed(2));
    }

    draw(points, 0.25 + 0.65 * depth);
  }
})();

// Highlight the section passing under the sticky header.
(function () {
  const links = [...document.querySelectorAll('.nav a[href^="#"]')];
  const sections = links.map(link => document.querySelector(link.hash));
  let current;

  function updateNavigation() {
    const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
    const marker = Math.max(80, window.innerHeight * 0.22);
    const next = atEnd ? links.at(-1) :
      links.findLast((_, i) => sections[i].getBoundingClientRect().top <= marker);
    if (next === current) return;
    current?.removeAttribute('aria-current');
    next?.setAttribute('aria-current', 'location');
    current = next;
  }

  window.addEventListener('scroll', updateNavigation, { passive: true });
  window.addEventListener('resize', updateNavigation);
  window.addEventListener('pageshow', updateNavigation);
})();

// ============ TERMINAL BIO ============
// Types the bio out quickly (whole sequence lands in well under a second).
// The same text is present in a .sr-only block in the markup for assistive tech
// and for anyone arriving without JS.
(function () {
  const out = document.getElementById('termOut');
  if (!out) return;

  const lines = [
    { prompt: '$', text: 'whoami' },
    { text: 'Hi, I’m Vesa, a solution architect from Finland.' },
    { text: '' },
    { prompt: '$', text: 'cat ./bio.txt' },
    { text: 'For many years I’ve worked across Finnish finance and insurance, on' },
    { text: 'internet banking, system integrations, and various enterprise systems.' },
    { prompt: '$', text: '', cursor: true }
  ];

  // Per-character and per-line costs in ms. Commands type at a readable pace,
  // output text streams fast so the bio is simply there.
  const PROMPT_CHAR = 8;
  const BODY_CHAR = 0.6;
  const PROMPT_PAUSE = 70;
  const BODY_PAUSE = 10;
  const START_DELAY = 60;

  const fragment = document.createDocumentFragment();
  const rowEls = lines.map((ln) => {
    const row = document.createElement('div');
    row.className = 'terminal-line';
    let promptEl = null;
    if (ln.prompt) {
      promptEl = document.createElement('span');
      promptEl.className = 'terminal-prompt';
      promptEl.textContent = ln.prompt;
      // Space stays reserved but hidden until this line's turn — a fresh
      // terminal shouldn't already show a wall of $ signs.
      promptEl.style.visibility = 'hidden';
      row.appendChild(promptEl);
    } else {
      const indent = document.createElement('span');
      indent.className = 'terminal-prompt';
      indent.style.visibility = 'hidden';
      indent.textContent = '$';
      row.appendChild(indent);
    }
    const span = document.createElement('span');
    row.appendChild(span);
    // Reserve baseline height on blank lines so the box keeps its shape
    // before typing reaches them.
    if (!ln.text && !ln.prompt) {
      const ghost = document.createElement('span');
      ghost.textContent = ' ';
      ghost.style.visibility = 'hidden';
      row.appendChild(ghost);
    }
    fragment.appendChild(row);
    return { row, span, promptEl };
  });
  out.appendChild(fragment);

  function addCursor(i) {
    const c = document.createElement('span');
    c.className = 'terminal-cursor';
    rowEls[i].span.appendChild(c);
  }

  function finishAll() {
    lines.forEach((ln, i) => {
      if (rowEls[i].promptEl) rowEls[i].promptEl.style.visibility = 'visible';
      rowEls[i].span.textContent = ln.text;
      if (ln.cursor) addCursor(i);
    });
  }

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finishAll();
    return;
  }

  let lineIdx = 0;
  let charIdx = 0;
  let credit = -START_DELAY; // negative credit acts as the opening pause
  let lastFrame = 0;

  // If frames are throttled (backgrounded tab, heavy load), don't leave the bio
  // half-typed — put the whole thing on screen and stop.
  const bail = setTimeout(() => { lineIdx = lines.length; finishAll(); }, 2500);

  function frame(now) {
    credit += Math.min(now - (lastFrame || now), 250);
    lastFrame = now;

    while (lineIdx < lines.length) {
      const ln = lines[lineIdx];
      const row = rowEls[lineIdx];
      const charCost = ln.prompt ? PROMPT_CHAR : BODY_CHAR;

      if (charIdx < ln.text.length) {
        if (credit < charCost) break;
        if (charIdx === 0 && row.promptEl) row.promptEl.style.visibility = 'visible';
        credit -= charCost;
        row.span.textContent += ln.text[charIdx++];
        continue;
      }

      // Line finished: pay the end-of-line pause, then advance.
      const pause = ln.prompt ? PROMPT_PAUSE : BODY_PAUSE;
      if (credit < pause) break;
      credit -= pause;
      if (row.promptEl) row.promptEl.style.visibility = 'visible';
      if (ln.cursor) addCursor(lineIdx);
      lineIdx++;
      charIdx = 0;
    }

    if (lineIdx < lines.length) requestAnimationFrame(frame);
    else clearTimeout(bail);
  }

  requestAnimationFrame(frame);
})();

// ============ WORK TABLE ============
(function () {
  const dataEl = document.getElementById('projects-data');
  const body = document.getElementById('workRows');
  if (!dataEl || !body) return;

  const data = JSON.parse(dataEl.textContent);
  const fragment = document.createDocumentFragment();

  data.forEach(p => {
    // The title carries the primary link where there is one. Projects with
    // nothing to link to stay plain text rather than pretending otherwise.
    const primary = p.links[0];
    const name = primary
      ? `<a href="${primary.href}" target="_blank" rel="noopener">${p.title}</a>`
      : p.title;
    const links = p.links.length
      ? p.links.map(l => `<a href="${l.href}" target="_blank" rel="noopener">${l.text}</a>`).join('')
      : '<span class="none">—</span>';

    const row = document.createElement('tr');
    row.innerHTML = `
      <td class="c-name">${name}</td>
      <td class="c-stack">${p.stack.join(' · ')}</td>
      <td class="c-desc">${p.short}</td>
      <td class="c-links">${links}</td>
    `;
    fragment.appendChild(row);
  });

  body.appendChild(fragment);
})();

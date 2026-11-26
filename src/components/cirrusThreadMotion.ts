const PADDING = 24;
const RESPONSE = 0.5;
const DAMPING = 0.88;
const OMEGA = 2 * Math.PI / RESPONSE;
const DAMPED = OMEGA * Math.sqrt(1 - DAMPING ** 2);
const REPLY_DURATION = 640;
const TYPING_ID = "typing";
export const WORD_START = 160;
export const WORD_INTERVAL = 18;

type Row = {
  node: HTMLElement;
  height: number;
  text: string | null;
  gap: number;
  y: number;
  paintedY: number;
  target: number;
  velocity: number;
  waitUntil: number;
  land: boolean;
  opening?: { start: number; width: number; height: number; fromBottom: boolean };
  reveal?: { start: number; lineEnds: number[] };
};

function spring(value: number, velocity: number, seconds: number) {
  const decay = OMEGA * DAMPING;
  const envelope = Math.exp(-decay * seconds);
  const phase = DAMPED * seconds;
  const sine = Math.sin(phase);
  const cosine = Math.cos(phase);
  const tangent = (velocity + decay * value) / DAMPED;
  const displacement = value * cosine + tangent * sine;
  return {
    value: envelope * displacement,
    velocity: envelope * (DAMPED * (tangent * cosine - value * sine) - decay * displacement),
  };
}

export function createCirrusThreadMotion(viewport: HTMLElement, track: HTMLElement) {
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ghosts = new Map<HTMLElement, number>();
  let rows = new Map<string, Row>();
  let initialized = false;
  let pinned = true;
  let frame = 0;
  let lastTime = 0;
  let trackHeight = 0;
  let ownScroll: number | undefined;
  let followBottom = 0;
  let deleteId: string | undefined;

  function scrollTo(value: number) {
    if (Math.abs(value - viewport.scrollTop) < 0.5) return;
    viewport.scrollTop = value;
    ownScroll = viewport.scrollTop;
  }

  function paint(time: number) {
    frame = 0;
    const seconds = Math.max(0, Math.min(0.064, (time - lastTime) / 1000));
    lastTime = time;
    let moving = false;
    let nextTop = Infinity;
    let unopenedHeight = 0;
    const ordered = Array.from(rows.values());

    for (let i = ordered.length - 1; i >= 0; i--) {
      const row = ordered[i];
      let visibleHeight = row.height;
      let replyShift = 0;
      if (row.opening) {
        const { start, width, height, fromBottom } = row.opening;
        const progress = preference.matches ? 1 : Math.min(1, (time - start) / REPLY_DURATION);
        const eased = progress === 1 ? 1 : 1 - Math.max(0, spring(1, 0, progress * RESPONSE).value);
        const bubble = row.node.firstElementChild as HTMLElement;
        const scaleX = Math.max(0.01, Math.min(1, width / Math.max(1, bubble.offsetWidth)));
        const scaleY = Math.max(0.01, Math.min(1, height / Math.max(1, row.height)));
        const x = scaleX + (1 - scaleX) * eased;
        const y = scaleY + (1 - scaleY) * eased;
        visibleHeight = row.height * y;
        if (fromBottom) replyShift = row.height - visibleHeight;
        row.node.style.setProperty("--chat-open", `scale(${x}, ${y})`);
        row.node.style.setProperty("--chat-open-inverse", `scale(${1 / x}, ${1 / y})`);
        if (progress < 1) moving = true;
        else {
          row.opening = undefined;
          row.node.style.removeProperty("--chat-open");
          row.node.style.removeProperty("--chat-open-inverse");
        }
      }

      const offset = unopenedHeight + replyShift;
      const { target } = row;
      const ceiling = nextTop - visibleHeight - (ordered[i + 1]?.gap ?? 0) - offset;
      if (preference.matches) {
        row.y = target;
        row.velocity = 0;
      } else if (time >= row.waitUntil) {
        const next = spring(row.y - target, row.velocity, seconds);
        row.y = target + next.value;
        row.velocity = next.velocity;
        if (row.land && row.y >= target && row.velocity > 0) {
          row.y = target;
          row.velocity *= -0.3;
          row.land = false;
        }
      }
      if (row.y > ceiling) {
        row.y = ceiling;
        row.velocity = Math.min(0, row.velocity);
      }
      if (Math.abs(row.y - target) < 0.15 && Math.abs(row.velocity) < 2) {
        row.y = Math.min(target, ceiling);
        row.velocity = 0;
        row.land = false;
      }
      if (Math.abs(row.y - target) >= 0.15 || row.velocity !== 0) moving = true;
      row.paintedY = row.y + offset;
      row.node.style.transform = `translateY(${row.paintedY}px)`;
      nextTop = row.paintedY;
      unopenedHeight += replyShift;

      if (i === ordered.length - 1 && row.reveal) {
        const { start, lineEnds } = row.reveal;
        const visibleWord = Math.floor((time - start - WORD_START - 120) / WORD_INTERVAL);
        const done = preference.matches || visibleWord >= lineEnds.length - 1;
        if (done) row.reveal = undefined;
        if (pinned) {
          // An oversized reply can fill the viewport before its last lines appear.
          // Follow the end of the readable text until the final line is reached.
          const revealedEnd = Math.min(visibleHeight, Math.max(48, (lineEnds[visibleWord] ?? 0) + 22));
          followBottom = done ? viewport.scrollHeight - viewport.clientHeight
            : Math.max(0, row.paintedY + revealedEnd + PADDING - viewport.clientHeight);
          scrollTo(followBottom);
          if (!done) moving = true;
        }
      }
    }
    if (moving && !preference.matches) frame = requestAnimationFrame(paint);
  }

  function animate(now: number) {
    cancelAnimationFrame(frame);
    lastTime = now;
    paint(now);
  }

  function addGhost(row: Row, exit: "typing" | "message", scrollDelta: number) {
    if (!row.height) return;
    const ghost = row.node.cloneNode(true) as HTMLElement;
    ghost.removeAttribute("data-chat-row");
    ghost.removeAttribute("data-chat-active");
    ghost.removeAttribute("role");
    ghost.setAttribute("aria-hidden", "true");
    ghost.inert = true;
    ghost.classList.add(`cirrus-exit-${exit}`);
    ghost.style.transform = `translateY(${row.paintedY + scrollDelta}px)`;
    track.append(ghost);
    const remove = () => {
      window.clearTimeout(ghosts.get(ghost));
      ghosts.delete(ghost);
      ghost.remove();
    };
    ghost.addEventListener("animationend", (event) => {
      if (event.target === ghost) remove();
    });
    ghosts.set(ghost, window.setTimeout(remove, 480));
  }

  function update() {
    const elements = Array.from(track.querySelectorAll<HTMLElement>(":scope > [data-chat-row]"));
    const now = performance.now();
    const previous = rows;
    const oldTyping = previous.get(TYPING_ID);
    let openingReply = false;
    rows = new Map(elements.map((node) => {
      const id = node.dataset.chatRow!;
      const old = previous.get(id);
      const height = node.offsetHeight;
      const gap = Number(node.dataset.chatGap);
      node.style.setProperty("--chat-lift-y", String(1 + Math.min(0.025, 1.5 / Math.max(1, height))));
      if (old) {
        if (node.dataset.chatEnter === "reply" && node.textContent !== old.text) {
          node.dataset.chatRevised = "";
          old.reveal = undefined;
        }
        return [id, { ...old, node, height, gap, text: node.textContent }];
      }
      observer?.observe(node);
      const row: Row = { node, height, gap, text: node.textContent, y: 0, paintedY: 0, target: 0, velocity: 0, waitUntil: 0, land: false };
      if (initialized && id !== TYPING_ID) {
        node.dataset.chatEnter = node.dataset.chatRole === "assistant" ? "reply" : "send";
        if (node.dataset.chatEnter === "reply") {
          openingReply = true;
          if (!preference.matches) {
            const width = (oldTyping?.node.firstElementChild as HTMLElement | undefined)?.offsetWidth || 48;
            row.opening = { start: now, width, height: oldTyping?.height || 48, fromBottom: pinned };
            if (height > viewport.clientHeight - 2 * PADDING && pinned) {
              const words = Array.from(node.querySelectorAll<HTMLElement>(".cirrus-word"));
              row.reveal = { start: now, lineEnds: words.map((word) => word.offsetTop + word.offsetHeight) };
            }
          }
        }
      }
      return [id, row];
    }));

    const total = 2 * PADDING + Array.from(rows.values()).reduce((sum, row) => sum + row.height + row.gap, 0);
    const newHeight = Math.max(viewport.clientHeight, total);
    const changed = !initialized || newHeight !== trackHeight || previous.size !== rows.size ||
      [...rows].some(([id, row]) => {
        const old = previous.get(id);
        return !old || old.height !== row.height || old.gap !== row.gap;
      });
    if (!changed) return;

    const oldScroll = viewport.scrollTop;
    const deleted = deleteId ? previous.get(deleteId) : undefined;
    const scrollAfterDelete = deleted ? Math.max(0, oldScroll - (trackHeight - newHeight)) : oldScroll;
    trackHeight = newHeight;
    track.style.height = `${trackHeight}px`;
    followBottom = viewport.scrollHeight - viewport.clientHeight;
    scrollTo(pinned ? Math.max(0, followBottom) : scrollAfterDelete);
    const scrollDelta = viewport.scrollTop - oldScroll;
    let stagger = 60;
    let bottom = trackHeight - PADDING;
    let addedOpeningShift = 0;
    const ordered = Array.from(rows.entries()).reverse();

    for (const [id, row] of ordered) {
      row.target = bottom - row.height;
      bottom = row.target - row.gap;
      if (previous.has(id)) {
        row.y += scrollDelta - addedOpeningShift;
        row.paintedY += scrollDelta;
        if (deleted && row.paintedY < deleted.paintedY + scrollDelta) {
          row.waitUntil = now + stagger;
          row.land = true;
          stagger += 65;
        } else if (deleted || row.target !== previous.get(id)?.target || scrollDelta) {
          row.waitUntil = 0;
          row.land = false;
        }
      } else {
        row.y = row.target;
        const initialShift = row.opening?.fromBottom ? Math.max(0, row.height - row.opening.height) : 0;
        row.paintedY = row.y + initialShift + addedOpeningShift;
        addedOpeningShift += initialShift;
      }
    }
    // Let newly appended rows start below their neighbors' current positions.
    // This gives the send room to rise without pushing the previous row in the first frame.
    if (initialized && pinned && !preference.matches) {
      let previousBottom = -Infinity;
      for (const [id, row] of rows) {
        if (!previous.has(id) && !row.opening) {
          const rise = row.node.dataset.chatEnter === "send" ? 40 : 0;
          row.y = Math.max(row.target + rise, previousBottom + row.gap);
          row.paintedY = row.y;
        }
        previousBottom = row.paintedY + row.height;
      }
    }
    for (const [id, row] of previous) {
      if (rows.has(id)) continue;
      observer?.unobserve(row.node);
      if (row === oldTyping && openingReply) addGhost(row, "typing", scrollDelta);
      if (row === deleted) addGhost(row, "message", scrollDelta);
    }
    deleteId = undefined;
    initialized = true;
    animate(now);
  }

  const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
  observer?.observe(viewport);
  const onScroll = () => {
    if (Math.abs(viewport.scrollTop - ownScroll) < 1) return;
    ownScroll = undefined;
    pinned = (pinned ? followBottom : viewport.scrollHeight - viewport.clientHeight) - viewport.scrollTop <= PADDING;
  };
  const onPreferenceChange = () => animate(performance.now());
  viewport.addEventListener("scroll", onScroll, { passive: true });
  preference.addEventListener?.("change", onPreferenceChange);
  update();

  return {
    update,
    remove(id: string) { deleteId = id; },
    dispose() {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      for (const [ghost, timer] of ghosts) {
        window.clearTimeout(timer);
        ghost.remove();
      }
      viewport.removeEventListener("scroll", onScroll);
      preference.removeEventListener?.("change", onPreferenceChange);
    },
  };
}

const chat = document.getElementById("chat");
const input = document.getElementById("input");
const button = document.getElementById("send");
const suggestions = document.getElementById("suggestions");

// One id per page load = one chat. Refreshing the page starts a new chat.
const sessionId = crypto.randomUUID();

function scrollToBottom() {
  chat.scrollTop = chat.scrollHeight;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInline(escapedText) {
  const codeSpans = [];
  let formatted = escapedText.replace(/`([^`]+)`/g, (_, code) => {
    const token = `\u0000CODE${codeSpans.length}\u0000`;
    codeSpans.push(`<code>${code}</code>`);
    return token;
  });

  // Bold: **text** or __text__
  formatted = formatted.replace(/\*\*([\s\S]+?)\*\*/g, "<strong>$1</strong>");
  formatted = formatted.replace(/__([\s\S]+?)__/g, "<strong>$1</strong>");

  // Italic: *text* (avoid matching stray multiplication operators)
  formatted = formatted.replace(
    /(^|[\s(])\*([^*\s](?:[^*]*?[^*\s])?)\*(?=[\s.,!?;:)\]]|$)/g,
    "$1<em>$2</em>"
  );

  // Restore inline code spans
  formatted = formatted.replace(/\u0000CODE(\d+)\u0000/g, (_, index) => codeSpans[Number(index)]);
  return formatted;
}

function formatMarkdown(rawText) {
  const safeText = escapeHtml(String(rawText ?? "").replace(/\r\n?/g, "\n"));
  const lines = safeText.split("\n");
  const blocks = [];

  let listType = null;
  let listItems = [];
  let paragraphLines = [];

  function flushParagraph() {
    if (paragraphLines.length > 0) {
      blocks.push(`<p>${paragraphLines.map(formatInline).join("<br>")}</p>`);
      paragraphLines = [];
    }
  }

  function flushList() {
    if (listType && listItems.length > 0) {
      const itemsHtml = listItems.map((item) => `<li>${formatInline(item)}</li>`).join("");
      blocks.push(`<${listType}>${itemsHtml}</${listType}>`);
      listType = null;
      listItems = [];
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    const bulletMatch = line.match(/^\s*(?:[-*•])\s+(.*)$/);
    const orderedMatch = line.match(/^\s*\d+[.)]\s+(.*)$/);

    if (bulletMatch) {
      flushParagraph();
      if (listType && listType !== "ul") flushList();
      listType = "ul";
      listItems.push(bulletMatch[1]);
    } else if (orderedMatch) {
      flushParagraph();
      if (listType && listType !== "ol") flushList();
      listType = "ol";
      listItems.push(orderedMatch[1]);
    } else {
      flushList();
      paragraphLines.push(trimmed);
    }
  }

  flushParagraph();
  flushList();

  return blocks.join("");
}

function createBotAvatar() {
  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.9");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");

  const circles = [
    [12, 12, 3],
    [5, 7, 1.5],
    [19, 7, 1.5],
    [5, 17, 1.5],
    [19, 17, 1.5]
  ];
  for (const [cx, cy, r] of circles) {
    const c = document.createElementNS(svgNS, "circle");
    c.setAttribute("cx", String(cx));
    c.setAttribute("cy", String(cy));
    c.setAttribute("r", String(r));
    svg.appendChild(c);
  }

  const lines = [
    [6.3, 8, 9.4, 10.2],
    [17.7, 8, 14.6, 10.2],
    [6.3, 16, 9.4, 13.8],
    [17.7, 16, 14.6, 13.8]
  ];
  for (const [x1, y1, x2, y2] of lines) {
    const l = document.createElementNS(svgNS, "line");
    l.setAttribute("x1", String(x1));
    l.setAttribute("y1", String(y1));
    l.setAttribute("x2", String(x2));
    l.setAttribute("y2", String(y2));
    svg.appendChild(l);
  }

  avatar.appendChild(svg);
  return avatar;
}

function addMessage(text, who) {
  const row = document.createElement("div");
  row.className = "msg-row " + who;

  if (who === "bot") {
    row.appendChild(createBotAvatar());
  }

  const div = document.createElement("div");
  div.className = "msg " + who;
  div.textContent = text;

  row.appendChild(div);
  chat.appendChild(row);
  scrollToBottom();
  return div;
}

function addTypingIndicator() {
  const reply = addMessage("", "bot");
  reply.classList.add("is-loading");

  const indicator = document.createElement("div");
  indicator.className = "typing-indicator";
  indicator.setAttribute("aria-label", "Thinking");

  for (let i = 0; i < 3; i += 1) {
    indicator.appendChild(document.createElement("span"));
  }

  reply.appendChild(indicator);
  scrollToBottom();
  return reply;
}

function hideSuggestions() {
  if (suggestions) {
    suggestions.remove();
  }
}

async function send() {
  const message = input.value.trim();
  if (!message) return;

  hideSuggestions();
  addMessage(message, "user");
  input.value = "";
  button.disabled = true;
  const reply = addTypingIndicator();

  try {
    const response = await fetch("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: message, session_id: sessionId })
    });
    if (!response.ok) throw new Error("Server error " + response.status);
    const data = await response.json();
    reply.classList.remove("is-loading");
    reply.innerHTML = formatMarkdown(data.answer);
    scrollToBottom();
  } catch (error) {
    reply.classList.remove("is-loading");
    reply.classList.add("is-error");
    reply.textContent = "Error: " + error.message;
    scrollToBottom();
  }

  button.disabled = false;
  input.focus();
}

button.addEventListener("click", send);
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    send();
  }
});

if (suggestions) {
  suggestions.addEventListener("click", (e) => {
    const chip = e.target.closest(".suggestion-chip");
    if (!chip || button.disabled) return;
    input.value = chip.dataset.prompt || chip.textContent;
    send();
  });
}

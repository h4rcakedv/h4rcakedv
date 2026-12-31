import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const DATA_PATH = path.join(ROOT, "shinigami-data.json");
const OUT_PATH = path.join(ROOT, "shinigami-stats.svg");

const BADGE_PALETTE = [
  { fill: "#e0f2fe", stroke: "#7dd3fc", text: "#0369a1" },
  { fill: "#ede9fe", stroke: "#c4b5fd", text: "#6d28d9" },
  { fill: "#dcfce7", stroke: "#86efac", text: "#15803d" },
  { fill: "#ffedd5", stroke: "#fdba74", text: "#c2410c" },
  { fill: "#fce7f3", stroke: "#f9a8d4", text: "#be185d" },
  { fill: "#fef9c3", stroke: "#fde047", text: "#a16207" },
];

function escapeXml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

function formatIntID(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return String(n ?? 0);
  return Math.round(num)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function formatPercentID(value) {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded.toFixed(1).replace(".", ",")}%`;
}

function mimeFromExt(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".svg") return "image/svg+xml";
  return "application/octet-stream";
}

function loadImageAsDataUri(relOrUri) {
  if (!relOrUri) return null;
  if (String(relOrUri).startsWith("data:")) return String(relOrUri);
  const absPath = path.resolve(ROOT, relOrUri);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Image file not found: ${relOrUri}`);
  }
  const buf = fs.readFileSync(absPath);
  const mime = mimeFromExt(absPath);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

function estimateBadgeWidth(label) {
  const text = String(label ?? "");
  return Math.max(58, Math.round(text.length * 5.75 + 22));
}

function buildBadgesSvg(badges) {
  const items = (Array.isArray(badges) ? badges : []).map((raw, idx) => {
    const label = typeof raw === "string" ? raw : raw.label;
    const style = BADGE_PALETTE[idx % BADGE_PALETTE.length];
    return {
      label,
      width: estimateBadgeWidth(label),
      ...style,
    };
  });

  if (items.length === 0) return "";

  const centerX = 244.5;
  const maxRowWidth = 420;
  const gapX = 8;
  const rows = [];

  if (items.length <= 6 && items.length > 3) {
    const splitAt = Math.ceil(items.length / 2);
    rows.push(items.slice(0, splitAt), items.slice(splitAt));
  } else {
    let current = [];
    let currentW = 0;
    for (const item of items) {
      const nextW = current.length === 0 ? item.width : currentW + gapX + item.width;
      if (current.length > 0 && nextW > maxRowWidth) {
        rows.push(current);
        current = [item];
        currentW = item.width;
      } else {
        current.push(item);
        currentW = nextW;
      }
    }
    if (current.length > 0) rows.push(current);
  }

  const startY = rows.length === 1 ? 236 : 224;
  const rowStep = 26;
  const parts = [];

  rows.forEach((row, rIdx) => {
    const totalW =
      row.reduce((sum, item) => sum + item.width, 0) + gapX * (row.length - 1);
    let x = centerX - totalW / 2;
    const y = startY + rIdx * rowStep;

    for (const item of row) {
      const cx = x + item.width / 2;
      parts.push(
        `    <g><rect x="${x.toFixed(1)}" y="${y}" width="${item.width}" height="21" rx="10.5" fill="${item.fill}" stroke="${item.stroke}" stroke-width="1"/><text x="${cx.toFixed(1)}" y="${y + 14}" text-anchor="middle" font-size="9.8" font-weight="700" fill="${item.text}">${escapeXml(item.label)}</text></g>`
      );
      x += item.width + gapX;
    }
  });

  return parts.join("\n");
}

function buildFallbackAvatar() {
  return `    <g clip-path="url(#avatarClip)">
      <rect x="29" y="61" width="42" height="42" fill="url(#avatarGrad)"/>
      <circle cx="50" cy="83" r="12" fill="#2e1a47"/>
      <ellipse cx="50" cy="86" rx="9" ry="9.5" fill="#fce8d5"/>
      <path d="M38 82 C38 71 62 71 62 82 L60 88 L58 80 L54 83 L50 79 L46 83 L42 80 L40 88 Z" fill="#2b1844"/>
      <circle cx="46.5" cy="86" r="1.5" fill="#312e81"/>
      <circle cx="53.5" cy="86" r="1.5" fill="#312e81"/>
      <path d="M48 90 Q50 91.5 52 90" fill="none" stroke="#9a6b6b" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M39 103 C41 96 59 96 61 103 Z" fill="#1e1b4b"/>
    </g>`;
}

function buildAvatarSvg(avatarUri) {
  if (!avatarUri) return buildFallbackAvatar();
  return `    <rect x="29" y="61" width="42" height="42" rx="21" fill="url(#avatarGrad)"/>
    <image href="${avatarUri}" x="29" y="61" width="42" height="42" preserveAspectRatio="xMidYMid slice" clip-path="url(#avatarClip)"/>
    <rect x="29" y="61" width="42" height="42" rx="21" fill="none" stroke="#6d28d9" stroke-opacity="0.45" stroke-width="1.5"/>`;
}

function buildShortLabel(item) {
  if (item.label) return item.label;
  const words = String(item.judul ?? "").split(/\s+/).filter(Boolean);
  return words.slice(0, 2).join(" ");
}

function generateSvg(data) {
  const username = String(data.username ?? "@h4r_heavenly");
  const subtitle = String(data.subtitle ?? "Statistik Pembaca · Manhwa & Komik");
  const gabung = String(data.gabung ?? "-");
  const riwayat = Number(data.riwayat ?? 0);
  const bookmark = Number(data.bookmark ?? 0);
  const komentar = Number(data.komentar ?? 0);
  const review = Number(data.review ?? 0);
  const aura = Number(data.aura ?? 0);
  const auraTarget = Math.max(1, Number(data.auraTarget ?? 500));
  const auraTargetLabel = String(data.auraTargetLabel ?? "Hunter E-Rank");
  const peringkat = Number(data.peringkat ?? 0);
  const lencana = Array.isArray(data.lencana) ? data.lencana : [];
  const covers = (
    Array.isArray(data.riwayatTeratas)
      ? data.riwayatTeratas
      : Array.isArray(data.bookmarks)
        ? data.bookmarks
        : []
  ).slice(0, 5);
  const sectionTitle = String(data.coverSectionTitle ?? "Riwayat Teratas");

  const auraPct = Math.max(0, Math.min(100, (aura / auraTarget) * 100));
  const auraBarWidth = 431;
  const auraFillWidth = ((auraPct / 100) * auraBarWidth).toFixed(1);
  const auraRemaining = Math.max(0, auraTarget - aura);
  const auraPctText = formatPercentID(auraPct);

  const avatarUri = loadImageAsDataUri(data.avatar);

  const stats = [
    { label: "Riwayat", value: formatIntID(riwayat), color: "#ee6c3b" },
    { label: "Bookmark", value: formatIntID(bookmark), color: "#111827" },
    { label: "Komentar", value: formatIntID(komentar), color: "#111827" },
    { label: "Review", value: formatIntID(review), color: "#111827" },
    { label: "Aura", value: formatIntID(aura), color: "#ee6c3b" },
  ];

  const colWidth = 431 / stats.length;
  const statsSvg = stats
    .map((stat, i) => {
      const cx = 29 + colWidth * (i + 0.5);
      const sepX = 29 + colWidth * i;
      const sep =
        i > 0
          ? `<line x1="${sepX.toFixed(1)}" y1="126" x2="${sepX.toFixed(1)}" y2="162" stroke="#e2e8f0" stroke-width="1"/> `
          : "";
      return `${sep}<text x="${cx.toFixed(1)}" y="136" text-anchor="middle" font-size="10.5" font-weight="600" fill="#64748b">${escapeXml(stat.label)}</text><text x="${cx.toFixed(1)}" y="159" text-anchor="middle" font-size="20" font-weight="800" fill="${stat.color}" letter-spacing="-0.3">${escapeXml(stat.value)}</text>`;
    })
    .join(" ");

  const coverClips = covers
    .map((_, i) => {
      const x = 29 + i * 88;
      return `<clipPath id="covClip${i}"><rect x="${x.toFixed(1)}" y="310" width="79" height="110" rx="8"/></clipPath>`;
    })
    .join("");

  const coversSvg = covers
    .map((item, i) => {
      const x = 29 + i * 88;
      const coverUri = loadImageAsDataUri(item.cover);
      const shortLabel = buildShortLabel(item);
      const title = escapeXml(item.judul ?? shortLabel);
      const imgTag = coverUri
        ? `<image href="${coverUri}" x="${x.toFixed(1)}" y="310" width="79" height="110" preserveAspectRatio="xMidYMid slice" clip-path="url(#covClip${i})"/>`
        : "";
      return `<g><title>${title}</title><rect x="${x.toFixed(1)}" y="310" width="79" height="110" rx="8" fill="#e2e8f0"/>${imgTag}<rect x="${(x + 4).toFixed(1)}" y="398" width="71" height="17" rx="5" fill="#0f172a" fill-opacity="0.78"/><text x="${(x + 39.5).toFixed(1)}" y="410" text-anchor="middle" font-size="8.6" font-weight="700" fill="#ffffff">${escapeXml(shortLabel)}</text><rect x="${x.toFixed(1)}" y="310" width="79" height="110" rx="8" fill="none" stroke="#182032" stroke-opacity="0.18" stroke-width="1"/></g>`;
    })
    .join(" ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="452" viewBox="0 0 495 452" role="img" aria-label="Shinigami Stats untuk ${escapeXml(username)}">
  <title>Shinigami Stats - ${escapeXml(username)}</title>
  <defs>
    <linearGradient id="headerBg" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#7ce4ff"/>
      <stop offset="100%" stop-color="#9ee9ff"/>
    </linearGradient>
    <linearGradient id="auraFill" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#fb923c"/>
      <stop offset="100%" stop-color="#f472b6"/>
    </linearGradient>
    <linearGradient id="avatarGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#e0f2fe"/>
      <stop offset="100%" stop-color="#f3e8ff"/>
    </linearGradient>
    <clipPath id="avatarClip"><circle cx="50" cy="82" r="21"/></clipPath>
    ${coverClips}
  </defs>

  <style>
    text {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    }
  </style>

  <!-- Solid neo-brutalist offset shadow (WeebProfile style) -->
  <rect x="6" y="6" width="486" height="443" rx="20" fill="#182032"/>

  <!-- Outer pastel card frame -->
  <rect x="1.5" y="1.5" width="486" height="443" rx="20" fill="url(#headerBg)" stroke="#182032" stroke-width="2.5"/>

  <!-- Header bar: service icon + title + join date pill -->
  <g>
    <circle cx="29" cy="24" r="11" fill="#182032"/>
    <path d="M32 16.8 A8 8 0 1 0 36 27.6 A6.4 6.4 0 1 1 32 16.8 Z" fill="#7ce4ff"/>
    <circle cx="33.5" cy="19.5" r="1.5" fill="#fef08a">
      <animate attributeName="opacity" values="1;0.45;1" dur="2.8s" repeatCount="indefinite"/>
    </circle>

    <text x="48" y="29.5" font-size="16" font-weight="800" fill="#111827" letter-spacing="-0.2">Shinigami Stats</text>

    <rect x="342" y="13" width="132" height="22" rx="11" fill="#ffffff" fill-opacity="0.72" stroke="#182032" stroke-opacity="0.14" stroke-width="1"/>
    <text x="408" y="27.5" text-anchor="middle" font-size="10" font-weight="700" fill="#1e293b">Gabung: ${escapeXml(gabung)}</text>
  </g>

  <!-- Inner white rounded panel -->
  <rect x="13" y="46" width="463" height="386" rx="14" fill="#ffffff" stroke="#182032" stroke-opacity="0.10" stroke-width="1"/>

  <!-- Profile identity row -->
  <g>
${buildAvatarSvg(avatarUri)}

    <text x="81" y="81" font-size="19.5" font-weight="800" fill="#0f172a" letter-spacing="-0.3">${escapeXml(username)}</text>
    <text x="81" y="97" font-size="10.5" font-weight="600" fill="#64748b">${escapeXml(subtitle)}</text>

    <rect x="380" y="63" width="80" height="38" rx="11" fill="#fff7ed" stroke="#fdba74" stroke-width="1.2"/>
    <text x="420" y="77" text-anchor="middle" font-size="9.5" font-weight="700" fill="#9a3412">Peringkat</text>
    <text x="420" y="95" text-anchor="middle" font-size="16" font-weight="800" fill="#ea580c">#${escapeXml(formatIntID(peringkat))}</text>
  </g>

  <!-- Subtle divider -->
  <line x1="29" y1="114" x2="460" y2="114" stroke="#f1f5f9" stroke-width="1.5"/>

  <!-- 5-column stats grid -->
  <g>
    ${statsSvg}
  </g>

  <!-- Aura progress bar -->
  <g>
    <text x="29" y="182" font-size="10.2" font-weight="700" fill="#334155">Progres Aura menuju ${escapeXml(auraTargetLabel)}</text>
    <text x="460" y="182" text-anchor="end" font-size="10.2" font-weight="800" fill="#ea580c">${escapeXml(formatIntID(aura))}/${escapeXml(formatIntID(auraTarget))} · ${escapeXml(auraPctText)}</text>
    <rect x="29" y="188" width="${auraBarWidth}" height="9" rx="4.5" fill="#f1f5f9"/>
    <rect x="29" y="188" width="${auraFillWidth}" height="9" rx="4.5" fill="url(#auraFill)">
      <animate attributeName="width" from="0" to="${auraFillWidth}" dur="0.9s" fill="freeze"/>
    </rect>
    <text x="29" y="211" font-size="9.5" font-weight="500" fill="#64748b">${escapeXml(formatIntID(auraRemaining))} aura lagi buat naik ke ${escapeXml(auraTargetLabel)} (progres ${escapeXml(formatIntID(aura))}/${escapeXml(formatIntID(auraTarget))} = ${escapeXml(auraPctText)})</text>
  </g>

  <!-- Pastel badge chips -->
  <g>
${buildBadgesSvg(lencana)}
  </g>

  <!-- Subtle divider above covers -->
  <line x1="29" y1="281" x2="460" y2="281" stroke="#f1f5f9" stroke-width="1.5"/>

  <!-- Section header for top reading history covers -->
  <g>
    <path d="M35.5 295.8 C35.5 293.8 32.8 292.6 31.6 294.4 C30.4 292.6 27.7 293.8 27.7 295.8 C27.7 298.1 31.6 300.4 31.6 300.4 C31.6 300.4 35.5 298.1 35.5 295.8 Z" fill="#ee6c3b"/>
    <text x="41" y="299" font-size="11.5" font-weight="800" fill="#ee6c3b">${escapeXml(sectionTitle)}</text>
    <text x="460" y="299" text-anchor="end" font-size="9.8" font-weight="600" fill="#94a3b8">${covers.length} judul</text>
  </g>

  <!-- Reading history covers row -->
  <g>
    ${coversSvg}
  </g>
</svg>
`;
}

const rawData = fs.readFileSync(DATA_PATH, "utf8");
const data = JSON.parse(rawData);
const svg = generateSvg(data);
fs.writeFileSync(OUT_PATH, svg, "utf8");
console.log(`Generated ${path.relative(ROOT, OUT_PATH)} (${Buffer.byteLength(svg, "utf8")} bytes)`);

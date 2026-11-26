import { Heading, Paragraph } from "@/components/ui/typography";
import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { captureSharedElement, useSharedElement } from "@/lib/continuity";
import {
  Sparkles,
  Stars,
  Hexagon,
  ScrollText,
  Cat,
  CircleDot,
  History,
  ChevronRight,
} from "lucide-react";

const TOOLS = [
  {
    to: "/fortune/tarot",
    zh: "塔罗抽牌",
    en: "Tarot",
    descZh: "三牌阵 · 过去现在建议",
    descEn: "3-card spread",
    icon: Sparkles,
    color: "text-cat-purple",
    bg: "bg-cat-purple-bg",
    group: "west" as const,
  },
  {
    to: "/fortune/zodiac",
    zh: "星座详解",
    en: "Zodiac",
    descZh: "今日星座节奏",
    descEn: "Daily sign reading",
    icon: Stars,
    color: "text-cat-blue",
    bg: "bg-cat-blue-bg",
    group: "west" as const,
  },
  {
    to: "/fortune/iching",
    zh: "易经起卦",
    en: "I Ching",
    descZh: "铜钱起卦白话解",
    descEn: "Coin cast + plain talk",
    icon: Hexagon,
    color: "text-cat-green",
    bg: "bg-cat-green-bg",
    group: "east" as const,
  },
  {
    to: "/fortune/lot",
    zh: "求签",
    en: "Lot",
    descZh: "摇一支今日签",
    descEn: "Draw today's lot",
    icon: ScrollText,
    color: "text-cat-orange",
    bg: "bg-cat-orange-bg",
    group: "east" as const,
  },
  {
    to: "/fortune/shengxiao",
    zh: "生肖运势",
    en: "Shengxiao",
    descZh: "属相今日提醒",
    descEn: "Zodiac animal vibe",
    icon: Cat,
    color: "text-cat-yellow",
    bg: "bg-cat-yellow-bg",
    group: "east" as const,
  },
  {
    to: "/fortune/bazi",
    zh: "八字日柱",
    en: "BaZi",
    descZh: "日柱与五行简图",
    descEn: "Day pillar snapshot",
    icon: CircleDot,
    color: "text-cat-teal",
    bg: "bg-cat-teal-bg",
    group: "east" as const,
  },
];

function ToolCard({
  item,
  lang,
  onOpen,
}: {
  item: (typeof TOOLS)[number];
  lang: "zh" | "en";
  onOpen: (to: string, titleEl: HTMLElement | null) => void;
}) {
  const Icon = item.icon;
  const titleRef = useRef<HTMLParagraphElement>(null);
  useSharedElement(`fortune-card-title:${item.to}`, titleRef, { kind: "fullscreen", uniformScale: true });

  return (
    <button
      type="button"
      onClick={() => onOpen(item.to, titleRef.current)}
      className="card-premium group flex w-full items-start gap-3 p-4 text-left"
    >
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.bg}`}>
        <Icon className={`h-4 w-4 ${item.color}`} />
      </div>
      <div className="min-w-0 flex-1">
        <Paragraph ref={titleRef} className="text-[14px] font-semibold text-foreground inline-block">
          {lang === "zh" ? item.zh : item.en}
        </Paragraph>
        <Paragraph className="mt-0.5 text-[12px] text-muted-foreground">
          {lang === "zh" ? item.descZh : item.descEn}
        </Paragraph>
      </div>
      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-border transition-colors group-hover:text-muted-foreground" />
    </button>
  );
}

export function ToolGrid({ lang }: { lang: "zh" | "en" }) {
  const navigate = useNavigate();
  const historyBtnRef = useRef<HTMLButtonElement>(null);
  useSharedElement("fortune-card-title:/fortune/history", historyBtnRef, { kind: "fullscreen", uniformScale: true });
  const west = TOOLS.filter((t) => t.group === "west");
  const east = TOOLS.filter((t) => t.group === "east");

  const openTool = (to: string, titleEl: HTMLElement | null) => {
    if (titleEl) captureSharedElement(`fortune-detail-title:${to}`, titleEl);
    const homeHeading = typeof document !== "undefined" ? document.querySelector("[data-fortune-home-heading]") : null;
    if (homeHeading) captureSharedElement("fortune-back-label", homeHeading);
    navigate(to);
  };

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-4 flex items-baseline justify-between">
          <div>
            <Heading as="h2"
              className="font-bold leading-tight text-foreground heading-font"
              style={{ fontSize: "clamp(22px, 2.6vw, 28px)" }}
            >
              {lang === "zh" ? "西式占卜" : "Western"}
            </Heading>
            <Paragraph className="mt-1 text-[12px] text-muted-foreground">
              {lang === "zh" ? "塔罗与星座" : "Tarot & zodiac"}
            </Paragraph>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {west.map((item) => (
            <ToolCard key={item.to} item={item} lang={lang} onOpen={openTool} />
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-baseline justify-between">
          <div>
            <Heading as="h2"
              className="font-bold leading-tight text-foreground heading-font"
              style={{ fontSize: "clamp(22px, 2.6vw, 28px)" }}
            >
              {lang === "zh" ? "中式运势" : "Chinese"}
            </Heading>
            <Paragraph className="mt-1 text-[12px] text-muted-foreground">
              {lang === "zh" ? "易经、求签、生肖与日柱" : "I Ching, lots, shengxiao & day pillar"}
            </Paragraph>
          </div>
          <button
            ref={historyBtnRef}
            type="button"
            onClick={() => openTool("/fortune/history", historyBtnRef.current)}
            className="inline-flex items-center gap-1 text-[12px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <History className="h-3.5 w-3.5" />
            {lang === "zh" ? "我的记录" : "History"}
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {east.map((item) => (
            <ToolCard key={item.to} item={item} lang={lang} onOpen={openTool} />
          ))}
        </div>
      </section>
    </div>
  );
}

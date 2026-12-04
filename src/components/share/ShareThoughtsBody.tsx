import { AnimatePresence } from "motion/react";
import { KubaiGlyph } from "./KubaiGlyph";
import { PrunableBlock, type PrunableBlockProps } from "./PrunableBlock";
import type { ThoughtsCardModel } from "./shareModels";

type PruneHandlers = Pick<PrunableBlockProps, "interactive" | "armedId" | "onPruneAction">;

export function ShareThoughtsBody({
  thoughts,
  prunedIds,
  pruneProps,
  zh,
}: {
  thoughts: ThoughtsCardModel;
  prunedIds: ReadonlySet<string>;
  pruneProps: PruneHandlers;
  zh: boolean;
}) {
  const showQuote = !prunedIds.has("th-quote");
  const excerpt = thoughts.featuredBody;
  const characterCount = showQuote ? Array.from(excerpt.replace(/\s/g, "")).length : 0;
  const quoteLabel = zh ? "精选随想摘录卡" : "Featured thought";
  const statsLabel = zh ? "本卡摘录统计" : "Card excerpt statistics";

  return (
    <AnimatePresence mode="popLayout">
      {showQuote && (
        <PrunableBlock
          key="th-quote"
          id="th-quote"
          label={quoteLabel}
          shareMatch={excerpt.slice(0, 10)}
          pruned={false}
          {...pruneProps}
          zh={zh}
          className="vlife-share-tile"
          style={{ padding: 18, gap: 12 }}
        >
          <div className="flex items-center justify-between">
            <KubaiGlyph name="quote" size={24} color="#4F6BF6" />
            <span className="vlife-share-chip purple">{excerpt ? thoughts.featuredTitle : (zh ? "随想摘录" : "Thought excerpt")}</span>
          </div>
          <p style={{ fontSize: 15.5, lineHeight: 1.72, color: "#111827", fontWeight: 700 }}>
            {excerpt ? `「${excerpt}」` : (zh ? "暂无可分享的随想摘录" : "No thought excerpt to share")}
          </p>
          {excerpt && !prunedIds.has("th-meta") && (
            <PrunableBlock
              id="th-meta"
              label={zh ? "记录时间与话题标签" : "Date & tag"}
              pruned={false}
              {...pruneProps}
              zh={zh}
              className="vlife-share-prunable-inline flex items-center justify-between text-[11px] text-[#6B7280]"
            >
              <span className="shrink-0 whitespace-nowrap">{thoughts.featuredDate && `${zh ? "记于" : "Recorded"} ${thoughts.featuredDate}`}</span>
              <span>{thoughts.featuredTag}</span>
            </PrunableBlock>
          )}
        </PrunableBlock>
      )}
      {!prunedIds.has("th-hero") && (
        <PrunableBlock
          key="th-hero"
          id="th-hero"
          label={statsLabel}
          pruned={false}
          {...pruneProps}
          zh={zh}
          armedTone="dark"
          className="vlife-share-hero"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span style={{ background: "rgba(255,255,255,0.2)", fontSize: 10.5, fontWeight: 800, padding: "3px 9px", borderRadius: 999 }}>
              ✦ {statsLabel}
            </span>
            <span className="shrink-0 whitespace-nowrap" style={{ fontSize: 10.8, opacity: 0.85 }}>V-Life</span>
          </div>
          <h3 style={{ fontSize: 19, fontWeight: 900, lineHeight: 1.3, marginBottom: 4 }}>
            {zh ? `${characterCount} 个字符` : `${characterCount} characters`}
          </h3>
          <p style={{ fontSize: 11.8, color: "rgba(255,255,255,0.9)", lineHeight: 1.55 }}>
            {characterCount > 0
              ? (zh ? "仅统计卡片中展示的随想正文，不含空格。" : "Counts the visible thought excerpt, excluding whitespace.")
              : (showQuote
                ? (zh ? "本卡暂无随想正文。" : "This card has no thought excerpt.")
                : (zh ? "随想摘录已隐藏。" : "The thought excerpt is hidden."))}
          </p>
        </PrunableBlock>
      )}
    </AnimatePresence>
  );
}

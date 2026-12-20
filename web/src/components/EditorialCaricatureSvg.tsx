"use client";

import type { CaricatureArtId } from "@/lib/satire-data";

/**
 * Editorial ink-and-wash caricature illustrations in classic newspaper / book style.
 * Respectful, idea-driven visual satire rooted strictly in verified historical facts.
 */
export function EditorialCaricatureSvg({
  artId,
  className = "",
}: {
  artId: CaricatureArtId;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 420 240"
      role="img"
      aria-label={`Редакционный шарж: ${artId}`}
      className={`h-auto w-full select-none ${className}`}
    >
      <defs>
        <pattern id={`hatch-${artId}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#1e1b18" strokeOpacity="0.06" strokeWidth="1" />
        </pattern>
      </defs>

      {/* Vintage editorial paper frame */}
      <rect x="2" y="2" width="416" height="236" rx="14" fill="#fbf7ee" stroke="#2c241b" strokeWidth="2" />
      <rect x="9" y="9" width="402" height="222" rx="10" fill={`url(#hatch-${artId})`} stroke="#c8b89a" strokeWidth="1" strokeDasharray="3 3" />

      {artId === "einstein_fridge" && (
        <g stroke="#1e1b18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {/* Watercolor wash */}
          <ellipse cx="210" cy="130" rx="145" ry="75" fill="#c08a2b" fillOpacity="0.10" stroke="none" />
          {/* Chalkboard with relativity hint */}
          <rect x="34" y="42" width="142" height="96" rx="6" fill="#23322c" stroke="#5c4328" strokeWidth="3.5" />
          <text x="105" y="84" textAnchor="middle" fill="#f7f0de" stroke="none" fontSize="22" fontFamily="Georgia, serif" fontStyle="italic">
            E = mc²
          </text>
          <path d="M52 106 Q105 124 158 104" fill="none" stroke="#e4c27a" strokeWidth="1.8" strokeDasharray="4 3" />
          <text x="105" y="128" textAnchor="middle" fill="#c8d8cf" stroke="none" fontSize="10" fontFamily="monospace">
            ПРОСТРАНСТВО-ВРЕМЯ
          </text>
          {/* Arrow to fridge */}
          <path d="M184 95 C204 82, 214 82, 228 96" fill="none" stroke="#8b3a2b" strokeWidth="2.2" />
          <path d="M222 89 L229 97 L219 98" fill="none" stroke="#8b3a2b" strokeWidth="2.2" />
          {/* 1930s rounded refrigerator */}
          <rect x="242" y="38" width="126" height="164" rx="16" fill="#fffdf8" stroke="#1e1b18" strokeWidth="2.6" />
          <line x1="242" y1="100" x2="368" y2="100" strokeWidth="2" />
          <rect x="255" y="62" width="8" height="22" rx="3" fill="#c08a2b" />
          <rect x="255" y="114" width="8" height="32" rx="3" fill="#c08a2b" />
          {/* Patent tag */}
          <rect x="276" y="120" width="76" height="44" rx="5" fill="#f5e6c4" stroke="#8b3a2b" strokeWidth="1.6" />
          <text x="314" y="138" textAnchor="middle" fill="#8b3a2b" stroke="none" fontSize="10" fontWeight="bold" fontFamily="monospace">
            ПАТЕНТ 1930
          </text>
          <text x="314" y="153" textAnchor="middle" fill="#1e1b18" stroke="none" fontSize="9.5" fontFamily="monospace">
            БЕЗ МОТОРА!
          </text>
          {/* Snowflakes & violin note */}
          <g stroke="#227a6e" strokeWidth="1.8">
            <line x1="312" y1="56" x2="312" y2="82" />
            <line x1="299" y1="69" x2="325" y2="69" />
            <line x1="303" y1="60" x2="321" y2="78" />
            <line x1="321" y1="60" x2="303" y2="78" />
          </g>
          <text x="95" y="182" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="11.5" fontFamily="Georgia, serif" fontStyle="italic">
            «Формулы подождут —
          </text>
          <text x="95" y="198" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="11.5" fontFamily="Georgia, serif" fontStyle="italic">
            утечка фреона важнее!»
          </text>
        </g>
      )}

      {artId === "freud_calendar" && (
        <g stroke="#1e1b18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="210" cy="126" rx="150" ry="74" fill="#6d48b8" fillOpacity="0.09" stroke="none" />
          {/* Classic analyst couch */}
          <path d="M36 168 L184 168 L184 190 L36 190 Z" fill="#8b3a2b" fillOpacity="0.82" />
          <path d="M36 168 C36 142, 62 138, 78 154 L168 154 C178 154, 184 160, 184 168" fill="#a84d3c" />
          <line x1="48" y1="190" x2="44" y2="206" strokeWidth="3" />
          <line x1="172" y1="190" x2="176" y2="206" strokeWidth="3" />
          {/* Dream cloud above couch */}
          <path d="M64 114 C48 114, 44 92, 60 84 C64 66, 92 60, 108 72 C124 62, 152 72, 150 92 C164 98, 158 118, 140 118 Z" fill="#fffdf8" stroke="#6d48b8" strokeWidth="2" />
          <text x="105" y="99" textAnchor="middle" fill="#4b3578" stroke="none" fontSize="12" fontFamily="Georgia, serif" fontStyle="italic">
            Сновидения...
          </text>
          {/* Book cover with crossed 1899 and stamped 1900 */}
          <rect x="234" y="42" width="142" height="162" rx="6" fill="#fffdf8" stroke="#1e1b18" strokeWidth="2.5" />
          <line x1="250" y1="42" x2="250" y2="204" stroke="#c8b89a" strokeWidth="2" />
          <text x="312" y="76" textAnchor="middle" fill="#1e1b18" stroke="none" fontSize="11" fontWeight="bold" fontFamily="Georgia, serif">
            ТОЛКОВАНИЕ
          </text>
          <text x="312" y="92" textAnchor="middle" fill="#1e1b18" stroke="none" fontSize="11" fontWeight="bold" fontFamily="Georgia, serif">
            СНОВИДЕНИЙ
          </text>
          {/* Crossed out 1899 */}
          <text x="312" y="122" textAnchor="middle" fill="#888" stroke="none" fontSize="15" fontFamily="monospace">
            ноябрь 1899
          </text>
          <line x1="266" y1="118" x2="358" y2="114" stroke="#b43225" strokeWidth="2.2" />
          {/* Big red stamp 1900 */}
          <g transform="rotate(-7 312 152)">
            <rect x="268" y="132" width="90" height="36" rx="4" fill="#b43225" fillOpacity="0.12" stroke="#b43225" strokeWidth="2.4" />
            <text x="313" y="157" textAnchor="middle" fill="#b43225" stroke="none" fontSize="20" fontWeight="bold" fontFamily="monospace">
              1900!
            </text>
          </g>
          <text x="312" y="190" textAnchor="middle" fill="#6b5d4d" stroke="none" fontSize="9.5" fontFamily="monospace">
            600 экз. · 8 лет продаж
          </text>
        </g>
      )}

      {artId === "feynman_ice" && (
        <g stroke="#1e1b18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="210" cy="126" rx="150" ry="74" fill="#227a6e" fillOpacity="0.10" stroke="none" />
          {/* Glass of ice water */}
          <path d="M168 68 L178 188 L242 188 L252 68 Z" fill="#e6f4f8" stroke="#1e1b18" strokeWidth="2.4" />
          <path d="M174 114 Q210 106 246 114 L242 188 L178 188 Z" fill="#9cd3e8" fillOpacity="0.55" stroke="none" />
          {/* Ice cubes */}
          <rect x="184" y="118" width="20" height="18" rx="3" transform="rotate(-10 194 127)" fill="#ffffff" stroke="#227a6e" strokeWidth="1.6" />
          <rect x="214" y="122" width="18" height="16" rx="3" transform="rotate(14 223 130)" fill="#ffffff" stroke="#227a6e" strokeWidth="1.6" />
          {/* C-clamp & O-ring */}
          <path d="M206 42 L206 154 C206 164, 224 164, 224 152" fill="none" stroke="#8b3a2b" strokeWidth="4" />
          <ellipse cx="215" cy="150" rx="14" ry="8" fill="none" stroke="#1e1b18" strokeWidth="3.5" />
          {/* Feynman diagram on left */}
          <g stroke="#4f6fd1" strokeWidth="2">
            <line x1="42" y1="68" x2="82" y2="108" />
            <line x1="42" y1="148" x2="82" y2="108" />
            <path d="M82 108 Q90 98 98 108 T114 108 T130 108" fill="none" />
            <line x1="130" y1="108" x2="152" y2="82" />
            <line x1="130" y1="108" x2="152" y2="136" />
          </g>
          <text x="92" y="170" textAnchor="middle" fill="#4f6fd1" stroke="none" fontSize="10" fontFamily="monospace">
            КЭД-ДИАГРАММА
          </text>
          {/* Bongo drums on right */}
          <ellipse cx="308" cy="126" rx="22" ry="9" fill="#f0d5a0" />
          <path d="M286 126 L292 178 C296 184, 320 184, 324 178 L330 126" fill="#c08a2b" fillOpacity="0.7" />
          <ellipse cx="354" cy="134" rx="18" ry="8" fill="#f0d5a0" />
          <path d="M336 134 L341 178 C345 184, 363 184, 367 178 L372 134" fill="#c08a2b" fillOpacity="0.85" />
          <text x="330" y="204" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="10" fontFamily="monospace">
            БОНГО + ПРЯМОЙ ЭФИР 1986
          </text>
        </g>
      )}

      {artId === "kafka_blueprint" && (
        <g stroke="#1e1b18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {/* Technical blueprint */}
          <rect x="34" y="34" width="218" height="170" rx="6" fill="#1e3c5a" stroke="#1e1b18" strokeWidth="2.4" />
          <g stroke="#8fc4f0" strokeOpacity="0.35" strokeWidth="0.8">
            <line x1="34" y1="74" x2="252" y2="74" />
            <line x1="34" y1="114" x2="252" y2="114" />
            <line x1="34" y1="154" x2="252" y2="154" />
            <line x1="94" y1="34" x2="94" y2="204" />
            <line x1="154" y1="34" x2="154" y2="204" />
            <line x1="214" y1="34" x2="214" y2="204" />
          </g>
          {/* Square dangerous shaft vs round safe shaft */}
          <rect x="64" y="76" width="38" height="38" fill="none" stroke="#ff9b8a" strokeWidth="2.4" />
          <line x1="60" y1="72" x2="106" y2="118" stroke="#ff9b8a" strokeWidth="2" />
          <text x="83" y="136" textAnchor="middle" fill="#ff9b8a" stroke="none" fontSize="9.5" fontFamily="monospace">
            ОПАСНО
          </text>
          <circle cx="192" cy="95" r="24" fill="none" stroke="#9ef0c8" strokeWidth="2.6" />
          <circle cx="192" cy="95" r="8" fill="none" stroke="#9ef0c8" strokeWidth="1.6" />
          <text x="192" y="136" textAnchor="middle" fill="#9ef0c8" stroke="none" fontSize="9.5" fontFamily="monospace">
            БЕЗОПАСНЫЙ ВАЛ
          </text>
          <text x="143" y="182" textAnchor="middle" fill="#d8ecff" stroke="none" fontSize="10" fontFamily="monospace">
            ОТЧЁТ СТРАХОВОГО ВЕДОМСТВА · 1909
          </text>
          {/* Tall stack of bureaucratic folders on right */}
          <rect x="278" y="154" width="106" height="22" rx="3" fill="#e8d9b8" />
          <rect x="284" y="130" width="100" height="22" rx="3" fill="#f3e6c9" />
          <rect x="276" y="106" width="108" height="22" rx="3" fill="#e4cfa5" />
          <rect x="282" y="82" width="98" height="22" rx="3" fill="#f6ebd4" />
          <text x="331" y="97" textAnchor="middle" fill="#8b3a2b" stroke="none" fontSize="10" fontWeight="bold" fontFamily="monospace">
            ДЕЛО № ∞
          </text>
          {/* Tiny symbolic beetle silhouette on top folder */}
          <ellipse cx="332" cy="68" rx="11" ry="7" fill="#1e1b18" />
          <path d="M322 64 L315 58 M322 72 L315 76 M342 64 L349 58 M342 72 L349 76" stroke="#1e1b18" strokeWidth="1.6" />
        </g>
      )}

      {artId === "groucho_letter" && (
        <g stroke="#1e1b18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="210" cy="126" rx="150" ry="74" fill="#c08a2b" fillOpacity="0.11" stroke="none" />
          {/* Iconic glasses + eyebrows + painted mustache emblem */}
          <g transform="translate(46, 56)">
            <path d="M10 18 Q36 6 58 18" fill="none" stroke="#1e1b18" strokeWidth="6" />
            <path d="M74 18 Q98 6 124 18" fill="none" stroke="#1e1b18" strokeWidth="6" />
            <circle cx="34" cy="44" r="20" fill="#fffdf8" stroke="#1e1b18" strokeWidth="3" />
            <circle cx="98" cy="44" r="20" fill="#fffdf8" stroke="#1e1b18" strokeWidth="3" />
            <line x1="54" y1="44" x2="78" y2="44" strokeWidth="3" />
            {/* Classic greasepaint mustache */}
            <rect x="34" y="76" width="64" height="15" rx="4" fill="#1e1b18" />
          </g>
          {/* Air mail letter from London 1964 */}
          <rect x="210" y="48" width="174" height="122" rx="6" fill="#fffdf8" stroke="#1e1b18" strokeWidth="2.4" />
          <path d="M210 52 L297 110 L384 52" fill="none" stroke="#c8b89a" strokeWidth="2" />
          <circle cx="297" cy="112" r="14" fill="#8b3a2b" stroke="#5a1f16" strokeWidth="1.8" />
          <text x="297" y="116" textAnchor="middle" fill="#fbf7ee" stroke="none" fontSize="9" fontWeight="bold">
            1964
          </text>
          <text x="297" y="148" textAnchor="middle" fill="#1e1b18" stroke="none" fontSize="10.5" fontFamily="Georgia, serif" fontStyle="italic">
            От Т. С. Элиота · Лондон
          </text>
          <text x="210" y="204" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="11" fontFamily="monospace">
            УЖИН ПОЭТА И КОРОЛЯ КАЛАМБУРОВ
          </text>
        </g>
      )}

      {artId === "lamarr_piano" && (
        <g stroke="#1e1b18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="210" cy="126" rx="150" ry="74" fill="#4f6fd1" fillOpacity="0.10" stroke="none" />
          {/* Hollywood clapperboard */}
          <rect x="38" y="88" width="112" height="84" rx="5" fill="#23201d" />
          <path d="M38 88 L150 88 L146 66 L34 66 Z" fill="#f6ebd4" />
          <path d="M56 66 L66 88 M86 66 L96 88 M116 66 L126 88" stroke="#1e1b18" strokeWidth="4" />
          <text x="94" y="124" textAnchor="middle" fill="#f7f0de" stroke="none" fontSize="11" fontFamily="monospace">
            ГОЛЛИВУД
          </text>
          <text x="94" y="144" textAnchor="middle" fill="#e4c27a" stroke="none" fontSize="10" fontFamily="monospace">
            ДУБЛЬ 1942
          </text>
          {/* Piano keyboard + frequency hopping waves */}
          <rect x="176" y="118" width="204" height="62" rx="5" fill="#fffdf8" stroke="#1e1b18" strokeWidth="2.4" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <line key={i} x1={202 + i * 25} y1="118" x2={202 + i * 25} y2="180" stroke="#1e1b18" strokeWidth="1.4" />
          ))}
          {[0, 1, 3, 4, 5].map((i) => (
            <rect key={i} x={194 + i * 25} y="118" width="14" height="36" rx="2" fill="#1e1b18" />
          ))}
          {/* Hopping radio wave */}
          <path d="M188 86 L218 54 L250 92 L286 48 L322 86 L362 56" fill="none" stroke="#227a6e" strokeWidth="3" strokeDasharray="6 4" />
          <circle cx="218" cy="54" r="4.5" fill="#c08a2b" />
          <circle cx="286" cy="48" r="4.5" fill="#c08a2b" />
          <circle cx="362" cy="56" r="4.5" fill="#c08a2b" />
          <text x="278" y="204" textAnchor="middle" fill="#227a6e" stroke="none" fontSize="10.5" fontWeight="bold" fontFamily="monospace">
            88 КЛАВИШ → 88 РАДИОЧАСТОТ
          </text>
        </g>
      )}

      {artId === "siegel_check" && (
        <g stroke="#1e1b18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="210" cy="126" rx="150" ry="74" fill="#c9485f" fillOpacity="0.10" stroke="none" />
          {/* Heroic cape silhouette rising behind check */}
          <path d="M298 158 C318 110, 354 78, 384 52 C370 104, 356 138, 326 168 Z" fill="#c9485f" fillOpacity="0.82" stroke="#8b2638" />
          {/* 1938 Bank Check */}
          <rect x="42" y="54" width="284" height="128" rx="6" fill="#fffdf8" stroke="#1e1b18" strokeWidth="2.5" />
          <rect x="52" y="64" width="264" height="108" rx="3" fill="none" stroke="#c8b89a" strokeWidth="1.2" />
          <text x="66" y="86" fill="#5c4a35" stroke="none" fontSize="10" fontFamily="monospace">
            КЛИВЛЕНД · 1938 · ПОЛНЫЕ ПРАВА
          </text>
          <rect x="228" y="96" width="76" height="32" rx="4" fill="#f5e6c4" stroke="#8b3a2b" strokeWidth="1.8" />
          <text x="266" y="118" textAnchor="middle" fill="#8b3a2b" stroke="none" fontSize="17" fontWeight="bold" fontFamily="monospace">
            $130
          </text>
          <line x1="66" y1="120" x2="216" y2="120" stroke="#1e1b18" strokeWidth="1.4" />
          <text x="66" y="114" fill="#1e1b18" stroke="none" fontSize="12" fontFamily="Georgia, serif" fontStyle="italic">
            Сто тридцать долларов (по $65)
          </text>
          <text x="66" y="152" fill="#4f6fd1" stroke="none" fontSize="11" fontWeight="bold" fontFamily="monospace">
            ЗА СУПЕРГЕРОЯ С ДРУГОЙ ПЛАНЕТЫ
          </text>
          <text x="210" y="206" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="10.5" fontFamily="monospace">
            САМАЯ ИРОНИЧНАЯ СДЕЛКА В ИСТОРИИ КОМИКСОВ
          </text>
        </g>
      )}

      {artId === "stan_lee_pen" && (
        <g stroke="#1e1b18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="210" cy="126" rx="150" ry="74" fill="#9a5cc7" fillOpacity="0.10" stroke="none" />
          {/* Dust shelf: "Great American Novel - later" */}
          <line x1="36" y1="92" x2="174" y2="92" stroke="#5c4328" strokeWidth="3.5" />
          <rect x="52" y="54" width="102" height="36" rx="4" fill="#e8ddc5" />
          <text x="103" y="70" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="9.5" fontFamily="Georgia, serif">
            ВЕЛИКИЙ РОМАН
          </text>
          <text x="103" y="83" textAnchor="middle" fill="#8b3a2b" stroke="none" fontSize="8.5" fontFamily="monospace">
            (ОТЛОЖЕНО НА ПОТОМ)
          </text>
          {/* Comic stack exploding with action lines */}
          <rect x="214" y="58" width="162" height="122" rx="8" fill="#fffdf8" stroke="#1e1b18" strokeWidth="2.5" />
          <path d="M295 72 L308 100 L338 96 L316 118 L332 146 L298 132 L274 152 L280 122 L250 112 L280 102 Z" fill="#f5c842" stroke="#8b3a2b" strokeWidth="2" />
          <text x="295" y="122" textAnchor="middle" fill="#1e1b18" stroke="none" fontSize="13" fontWeight="bold" fontFamily="monospace">
            1941!
          </text>
          <text x="295" y="166" textAnchor="middle" fill="#6d48b8" stroke="none" fontSize="10" fontWeight="bold" fontFamily="monospace">
            «ВРЕМЕННЫЙ» ПСЕВДОНИМ
          </text>
          {/* Spider web corner */}
          <path d="M214 58 L244 88 M214 78 L244 58 M214 70 Q230 70 230 58" fill="none" stroke="#888" strokeWidth="1.2" />
          <text x="105" y="152" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="11" fontFamily="Georgia, serif" fontStyle="italic">
            «Берегу фамилию
          </text>
          <text x="105" y="168" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="11" fontFamily="Georgia, serif" fontStyle="italic">
            для серьёзной прозы!»
          </text>
        </g>
      )}

      {artId === "sholem_fiddle" && (
        <g stroke="#1e1b18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="210" cy="126" rx="150" ry="74" fill="#c08a2b" fillOpacity="0.11" stroke="none" />
          {/* Slanted rooftop */}
          <path d="M36 186 L154 114 L272 186" fill="#d9c49e" stroke="#1e1b18" strokeWidth="2.6" />
          {/* Violin silhouette balanced on roof */}
          <ellipse cx="154" cy="96" rx="14" ry="18" fill="#a85e2a" />
          <ellipse cx="154" cy="72" rx="10" ry="12" fill="#a85e2a" />
          <line x1="154" y1="44" x2="154" y2="110" stroke="#1e1b18" strokeWidth="2.4" />
          <line x1="126" y1="92" x2="184" y2="62" stroke="#5c4328" strokeWidth="2" />
          {/* Smile & tear emblem on right */}
          <circle cx="328" cy="94" r="32" fill="#fffdf8" stroke="#1e1b18" strokeWidth="2.2" />
          <circle cx="318" cy="86" r="2.5" fill="#1e1b18" />
          <circle cx="338" cy="86" r="2.5" fill="#1e1b18" />
          <path d="M316 102 Q328 114 340 102" fill="none" stroke="#1e1b18" strokeWidth="2.2" />
          <path d="M342 94 C346 100, 344 106, 340 104 C338 102, 340 96, 342 94 Z" fill="#4f6fd1" stroke="#4f6fd1" strokeWidth="1" />
          <text x="328" y="148" textAnchor="middle" fill="#8b3a2b" stroke="none" fontSize="11" fontWeight="bold" fontFamily="Georgia, serif">
            «МИР ВАМ!»
          </text>
          <text x="328" y="164" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="9.5" fontFamily="monospace">
            СМЕХ СКВОЗЬ СЛЁЗЫ
          </text>
          <text x="210" y="210" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="10" fontFamily="monospace">
            НЬЮ-ЙОРК · 1916 · СВЫШЕ 100 000 ЧИТАТЕЛЕЙ
          </text>
        </g>
      )}

      {artId === "shaprut_scales" && (
        <g stroke="#1e1b18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="210" cy="126" rx="150" ry="74" fill="#227a6e" fillOpacity="0.10" stroke="none" />
          {/* Medieval apothecary & diplomacy scales */}
          <line x1="210" y1="54" x2="210" y2="188" strokeWidth="3.2" />
          <path d="M170 188 L250 188" strokeWidth="3.5" />
          <line x1="104" y1="76" x2="316" y2="76" strokeWidth="3" />
          {/* Left pan: Herbal medicine bottle */}
          <line x1="104" y1="76" x2="84" y2="136" strokeWidth="1.6" />
          <line x1="104" y1="76" x2="124" y2="136" strokeWidth="1.6" />
          <path d="M74 136 Q104 152 134 136 Z" fill="#c08a2b" fillOpacity="0.7" />
          <rect x="95" y="108" width="18" height="24" rx="4" fill="#227a6e" />
          <text x="104" y="168" textAnchor="middle" fill="#227a6e" stroke="none" fontSize="10" fontWeight="bold" fontFamily="monospace">
            ДИЕТА ВРАЧА
          </text>
          {/* Right pan: Royal crown & peace treaty scroll */}
          <line x1="316" y1="76" x2="296" y2="136" strokeWidth="1.6" />
          <line x1="316" y1="76" x2="336" y2="136" strokeWidth="1.6" />
          <path d="M286 136 Q316 152 346 136 Z" fill="#c08a2b" fillOpacity="0.7" />
          <path d="M298 130 L302 108 L316 120 L330 108 L334 130 Z" fill="#f0c446" />
          <text x="316" y="168" textAnchor="middle" fill="#8b3a2b" stroke="none" fontSize="10" fontWeight="bold" fontFamily="monospace">
            ТРОН И МИР
          </text>
          <text x="210" y="210" textAnchor="middle" fill="#5c4a35" stroke="none" fontSize="10.5" fontFamily="monospace">
            КОРДОВСКИЙ ХАЛИФАТ · X ВЕК
          </text>
        </g>
      )}
    </svg>
  );
}

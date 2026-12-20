"use client";

import { useId } from "react";

type Props = {
  overcharged: boolean;
  amountLabel: string; // e.g. "₨ 1,840"
  topText: string; // OVERCHARGED or CORRECT
  bottomText: string; // زیادہ بل or بل درست ہے
};

/**
 * A rubber stamp drawn as inline SVG. The rough filter breaks the circle;
 * the mask removes small pieces of ink so it never looks like clean vector.
 * public/stamp.svg is the standalone copy of this same face.
 */
export default function Stamp({ overcharged, amountLabel, topText, bottomText }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const roughId = `ks-stamp-rough-${uid}`;
  const gapsId = `ks-stamp-gaps-${uid}`;
  const topId = `ks-stamp-top-${uid}`;
  const bottomId = `ks-stamp-bottom-${uid}`;
  const color = overcharged ? "var(--red)" : "var(--green)";
  const amountSize =
    amountLabel.length <= 3 ? 40 : amountLabel.length <= 5 ? 35 : amountLabel.length <= 7 ? 31 : amountLabel.length <= 9 ? 26 : 22;

  return (
    <svg
      viewBox="0 0 240 240"
      role="img"
      aria-label={`${topText} ${amountLabel}`}
      className="block h-auto w-full overflow-visible"
      style={{ color }}
    >
      <defs>
        <filter id={roughId} x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.86"
            numOctaves="2"
            seed="11"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="2.3"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        <mask id={gapsId} maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="240">
          <rect width="240" height="240" fill="#ffffff" />
          <g fill="#000000">
            <circle cx="29" cy="97" r="2.5" />
            <circle cx="45" cy="48" r="2" />
            <circle cx="93" cy="16" r="2.2" />
            <circle cx="155" cy="20" r="1.8" />
            <circle cx="199" cy="66" r="2.4" />
            <circle cx="212" cy="123" r="2.1" />
            <circle cx="206" cy="167" r="2.6" />
            <circle cx="170" cy="211" r="2.2" />
            <circle cx="113" cy="225" r="1.9" />
            <circle cx="70" cy="215" r="2.3" />
            <circle cx="30" cy="159" r="2.2" />
            <circle cx="23" cy="126" r="1.7" />
            <ellipse cx="148" cy="14" rx="6.5" ry="1.3" transform="rotate(19 148 14)" />
            <ellipse cx="204" cy="188" rx="5.5" ry="1.5" transform="rotate(-42 204 188)" />
            <ellipse cx="37" cy="188" rx="4.5" ry="1.3" transform="rotate(48 37 188)" />
            <circle cx="105" cy="104" r="1.2" />
            <circle cx="137" cy="110" r="1.1" />
            <circle cx="118" cy="160" r="1.2" />
            <circle cx="163" cy="142" r="1.3" />
            <circle cx="86" cy="135" r="1.1" />
          </g>
          <g stroke="#000000" strokeWidth="2" strokeLinecap="round" fill="none">
            <path d="M20 139 l8 1.5" />
            <path d="M157 222 l7 -2.5" />
            <path d="M206 145 l5.5 2.5" />
            <path d="M71 27 l3 -5" />
            <path d="M44 199 l6 3" />
          </g>
        </mask>

        <path id={topId} d="M 38 120 A 82 82 0 0 1 202 120" fill="none" />
        <path
          id={bottomId}
          d="M 49.6 169.3 A 86 86 0 0 0 190.4 169.3"
          fill="none"
        />
      </defs>

      <g
        filter={`url(#${roughId})`}
        mask={`url(#${gapsId})`}
        fill="none"
        stroke="currentColor"
      >
        <circle cx="120" cy="120" r="105" strokeWidth="5.4" />
        <circle cx="120" cy="120" r="73" strokeWidth="2" />

        <g fill="currentColor" stroke="none" textAnchor="middle">
          <text
            fontFamily="var(--font-inter), Inter, Arial, sans-serif"
            fontWeight="800"
            fontSize="23"
            letterSpacing="2.1"
          >
            <textPath href={`#${topId}`} startOffset="50%">
              {topText}
            </textPath>
          </text>

          <text
            x="120"
            y="133"
            fontFamily="var(--font-inter), Inter, Arial, sans-serif"
            fontWeight="800"
            fontSize={amountSize}
            letterSpacing="-0.8"
          >
            {amountLabel}
          </text>

          <text
            x="120"
            y="184"
            fontFamily="var(--font-urdu), 'Noto Nastaliq Urdu', serif"
            fontWeight="700"
            fontSize="20"
          >
            {bottomText}
          </text>
        </g>
      </g>
    </svg>
  );
}

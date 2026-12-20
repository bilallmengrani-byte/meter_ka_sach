import { formatNumber } from "./format.ts";
import type { Lang } from "./i18n";
import type { RuleDetail } from "./audit";

/**
 * The "Bill says / Correct" detail lines under each rule, in both languages.
 * audit.ts stores only the numbers; the wording lives here so the English
 * strings stay identical to the original audit output and Urdu is complete.
 */

function rs(value: number): string {
  return `Rs ${formatNumber(value)}`;
}

function plain(value: number): string {
  return formatNumber(value);
}

export function ruleDetailText(
  detail: RuleDetail,
  lang: Lang,
): { billSays: string; correctSays: string } {
  const ur = lang === "ur";

  switch (detail.kind) {
    case "itemsTotal":
      return ur
        ? {
            billSays: `آئٹمز کا مجموعہ ${rs(detail.sum)}`,
            correctSays: `بل کا کل ${rs(detail.total)}`,
          }
        : {
            billSays: `Items total ${rs(detail.sum)}`,
            correctSays: `Bill total ${rs(detail.total)}`,
          };

    case "energyCharge":
      return ur
        ? {
            billSays: `توانائی کا چارج ${rs(detail.energy)}`,
            correctSays: `${plain(detail.units)} × ${rs(detail.rate)} = ${rs(detail.expected)}`,
          }
        : {
            billSays: `Energy charge ${rs(detail.energy)}`,
            correctSays: `${plain(detail.units)} × ${rs(detail.rate)} = ${rs(detail.expected)}`,
          };

    case "gst":
      return ur
        ? {
            billSays: `جی ایس ٹی ${rs(detail.gst)}`,
            correctSays: `${rs(detail.energy)} کا 18% = ${rs(detail.expected)}`,
          }
        : {
            billSays: `GST ${rs(detail.gst)}`,
            correctSays: `18% of ${rs(detail.energy)} = ${rs(detail.expected)}`,
          };

    case "readings":
      return ur
        ? {
            billSays: `موجودہ ریڈنگ ${plain(detail.current)}`,
            correctSays: `${plain(detail.previous)} + ${plain(detail.units)} = ${plain(detail.expected)}`,
          }
        : {
            billSays: `Current reading ${plain(detail.current)}`,
            correctSays: `${plain(detail.previous)} + ${plain(detail.units)} = ${plain(detail.expected)}`,
          };

    case "duplicate": {
      if (!detail.duplicate) {
        return ur
          ? {
              billSays: "کوئی چارج دہرایا نہیں گیا",
              correctSays: "ہر چارج ایک بار درج ہے",
            }
          : {
              billSays: "No repeated charge",
              correctSays: "Each charge appears once",
            };
      }
      const { label, count, kept, extra, more } = detail.duplicate;
      return ur
        ? {
            billSays: `${label} ×${count} — ${rs(extra)} زیادہ${more > 0 ? ` (+${more} مزید)` : ""}`,
            correctSays: `ایک بار — ${rs(kept)}`,
          }
        : {
            billSays: `${label} ×${count} — ${rs(extra)} extra${more > 0 ? ` (+${more} more)` : ""}`,
            correctSays: `Once — ${rs(kept)}`,
          };
    }

    case "arrears": {
      if (detail.state === "none") {
        return ur
          ? {
              billSays: "کوئی بقایا نہیں",
              correctSays: "کچھ درج کرنے کی ضرورت نہیں",
            }
          : {
              billSays: "No arrears",
              correctSays: "Nothing to list",
            };
      }
      if (detail.state === "outside") {
        return ur
          ? {
              billSays: `${rs(detail.arrears)} بقایا`,
              correctSays: "کل میں شامل نہیں",
            }
          : {
              billSays: `${rs(detail.arrears)} arrears`,
              correctSays: "Not inside the total",
            };
      }
      if (detail.state === "listed") {
        return ur
          ? {
              billSays: `${rs(detail.included)} کل میں شامل`,
              correctSays: `${rs(detail.listed)} لائن آئٹم میں درج`,
            }
          : {
              billSays: `${rs(detail.included)} in total`,
              correctSays: `${rs(detail.listed)} listed as a line item`,
            };
      }
      return ur
        ? {
            billSays: `${rs(detail.included)} کل میں شامل`,
            correctSays: "الگ لائن آئٹم میں درج ہونا چاہیے",
          }
        : {
            billSays: `${rs(detail.included)} in total`,
            correctSays: "Listed as its own line item",
          };
    }
  }
}

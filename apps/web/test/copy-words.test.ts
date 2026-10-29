import { readdirSync, readFileSync } from "node:fs";
import { JARGON } from "@forge/engine";
import { describe, expect, it } from "vitest";

/**
 * Plain Vietnamese everywhere (spec addendum D.3): no string a user can see uses a word the owner
 * could not read. Only string contents (and JSX text) holding a Vietnamese letter with a mark are
 * read, so names like `deload.scheduled`, `rir` or `e1rm.ts` are never words on a screen.
 */

const ROOT = `${import.meta.dirname}/../../../`;
const SCOPE = ["apps/web/src", "apps/api/src", "packages/content/src", "packages/engine/src"];
const SKIP = /routeTree\.gen\.ts$/;

const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/iu;
const BANNED = new RegExp(
  JARGON.map((w) => (/^[A-Za-z0-9]+$/.test(w) ? `\\b${w}\\b` : w)).join("|"),
  "giu",
);

/**
 * Exceptions, each with its reason:
 * - Library cards may name the original term once, in brackets, right after the plain words, so
 *   whoever wants to look it up can: "còn dư mấy lần (RIR)", "tuần tập nhẹ (deload)".
 * - The list itself, in the engine (the prompt and acceptNote read it from there).
 */
const ALLOWED: Array<{ file: RegExp; pattern: RegExp; why: string }> = [
  {
    file: /^packages\/content\/src\//,
    pattern: /\((?:RIR|deload|e1RM|sRPE)\)/,
    why: "the original term once, in brackets, after the plain words",
  },
  {
    file: /^packages\/engine\/src\/note\.ts$/,
    pattern: new RegExp(`^(?:${JARGON.join("|")})$`),
    why: "the list of words itself",
  },
];

type Piece = { text: string; line: number };

/**
 * The strings of a JS/TS/JSON source and the text between its JSX tags. A small scanner: comments
 * are skipped, `${…}` inside a template literal is read as code (so a nested template is its own
 * string), and a regex literal is skipped where one can start.
 */
function pieces(src: string): Piece[] {
  const out: Piece[] = [];
  let line = 1;
  let i = 0;
  let code = "";
  let codeLine = 1;
  // Brace depth, and the depths at which an open template's `${` started.
  let depth = 0;
  const holes: number[] = [];
  let last = ""; // last code character that is not a space, for telling a regex from a division

  const flush = () => {
    // JSX text: what sits between tags and braces in the code.
    for (const part of code.split(/[<>{}]/))
      if (part.trim()) out.push({ text: part, line: codeLine });
    code = "";
  };
  const advance = (n = 1) => {
    for (let k = 0; k < n; k++) if (src[i + k] === "\n") line++;
    i += n;
  };
  /** Reads a template from just after "`" or "}" to its end or its next "${". */
  const template = () => {
    let text = "";
    const at = line;
    while (i < src.length) {
      const c = src[i];
      if (c === "\\") {
        text += src.slice(i, i + 2);
        advance(2);
      } else if (c === "`") {
        advance();
        out.push({ text, line: at });
        return;
      } else if (c === "$" && src[i + 1] === "{") {
        advance(2);
        out.push({ text, line: at });
        depth++;
        holes.push(depth);
        return;
      } else {
        text += c;
        advance();
      }
    }
  };

  while (i < src.length) {
    const c = src[i] as string;
    const next = src[i + 1];
    if (c === "/" && next === "/") {
      while (i < src.length && src[i] !== "\n") advance();
    } else if (c === "/" && next === "*") {
      const end = src.indexOf("*/", i + 2);
      advance((end === -1 ? src.length : end + 2) - i);
    } else if (c === '"' || c === "'") {
      flush();
      const at = line;
      let text = "";
      advance();
      while (i < src.length && src[i] !== c && src[i] !== "\n") {
        if (src[i] === "\\") {
          text += src.slice(i, i + 2);
          advance(2);
        } else {
          text += src[i];
          advance();
        }
      }
      advance();
      out.push({ text, line: at });
      codeLine = line;
      last = c;
    } else if (c === "`") {
      flush();
      advance();
      template();
      codeLine = line;
      last = "`";
    } else if (c === "}" && holes.at(-1) === depth) {
      // The end of a `${…}`: back into its template.
      flush();
      holes.pop();
      depth--;
      advance();
      template();
      codeLine = line;
      last = "`";
    } else if (c === "/" && /^$|[(,=:[!&|?{;]$/.test(last)) {
      // A regex literal: skipped, classes and escapes included.
      advance();
      let inClass = false;
      while (i < src.length && src[i] !== "\n") {
        const r = src[i];
        if (r === "\\") advance();
        else if (r === "[") inClass = true;
        else if (r === "]") inClass = false;
        else if (r === "/" && !inClass) break;
        advance();
      }
      advance();
      while (/[a-z]/.test(src[i] ?? "")) advance();
      last = "/";
    } else {
      if (c === "{") depth++;
      else if (c === "}") depth--;
      if (!code) codeLine = line;
      code += c;
      if (!/\s/.test(c)) last = c;
      advance();
    }
  }
  flush();
  return out;
}

function files(): string[] {
  return SCOPE.flatMap((dir) =>
    (readdirSync(ROOT + dir, { recursive: true }) as string[])
      .filter((f) => /\.(tsx?|json)$/.test(f) && !SKIP.test(f))
      .map((f) => `${dir}/${f}`),
  );
}

/** "file:line: «word» in «text»" for every banned word a user could read. */
function offences(file: string, src: string): string[] {
  const allowed = ALLOWED.filter((a) => a.file.test(file));
  return pieces(src).flatMap(({ text, line }) => {
    const s = text.normalize("NFC");
    if (!VIETNAMESE.test(s) && !allowed.some((a) => a.pattern.test(s))) return [];
    // A {placeholder} is a param key that a number replaces, never a word on the screen.
    let rest = s.replace(/\{\w+\}/g, "");
    for (const a of allowed) rest = rest.replace(new RegExp(a.pattern.source, "g"), "");
    return [...rest.matchAll(BANNED)].map(
      (m) => `${file}:${line}: «${m[0]}» in «${s.trim().slice(0, 90)}»`,
    );
  });
}

describe("the copy-words scanner", () => {
  it("reads strings, nested templates and JSX text, and skips comments and regexes", () => {
    const src = [
      "// Cân xu hướng in a comment is not on a screen",
      "/* nor hiệu chỉnh here */",
      "const re = /xu hướng|[\"']/g;",
      'const a = "Cân nặng trung bình";',
      // biome-ignore lint/suspicious/noTemplateCurlyInString: source text with a template in it.
      "const b = `Tuần ${x ? `tập nhẹ, không deload` : 'giảm'} này`;",
      'const c = <p className="x">Đang hiệu chỉnh mức tạ</p>;',
      'const d = "https://example.com/ừ"; const e = 4 / 2; const f = "sàng lọc";',
    ].join("\n");
    const texts = pieces(src).map((p) => p.text.trim());
    expect(texts).toContain("Cân nặng trung bình");
    expect(texts).toContain("tập nhẹ, không deload");
    expect(texts).toContain("Đang hiệu chỉnh mức tạ");
    expect(texts).not.toContain("Cân xu hướng in a comment is not on a screen");
    const found = offences("apps/web/src/x.tsx", src).map((o) => o.split("«")[1]);
    expect(found).toEqual(["deload» in ", "hiệu chỉnh» in ", "sàng lọc» in "]);
  });

  it("allows the original term once in brackets in a library card, and nowhere else", () => {
    const card = 'const s = "Còn làm thêm được mấy lần (RIR) là cách đo độ nặng.";';
    expect(offences("packages/content/src/evidence.ts", card)).toEqual([]);
    expect(offences("apps/web/src/x.tsx", card)).toHaveLength(1);
    expect(offences("packages/content/src/evidence.ts", 'const s = "Giữ RIR 2.";')).toHaveLength(1);
  });
});

it("uses plain Vietnamese in every string a user can see", () => {
  const all = files().flatMap((f) => offences(f, readFileSync(ROOT + f, "utf8")));
  expect(all).toEqual([]);
});

it("opens explanations with plain links, never a bare “Vì sao …?” question", () => {
  // The owner found "Vì sao cân nặng trung bình?" hard to read; links say what they open instead,
  // e.g. "Tìm hiểu thêm về cân nặng trung bình" or "Cách Forge chọn buổi tập này".
  const found = files()
    .filter((f) => f.startsWith("apps/web/src/"))
    .flatMap((f) =>
      pieces(readFileSync(ROOT + f, "utf8"))
        .filter(({ text }) => /Vì sao[^.!]*\?/u.test(text.normalize("NFC")))
        .map(({ text, line }) => `${f}:${line}: «${text.trim()}»`),
    );
  expect(found).toEqual([]);
});

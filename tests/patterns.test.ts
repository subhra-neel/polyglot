import { describe, expect, it } from "vitest";
import { build, patternsFor } from "@/lib/patterns";

const PATTERNS = patternsFor("kn");
import { checkPatterns } from "../content-pipeline/patterns.ts";
import { loadPatterns } from "../content-pipeline/patterns.ts";
import { join } from "node:path";
import { ROOT } from "./helpers/db.mjs";

describe("sentence lab patterns", () => {
  it("have no problems, and the app's copy matches content/kn/patterns.yaml", () => {
    const { file, problems } = loadPatterns(join(ROOT, "content", "kn", "patterns.yaml"));
    expect(problems).toEqual([]);
    expect(PATTERNS).toEqual(file);
  });

  it("build the attested sentences", () => {
    expect(build("kn", "want", "water", "statement")).toEqual({
      roman: "nanage nīru bēku",
      script: "ನನಗೆ ನೀರು ಬೇಕು",
      english: "I want water",
    });
    expect(build("kn", "there-is", "water", "question")?.roman).toBe("nīru ideyā?");
    expect(build("kn", "there-is", "power", "negative")?.english).toBe("There is no power");
    expect(build("kn", "please-give", "bill", "statement")?.roman).toBe("bil koDi");
    expect(build("kn", "how-much", "rent", "question")?.english).toBe("How much is the rent?");
  });

  it("refuse combinations a pattern does not allow", () => {
    expect(build("kn", "want", "rent", "statement")).toBeNull();
    expect(build("kn", "want", "water", "question")).toBeNull();
    expect(build("kn", "nope", "water", "statement")).toBeNull();
  });

  it("keep Tamil's copy in step with content/ta/patterns.yaml, and build Tamil sentences", () => {
    const { file, problems } = loadPatterns(join(ROOT, "content", "ta", "patterns.yaml"));
    expect(problems).toEqual([]);
    expect(patternsFor("ta")).toEqual(file);
    expect(build("ta", "want", "water", "statement")).toEqual({
      roman: "enakku taNNi vēNum",
      script: "எனக்கு தண்ணி வேணும்",
      english: "I want water",
    });
    expect(build("ta", "there-is", "time", "question")?.roman).toBe("nēram irukkā?");
  });

  it("catch a mismatched word", () => {
    const broken = structuredClone(PATTERNS);
    broken.words[0].roman = "nero";
    expect(checkPatterns(broken).problems[0]).toMatch(/does not match script/);
  });
});

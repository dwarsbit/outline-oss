import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { writeTemplateInfo } from "@scholarkit/degree/template";
import { templateFromZip } from "./AddTemplate";

const info = writeTemplateInfo({
  name: "Cognitive neuroscience",
  for: "Psychology, year 2",
  by: "a-jansen",
  version: 3,
  primer: "",
});

describe("templateFromZip", () => {
  it("reads the files from the folder that holds template.md", () => {
    const zip = zipSync({
      "cog-neuro/template.md": strToU8(info),
      "cog-neuro/degree.md": strToU8("# Psychology\n"),
      "cog-neuro/Year 2/year.md": strToU8("# Year 2\n"),
      "cog-neuro/Year 2/Cognitive neuroscience.md": strToU8(
        "# Cognitive neuroscience\n",
      ),
      "cog-neuro/notes.pdf": strToU8("%PDF"),
      "__MACOSX/._template.md": strToU8(""),
    });
    const opened = templateFromZip("cog-neuro.zip", zip);
    expect(Object.keys(opened.files).sort()).toEqual([
      "Year 2/Cognitive neuroscience.md",
      "Year 2/year.md",
      "degree.md",
      "template.md",
    ]);
    expect(opened).toMatchObject({
      source: "cog-neuro.zip",
      name: "Cognitive neuroscience",
      version: 3,
      follows: false,
    });
  });

  it("turns down a zip without template.md", () => {
    const zip = zipSync({ "degree.md": strToU8("# Psychology\n") });
    expect(() => templateFromZip("plan.zip", zip)).toThrow();
  });
});

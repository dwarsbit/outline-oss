import { describe, expect, it } from "vitest";
import { creditsOf, formatGrade, readGrade, scaleOf, standingOf } from "./grades";
import { readCourse, writeCourse, type Course } from "./year";

const course = (front: string, deadlines: Array<[string, string, string?]>): Course =>
  readCourse(
    "Year 1/Statistics.md",
    [
      "---",
      "title: Statistics",
      front,
      "---",
      "",
      "## Deadlines",
      "",
      ...deadlines.flatMap(([title, weight, grade], n) => [
        `### ${title}`,
        "",
        "- Kind: hand-in",
        `- Due: 2027-0${n + 2}-01`,
        `- Weight: ${weight}`,
        ...(grade ? [`- Grade: ${grade}`] : []),
        "",
      ]),
    ].join("\n"),
  );

describe("grades", () => {
  it("reads and writes a grade, the scale, pass, goal and credits", () => {
    const read = course('grading: uk classes\npass: 40\ngoal: "2:1"\ncredits: 7.5', [
      ["Essay", "40%", "2:1"],
    ]);
    expect(read.scale).toBe("uk");
    expect(read.pass).toBe("40");
    expect(read.goal).toBe("2:1");
    expect(read.credits).toBe(7.5);
    expect(read.deadlines[0].grade).toBe("2:1");
    const written = writeCourse(read);
    expect(written).toContain(
      'grading: uk classes\npass: 40\ngoal: "2:1"\ncredits: 7.5',
    );
    expect(written).toContain("- Weight: 40%\n- Grade: 2:1");
    expect(readCourse(read.path, written)).toEqual(read);
  });

  it("reads grades on each scale", () => {
    expect(readGrade("ten", "7,5")).toBe(7.5);
    expect(readGrade("ten", "11")).toBeNull();
    expect(readGrade("ten", "41 of 50")).toBeCloseTo(8.38);
    expect(readGrade("percent", "82%")).toBe(82);
    expect(readGrade("percent", "41/50")).toBe(82);
    expect(readGrade("letters", "B+")).toBe(3.3);
    expect(readGrade("letters", "b+")).toBe(3.3);
    expect(readGrade("letters", "G")).toBeNull();
    expect(readGrade("uk", "68")).toBe(68);
    expect(readGrade("uk", "Upper second")).toBe(65);
    expect(readGrade("uk", "first")).toBe(75);
    expect(readGrade("ten", "")).toBeNull();
  });

  it("guesses the scale from the grades when the course names none", () => {
    expect(scaleOf(course("", [["A", "50%", "7"]]))).toBe("ten");
    expect(scaleOf(course("", [["A", "50%", "68"]]))).toBe("percent");
    expect(scaleOf(course("", [["A", "50%", "B-"]]))).toBe("letters");
    expect(scaleOf(course("", [["A", "50%", "2:2"]]))).toBe("uk");
    expect(scaleOf(course("grading: percentage", [["A", "50%", "7"]]))).toBe("percent");
  });

  it("works out the grade so far and what the rest needs", () => {
    const standing = standingOf(
      course("grading: 1 to 10\ngoal: 8", [
        ["Problem set 1", "5%", "8.5"],
        ["Problem set 2", "5%", "7"],
        ["Problem set 3", "5%", "6"],
        ["Midterm", "30%", "7.2"],
        ["Problem set 4", "10%"],
        ["Final exam", "45%"],
        ["Attendance", "pass or fail", "pass"],
      ]),
    );
    expect(standing.graded).toHaveLength(6);
    expect(standing.total).toBe(100);
    expect(standing.marked).toBe(45);
    expect(standing.soFar).toBeCloseTo(7.19, 2);
    expect(standing.toPass).toMatchObject({ kind: "need", grade: "4.2" });
    expect(standing.toGoal).toMatchObject({ kind: "need", grade: "8.7" });
    expect(standing.final).toBe(false);
    expect(standing.passed).toBeNull();
  });

  it("says when a grade is safe, out of reach or final", () => {
    const safe = standingOf(
      course("goal: 10", [
        ["A", "90%", "9"],
        ["B", "10%"],
      ]),
    );
    expect(safe.toPass).toEqual({ kind: "safe" });
    expect(safe.toGoal).toEqual({ kind: "out-of-reach" });
    const final = standingOf(
      course("", [
        ["A", "60%", "5"],
        ["B", "40%", "6"],
      ]),
    );
    expect(final.final).toBe(true);
    expect(final.toPass).toEqual({ kind: "final", met: false });
    expect(final.passed).toBe(false);
  });

  it("needs nothing of a course without graded deadlines", () => {
    const none = standingOf(course("", [["Portfolio", "pass or fail"]]));
    expect(none.graded).toHaveLength(0);
    expect(none.soFar).toBeNull();
    expect(none.toPass).toEqual({ kind: "final", met: false });
    expect(none.passed).toBeNull();
  });

  it("needs letters and UK marks in their own terms", () => {
    const letters = standingOf(
      course("grading: letters\ngoal: B", [
        ["A", "50%", "C"],
        ["B", "50%"],
      ]),
    );
    expect(letters.toGoal).toMatchObject({ kind: "need", grade: "A" });
    expect(formatGrade("letters", 3.3)).toBe("B+");
    const uk = standingOf(
      course("grading: uk classes\ngoal: 60", [
        ["A", "50%", "55"],
        ["B", "50%"],
      ]),
    );
    expect(uk.toGoal).toMatchObject({ kind: "need", grade: "65" });
    expect(formatGrade("uk", 64.6)).toBe("65 (2:1)");
  });

  it("counts the credits of passed courses and averages them on one scale", () => {
    const passed = course("credits: 6", [["A", "100%", "8"]]);
    const failed = course("credits: 5", [["A", "100%", "4"]]);
    const open = course("credits: 4", [["A", "100%"]]);
    expect(creditsOf([passed, failed, open])).toEqual({
      earned: 6,
      total: 15,
      average: { scale: "ten", value: (8 * 6 + 4 * 5) / 11, courses: 2 },
    });
    const percent = course("credits: 6\ngrading: percentage", [["A", "100%", "70"]]);
    expect(creditsOf([passed, percent]).average).toBeNull();
  });
});

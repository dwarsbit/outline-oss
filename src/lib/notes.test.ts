import { describe, expect, it } from "vitest";
import { topicExcerpt } from "@/components/LectureNotes";
import { lectureOf, topicsOfLecture } from "./audit";
import { notesAddress } from "./documents";
import {
  newCourse,
  readCourse,
  readNotesPageRef,
  readNotesProject,
  writeCourse,
  type Course,
  type Topic,
  type TrackerItem,
} from "./year";

const lecture = (title: string, more: Partial<TrackerItem> = {}): TrackerItem => ({
  id: title,
  title,
  kind: "lecture",
  on: "2027-03-16",
  time: "09:00",
  progress: null,
  takes: null,
  where: "",
  recording: "",
  for: "",
  binder: null,
  done: null,
  notes: "",
  otherLines: [],
  ...more,
});

const topic = (title: string, taught: string): Topic => ({
  id: title,
  title,
  lecture: taught,
  for: "",
  covers: "",
  checks: [],
  notes: "",
  otherLines: [],
  otherCheckLines: [],
});

describe("Take notes", () => {
  it("reads and writes a course's notes and a lecture's page", () => {
    const page = { id: "2b7c1e04-5f3a", path: "Week 7/Lecture 7 Predictive coding.md" };
    const course: Course = {
      ...newCourse("Year 1/Neuro.md", "Neuro", "violet"),
      notes: "9pQr2LmXv4TbK8sWnA1ZcE",
      items: [lecture("Lecture 7: Predictive coding", { page })],
    };
    const written = writeCourse(course);
    expect(written).toContain("notes: cursive/9pQr2LmXv4TbK8sWnA1ZcE\n");
    expect(written).toContain(
      "- Notes page: 2b7c1e04-5f3a · Week 7/Lecture 7 Predictive coding.md\n",
    );
    const read = readCourse(course.path, written);
    expect(read.notes).toBe("9pQr2LmXv4TbK8sWnA1ZcE");
    expect(read.items[0].page).toEqual(page);
    expect(writeCourse(read)).toBe(written);
    expect(readNotesPageRef("abc")).toEqual({ id: "abc", path: "" });
    expect(readNotesPageRef("")).toBeNull();
    expect(readNotesProject("polemic/abc")).toBeNull();
    expect(notesAddress("9pQr", "Week 7/Lecture 7.md")).toBe(
      "/cursive/projects/9pQr?page=Week+7%2FLecture+7.md",
    );
  });

  it("finds a lecture's topics, and a topic's lecture", () => {
    const course: Course = {
      ...newCourse("Year 1/Neuro.md", "Neuro", "violet"),
      items: [lecture("Lecture 7: Predictive coding"), lecture("Lecture 17")],
      topics: [
        topic("Prediction error", "7"),
        topic("Dopamine", "Lecture 07"),
        topic("Memory", "17"),
        topic("Attention", "Week 3"),
      ],
    };
    expect(topicsOfLecture(course, course.items[0]).map((one) => one.title)).toEqual([
      "Prediction error",
      "Dopamine",
    ]);
    expect(lectureOf(course, course.topics[2])?.item.title).toBe("Lecture 17");
    expect(lectureOf(course, course.topics[3])).toBeNull();
  });

  it("shows what was written under a topic's heading", () => {
    const page = {
      id: "p",
      state: "found" as const,
      path: "Lecture 7.md",
      title: "Lecture 7",
      words: 9,
      excerpt: "Prediction error Errors drive learning. Dopamine",
      sections: [
        { heading: "Prediction error", excerpt: "Errors drive learning." },
        { heading: "Dopamine", excerpt: "" },
      ],
    };
    expect(topicExcerpt(page, topic("prediction error ", "7"))).toBe(
      "Errors drive learning.",
    );
    expect(topicExcerpt(page, topic("Dopamine", "7"))).toBe("");
    expect(topicExcerpt(page, topic("Memory", "7"))).toBe(page.excerpt);
  });
});

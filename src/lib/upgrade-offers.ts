import type { UpgradeOffer } from "@scholarkit/account-menu";
import { t } from "@scholarkit/i18n";

/** What the upgrade dialog says for each of Outline's features on Plus and Pro. */

export const quizOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Quiz me"),
  sentence: t(
    "Quiz me asks you about a topic from your lecture notes and readings, in practice or an exam rehearsal, and shows the passage each mark rests on.",
  ),
  highlight: t("Quiz me in Outline, from your notes and readings"),
  replaces: "outline",
});

export const planOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Draft a plan"),
  title: t("Get drafted plans and more with Plus"),
  sentence: t(
    "The assistant drafts the steps towards a deadline, each with the day to do it by. You check them before any is added.",
  ),
  highlight: t("Drafted plans for your deadlines in Outline"),
  replaces: "outline",
});

export const importOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Syllabus import"),
  title: t("Get syllabus import and more with Plus"),
  sentence: t(
    "Outline reads a course guide from a PDF or a link and adds its lectures, readings and deadlines.",
  ),
  highlight: t("Syllabus import from a PDF or a link in Outline"),
  replaces: "outline",
});

export const feedOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Calendar feed"),
  title: t("Get the calendar feed and more with Plus"),
  sentence: t("Your deadlines in the calendar app you already use, kept up to date."),
  highlight: t("A calendar feed of your deadlines in Outline"),
});

export const mondayOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Monday email"),
  title: t("Get the Monday email and more with Plus"),
  sentence: t(
    "Deadlines, readings and weak spots for the week ahead, in your inbox every Monday.",
  ),
  highlight: t("A Monday email of your week in Outline"),
});

# @scholarkit/quiz

Quiz me's question tools, as Outline's quiz master uses them: what the quiz master shows with a question, and the eight kinds of question a student answers. The questions and answers have the shapes of `@scholarkit/contracts` (`QuizMasterQuestion`, `QuizMasterAnswer`, `QuizMasterResult`); the API writes and marks them (see `apps/api/src/outline-quiz-master.ts`), so nothing here knows an answer before it is marked.

- `src/Question.tsx`: `QuestionKind` (the kind and topic above a question), `QuestionPrompt` (the question, with inline maths, and what it shows), `Hint`, and `AnswerInput`, which draws the kind's own way of answering.
- `src/Marks.tsx`: `Marks`, how an answer was marked: right, partly or not, point by point, the right answer and why. `showAnswer={false}` keeps the answer back while a second try is open.
- `src/Show.tsx`: `Show` (equations, graphs and diagrams) and `Quote`, the passage a question rests on, with Open in Cursive or Binder.
- `src/answers.ts`: `emptyDraft` (a question's answer before the student starts), `answerOf` (the answer to send, or null while there is none) and `parseNumber`.
- `src/quiz.css`: the styles. Import it in the app's CSS. It is plain CSS on the page's own tokens (`--tint`, `--tint-soft`, `--muted`, `--border`, `--success`, `--warning`, `--destructive`, …), so each app shows the tools in its own tint and in dark mode. It brings KaTeX's and MathLive's fonts.

## The kinds of question

| Kind       | The student                                       | Built with                                        |
| ---------- | ------------------------------------------------- | ------------------------------------------------- |
| `choice`   | picks one choice, or every right one              | buttons                                           |
| `number`   | types a number, with a comma or a point           | an input; `parseNumber` reads 9,81 and 1.5e6      |
| `equation` | types an equation, with keys for what's hard      | MathLive, loaded when the first equation is asked |
| `sketch`   | draws with pen, line, arrow, dot, text and eraser | perfect-freehand on SVG, sent as a PNG            |
| `label`    | drags labels into the gaps of a diagram           | Mermaid and dnd-kit                               |
| `order`    | drags steps into order, or moves them by keys     | dnd-kit's sortable list                           |
| `match`    | drags each card to the term it pairs with         | dnd-kit                                           |
| `short`    | writes one to three sentences                     | a text area                                       |

What the quiz master shows: equations with KaTeX (trust off), graphs as our own SVG (Compute Engine turns each curve's LaTeX into a function; nothing the model writes is run as code), and diagrams with Mermaid in strict mode with SVG labels. Mermaid, MathLive and Compute Engine load only when a quiz needs them.

- **Sketch.** The board is 560 × 320 units over what the quiz master set behind it: dots, axes, a graph or a diagram. After each change it draws itself into a PNG at twice that size (`boardPng`), with each element's look copied in, so the picture the marking call sees matches the screen. The answer can be sent once the picture is made.
- **Places.** `label` and `match` share one way of placing cards (`src/questions/Placer.tsx`): drag a card onto a place, or pick a card and then a place, by keyboard or tap. A diagram's gaps are its nodes named `GAP1`, `GAP2`, …; the places sit over them, and a gap the diagram doesn't draw gets a row under it.
- **Order.** The keyboard picks a step up with Space, moves it with the arrow keys and puts it down with Space, with screen reader announcements in the interface language.

## Words

Messages go through `t()` and `msg()` from `@scholarkit/i18n`. An app that uses the package adds `node_modules/@scholarkit/quiz/src` to its `pnpm i18n` paths, so its catalogs hold them.

## The demo page

`pnpm --filter @scholarkit/quiz demo` serves a page with one question of every kind, answered and marked without a server, on Outline's tokens: `?dark` for dark mode, `?q=sketch` for one kind, `?marked` to open with the marks.

The package is MIT, as its libraries are (MathLive, Compute Engine, Mermaid, dnd-kit and perfect-freehand MIT, KaTeX MIT, Lucide ISC), so the GPL apps can use it too.

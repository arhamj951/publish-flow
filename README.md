# Publish Flow

**[Try the live demo](https://arhamj951.github.io/publish-flow/)**

A small team handbook with a real publishing workflow you can click through. Play the author, two reviewers and the publisher, take a page from draft to live, and jump ahead in time to watch the review reminders go out.

![Publish Flow: handbook pages on a board with columns for draft, in review, approved, published and review due, with a switcher for acting as each person above it](docs/screenshot.png)

I rebuilt a content publishing workflow (the publish wizard, reviewer sign-off and review reminders) in production. This is a standalone rebuild of the idea, written from scratch. There's no AI in this one: it's about getting the rules right.

## What you can do

- **See every page by stage.** The board has five columns, and each card says who has to act next. Arrow keys move between cards and Enter opens one.
- **Act as anyone.** Each person can only do their own part. When something isn't allowed, the button says why, such as "Waiting for Lina to approve version 3."
- **Comment and ask for changes.** Comments have replies and can be resolved or reopened.
- **See what changed.** If a page is edited after a reviewer looked at it, they see the exact words added and removed since then.
- **Undo anything.** Undo steps back through every action, including time jumps and starting over.
- **Jump ahead 7 or 30 days.** Reminders go out on the dates they would have, and you can download any review date as a calendar file.

## The rules

- **What goes live is what was approved.** An approval belongs to the wording it was given for. Edit the page and it goes out of date. Put the exact wording back and it counts again.
- **Publishing never takes a page offline.** Editing a live page starts a new version, and the old one stays up until the new one is published.
- **Everyone has to agree.** Every reviewer has to approve the current version, and every comment has to be resolved, before the publisher can publish.
- **Push-back needs a reason and an answer.** Asking for changes requires a comment. The author can't resend the same text without resolving it, and can't quietly drop the reviewer who objected.
- **Live pages don't go stale.** Each has a check interval. Reviewers are reminded three days ahead and on the day, and confirming the page is still accurate resets the clock.

## How it works

The only thing stored is a list of events: who did what, and when. Everything on screen is worked out from it.

- `check(space, who, action)` returns a plain reason why not, or nothing if it's allowed. The buttons, the wizard and the reducer all use this one function, so the screen can't disagree with the rules.
- `apply(space, event)` is a pure reducer, and `replay(events)` runs the whole list. Undo is just replaying one event fewer.
- The date comes from the events too, so no rule reads a clock and jumping ahead is an ordinary event.
- The activity log isn't saved anywhere. It is derived from the events, reminders included.
- Saved data is replayed through the same rules on load. If it was edited by hand or comes from an older version, the app goes back to the example pages.

It's all in `src/lib`: `workflow.ts` has the rules, `board.ts`, `reminders.ts` and `activity.ts` are views of the state, `diff.ts` compares wording, and `ics.ts` writes calendar files with proper escaping and line folding by bytes.

The roles run in your browser, so this shows how the rules work rather than real access control. In a real product the same `check` would run on the server.

## Run it yourself

```sh
npm install
npm run dev      # http://localhost:5173
npm test
```

Everything runs in the browser and is saved to local storage. "Start over" brings back the example pages.

## Stack

React 19, TypeScript, Vite, Vitest. Native `<dialog>` for the wizard, and no other runtime dependencies.

## License

MIT

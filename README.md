# Publish Flow

**[Try the live demo](https://arhamj951.github.io/publish-flow/)**

A small team handbook with a real publishing workflow you can click through. Switch between the author and two reviewers, send a page for review through a short wizard, approve it or ask for changes, publish it, and skip ahead in time to watch scheduled-review reminders arrive.

![Publish Flow: pages with their status on the left, a published page with its reviewer and next scheduled check in the middle, and an overdue reminder on the right](docs/screenshot.png)

I rebuilt a content publishing workflow (the publish wizard, reviewer sign-off and review reminders) in production. This is a standalone rebuild of the idea, written from scratch. There's no AI in this one: it's about getting the rules right.

## The rules

- **What goes live is what was approved.** Approvals belong to a version. Edit a page during review and every approval resets, with a warning before you save.
- **Publishing never takes a page offline.** Editing a published page starts a new draft; the approved version stays live until the new one is approved and published.
- **Everyone has to agree.** A page can be published only when every reviewer has approved the current version. One request for changes sends it back to the author.
- **Push-back needs a reason.** Asking for changes requires a comment, and authors can't review their own pages.
- **Live pages don't go stale.** Each published page has a review interval. When a check is coming up or overdue, reviewers get a reminder, and a reviewer can confirm the page is still accurate to reset the clock.

All of this lives in one small module, `src/lib/workflow.ts`, written as pure functions: `(page, action) -> new page, or a plain reason why not`. There's no clock or UI inside, which is why every rule above has a test.

## Run it yourself

```sh
npm install
npm run dev      # http://localhost:5173
npm test
```

Everything runs in the browser and is saved to local storage. "Start over" resets the demo.

## Stack

React 19, TypeScript, Vite, Vitest. Native `<dialog>` for the wizard.

## License

MIT

# AI assistant for the admin area (OpenRouter free models)

> **Status (29 December 2026):** plan only. Nothing has been built yet.

## Context
Correcting handwritten work, writing feedback and filling in invoices take you a lot of time. You want an assistant in your admin area that prepares this for you, runs on OpenRouter's free models (50 requests a day, no credit), and tells you what's new when you log in.

**Your decisions:** free models only; you make the answer sheets and mark schemes yourself, as separate PDFs; marks are points per question, following your mark scheme, including for carried-over mistakes; students get a feedback PDF and see their mark on the page; if no free model is private and good enough, correcting stays off and you decide.

**The rule everywhere:** the assistant only prepares. Nothing reaches a student and no invoice exists until you click approve.

## The main risk, and how the plan handles it
Free models may read handwriting badly, disappear without notice, or train on what they receive. I couldn't confirm which free models read images today or how private each one is. So **step 1 is a trial with work you wrote yourself**, and marking (step 3) is only built if it passes.

## What you see
```
ADMIN AREA > ASSISTANT
[ Create this month's invoice for Paul                    ] [Go]

What's new since 28 Dec, 18:40                  [Mark as read]
  Class request    Ana · Fri 2 Jan, 16:00
  Handed in        Ben · AE2 Exercises          [Correct]

Requests today: 12 of 50      Model: <name>     [Settings]
```
Correcting, side by side with the student's pages:
```
Question 2                                        3 / 5
  Correct lift equation        2 / 2   read: "L = ½ρV²S·CL"
  Converts km/h to m/s         0 / 2   read: "V = 250"
  Final answer                 1 / 1   ⚠ unsure, please check
Total 14 / 20    [Edit any mark or text]    [Approve and send]
```

## Steps

### 1. Trial (go / no-go)
- Build the connection, the settings page and a "Test" button.
- You write answers to one exercise by hand, with a few deliberate mistakes, and mark it yourself. The assistant marks it with each suitable free model.
- **Pass:** it reads at least 9 of 10 lines correctly, its points match yours on at least 8 of 10 criteria, and it says "unsure" instead of guessing. **Fail:** we stop and you choose.

### 2. What's new (no AI, always works)
- New requests, cancellations, hand-ins and new accounts since you last pressed "Mark as read". Shown on the Assistant page, with a count beside the admin link after you log in.

### 3. Correcting (only after the trial passes)
1. **Once per class and type:** upload the answer sheet and mark scheme. The assistant turns the mark scheme into a list of questions and points; you check it and approve it.
2. **Per student:** press "Correct" in What's new or the Student Menu. You see the pages first and can **black out names** before anything is sent.
3. It writes down what it reads, then marks each point. The site adds up the total and refuses points above the maximum or for questions that don't exist.
4. You check, edit and approve. Unsure items must be settled first.
5. The site makes the feedback PDF, places it under "See corrections", and shows "14 / 20" beside that class's hand-in box.

### 4. Commands
- **Invoices:** the sentence becomes a student, month, rate and extra lines, and opens the existing invoice form filled in. If there are two Pauls or no rate, it asks. You still press create.
- **Correcting:** "Correct Ben's AE2 exercises" opens the correction screen.
- Only your sentence is sent, never your student list or bank details.

## Approach

### Connection (me): `supabase/functions/assistant/index.ts`
- Runs on Supabase, so the key never reaches the browser. It accepts only signed-in admins (`has_role`); the key is a Supabase secret, `OPENROUTER_API_KEY`.
- **Free only, enforced twice:** it accepts only models with a price of 0, and the key gets a spending limit of 0.
- **Privacy:** every request asks for providers that don't collect data. If none is available the request fails; it never falls back to a less private one. The trial confirms this works with free models.
- The model is a setting, not fixed in the code, because free models come and go.
- Answers must match a fixed format; anything else is rejected and retried once. Text inside a student's work is treated as content, never as instructions.
- Clear messages for: daily limit reached, model gone, model busy.

### Database (me): two migrations, each reviewed by the security agent
- `assistant_settings` (chosen model, last time marked as read) and a function that lists what's new. Admins only.
- `marking_sheets` (class, type, both PDFs, approved points list), `marking_drafts` (admin only), `student_marks` (each student reads only their own approved mark), and a private, admin-only bucket for the sheets.

### Site (frontend agent)
- New `src/pages/Assistant.tsx` at `/admin/assistant`, components in `src/components/admin/assistant/`, and an entry in `SECTIONS` (`src/pages/AdminArea.tsx`).
- PDF pages become images in your browser with the installed `react-pdf`/`pdfjs`. This avoids OpenRouter's paid PDF reading and makes blacking out names real: hidden parts never leave your computer.
- Reuse: `useHandIns.ts` and `useChangeStudentFiles.ts` (Student Menu), `studentSearch.ts` to find students by name, `InvoiceDialog.tsx` with new starting values, the approach of `invoicePdf.ts` for the feedback PDF, and `HomeworkUpload.tsx` for the mark.
- The feedback PDF needs a font with Greek letters and maths symbols (ρ, ½, ²), which the invoice font lacks.
- If a student replaces their file while you're correcting, approving stops and tells you.

### Tests
Points above the maximum, wrong totals, unknown questions, broken answers, daily limit, a paid model refused, non-admins refused, two students with the same name, nothing visible to students before approval.

## What you'll need to do
1. Finish testing the Student Menu, since this builds on it.
2. Create an OpenRouter key with a credit limit of 0 and add it to Supabase as a secret. **Never paste it in a chat.**
3. In OpenRouter's privacy settings, switch off training for free models.
4. Write and mark the trial exercise.
5. Later: an answer sheet and mark scheme per class. In the scheme, number the questions, give the points per step and say how to treat carried-over mistakes.

## Good to know
- **Daily limit:** I expect 2 to 4 requests per correction, so roughly 12 to 25 corrections a day.
- **Speed:** free models can be slow or busy. Drafts are saved, so you can come back later.
- **Before real students' work:** mention AI marking in your privacy policy and check whether you need consent, especially for minors.
- **If it fails the trial:** switching to a paid model later is a small change, because only the setting and the "free only" rule change.

## Verification
- `npm test` and `npm run build` after each step.
- **Security:** signed in as a student, the assistant refuses every request; other students' marks and all drafts are invisible; the key appears nowhere in the site's files.
- **Trial:** compare the assistant's marks with yours, as described in step 1.
- **Whole path with the test student:** hand in, correct, change one mark, approve, then log in as the student and see the PDF and the mark.
- **Invoice:** "Create this month's invoice for" your test student fills in the form correctly and creates nothing until you confirm.

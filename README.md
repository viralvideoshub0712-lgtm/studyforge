# StudyForge — Flashcards, Spaced Repetition & Quiz Trainer

A zero-dependency, local-first study app inspired by Anki and Quizlet, featuring **3D flip flashcards, SM-2 spaced repetition scheduling, and a multiple-choice quiz trainer**.

## Features

- **Deck Builder & Manager:** Create decks with emoji icons, track due cards & mastery progress bars, and add/remove flashcards easily.
- **3D Flip Study Mode:** Click any card (or press `Space`) to flip and rate your recall (`Again`, `Hard`, `Good`, `Easy`) with live interval previews.
- **SM-2 Spaced Repetition:** Dynamically schedules future review dates based on ease factor and recall rating.
- **Multiple-Choice Quiz Trainer:** Generates randomized quizzes from any deck with instant feedback and final accuracy scoring.
- **Themes & Backups:** Dark/Light mode toggle and JSON deck export/import stored locally in `localStorage`.

## How to Run

Open `index.html` directly in any modern browser — no build step, server, or external API keys required.

## Files

- `index.html` — App shell, study/quiz views, and deck/card manager modal
- `styles.css` — Dark/light themes, 3D flip animation, and responsive styling
- `app.js` — SM-2 scheduler, quiz engine, deck CRUD, and `localStorage` persistence

<div align="center">
 
# RoundCraft
 
**Online aptitude testing and hiring assessment platform for companies**
 
[![Live Demo](https://img.shields.io/badge/Live_Demo-View_Application-0969da?style=for-the-badge)](https://quizmatic-35690478500.asia-east1.run.app/)
 
![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-8E75B2?logo=googlegemini&logoColor=white)
 
</div>
 
---
 
## Overview
 
RoundCraft enables companies to create timed aptitude rounds, share them with candidates and review results from a private dashboard. Candidates take exams in the browser without creating an account.
 
## Key Features
 
| Feature | Description |
|---|---|
| Company Workspaces | Separate private workspace for each company |
| Question Management | AI-generated or custom question banks |
| Hiring Rounds | Configurable timers and pass thresholds |
| Candidate Access | Unique exam links or access codes |
| Exam Integrity | Fullscreen lock, tab-switch warnings and auto-submission |
| Secure Grading | Server-side evaluation with one attempt per email |
| Results Dashboard | Scores, pass/fail status, time spent and answer reviews |
 
## Tech Stack
 
| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS v4 |
| Backend | Node.js, Express 4 |
| AI | Google Gemini via `@google/genai` |
| Security | scrypt password hashing, HMAC-SHA256 session tokens, rate limiting |
| Storage | Server-side JSON file |
 
## Current Limitations
 
- No external database is connected.
- Company accounts are held in memory and reset when the server restarts.
 

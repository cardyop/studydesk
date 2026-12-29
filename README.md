# StudyDesk

Your college work — organized, on time, done right.

**Live demo:** [cardyop.github.io/studydesk](https://cardyop.github.io/studydesk/)

## About

StudyDesk is a simple web app for tracking college assignments and tasks. Add what needs to be done, set a subject, due date, due time, and priority, then track everything from one clean dashboard.

## Features

- Add new tasks with subject/course, due date, due time, and priority level
- Priority levels: Low, Medium, High
- Filter tasks by status: All, Pending, Done
- Quick filters for High priority and Overdue tasks
- Task counter to see how much is on your plate
- Reminders a day before and an hour before each deadline (the website must be open in a tab; the desktop app keeps running in the tray)
- Nearest deadline first, grouped into Overdue, Today, Next 7 days and Later
- Edit tasks, and undo a delete
- Save a backup file and restore it on any device
- Subjects with their own colours, and a filter for each one
- Search across tasks, subjects, steps and notes
- Steps with a progress bar, for bigger projects
- Tasks that repeat every day, week, two weeks or month
- Week and month calendar
- Notes and clickable links on each task
- Light and dark mode

## Getting Started

### Live Version

Just open the live demo link above — no installation needed.

### Run Locally

1. Clone the repository
   ```bash
   git clone https://github.com/cardyop/studydesk.git
   ```
2. Navigate into the project folder
   ```bash
   cd studydesk
   ```
3. Open `index.html` in your browser

To change the interface, edit the files in `src`, then run `npm install` once and `npm run ui` to rebuild `app.js` and `app.css`. `npm start` rebuilds them and opens the desktop app.

## Usage

1. Click "New task", or press N
2. Describe the work, then fill in the subject, due date, due time and priority
3. Click "Add task" to save it
4. Use the tabs (All, Pending, Today, Overdue, Completed), subjects, priority and search to find tasks. Press / to jump to search
5. Click a task to see its steps and notes, edit it or delete it
6. Theme, reminders, subject colours and backups are in Settings

## Tech Stack

- React
- Tailwind CSS
- Lucide icons
- Electron, for the desktop app

## Contributing

Contributions, issues, and feature requests are welcome. Feel free to check the [issues page](https://github.com/cardyop/studydesk/issues) if you want to contribute.

## License

This project is open source and available under the [MIT License](LICENSE).

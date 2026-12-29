# seed/

Demo data for local development, tests, documentation and screenshots.

**Everything in this folder is made up.** No real people, workouts, ratings or watch history.

Sample workout programs are product content, not demo data: they ship with the backend in `backend/app/program_samples/`.

Rules:
- Only fictional data goes here: invented user names, sample movies, a sample training program, generated workout logs.
- Real data for import lives in `private/`, which is excluded from Git, and is loaded only into the server database.
- Data here may be in English or Russian, so the bilingual interface can be demonstrated in both languages.
- Never copy anything from a real database, export or backup into this folder.

Files:
- `watchlist.json`: demo people, watchlists, entries (well-known films with their public TMDB IDs), labels and ratings.
- `planner/demo.json`: a plan of a few days: errands and a friend who took some of them. Workouts, dishes and films come into the plan from their own sections, once those are filled.
- `expenses/statement-freedom.json`: a made-up card statement of Freedom Bank; `make_statement.py` draws it as `statement-freedom.pdf` (needs `reportlab`, not a dependency of the project). Its `transfers` are more rows for the tests only, not in the PDF. `receipt-wofd.json`: a made-up fiscal receipt of one of its purchases.
- `expenses/demo.json`: made-up months of spending for the section Expenses.
- `storage/demo.json`: a made-up home for the section Storage: food, recipes, a menu.
- `errands/demo.json`: made-up errands, labels and templates for the section Personal.

Load into the local database (from the repository root, after applying migrations; demo people cannot sign in, so `--member` adds your own local account to the demo watchlists):

```powershell
.\.venv\Scripts\python.exe scripts\load_demo.py --member you@example.test
```

The script refuses to run with `APP_ENV=production` and refuses to load the data twice. Months of spending go into your own local account (sign in once first):

```powershell
.\.venv\Scripts\python.exe scripts\load_demo_expenses.py you@example.test
```

A home goes into the same account; after the months of spending, the receipts of the last week wait for an answer there:

```powershell
.\.venv\Scripts\python.exe scripts\load_demo_storage.py you@example.test
```

Errands too; a second local account becomes a friend, with an errand each way:

```powershell
.\.venv\Scripts\python.exe scripts\load_demo_errands.py you@example.test friend@example.test
```

A plan of the day goes there too. It is made of errands, so take a fresh account for it, or load
it after the errands above:

```powershell
.\.venv\Scripts\python.exe scripts\load_demo_planner.py you@example.test
```

Workout demo logs come with the later steps of the workouts stage.

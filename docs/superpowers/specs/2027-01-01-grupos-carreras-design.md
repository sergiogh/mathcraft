# Groups, tutors and point races

## Intent

The app is opening to the rest of the class. The owner wants:

- **Groups:** one tutor or more per class. The owner is the **super admin**: they create groups and tutors, and move students between groups.
- **Tutors** keep the current guardian console, scoped to their own group.
- **Rivalry:** students can challenge each other ("picarse") inside their group.

Uploading new exercise types is out of scope for now.

## Decisions

**Groups reuse the tenancy.**
- A group is the existing `families` row with a `name`. Every guardian query is already scoped by `family_id`, so a tutor is a guardian of that row.
- One group per student (the user chose option A).
- This is the only model that adds no new isolation path.

**Super admin is a flag.**
- `users.is_admin`, set by `scripts/make-admin.ts`. No UI can grant it.
- The admin works from `/admin`:
  - list groups, with tutors and students;
  - create a group plus its first tutor (returns a one-time setup link);
  - add a tutor to a group;
  - rename a group;
  - issue a new link for a tutor;
  - move a student to another group.
- Sensitive admin actions need a recent password (10 min), like the guardian's.
- Moving a student:
  - updates `profiles.family_id` and `users.family_id`;
  - cancels the student's open assignments and open races;
  - keeps their history, which the new tutor now sees.

**Toque: a 24 h point race.**
- A student gives a groupmate a "toque" (a nudge). The other one accepts or declines; a toque left unanswered expires after 24 h.
- Once accepted, the race lasts 24 h.
  - The score is the **ranking XP** each one earns in that window, excluding race bonuses.
  - Using ranking XP means the existing 300/day ranking cap also caps grinding.
- Winner: +10 XP and the "Rayo" badge the first time. A draw gives +5 each.
  - After 5 finished races, a participation badge ("Piloto") rewards showing up even when losing.
- Limits:
  - 3 toques sent per 24 h;
  - 3 races at once per student;
  - one open race per pair.
  - Both students must have opted in to sharing, and the group ranking must be on.
  - The tutor's practice profile never takes part.
- Races settle lazily whenever a student loads their group view or Today. No cron jobs.
- No chat and no free text, ever: the only identity shown is the alias. These are minors.

**Language.** "Estudiante" replaces gendered words. Ranks and badges are neutral.

## Approaches considered

- **Separate `groups` table plus membership** (many groups per student). Rejected by the user: one group per student is enough, and it would need a second isolation model.
- **Rivalry as a weekly league only.** The weekly ranking already exists. The toque adds a one-to-one, time-boxed duel, which is the "picarse" the user asked for.
- **Race on raw XP.** Rejected: it is not capped, and hint penalties and sprints would skew it.

## Non-goals

- Uploading exercise types.
- Cross-group races.
- Notifications outside the app.
- Tutors managing other groups.

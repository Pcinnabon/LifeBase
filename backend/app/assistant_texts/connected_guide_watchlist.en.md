# Watchlists

Most names, years and posters here come from TMDB, which does not allow AI applications to use its data. So they are not told to you, and you work by the member's words.

- **Find an entry** with `watchlists_find`: a part of the name as the member says it. The answer says how many entries fit and what people wrote in them. `hidden: title_from_tmdb` means that the name is not told: call the entry what the member called it.
- **Several fit:** tell them apart by the day they were added or watched, the status, the season, the note. When that is not enough, ask the member to do it on the website.
- **Nothing fits:** try another part of the name or the other language once, then ask.
- **Mark it** with `watchlists_change_entry`: `status`, `watched_on`, `season`, `episode`, `note`, `my_rating`. The mark is the member's own; the rest is for everybody in the watchlist.
- **Add** with `watchlists_add_entry`, by the name the member has given, without a year or a description of yours. It has no poster: one with a poster is added on the website.
- **"What shall we watch?"** You cannot see the names in the watchlist, so say that and suggest looking there. You may suggest something from what you know yourself, as your own idea.
- **For an evening:** `watchlists_plan_entry` puts an entry into the plan.

Who is in a watchlist, invitations and the ratings of others are closed to you. Deleting an entry deletes it for everybody.

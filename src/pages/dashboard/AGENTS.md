# src/pages/dashboard

- Roster column names stay pinned with a mirrored fixed header row in Players.tsx, because a horizontally scrolling table wrapper cannot stick its own header to the window; keep the mirror and the real header rendered from the same header-row component so they stay identical.
- Organizer editor embeds existing photo/media tools with the explicit event ID; standalone and Enterprise screens retain their behavior to avoid cross-event edits.
- Checklist due dates live on the existing event/task progress row; date-only updates preserve completion and existing access rules so teammates share the same tracker.

- Event Details owns description/schedule rich-text editing; Event Page Editor content remains a read-only summary so its edit link has one authoritative destination.
- Leaderboard design saves merge only locally changed fields into the latest saved design; sponsor_display_mode belongs to Sponsored by so independent card saves cannot revert its choice.
- Hero background size and free position are encoded in the existing `site_hero_fit` ("contain:60") and `site_hero_position` ("30% 75%") text columns and read only through `src/lib/heroFraming.ts` by the editor and the public page, so no schema change is needed and events saved with the original values render unchanged.
- Logo size is `logo_scale` (percent) inside the existing `site_style_overrides` JSON, read and written only through `logoScale`/`withLogoScale` in `siteStyleOverrides.ts`, so it reaches sample links, Undo and Reset with the other design choices and needs no schema change.

- Template page colors use existing background/text fields plus section_bg/body_text overrides to distinguish explicit white/default text from legacy defaults; shared templatePageColors/templateSectionCss keep editor and public pages consistent without changing untouched event themes.

- `site_style_overrides` has three writers (Event Page Editor save, on-page LiveEditor, Media Clips background choice); each re-reads the latest saved JSON and changes only its own part (`mergeSavedOverrides`, `withElements`, `withBackgroundClip`), so an open tab never restores an older design. A dashboard hero/logo upload clears an older on-page `src` swap for that image.
- The background video is a media clip id in `site_style_overrides.background_clip` (`background_clip_link: false` hides it from the Media section); it plays muted behind the hero with a visitor pause control and no schema change.

- Payout Settings is Stripe Connect only and is also embedded in Enterprise Payments; its platform-fee acknowledgment reads the event in context through `src/lib/payoutPlanFee.ts` (mirrors the checkout rate rule, display only) so the screen never re-prices an event.

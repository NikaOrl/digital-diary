begin;

alter table public.diary_trackers
  drop constraint diary_trackers_palette_check,
  add constraint diary_trackers_palette_check check (
    palette in (
      'forest', 'twilight', 'ocean', 'dawn', 'lavender',
      'berry', 'amber', 'moss', 'glacier', 'coral',
      'midnight', 'terracotta', 'garden', 'candy', 'graphite'
    )
  );

commit;

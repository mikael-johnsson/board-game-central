-- Demo games. Idempotent: re-running updates metadata.
insert into games (name, slug, year, min_players, max_players, playtime_minutes, publisher, edition_note)
values
	('Terraforming Mars', 'terraforming-mars', 2016, 1, 5, 120, 'FryxGames',
		'Base game, FryxGames edition (not the 2024 Prelude 2 reprint)'),
	('Monopol', 'monopol', 1935, 2, 8, 180, 'Alga/Hasbro',
		'Classic Swedish edition'),
	('Fia med knuff', 'fia-med-knuff', 1948, 2, 4, 45, 'Alga',
		'Classic Alga edition')
on conflict (slug) do update
set name = excluded.name,
	year = excluded.year,
	min_players = excluded.min_players,
	max_players = excluded.max_players,
	playtime_minutes = excluded.playtime_minutes,
	publisher = excluded.publisher,
	edition_note = excluded.edition_note;

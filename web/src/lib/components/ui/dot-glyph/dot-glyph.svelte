<script lang="ts" module>
	/** Signs on a 7 x 7 grid of dots, the same bitmaps as in the Toddler catalog ("SG"). */
	export const GLYPHS = {
		left: '...#...|..#....|.#.....|#######|.#.....|..#....|...#...',
		right: '...#...|....#..|.....#.|#######|.....#.|....#..|...#...',
		dash: '.......|.......|.......|.#####.|.......|.......|.......',
		check: '.......|......#|.....##|#...##.|##.##..|.###...|..#....',
		bang: '...#...|...#...|...#...|...#...|...#...|.......|...#...',
		trash: '..###..|#######|.#...#.|.#.#.#.|.#.#.#.|.#...#.|.#####.'
	};
	export type GlyphName = keyof typeof GLYPHS;
</script>

<script lang="ts">
	let { name, class: className = 'size-[25px]' }: { name: GlyphName; class?: string } = $props();
	const dots = $derived(GLYPHS[name].split('|').flatMap((row, y) => [...row].flatMap((cell, x) => (cell === '#' ? [{ x, y }] : []))));
</script>

<svg data-slot="dot-glyph" data-glyph={name} class={['fill-current', className]} viewBox="0 0 28 28" aria-hidden="true">
	{#each dots as dot (`${dot.x}-${dot.y}`)}<circle cx={dot.x * 4 + 2} cy={dot.y * 4 + 2} r="1.85" />{/each}
</svg>

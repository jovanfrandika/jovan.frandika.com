<script lang="ts">
	let { rating }: { rating: number } = $props();
</script>

<span class="rating" role="img" aria-label="{rating} out of 5 stars"
	><span class="stars"
		><span class="empty">★★★★★</span><span class="full" style:width="{rating * 20}%">★★★★★</span
		></span
	>{#if !Number.isInteger(rating)}<span class="number">{rating}</span>{/if}</span
>

<style>
	.rating {
		white-space: nowrap;
	}

	.stars {
		position: relative;
		display: inline-block;
		letter-spacing: 0.08em;
	}

	.empty {
		opacity: 0.2;
	}

	/* Cut off part way through a star for a half. */
	.full {
		position: absolute;
		left: 0;
		top: 0;
		overflow: hidden;
	}

	.number {
		margin-left: 0.4em;
	}
</style>

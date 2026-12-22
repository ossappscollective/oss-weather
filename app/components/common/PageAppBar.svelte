<script lang="ts">
    import { Frame } from '@nativescript/core';
    import { goBack } from '@shared/utils/svelte/ui';
    import type { Snippet } from 'svelte';
    import { onMount } from 'svelte';
    import { accentFontWeight, designStyle, fontScale } from '~/variables';

    interface Props {
        // a page with its own navigation button (a drawer, ...) turns the back button off
        backButton?: boolean;
        children?: Snippet;
        [key: string]: any;
    }
    const { backButton = true, children, ...rest }: Props = $props();
    const modern = $derived($designStyle === 'modern');

    let hasHistory = $state(false);
    onMount(() => {
        const frame = Frame.topmost();
        hasHistory = frame?.canGoBack() || !!frame?.currentEntry;
    });

    function onBack() {
        // the frame is animating: going back now would pop 2 pages
        if (Frame.topmost()?.['_executingContext']) {
            return;
        }
        goBack();
    }
</script>

<!-- the bar of a page: it has to be a direct child of the appPage -->
<appBar
    class="actionBar"
    subtitleFontSize={12 * $fontScale}
    titleFontSize={(modern ? 19 : 20) * $fontScale}
    titleFontWeight={modern ? Number($accentFontWeight) : 500}
    {...rest}>
    <!-- iOS draws the back button of a pushed page itself -->
    {#if __ANDROID__ && backButton && hasHistory}
        <navigationButton class="mdi appBarIcon" icon={'font://mdi-arrow-left'} ontap={onBack} />
    {/if}
    {@render children?.()}
</appBar>

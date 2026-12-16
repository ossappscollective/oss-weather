<script lang="ts">
    import type { Snippet } from 'svelte';
    import { colors, designStyle } from '~/variables';

    interface Props {
        backgroundColor?: string;
        children?: Snippet;
        [key: string]: any;
    }
    const { backgroundColor = $colors.colorSurfaceContainer, children, ...rest }: Props = $props();
</script>

<!-- popovers are separate root views: they do not inherit the root font -->
<gesturerootview class={$designStyle === 'modern' ? 'ns-modern' : ''} columns="auto" rows="auto">
    {#if $designStyle === 'modern'}
        <!-- the native iOS popover has its own background: no border and margin around the content -->
        <gridlayout class="modernPopover" borderWidth={__IOS__ ? 0 : 1} margin={__IOS__ ? 0 : 4} padding={0} {...rest}>
            {@render children?.()}
        </gridlayout>
    {:else}
        <gridlayout {backgroundColor} borderRadius={10} elevation={4} margin={4} padding="0 10 0 10" {...rest}>
            {@render children?.()}
        </gridlayout>
    {/if}
</gesturerootview>

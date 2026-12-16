<script lang="ts">
    import type { Snippet } from 'svelte';
    import { fontScale, fonts } from '~/variables';

    // modern card header: colored icon and title in one label, an optional right part (children, col 2)
    interface Props {
        icon?: string;
        iconColor?: string;
        // data icons use their own font (wd, wi...)
        iconFontFamily?: string;
        title: string;
        children?: Snippet;
        [key: string]: any;
    }
    const { icon = null, iconColor = null, iconFontFamily = null, title, children, ...rest }: Props = $props();
</script>

<gridlayout class="modernCardHeader" columns="auto,*,auto" {...rest}>
    <label class="modernCardTitle" colSpan={2} verticalAlignment="center">
        <cspan color={iconColor} fontFamily={iconFontFamily || $fonts.mdi} fontSize={18 * $fontScale} fontWeight="normal" text={icon ? icon + '  ' : null} />
        <cspan text={title} />
    </label>
    {@render children?.()}
</gridlayout>

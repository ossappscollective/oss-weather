<script lang="ts">
    import { colors, fonts } from '~/variables';

    const { icon, modern = false, color = undefined, ...rest }: { icon: string; modern?: boolean; color?: string; [key: string]: any } = $props();
    // an undefined color would crash the native label
    const iconColor = $derived(color || $colors.colorOnBackground);
</script>

<label
    {...rest}
    class={modern ? 'modernTile themedIcon' : 'themedIcon'}
    color={iconColor}
    fontFamily={$fonts.mdi}
    fontSize={modern ? 20 : 24}
    marginRight={modern ? 12 : 0}
    padding={modern ? '0' : '0 10 0 0'}
    text={icon}
    verticalAlignment="center"
    verticalTextAlignment="center" />

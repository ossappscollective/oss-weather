<script lang="ts">
    import { iconService } from '~/services/icon';
    import { PROVIDER_PADDING } from '~/helpers/constants';

    const {
        isUserInteractionEnabled = true,
        iconData,
        size = 40,
        animated = false,
        ontap,
        ...rest
    }: { isUserInteractionEnabled?: boolean; iconData: [number, boolean]; size?: number; animated?: boolean; ontap?: (event) => void; [key: string]: any } = $props();

    const usingLottie = $derived(animated && iconService.usingLottie);
    const icon = $derived(iconData ? { src: iconService.getIconPath(iconData[0], iconData[1], animated), usingProvider: iconService.usingProvider } : { src: null, usingProvider: false });
    const tapHandler = $derived(isUserInteractionEnabled ? ontap : undefined);
</script>

{#if usingLottie}
    <lottie {...rest} async={false} autoPlay={true} height={size} {isUserInteractionEnabled} loop={true} ontap={tapHandler} progress={0.5} src={icon.src} width={size} />
{:else}
    <image
        height={size - (icon.usingProvider ? 2 * PROVIDER_PADDING : 0)}
        horizontalAlignment="center"
        {isUserInteractionEnabled}
        ontap={tapHandler}
        src={icon.src}
        verticalAlignment="center"
        width={size - (icon.usingProvider ? 2 * PROVIDER_PADDING : 0)}
        {...rest} />
{/if}
